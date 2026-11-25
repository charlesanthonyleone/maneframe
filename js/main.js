import { $, $$, esc, fmtT, fmtD, dur as fmtDur, clock as fmtClock, store, toast, on, debounce, etDate, emit } from './util.js';
import { D, loadAll, visibleChannels, GROUPS, search, channelOf } from './data.js';
import { loadThemes, resolveInitial, applyTheme, current as theme } from './theme.js';
import { startSky } from './sky.js';
import { syncClock, now, dayIndex, blockAt, nextBlock, itemOf } from './lineup.js';
import * as Player from './player.js';
import * as vault from './vault.js';
import { initAdSense, sponsorFor } from './ads.js';
import { chBadge, href, tierChip, factChip, itemByRef, api, getj, post, deviceId } from './ui.js';
import { badge } from './art.js';
import { initTV } from './tvmode.js';
import * as Achv from './achv.js';

const VIEWS = {
  home: () => import('./v-home.js'), guide: () => import('./v-guide.js'), channel: () => import('./v-channel.js'), browse: () => import('./v-browse.js'), t: () => import('./v-title.js'), series: () => import('./v-title.js'),
  eras: () => import('./v-eras.js'), vault: () => import('./v-vault.js'), ranks: () => import('./v-vault.js'), live: () => import('./v-social.js'), parties: () => import('./v-social.js'), party: () => import('./v-social.js'),
  premiere: () => import('./v-social.js'), vote: () => import('./v-social.js'), admin: () => import('./v-admin.js'), worlds: () => import('./v-collect.js'), world: () => import('./v-collect.js'), franchise: () => import('./v-collect.js'), person: () => import('./v-collect.js'), trophies: () => import('./v-collect.js'), legal: () => import('./v-legal.js'), account: () => import('./v-vault.js')
};
const ALIAS = { c: 'channel', guide: 'home', live: 'home', eras: 'browse' };
let cleanup = null, curRoute = 'home', chs = [];
export const ctx = { Player, route: () => curRoute };

boot().catch(e => { console.error(e); document.getElementById('view').innerHTML = `<div class="empty panel"><h2>ManeFrame could not start</h2><p>${esc(e.message)}</p></div>`; });

async function boot() {
  await loadAll(); await Achv.loadWorlds(); Achv.init(); await loadThemes(D.brand.apiOrigin || '');
  document.title = `${D.brand.name}: ${D.brand.tagline}`;
  const th = await resolveInitial(D.brand); startSky($('#sky')); applyTheme(th);
  $$('[data-brand=wordmark]').forEach(e => e.innerHTML = `${esc(D.brand.nameParts[0])}<b>${esc(D.brand.nameParts[1])}</b>`);
  await syncClock(); initAdSense();
  chs = visibleChannels(theme());
  Player.init(); buildHeader(); buildStrip(); buildChat(); initTV(); wire(); initHomeDock(); buildFoot();
  addEventListener('hashchange', route); await route();
  const last = store.get('mf.last', null); const start = chs.find(c => c.id === last) || chs.find(c => c.id === 'classics') || chs[0];
  Player.tune(start.id, { silent: true });
  setInterval(tickClock, 1000); tickClock(); setInterval(refreshStrip, 30000); refreshStrip();
  on('theme', () => { chs = visibleChannels(theme()); buildStrip(); buildHeader(); refreshStrip(); });
  on('vault', paintAcct); paintAcct();
  const beat = () => { if (!document.hidden && Player.P.ch) fetch(api('/api/beat'), { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ch: Player.P.ch.id, dev: deviceId() }), keepalive: true }).catch(() => { }); }; setInterval(beat, 30000); setTimeout(beat, 4000);
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('/sw.js').catch(() => { });
}


