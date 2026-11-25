// ManeFrame daily curator (deterministic). Builds immutable per-channel, per-day lineup files from the verified catalogue.
// Every block is a multiple of 30 minutes, ends with a 90 s ad pod (for ad-eligible channels) and chains straight into the next block,
// so the shared clock never has dead air. An optional LLM can rewrite host intros (see llm.mjs); the deterministic text is the fallback.
import { etMs, dateStr, midnight, addDays, dow, hm, parts } from './timeutil.mjs';
import { rng, hash } from './rng.mjs';
export const CURATOR_VERSION = 'deterministic-v1';
const HALF = 1800, POD = 90, IDENT = '~ident', GAL = 60;
const ceil30 = (s) => Math.ceil(s / HALF) * HALF;
const fmtOf = (i) => i.kind === 'image' ? 'still' : i.kind === 'audio' ? 'track' : i.dur >= 2400 ? 'film' : i.dur >= 600 ? 'episode' : 'short';
const dayNum = (ds) => Math.floor(Date.UTC(...ds.split('-').map((x, k) => k === 1 ? x - 1 : +x)) / 86400000);
const first = (s, n = 190) => { const t = String(s || '').replace(/\s+/g, ' ').trim(); if (!t) return ''; const m = t.match(/^(.{20,}?[.!?])(\s|$)/); const x = (m ? m[1] : t); return x.length > n ? x.slice(0, n - 1).replace(/\s+\S*$/, '') + '…' : x; };

export function buildPools(catalog, channels, gallery = []) {
  const pools = {};
  const all = catalog.concat(gallery);
  for (const ch of channels) {
    const own = all.filter(i => i.ch === ch.id || (i.also || []).includes(ch.id)).map(i => ({ ...i, _own: true }));
    const ownIds = new Set(own.map(i => i.id));
    const bor = all.filter(i => (ch.borrow || []).includes(i.ch) && i.kind === 'video' && i.tier === 'verified' && !ownIds.has(i.id)).map(i => ({ ...i, _own: false }));
    const P = { film: [], episode: [], short: [], still: [], track: [], all: [...own, ...bor] };
    for (const i of P.all) P[fmtOf(i)].push(i);
    pools[ch.id] = P;
  }
  return pools;
}
const NIGHT_PRED = (n, ds) => (i) => {
  const f = n.filter || {};
  if (f.fact && i.fact !== f.fact) return false;
  if (f.maxYear && !(i.year && i.year <= f.maxYear)) return false;
  if (f.theme && i.theme !== f.theme) return false;
  return i.kind === 'video';
};
function nightsFor(ch, ds, pools, byCh) {
  const out = [];
  for (const n of ch.nights || []) {
    for (const off of [0, -1]) {
      const d = addDays(ds, off); if (dow(d) !== n.dow) continue;
      const s = etMs(...d.split('-').map(Number), Math.floor(n.from_h), (n.from_h % 1) * 60);
      const eDay = n.to_h >= 24 ? addDays(d, 1) : d; const eh = n.to_h >= 24 ? n.to_h - 24 : n.to_h;
      const e = etMs(...eDay.split('-').map(Number), Math.floor(eh), (eh % 1) * 60);
      const srcCh = [ch.id, ...(n.borrow || [])]; const pred = NIGHT_PRED(n, d);
      let pool = srcCh.flatMap(c => (byCh[c] || [])).filter(pred);
      if (!n.borrow && ch.id === 'space') pool = pool.concat((byCh.archives || []).filter(i => i.kind === 'video' && (i.theme || '').match(/Archives|National/) && i.year >= 1955 && i.year <= 1975));
      const seen = new Set(); pool = pool.filter(i => !seen.has(i.id) && seen.add(i.id));
      if (pool.length >= 2) out.push({ ...n, id: n.name.toLowerCase().replace(/[^a-z]+/g, '-'), s, e, pool, date: d });
    }
  }
  return out;
}

