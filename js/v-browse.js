// Catalogue: cinematic showcase carousel, New Releases, Top Hits, genre rows, then filters + the full grid.
import { collectionsSection } from './v-collect.js';
import { $, $$, esc, debounce, store, etDate, fmtD, fmtT } from './util.js';
import { D, channelOf, visibleChannels } from './data.js';
import * as vault from './vault.js';
import { card, rail, head, empty, poster, synopsis, href, getj } from './ui.js';
import { current as theme } from './theme.js';
import { now } from './lineup.js';
import { watch } from './main.js';
const PAGE = 48;
const FAMOUS = /nosferatu|metropolis|cabinet of dr|phantom of the opera|the general\b|safety last|trip to the moon|great train robbery|chaplin|keaton|harold lloyd|haunted hill|night of the living|plan 9|little shop|carnival of souls|his girl friday|jekyll|lost world|hunchback|musketeers|20,?000 leagues|santa claus|christmas carol|potemkin|the kid\b|gold rush|sunrise|zorro|robin hood|ben-?hur|alice in wonderland|sherlock|frankenstein|dracula|nanook|little tramp/i;
export const seedScore = (i) => (i.tier === 'verified' ? 2 : 0) + (i.desc ? 1 : 0) + (i.thumb ? 1 : 0) + (i.dur >= 2400 ? 3 : i.dur >= 600 ? 1 : 0) + (i.year >= 1915 && i.year <= 1930 ? 1 : 0) + (FAMOUS.test(i.title) ? 6 : 0);
const fmtOf = (i) => i.kind === 'audio' ? 'audio' : i.dur >= 2400 ? 'film' : i.dur >= 600 ? 'episode' : 'short';
const daysTo = (iso) => Math.max(0, Math.ceil((new Date(iso).getTime() - now()) / 864e5));

function heroSlides(all) {
  const out = []; const used = new Set();
  const prem = (D.premieres || []).slice().sort((a, b) => a.date.localeCompare(b.date)).find(p => new Date(`${p.date}T${p.time}:00-05:00`).getTime() > now());
  const pit = prem && D.byId.get(prem.item);
  if (pit) { out.push({ it: pit, kick: `Live premiere · ${fmtD(new Date(`${prem.date}T${prem.time}:00-05:00`).getTime())}, ${fmtT(new Date(`${prem.date}T${prem.time}:00-05:00`).getTime())} ET`, text: prem.blurb, cta: ['Details & reminder', `#/premiere/${prem.id}`] }); used.add(pit.id); }
  const pool = all.filter(i => i.kind === 'video' && i.dur >= 2400 && i.thumb && (i.desc || '').length >= 80 && !used.has(i.id));
  const fresh = pool.filter(i => (i.added || '') >= '2026-11-20').sort((a, b) => seedScore(b) - seedScore(a));
  const pd30 = pool.filter(i => i.year === 1930 && i.tier === 'verified').sort((a, b) => seedScore(b) - seedScore(a));
  const hits = pool.filter(i => i.tier === 'verified').sort((a, b) => seedScore(b) - seedScore(a));
  const chSeen = new Set();
  const take = (list, kick, n) => { let k = 0; for (const i of list) { if (k >= n || out.length >= 6 || used.has(i.id) || chSeen.has(i.ch)) continue; used.add(i.id); chSeen.add(i.ch); k++; out.push({ it: i, kick }); } };
  take(pd30, 'Entered the public domain · Jan 1, 2026', 2); take(fresh, 'New on ManeFrame', 2); take(hits, 'Top hit', 3);
  return out.slice(0, 6);
}
const slideHtml = (s, n) => { const it = s.it; const ch = channelOf(it.ch); return `<article class="mh-slide${n === 0 ? ' on' : ''}" data-i="${n}" aria-hidden="${n !== 0}" style="--ch:${ch?.color || '#D9B445'}"><div class="mh-bg" style="background-image:url('${esc(it.thumb)}')"></div><div class="mh-shade"></div>
  <div class="mh-body"><div class="mh-kick">${esc(s.kick)}</div><h2><a href="${href(it)}">${esc(it.title)}</a></h2><div class="mh-meta">${[it.year, it.dur ? Math.round(it.dur / 60) + ' min' : '', ch?.name, it.creator && it.creator !== 'Unknown' ? it.creator : ''].filter(Boolean).map(esc).join(' · ')}</div><p>${esc(s.text || synopsis(it))}</p>
  <div class="mh-btns"><button class="btn" data-w="${esc(it.id)}" type="button">▶ Watch now</button><a class="btn ghost" href="${s.cta ? s.cta[1] : href(it)}">${esc(s.cta ? s.cta[0] : 'Details')}</a></div></div>
  <div class="mh-art">${poster(it, 'mh-poster')}</div></article>`; };