/* ---------- keep the picture docked while the TV page is scrolled into the guide ---------- */
let homeDockOn = false;
function undockHome() { const H = document.documentElement; H.classList.remove('dockit'); $('#frspace')?.remove(); homeDockOn = false; }
function initHomeDock() {
  if (!$('#dockbg')) { const d = document.createElement('div'); d.id = 'dockbg'; d.setAttribute('aria-hidden', 'true'); document.body.appendChild(d); }
  const dockLink = $('#screen .dockbar a'); if (dockLink) dockLink.addEventListener('click', (e) => { if (curRoute === 'home') { e.preventDefault(); scrollTo({ top: 0, behavior: 'smooth' }); } });
  let tick = false; const run = () => { tick = false; if (curRoute !== 'home') { if (homeDockOn) undockHome(); return; } const f = $('#tv .frame'); if (!f) return; const hdr = $('#top')?.offsetHeight || 64; const anchor = homeDockOn ? $('#frspace') : f; if (!anchor) return; const r = anchor.getBoundingClientRect();
    if (!homeDockOn && r.bottom < hdr + 8) { const sp = document.createElement('div'); sp.id = 'frspace'; sp.style.height = f.offsetHeight + 'px'; f.before(sp); document.documentElement.classList.add('dockit'); homeDockOn = true; }
    else if (homeDockOn && r.bottom > hdr + 110) undockHome(); };
  const kick = () => { if (!tick) { tick = true; requestAnimationFrame(run); } };
  addEventListener('scroll', kick, { passive: true }); addEventListener('resize', () => { if (homeDockOn) undockHome(); kick(); });
}