const HOST = {
  curator: [(h, c, t, w) => `I'm ${h}. On ${c} this hour: ${t}. ${w}`, (h, c, t, w) => `${h} here, with ${t}. ${w} Settle in.`, (h, c, t, w) => `Welcome back to ${c}. Up now, ${t}. ${w}`],
  historian: [(h, c, t, w) => `Good evening, I'm ${h}. This block on ${c}: ${t}. ${w}`, (h, c, t, w) => `${h} with the context. Next up, ${t}. ${w}`, (h, c, t, w) => `From the record on ${c}: ${t}. ${w}`],
  showman: [(h, c, t, w) => `Ladies and gentlemen, ${h} here! ${t}, on ${c}. ${w}`, (h, c, t, w) => `Step right up: ${t}. ${w}`, (h, c, t, w) => `${h} on ${c}. Tonight's attraction: ${t}. ${w}`],
  mystic: [(h, c, t, w) => `${h} speaking. Lights low. ${t}. ${w}`, (h, c, t, w) => `Some things are better watched after dark: ${t}. ${w}`, (h, c, t, w) => `This is ${c}. ${h} welcomes you to ${t}. ${w}`],
  dj: [(h, c, t, w) => `${h} on the dial. Spinning ${t}. ${w}`, (h, c, t, w) => `You're listening to ${c}: ${t}. ${w}`, (h, c, t, w) => `${h} here, setting the mood with ${t}. ${w}`],
};