export async function browse(el, args, q0) {
  const chs = visibleChannels(theme()).filter(c => c.group !== 'gallery');
  const f = { q: q0.q || '', ch: q0.ch || '', kind: q0.kind || '', era: q0.era || '', tier: q0.tier || '', theme: q0.theme || '', sort: q0.sort || 'rel', mine: q0.mine || '', party: q0.party || '' };
  const all = D.items.filter(i => i.kind !== 'image'); const eras = [...new Set(all.map(i => i.era).filter(Boolean))].sort(); const eraN = (e) => all.filter(i => String(i.era) === String(e)).length;
  const slides = heroSlides(all);
  el.innerHTML = `<div class="browse">
  <section class="mh" id="mh" aria-roledescription="carousel" aria-label="Featured">${slides.map(slideHtml).join('')}<div class="mh-ctl"><button class="mh-a" id="mhp" type="button" aria-label="Previous">‹</button><span class="mh-dots" id="mhd">${slides.map((_, n) => `<button type="button" aria-label="Slide ${n + 1}" class="${n === 0 ? 'on' : ''}" data-d="${n}"></button>`).join('')}</span><button class="mh-a" id="mhn" type="button" aria-label="Next">›</button></div></section>
  <div id="bshow"></div>
  <section class="bfwrap" id="bfwrap"><div class="rh"><h2 id="ball">All titles</h2><span class="rs" id="bsub">${all.length.toLocaleString()} titles · every one lists why it is free to show</span></div>
  <form class="bfilters panel" id="bf" onsubmit="return false"><label class="bq"><span class="sr">Search</span><input id="bq" type="search" placeholder="Search titles, creators, themes" value="${esc(f.q)}"></label>
  <button class="btn ghost sm bftog" id="bftog" type="button" aria-expanded="false">Filters<span id="bfn"></span></button>
  <div class="bfsel" id="bfsel"><label>Genre<select id="bch"><option value="">All genres</option>${chs.map(c => `<option value="${c.id}">${esc(c.name)}</option>`).join('')}</select></label>
  <label>Type<select id="bkind"><option value="">All</option><option value="film">Features (40m+)</option><option value="episode">Episodes (10-40m)</option><option value="short">Shorts (under 10m)</option><option value="audio">Audio</option><option value="series">Series (3+ episodes)</option></select></label>
  <label>Era<select id="bera"><option value="">Any era</option>${eras.map(e => `<option value="${e}">${e}s</option>`).join('')}</select></label>
  <label>Rights<select id="btier"><option value="">All</option><option value="verified">Verified only</option><option value="declared">Uploader-declared</option><option value="attributed">Attributed licence</option></select></label>
  <label>Show<select id="bmine"><option value="">Everything</option><option value="unwatched">Unwatched</option><option value="collected">Collected</option><option value="watched">Watched</option></select></label>
  <label>Sort<select id="bsort"><option value="rel">Relevance</option><option value="title">Title A-Z</option><option value="year">Newest first</option><option value="old">Oldest first</option><option value="long">Longest</option><option value="short">Shortest</option></select></label>
  <button class="btn ghost sm" id="breset" type="button">Reset</button></div></form>
  <div class="chips erachips" id="erachips">${eras.map(e => `<button class="chip" type="button" data-era="${e}">${e}s <small>${eraN(e)}</small></button>`).join('')}</div>
  <div class="bmeta" id="bmeta"></div><div class="grid" id="bgrid"></div><div class="bmore"><button class="btn ghost" id="bmore" type="button" hidden>Show more</button></div></section></div>`;

  /* ---- showcase carousel ---- */
  let cur = 0, timer = null, hover = false; const sl = $$('.mh-slide', el), dots = $$('#mhd button', el);
  const go = (n) => { cur = (n + sl.length) % sl.length; sl.forEach((s, i) => { s.classList.toggle('on', i === cur); s.setAttribute('aria-hidden', String(i !== cur)); }); dots.forEach((d, i) => d.classList.toggle('on', i === cur)); };
  const start = () => { clearInterval(timer); if (sl.length < 2 || matchMedia('(prefers-reduced-motion: reduce)').matches) return; timer = setInterval(() => { if (!hover && !document.hidden) go(cur + 1); }, 7000); };
  if (sl.length) { $('#mh').addEventListener('mouseenter', () => hover = true); $('#mh').addEventListener('mouseleave', () => hover = false); $('#mh').addEventListener('focusin', () => hover = true); $('#mh').addEventListener('focusout', () => hover = false); }
  if (sl.length) { $('#mhp').onclick = () => { go(cur - 1); start(); }; $('#mhn').onclick = () => { go(cur + 1); start(); }; } dots.forEach(d => d.onclick = () => { go(+d.dataset.d); start(); });
  $$('[data-w]', el).forEach(b => b.onclick = () => { const it = D.byId.get(b.dataset.w); if (it) watch(it, 0); }); start();
  if (!slides.length) $('#mh').remove();

  /* ---- sections: New Releases, Top Hits, genre rows ---- */
  const showcase = async () => {
    const vids = all.filter(i => i.kind === 'video' && i.dur >= 120);
    const fresh = vids.filter(i => (i.added || '') >= '2026-11-20' && i.thumb).sort((a, b) => seedScore(b) - seedScore(a)).slice(0, 16);
    const pd = vids.filter(i => i.year === 1930 && i.tier === 'verified' && i.thumb).sort((a, b) => seedScore(b) - seedScore(a)).slice(0, 16);
    const C = D.coming; const days = C ? daysTo(C.at) : 0;
    const nr = `<section class="rail sec-new"><div class="rh"><h2>New Releases</h2><span class="rs">Newly streamable, and titles that just entered the public domain</span></div>
      ${fresh.length ? `<div class="subh">New on ${esc(D.brand.name)}</div><div class="rr">${fresh.map(i => card(i, { cls: 'isnew' })).join('')}</div>` : ''}</section>`;

    const pdsec = `<section class="rail sec-pd"><div class="rh"><h2>New to the public domain</h2><span class="rs">Works whose copyright just expired</span></div>
      ${pd.length ? `<div class="subh">Entered the public domain on January 1, 2026 <small>(works first published in 1930)</small></div><div class="rr">${pd.map(i => card(i)).join('')}</div>` : ''}
      ${C ? `<div class="pdday panel orn"><div class="pdl"><div class="lbl">Coming ${days ? `in ${days} day${days === 1 ? '' : 's'}` : 'now'} · Jan 1, 2027</div><h3>${esc(C.headline)}</h3><p>${esc(C.blurb)}</p></div><ul class="pdc">${C.titles.map(t => `<li><b>${esc(t.t)}</b> <span>${t.y}</span><small>${esc(t.n)}</small></li>`).join('')}</ul><p class="dim pdn">${esc(C.caveat)} Source: <a href="${esc(C.source.url)}" target="_blank" rel="noopener">${esc(C.source.name)}</a>.</p></div>` : ''}</section>`;
    let plays = {}; try { const r = await getj('/api/plays'); (r.top || []).forEach(([id, n]) => plays[id] = n); } catch { }
    const score = (i) => seedScore(i) + (plays[i.id] || 0) * 2;
    const hits = vids.filter(i => i.dur >= 300 && i.thumb && (i.tier !== 'declared' || (plays[i.id] || 0) > 0)).sort((a, b) => score(b) - score(a)).slice(0, 10);
    const th = `<section class="rail sec-hits"><div class="rh"><h2>Top Hits</h2><span class="rs">Most-watched titles we can stream. Early ranks are editor-seeded until enough people have watched.</span></div><ol class="rr hits">${hits.map((i, n) => `<li class="hit"><span class="hn">${n + 1}</span>${card(i, { showCh: false })}</li>`).join('')}</ol></section>`;
    const genres = chs.map(c => ({ c, list: all.filter(i => (i.ch === c.id || (i.also || []).includes(c.id)) && i.kind === 'video' && i.dur >= 120 && i.thumb) })).filter(g => g.list.length >= 8).sort((a, b) => b.list.length - a.list.length).slice(0, 10)
      .map(({ c, list }) => rail(c.name, list.sort((a, b) => score(b) - score(a)).slice(0, 18).map(i => card(i, { showCh: false })), { sub: esc(c.tagline), more: `#/browse?ch=${c.id}` })).join('');
    const cont = vault.continueList(12); const ct = rail('Continue watching', cont.map(x => card(x.item)), { sub: 'Pick up where you left off' });
    $('#bshow').innerHTML = ct + nr + th + pdsec + collectionsSection() + `<div class="rh gh"><h2>Browse by genre</h2></div>` + genres;
  };

  /* ---- filters + grid ---- */
  const sets = { bch: 'ch', bkind: 'kind', bera: 'era', btier: 'tier', bmine: 'mine', bsort: 'sort' }; for (const [id, k] of Object.entries(sets)) $('#' + id).value = f[k];
  let list = [], shown = 0;
  const active = () => !!(f.q || f.ch || f.kind || f.era || f.tier || f.theme || f.mine || f.party);
  const run = () => {
    const words = f.q.toLowerCase().split(/\s+/).filter(Boolean); const w = vault.vault().watch; const col = new Set(vault.vault().collected);
    list = all.filter(i => (!f.ch || i.ch === f.ch || (i.also || []).includes(f.ch)) && (!f.era || String(i.era) === f.era) && (!f.tier || i.tier === f.tier) && (!f.theme || i.theme === f.theme) && (!f.party || i.party) &&
      (!f.kind || (f.kind === 'series' ? !!i.series && D.series.get(i.series)?.length >= 3 : fmtOf(i) === f.kind)) && (!f.mine || (f.mine === 'unwatched' ? !w[i.id]?.done : f.mine === 'collected' ? col.has(i.id) : !!w[i.id]?.done)) &&
      (!words.length || words.every(x => (i.title + ' ' + (i.creator || '') + ' ' + (i.series || '') + ' ' + (i.theme || '') + ' ' + (i.year || '') + ' ' + (i.desc || '') + ' ' + (i.subjects || []).join(' ')).toLowerCase().includes(x))));
    const sc = { title: (a, b) => a.title.localeCompare(b.title), year: (a, b) => (b.year || 0) - (a.year || 0), old: (a, b) => (a.year || 9999) - (b.year || 9999), long: (a, b) => b.dur - a.dur, short: (a, b) => a.dur - b.dur }[f.sort];
    if (sc) list.sort(sc); else if (words.length) { const t = words.join(' '); list.sort((a, b) => (b.title.toLowerCase().includes(t) - a.title.toLowerCase().includes(t)) || (seedScore(b) - seedScore(a))); } else list.sort((a, b) => seedScore(b) - seedScore(a));
    const on = active(); $('#bshow').hidden = on; if ($('#mh')) $('#mh').hidden = on; $('#ball').textContent = on ? 'Results' : 'All titles';
    const n = [f.ch, f.kind, f.era, f.tier, f.mine, f.theme, f.party].filter(Boolean).length; $('#bfn').textContent = n ? ` (${n})` : '';
    $$('#erachips .chip', el).forEach(c => c.classList.toggle('on', c.dataset.era === f.era));
    shown = 0; $('#bgrid').innerHTML = ''; more(); const bits = [f.theme && `theme “${esc(f.theme)}”`, f.ch && esc(channelOf(f.ch)?.name), f.era && `${esc(f.era)}s`].filter(Boolean).join(' · ');
    $('#bmeta').innerHTML = `<b>${list.length.toLocaleString()}</b> title${list.length === 1 ? '' : 's'}${bits ? ' · ' + bits : ''}${f.theme ? ` <button class="btn ghost sm" id="cth" type="button">Clear theme</button>` : ''}`; $('#cth')?.addEventListener('click', () => { f.theme = ''; run(); sync(); });
    if (!list.length) { $('#bgrid').innerHTML = empty('Nothing matches those filters. <button class="btn sm" id="r2" type="button">Reset filters</button>'); $('#r2')?.addEventListener('click', reset); }
  };
  const more = () => { const chunk = list.slice(shown, shown + PAGE); $('#bgrid').insertAdjacentHTML('beforeend', chunk.map(i => card(i)).join('')); shown += chunk.length; $('#bmore').hidden = shown >= list.length; };
  const sync = () => { const p = new URLSearchParams(Object.entries(f).filter(([k, v]) => v && !(k === 'sort' && v === 'rel'))); history.replaceState(null, '', '#/browse' + (p.toString() ? '?' + p : '')); };
  const reset = () => { Object.keys(f).forEach(k => f[k] = k === 'sort' ? 'rel' : ''); $('#bq').value = ''; for (const id of Object.keys(sets)) $('#' + id).value = id === 'bsort' ? 'rel' : ''; run(); sync(); };
  $('#bq').addEventListener('input', debounce(() => { f.q = $('#bq').value; run(); sync(); }, 150)); for (const [id, k] of Object.entries(sets)) $('#' + id).addEventListener('change', () => { f[k] = $('#' + id).value; run(); sync(); });
  $$('#erachips .chip', el).forEach(c => c.onclick = () => { f.era = f.era === c.dataset.era ? '' : c.dataset.era; $('#bera').value = f.era; run(); sync(); });
  $('#bftog').onclick = () => { const o = $('#bf').classList.toggle('open'); $('#bftog').setAttribute('aria-expanded', String(o)); };
  $('#breset').onclick = reset; $('#bmore').onclick = more; run(); showcase();
  return () => clearInterval(timer);
}