/* ---------- router ---------- */
function parse() { const h = location.hash.replace(/^#/, '') || '/'; const [path, qs] = h.split('?'); const seg = path.split('/').filter(Boolean).map(decodeURIComponent); return { name: seg[0] || 'home', args: seg.slice(1), q: Object.fromEntries(new URLSearchParams(qs || '')) }; }
async function route() {
  let { name, args, q } = parse(); if (name === 'eras') { q = { ...q }; if (args[0]) q.era = args[0]; } const view = $('#view'); curRoute = VIEWS[ALIAS[name] || name] ? (ALIAS[name] || name) : 'home';
  if (homeDockOn) undockHome();
  if (cleanup) { try { cleanup(); } catch { } cleanup = null; }
  $('#shell').dataset.route = curRoute === 'home' ? 'home' : curRoute; $$('#nav [data-r]').forEach(a => a.classList.toggle('on', a.dataset.r === curRoute || (['t', 'worlds', 'world', 'franchise', 'person'].includes(curRoute) && a.dataset.r === 'browse') || false)); $('#acct').classList.toggle('on', ['vault', 'ranks', 'parties', 'party', 'vote', 'account', 'trophies'].includes(curRoute));
  document.documentElement.classList.remove('chatopen'); $('#nav').classList.remove('open'); $('#burger').setAttribute('aria-expanded', 'false'); closeDD();
  view.innerHTML = `<div class="vload"><span class="spin"></span></div>`; view.className = 'v-' + curRoute;
  try { const mod = await VIEWS[curRoute](); view.innerHTML = ''; cleanup = (await (mod[curRoute] || mod.render)(view, args, q, ctx)) || null; }
  catch (e) { console.error(e); view.innerHTML = `<div class="empty panel"><h2>That page failed to load</h2><p>${esc(e.message)}</p><a class="btn" href="#/">Back to TV</a></div>`; }
  if (name === 'guide' || name === 'live') { const t = $(name === 'guide' ? '#h-guide' : '#h-live'); if (t) requestAnimationFrame(() => t.scrollIntoView({ behavior: 'auto', block: 'start' })); }
  else if (curRoute !== 'home' || !location.hash.includes('keep')) scrollTo({ top: 0, behavior: 'instant' in window ? 'instant' : 'auto' });
  ensureChat(); dockTitle();
}

/* ---------- header ---------- */
function closeDD() { $$('.ddp').forEach(p => p.hidden = true); $$('.ddb,#acct').forEach(b => b.setAttribute('aria-expanded', 'false')); }
async function nowRows() { const ix = await dayIndex(etDate(now())); const t = now(); return chs.map(c => { const r = ix?.channels?.[c.id]; const b = r?.find(x => t >= x[0] && t < x[1]); return { c, b }; }); }
async function buildHeader() {
  const ab = $('#acct'), ap = $('#acctp');
  ab.onclick = () => { const open = ap.hidden; closeDD(); if (open) { ap.hidden = false; ab.setAttribute('aria-expanded', 'true'); } };
  ap.onclick = (e) => { if (e.target.closest('a')) closeDD(); };
}
export function tuneTo(id, { toHome = true } = {}) { if (toHome && curRoute !== 'home') location.hash = '#/'; Player.tune(id); }
addEventListener('click', (e) => { if (!e.target.closest('.dd')) closeDD(); if (!e.target.closest('.search')) $('#sres').hidden = true; });
addEventListener('keydown', (e) => { if (e.key === 'Escape') { closeDD(); $('#sres').hidden = true; } });
function tickClock() { $('#clock').textContent = fmtT(now()); }
function paintAcct() { const s = vault.vault(); $('#acctL').textContent = 'Lv ' + vault.level(); $('#acctW').textContent = s.handle || 'Anonymous'; }

/* ---------- channel strip ---------- */
function buildStrip() {
  const row = $('#srow'); let html = '';
  for (const [g, label] of GROUPS) { const list = chs.filter(c => c.group === g); if (!list.length) continue; html += `<div class="sg"><span>${esc(label)}</span></div>` + list.map(c => `<button class="sc" data-ch="${c.id}" style="--ch:${c.color}" type="button" aria-label="${esc(c.name)}">${chBadge(c, 52)}<span class="sn">${esc(c.name)}</span><span class="sp"></span><span class="sb"><i style="width:0"></i></span></button>`).join(''); }
  row.innerHTML = html; row.onclick = (e) => { const b = e.target.closest('[data-ch]'); if (b) Player.tune(b.dataset.ch); };
  $('#sl').onclick = () => row.scrollBy({ left: -row.clientWidth * .8, behavior: 'smooth' }); $('#sr').onclick = () => row.scrollBy({ left: row.clientWidth * .8, behavior: 'smooth' });
  markStrip();
}
function markStrip() { const id = Player.P.ch?.id; $$('.sc').forEach(b => { const on = b.dataset.ch === id; b.classList.toggle('on', on); b.setAttribute('aria-current', on ? 'true' : 'false'); if (on) { const r = $('#srow'); const x = b.offsetLeft - r.clientWidth / 2 + b.clientWidth / 2; r.scrollTo({ left: x, behavior: 'smooth' }); } });  }
async function refreshStrip() { const rows = await nowRows(); const t = now(); for (const { c, b } of rows) { const el = $(`.sc[data-ch="${c.id}"]`); if (!el) continue; el.querySelector('.sp').textContent = b ? (b[7] && t >= b[7] ? `Shorts until ${fmtT(b[1])}` : b[2]) : 'Station break'; el.querySelector('.sb i').style.width = b ? Math.min(100, (t - b[0]) / (b[1] - b[0]) * 100) + '%' : '0'; el.querySelector('.ndot')?.remove(); if (b?.[4]) el.insertAdjacentHTML('beforeend', `<span class="ndot">NIGHT</span>`); el.title = b ? `${c.name}: ${b[2]} (until ${fmtT(b[1])})` : c.name; } }

/* ---------- on-now card + player events ---------- */
const FMT = { film: 'Feature', episodes: 'Episodes', shorts: 'Short films', gallery: 'Gallery', music: 'Music', ident: 'Station' };
let nowCtx = null;
on('tuning', () => { markStrip(); });
on('tuned', async ({ ch, block, slot, ad }) => {
  nowCtx = { ch, block, slot, ad }; Room.join(ch.id, ch.name); markStrip(); paintNow(); dockTitle(); pollVote(); document.documentElement.style.setProperty('--ch', ch.color);
  const it = slot && itemOf(slot.id); $('#bsave').textContent = it && vault.isCollected(it.id) ? '★ Collected' : '☆ Collect'; $('#vodctl').hidden = true; $('#vacts').style.display = '';
});
function paintNow() {
  const box = $('#onnow'); if (!nowCtx) return; const { ch, block: b, slot, ad } = nowCtx; const it = slot && slot.id !== '~ident' ? itemOf(slot.id) : null;
  const night = b?.n ? `<span class="chipx night">${esc(b.nn || 'Themed night')}</span>` : ''; const sp = sponsorFor(ch.id, b?.n);
  if (!b) { box.innerHTML = ''; return; }
  const nxt = slot?.next && slot.next[0] !== '~ident' ? itemOf(slot.next[0]) : null;
  const left = ad ? '' : `<span>${slot ? `Ends ${fmtT(Math.min(slot.end, b.e))}` : ''}</span>`;
  box.innerHTML = `<div><div class="om"><span class="lbl">Now on ${esc(ch.name)}</span>${night}${b.prem ? '<span class="chipx live">Live premiere</span>' : ''}${b.prime ? '<span class="chipx">Prime time</span>' : ''}${it ? factChip(it) : ''}${it ? tierChip(it) : ''}</div>
  <div class="ot">${ad ? 'Station break' : esc(it ? it.title : 'Station break')}${slot?.inter ? ' <span class="chipx">Interstitial</span>' : ''}</div>
  <div class="om">${ad ? `Back after the break at ${fmtT(b.e)}` : [it?.creator && it.creator !== 'Unknown' ? esc(it.creator) : '', it?.year || '', it?.dur ? fmtDur(it.dur) : '', FMT[b.f] ? esc(FMT[b.f]) + ' block' : ''].filter(Boolean).join(' · ')} ${left}</div>
  ${it ? `<div class="od"><b class="lbl" style="margin-right:8px">${slot?.inter ? 'Short film' : 'Why this is on'}</b>${esc(slot.why || it.desc || '')}</div>` : ''}
  ${slot?.inter ? `<div class="oh"><b>${esc(ch.host.name)} · AI host</b>A short between features: ${esc(it?.title || '')}. ${esc(ch.name)} continues at ${fmtT(b.e)}.</div>` : b.h ? `<div class="oh"><b>${esc(ch.host.name)} · AI host</b>${esc(b.h)}</div>` : ''}</div>
  <div class="oa">${it ? `<a class="btn" href="${href(it)}">Details &amp; checklist</a><button class="btn ghost" id="owatch" type="button">▶ Watch from the start</button>` : ''}<a class="btn ghost" href="#/c/${ch.id}">${esc(ch.name)} schedule</a></div>
  <div class="ox">${nxt ? `<span><b>Up next:</b> ${esc(nxt.title)} at ${fmtT(slot.next[1])}</span>` : `<span><b>Next block:</b> ${fmtT(b.e)}</span>`}${sp ? `<span class="chipx ok">Presented by ${esc(sp.name)}</span>` : ''}<span>${esc(ch.tagline)}</span></div>`;
  $('#owatch')?.addEventListener('click', () => startVod(it));
}
function startVod(it) { if (!it) return; Player.playVod(it, { pos: 0 }); }
on('vodstart', (it) => { $('#vodctl').hidden = false; $('#vacts').style.display = 'none'; $('#bsave').textContent = vault.isCollected(it.id) ? '★ Collected' : '☆ Collect'; $('#onnow').innerHTML = `<div><div class="om"><span class="lbl">On demand</span>${tierChip(it)}${factChip(it)}</div><div class="ot">${esc(it.title)}</div><div class="om">${[esc(it.creator || ''), it.year || '', fmtDur(it.dur)].filter(Boolean).join(' · ')}</div><div class="od">${esc(it.desc || '')}</div></div><div class="oa"><a class="btn" href="${href(it)}">Details &amp; checklist</a><button class="btn ghost" id="blive" type="button">Back to live ${esc(Player.P.ch?.name || '')}</button></div>`; $('#blive').onclick = () => Player.backToLive(); dockTitle(); });
on('vodtick', ({ t, d }) => { const s = $('#vseek'); if (!s.matches(':active') && d) { s.value = Math.round(t / d * 1000); s.style.setProperty('--p', (t / d * 100) + '%'); } $('#vtime').textContent = `${fmtClock(t)} / ${fmtClock(d || 0)}`; });
$('#vseek').addEventListener('input', (e) => { const d = Player.media().duration || 0; Player.vodSeek(e.target.value / 1000 * d); });
$('#vpp').onclick = () => Player.vodToggle(); $('#vb10').onclick = () => Player.seekBy(-10); $('#vf10').onclick = () => Player.seekBy(10);
$('#vlive').onclick = () => { Player.backToLive(); $('#vodctl').hidden = true; $('#vacts').style.display = ''; };
function dockTitle() { const el = $('#dockT'); if (!el) return; const it = Player.P.mode === 'vod' ? Player.P.vod : (nowCtx?.slot && itemOf(nowCtx.slot.id)); el.textContent = `${Player.P.ch?.name || ''}${it ? ' · ' + it.title : ''}`; }

/* ---------- controls ---------- */
function wire() {
  $('#screen').insertAdjacentHTML('beforeend', `<div class="dockbar"><span class="dt" id="dockT"></span><a href="#/">⤢ TV</a></div>`);
  $('#bsave').onclick = () => { const it = Player.P.mode === 'vod' ? Player.P.vod : (nowCtx?.slot && itemOf(nowCtx.slot.id)); if (!it) return toast('Nothing to collect right now.'); const c = vault.collect(it.id); $('#bsave').textContent = c ? '★ Collected' : '☆ Collect'; };
  $('#bstart').onclick = () => { const it = nowCtx?.slot && itemOf(nowCtx.slot.id); if (!it) return toast('Pick a title from the catalogue to watch on demand.'); startVod(it); };
  $('#bparty').onclick = () => { const it = Player.P.mode === 'vod' ? Player.P.vod : (nowCtx?.slot && itemOf(nowCtx.slot.id)); if (!it) return toast('Watch parties need a title.'); location.hash = `#/parties?new=${encodeURIComponent(it.slug || it.id)}`; };
  $('#bpip').onclick = () => Player.pip(); $('#bcast').onclick = () => Player.cast();
  const sl = [0, 15, 30, 60]; let si = 0; $('#bsleep').onclick = () => { si = (si + 1) % sl.length; Player.sleep(sl[si]); $('#bsleep').textContent = sl[si] ? `☾ ${sl[si]}m` : '☾ Sleep'; };
  $('#bfs').onclick = () => Player.fullscreen();
  const H = document.documentElement; if (store.get('mf.nochat', matchMedia('(max-width:1040px)').matches)) H.classList.add('nochat'); $('#bchat').setAttribute('aria-pressed', String(!H.classList.contains('nochat')));
  const toggleChat = () => { if (curRoute === 'home') { H.classList.toggle('nochat'); store.set('mf.nochat', H.classList.contains('nochat')); $('#bchat').setAttribute('aria-pressed', String(!H.classList.contains('nochat'))); } else H.classList.toggle('chatopen'); ensureChat(); };
  $('#bchat').onclick = toggleChat; $('#cx').onclick = toggleChat;
  $('#btheater').onclick = () => { H.classList.toggle('theater'); $('#btheater').setAttribute('aria-pressed', String(H.classList.contains('theater'))); };
  $('#burger').onclick = () => { const o = $('#nav').classList.toggle('open'); $('#burger').setAttribute('aria-expanded', String(o)); };
  const q = $('#q'), sres = $('#sres'); const doSearch = debounce(() => { const r = search(q.value).slice(0, 8); if (!q.value.trim()) { sres.hidden = true; return; } sres.innerHTML = r.length ? r.map(i => `<a href="${href(i)}"><img src="${esc(i.thumb || '')}" alt="" loading="lazy" onerror="this.style.visibility='hidden'"><span><b>${esc(i.title)}</b><small>${[i.year, channelOf(i.ch)?.name].filter(Boolean).join(' · ')}</small></span></a>`).join('') + `<a href="#/browse?q=${encodeURIComponent(q.value)}"><span><b>See all results for “${esc(q.value)}”</b></span></a>` : `<div style="padding:12px;color:var(--ink3)">No titles match “${esc(q.value)}”.</div>`; sres.hidden = false; }, 120);
  q.addEventListener('input', doSearch); $('#search').addEventListener('submit', (e) => { e.preventDefault(); sres.hidden = true; location.hash = `#/browse?q=${encodeURIComponent(q.value)}`; }); sres.addEventListener('click', () => { sres.hidden = true; });
  addEventListener('keydown', (e) => { if (e.target.closest('input,textarea,select,[contenteditable]') || e.ctrlKey || e.metaKey || e.altKey) return; const k = e.key.toLowerCase();
    if (k === 'm') $('#vmute').click(); else if (k === 'f') Player.fullscreen(); else if (k === 'c') toggleChat(); else if (k === 't') $('#btheater').click(); else if (k === 's') $('#bsave').click(); else if (k === 'p') Player.pip(); else if (k === 'i') $('#lti').click();
    else if (k === ']' || k === '[') { const i = chs.findIndex(c => c.id === Player.P.ch?.id); const n = chs[(i + (k === ']' ? 1 : -1) + chs.length) % chs.length]; Player.tune(n.id); toast(`${n.name}`); }
    else if (e.key === '/') { e.preventDefault(); q.focus(); } });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { tickClock(); refreshStrip(); } });
}