export function buildDay({ ds, channels, pools, premieres = [], state, byCh, opts = {} }) {
  const reserved = new Set(premieres.filter(p => p.date >= ds).map(p => p.item)); const dn = dayNum(ds); const day0 = midnight(ds); const dayEnd = midnight(addDays(ds, 1));
  const light = {}; const full = {}; const log = [];
  for (const ch of channels) {
    const P = pools[ch.id]; const r = rng(`${ch.id}|${ds}|${CURATOR_VERSION}`);
    state.lastUsed[ch.id] ||= {};
    const adOn = opts.adTiers ? !!opts.adTiers[ch.adTier] : true; const pod = adOn ? POD : 0;
    const usedNow = new Set();
    const ageOf = (id) => { const l = state.lastUsed[ch.id][id]; return l === undefined ? 999 : dn - l; };
    const choose = (arr, pred = () => true, minAge = 3, excl = usedNow) => { let best = null, bs = -1e9; for (const it of arr) { if (excl.has(it.id) || reserved.has(it.id) || !pred(it)) continue; const a = ageOf(it.id); const s = (a < minAge ? a - 100 : Math.min(a, 60)) + r() * 8 + (it._own ? 0 : -22); if (s > bs) { bs = s; best = it; } } return best; };
    const mark = (it) => { usedNow.add(it.id); state.lastUsed[ch.id][it.id] = dn; };
    const why = (it, ctx) => { const bits = []; const d = first(it.desc); if (d) bits.push(d); else if (it.theme) bits.push(`Part of “${it.theme}” on ${ch.name}.`); if (ctx?.night) bits.push(`${ctx.night.name}: ${ctx.night.blurb}`); return bits.join(' ').slice(0, 320); };
    const pack = (arr, seconds, t0, ctx, pred, items, excl) => { let left = seconds, cur = t0; for (;;) { const fit = (it) => it.dur <= left && (!pred || pred(it)); const it = choose(arr, fit, 3, excl); if (!it) break; (excl === usedNow ? mark : (x) => state.lastUsed[ch.id][x.id] = dn)(it); if (excl && excl !== usedNow) excl.add(it.id); items.push([it.id, cur, cur + it.dur * 1000, why(it, ctx)]); cur += it.dur * 1000; left -= it.dur; if (left < 8) break; } return { cur, left }; };
    const gallery = (arr, seconds, t0, ctx, items, excl) => { let cur = t0, left = seconds; const theme = (arr.find(x => !excl.has(x.id))?.theme); while (left >= GAL) { const it = choose(arr, (x) => !theme || x.theme === theme, 8, excl) || choose(arr, undefined, 8, excl); if (!it) break; excl.add(it.id); state.lastUsed[ch.id][it.id] = dn; items.push([it.id, cur, cur + GAL * 1000, '']); cur += GAL * 1000; left -= GAL; } return { cur, left }; };
    const finish = (items, t0, content, cur) => { const end = t0 + content * 1000; const left = (end - cur) / 1000; if (left >= 45) { const fill = P.short.concat(P.episode.filter(i => i.dur < 900)); if (fill.length) { const n0 = items.length; const q = pack(fill, left, cur, {}, null, items, new Set()); cur = q.cur; for (let k = n0; k < items.length; k++) items[k][4] = 1; /* 1 = interstitial: shown as such, never as the named feature */ } } if (cur < end) items.push([IDENT, cur, end, '']); };
    const compose = (mode, t0, W, ctx = {}, excl = usedNow, forceItem = null) => {
      const C = W - pod; const items = []; let title = '', theme = '', fmt = mode, cur = t0;
      const pickFrom = (arr) => (ctx.pool ? arr.filter(i => ctx.pool.some(p => p.id === i.id)) : arr);
      if (mode === 'film') {
        const films = pickFrom(P.film).concat(ctx.pool ? ctx.pool.filter(i => fmtOf(i) === 'film' && !P.film.includes(i)) : []);
        const it = forceItem || choose(films, (x) => x.dur + 120 <= C && x.dur >= C - 1800, 3, excl); if (!it) return null;
        excl.add(it.id); state.lastUsed[ch.id][it.id] = dn; items.push([it.id, cur, cur + it.dur * 1000, why(it, ctx)]); cur += it.dur * 1000; title = it.title; theme = it.theme;
        const rest = C - it.dur; if (rest >= 20) { const sh = pickFrom(P.short).concat(ctx.pool ? ctx.pool.filter(i => fmtOf(i) === 'short') : []); const q = pack(sh, rest, cur, ctx, (x) => x.theme === it.theme || true, items, excl); cur = q.cur; }
        finish(items, t0, C, cur);
      } else if (mode === 'episodes') {
        const eps = pickFrom(P.episode).concat(ctx.pool ? ctx.pool.filter(i => fmtOf(i) === 'episode' && !P.episode.includes(i)) : []); if (eps.length < 1) return null;
        const seed = choose(eps, () => true, 3, excl); if (!seed) return null; const series = seed.series || seed.theme;
        const same = (x) => (x.series || x.theme) === series; excl.add(seed.id); state.lastUsed[ch.id][seed.id] = dn; items.push([seed.id, cur, cur + seed.dur * 1000, why(seed, ctx)]); cur += seed.dur * 1000; theme = seed.theme; title = series || seed.title;
        let q = pack(eps, C - seed.dur, cur, ctx, same, items, excl); cur = q.cur;
        if (C - (cur - t0) / 1000 >= 30) { q = pack(pickFrom(P.short).concat(eps), C - (cur - t0) / 1000, cur, ctx, null, items, excl); cur = q.cur; }
        finish(items, t0, C, cur); fmt = 'episodes';
      } else if (mode === 'shorts') {
        const sh = pickFrom(P.short).concat(ctx.pool ? ctx.pool.filter(i => fmtOf(i) === 'short' && !P.short.includes(i)) : []); if (sh.length < 2) return null;
        const seed = choose(sh, () => true, 3, excl); if (!seed) return null; theme = seed.theme; title = `${seed.theme || ch.name}: short films`;
        let q = pack(sh, C, cur, ctx, (x) => x.theme === theme, items, excl); cur = q.cur;
        if (C - (cur - t0) / 1000 >= 20) { q = pack(sh, C - (cur - t0) / 1000, cur, ctx, null, items, excl); cur = q.cur; }
        if (!items.length) return null; finish(items, t0, C, cur);
      } else if (mode === 'gallery') {
        if (P.still.length < 20) return null; const q = gallery(P.still, C, cur, ctx, items, excl); cur = q.cur; if (!items.length) return null;
        theme = pools[ch.id].all.find(x => x.id === items[0][0])?.theme || ''; title = `Gallery: ${theme || ch.name}`; finish(items, t0, C, cur);
      } else if (mode === 'music') {
        if (P.track.length < 6) return null; const q = pack(P.track, C, cur, ctx, null, items, excl); cur = q.cur; if (!items.length) return null; title = ((ch.dayparts || []).find(d => { const h = parts(t0).hour; return h >= d[0] && h < d[1]; }) || [0, 0, 'Music by the hour'])[2]; theme = title; finish(items, t0, C, cur);
      } else return null;
      return { items, title, theme, fmt };
    };
    const modeFor = (h, canFilm, maxW) => {
      const opts = []; const has = (k, n) => P[k].length >= n;
      if (ch.id === 'music') opts.push(['music', .65], ['shorts', .2], ['film', .15]);
      const hr = h; const w = hr < 6 ? { film: .5, shorts: .3, episodes: .2 } : hr < 12 ? { film: .15, shorts: .4, episodes: .45 } : hr < 17 ? { film: .4, shorts: .25, episodes: .35 } : hr < 20 ? { film: .2, shorts: .3, episodes: .5 } : { film: .6, shorts: .25, episodes: .15 };
      if (has('film', 3) && canFilm) opts.push(['film', w.film]); if (has('episode', 4)) opts.push(['episodes', w.episodes]); if (has('short', 6)) opts.push(['shorts', w.shorts]);
      if (has('still', 20)) opts.push(['gallery', P.film.length + P.episode.length + P.short.length ? .22 : 1]);
      let tot = opts.reduce((a, b) => a + b[1], 0), x = r() * tot; for (const [m, p] of opts) { if ((x -= p) <= 0) return m; } return opts[0]?.[0] || 'shorts';
    };
    const Wl = (hi, lo) => { const a = []; for (let W = hi; W >= lo; W -= HALF) a.push(W); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
    const nights = nightsFor(ch, ds, pools, byCh);
    const prem = premieres.filter(p => p.channel === ch.id).map(p => ({ ...p, at: etMs(...p.date.split('-').map(Number), ...p.time.split(':').map(Number)) })).filter(p => p.at >= day0 - 6 * 3600e3 && p.at < dayEnd);
    let cur = Math.max(state.ends[ch.id] || day0, day0); const blocks = []; const primeAt = etMs(...ds.split('-').map(Number), 20, 0);
    let guard = 0;
    while (cur < dayEnd && guard++ < 200) {
      const act = nights.find(n => cur >= n.s && cur < n.e);
      const anchors = [primeAt, ...nights.map(n => n.s), ...prem.map(p => p.at)].filter(a => a > cur).sort((a, b) => a - b);
      const nextA = Math.min(act ? act.e : Infinity, anchors[0] ?? Infinity);
      const maxW = isFinite(nextA) ? Math.floor((nextA - cur) / 1000 / HALF) * HALF : 6 * 3600;
      let b = null, flags = {};
      const pr = prem.find(p => Math.abs(p.at - cur) < 60000);
      if (pr) {
        const item = P.all.find(i => i.id === pr.item); if (item) { const W = ceil30(item.dur + pod + 120); b = compose('film', cur, W, {}, usedNow, item); if (b) { flags.prem = { id: pr.id, title: pr.title, blurb: pr.blurb }; b.W = W; b.title = pr.title || b.title; b.night = null; } }
      }
      if (!b && act) {
        const W0 = Math.min(maxW, 7200); const films = act.pool.filter(i => fmtOf(i) === 'film' && ageOf(i.id) >= 1 && !usedNow.has(i.id));
        const sh = act.pool.filter(i => fmtOf(i) !== 'film');
        for (const mode of (r() < .6 ? ['film', 'shorts', 'episodes'] : ['shorts', 'film', 'episodes'])) { for (const W of Wl(Math.min(maxW, mode === 'film' ? 9000 : 3600), HALF)) { b = compose(mode, cur, W, { night: act, pool: act.pool }, usedNow); if (b) { b.W = W; break; } } if (b) break; }
        if (!b) { for (const mode of ['film', 'shorts', 'episodes']) { for (const W of Wl(Math.min(maxW, 7200), HALF)) { b = compose(mode, cur, W, { night: act, pool: act.pool }, new Set()); if (b) { b.W = W; break; } } if (b) break; } }
        if (b) { flags.n = act.id; flags.nName = act.name; flags.nBlurb = act.blurb; }
      }
      if (!b && cur === primeAt && P.film.length >= 3) {
        const W0 = Math.min(maxW, 9000); for (const W of Wl(Math.max(W0, 5400), 5400)) { if (b) break; b = compose('film', cur, W, {}, usedNow); if (b) b.W = W; } if (b) b.prime = true;
      }
      if (!b) {
        const h = parts(cur).hour + parts(cur).minute / 60;
        const tries = [];
        for (let k = 0; k < 8; k++) tries.push(modeFor(h, maxW >= 3600, maxW));
        for (const mode of [...new Set(tries), 'shorts', 'episodes', 'gallery', 'music', 'film']) {
          if (b) break;
          if (mode === 'film') { for (const W of Wl(Math.min(maxW, 9000), 3600)) { if (b) break; b = compose('film', cur, W, {}, usedNow); if (b) b.W = W; } if (!b) { for (const W of [3600, HALF]) if (W <= maxW && !b) { b = compose('shorts', cur, W, {}, usedNow); if (b) b.W = W; } } }
          else { const Ws = mode === 'episodes' ? [3600, 5400, 7200, HALF * 3, HALF] : mode === 'gallery' ? [HALF, 3600] : mode === 'music' ? [3600, HALF] : [HALF, 3600]; for (const W of Ws) { if (W > maxW) continue; b = compose(mode, cur, W, {}, usedNow); if (b) { b.W = W; break; } } }
        }
      }
      if (!b) { // pool exhausted: fall back to repeats (ignore recent-use), never dead air
        const ex = new Set(); for (const mode of ['film', 'episodes', 'shorts', 'gallery', 'music']) { for (const W of [Math.min(maxW, 3600), HALF]) { if (W < HALF || W > maxW) continue; b = compose(mode, cur, W, {}, ex); if (b) { b.W = W; break; } } if (b) break; }
        if (b) log.push(`${ch.id} ${ds} repeat at ${hm(cur)}`);
      }
      if (!b) { b = { items: [[IDENT, cur, cur + 1800e0 * 1000 / 1000, '']], title: ch.name, theme: '', fmt: 'ident', W: HALF }; b.items[0][2] = cur + HALF * 1000; log.push(`${ch.id} ${ds} IDENT-ONLY at ${hm(cur)}`); }
      const s = cur, e = cur + b.W * 1000; const t = flags.n ? `${flags.nName}: ${b.title}` : b.title;
      const firstItem = P.all.find(i => i.id === b.items[0][0]);
      const intro = (HOST[ch.host.style] || HOST.curator)[Math.floor(r() * 3)](ch.host.name, ch.name, b.title, flags.n ? flags.nBlurb : first(firstItem?.desc, 140) || (firstItem?.theme ? `A ${firstItem.theme.toLowerCase()} selection.` : ''));
      const _fe = (() => { const its = b.items; let last = -1; its.forEach((x, k) => { if (!x[4] && x[0] !== IDENT) last = k; }); return last >= 0 && its.slice(last + 1).some(x => x[4]) ? its[last][2] : 0; })();
      blocks.push({ s, e, t, ...(_fe ? { fe: _fe } : {}), h: intro.replace(/\s+/g, ' ').slice(0, 340), f: b.fmt, th: b.theme || '', ...(pod ? { pod: e - pod * 1000 } : {}), ...(flags.n ? { n: flags.n, nn: flags.nName, nb: flags.nBlurb } : {}), ...(flags.prem ? { prem: flags.prem } : {}), ...(b.prime ? { prime: 1 } : {}), it: b.items, W: b.W });
      cur = e;
    }
    state.ends[ch.id] = cur;
    // chat-voted alternates: three vote points a day on ordinary blocks
    const votable = []; for (const [lo, hi] of [[11, 15], [15, 20], [22, 30]]) { const c = blocks.find(b => { const h = parts(b.s).hour + (b.s < day0 ? -24 : 0); return h >= lo && h < hi && !b.n && !b.prem && !b.prime && b.W >= 3600 && b.s >= day0; }); if (c) votable.push(c); }
    for (const b of votable) {
      const alts = []; const ex = new Set(b.it.map(x => x[0]));
      for (const mode of ['episodes', 'shorts', 'film', 'gallery', 'music']) { if (alts.length >= 2) break; if (mode === b.f || (b.f === 'episodes' && mode === 'episodes' && false)) continue; const c = compose(mode, b.s, b.W, {}, ex); if (c && c.items.length >= 1 && c.title !== b.t) { alts.push({ t: c.title, f: c.fmt, th: c.theme, it: c.items, h: (HOST[ch.host.style] || HOST.curator)[1](ch.host.name, ch.name, c.title, first(P.all.find(i => i.id === c.items[0][0])?.desc, 120)) }); } }
      if (alts.length) b.alts = alts;
    }
    const mine = blocks.filter(b => b.s >= day0 && b.s < dayEnd);
    light[ch.id] = mine.map(b => [b.s, b.e, b.t, b.f, b.n || 0, (b.prem ? 1 : 0) | (b.alts ? 2 : 0) | (b.pod ? 4 : 0), b.nn || 0, b.fe || 0]);
    full[ch.id] = mine.map(({ W, ...b }) => b);
  }
  return { light, full, log };
}

export function buildRange({ from, days, catalog, gallery = [], channels, premieres = [], state, opts = {} }) {
  const pools = buildPools(catalog, channels, gallery); const byCh = {}; for (const i of catalog.concat(gallery)) (byCh[i.ch] ||= []).push(i);
  const out = []; let logs = [];
  for (let k = 0; k < days; k++) { const ds = addDays(from, k); const d = buildDay({ ds, channels, pools, premieres, state, byCh, opts }); out.push({ ds, ...d }); logs = logs.concat(d.log); }
  return { days: out, log: logs };
}