/* ---------- chat + vote ---------- */
let chatSet = false;
import * as Room from './roomchat.js';
function buildChat() { Room.mount($('#rcwrap')); $('#copen').href = D.brand.chat.openUrl; }
function ensureChat() { if (nowCtx?.ch) Room.join(nowCtx.ch.id, nowCtx.ch.name); }
let voteT = null, voteState = null;
async function pollVote() {
  clearTimeout(voteT); const ch = nowCtx?.ch; if (!ch || D.brand.features?.chatVote === false) return; const box = $('#votebox');
  const cur = nowCtx.block; const nb = await nextBlock(ch.id, cur); const target = [nowCtx.block, nb].find(b => b?.alts && b.s - 1800e3 < now() && b.e > now() && b.s > now() - 1);
  if (!target || target.s < now()) { box.hidden = true; return; }
  const opts = [{ t: target.t, f: target.f, th: target.th }, ...target.alts.map(a => ({ t: a.t, f: a.f, th: a.th }))];
  let tally = null; try { tally = await getj(`/api/vote/tally?ch=${ch.id}&s=${target.s}`); } catch { box.hidden = true; return; }
  const mine = store.get('mf.myvote', {})[ch.id + target.s]; const closed = now() >= target.s - 90000; const total = tally.total || 0;
  box.hidden = false; box.innerHTML = `<div class="vt"><span>Chat vote</span><span>${closed ? 'Locked' : 'Closes ' + fmtT(target.s - 90000)}</span></div><div class="vq">What airs on ${esc(ch.name)} at ${fmtT(target.s)}?</div>` + opts.map((o, i) => { const n = tally.counts?.[i] || 0; const pct = total ? Math.round(n / total * 100) : 0; return `<button class="vopt ${mine === i ? 'me' : ''}" data-i="${i}" ${closed ? 'disabled' : ''} type="button"><span class="vb" style="width:${pct}%"></span><b>${esc(o.t)}</b><span>${pct}%</span><small>${i === 0 ? 'Scheduled · ' : ''}${esc(FMT[o.f] || '')}${o.th ? ' · ' + esc(o.th) : ''}</small></button>`; }).join('') + `<div class="gx" style="font-size:11px;color:var(--ink3)">${total} vote${total === 1 ? '' : 's'} · one per device · the scheduled block airs on a tie</div>`;
  box.onclick = async (e) => { const b = e.target.closest('.vopt'); if (!b || closed) return; const i = +b.dataset.i; try { await post('/api/vote', { ch: ch.id, s: target.s, opt: i, dev: deviceId() }); const m = store.get('mf.myvote', {}); m[ch.id + target.s] = i; store.set('mf.myvote', m); vault.noteVote(); toast('Vote counted'); pollVote(); } catch { toast('Voting is offline right now.'); } };
  voteT = setTimeout(pollVote, 20000);
}

/* ---------- footer ---------- */
function buildFoot() { $('#foot').innerHTML = `<div class="fl"><a href="#/">TV</a><a href="#/guide">Guide</a><a href="#/browse">Catalogue</a><a href="#/vote">Request a title</a><a href="#/legal/rights">How we verify public domain</a><a href="#/legal/dmca">Copyright &amp; takedowns</a><a href="#/legal/terms">Terms</a><a href="#/legal/privacy">Privacy &amp; ads</a><a href="#/legal/credits">Credits</a></div><p class="fine">${esc(D.brand.name)} streams public-domain and openly licensed works hosted by the Internet Archive and other public archives. Each title shows the basis for its status and a link to its source. If you believe anything here is not free to show, tell us and it comes down quickly. For adults: there is no kids mode. Channel hosts are AI personas; their notes are written by the daily curator from the metadata and sources shown. Times are Eastern. © ${new Date().getFullYear()} ${esc(D.brand.company)}.</p>`; }

/* ---------- on-demand hand-off from other pages ---------- */
let pendingWatch = null;
export function watch(it, pos = 0) { try { post('/api/play', { id: it.id, dev: deviceId() }).catch(() => { }); } catch { } pendingWatch = { it, pos }; if (curRoute !== 'home') location.hash = '#/'; else flushWatch(); }
function flushWatch() { if (!pendingWatch || curRoute !== 'home') return; const { it, pos } = pendingWatch; pendingWatch = null; Player.P.ch ? null : null; $('#tv').scrollIntoView({ block: 'start', behavior: 'smooth' }); Player.playVod(it, { pos }); }
addEventListener('hashchange', () => setTimeout(flushWatch, 120));
