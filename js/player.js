// The player. One media element, ever: switching channels, items or ad breaks always stops the previous source first, so audio can never overlap.
import { $, esc, fmtT, dur as fmtDur, clock, store, emit, toast, bus } from './util.js';
import { D, channelOf } from './data.js';
import { now, blockAt, resolveBlock, slotAt, inPod, itemOf } from './lineup.js';
import { runBreak, breaksEnabledFor, sponsorFor } from './ads.js';
import { badge, saturn } from './art.js';
import * as vault from './vault.js';
import { current as theme } from './theme.js';
export const P = { ch: null, block: null, slot: null, mode: 'live', gen: 0, sound: store.get('mf.sound', false), vol: store.get('mf.vol', 0.8), muted: store.get('mf.muted', false), vod: null, stopAd: null };
let el = {}, v, timers = {}, lastTrack = 0, shownCards = new Set(), hostSaid = new Set(), stallN = 0, lastT = -1, lowerOff = store.get('mf.lt.off', false), adHold = null;
const ET = (ms) => fmtT(ms);
export function init() {
  el = { screen: $('#screen'), media: $('#media'), art: $('#art'), ident: $('#ident'), ad: $('#adlayer'), lower: $('#lower'), bug: $('#bug'), prog: $('#prog'), up: $('#upnext'), snd: $('#sndp'), load: $('#loading'), host: $('#hostcard'), vol: $('#vol'), mute: $('#vmute'), fact: $('#factchip') };
  v = $('#mel'); v.volume = P.vol; v.muted = !P.sound || P.muted;
  el.vol.value = Math.round(P.vol * 100); paintVol();
  el.vol.addEventListener('input', () => { P.vol = el.vol.value / 100; store.set('mf.vol', P.vol); if (P.vol > 0 && P.muted) { P.muted = false; store.set('mf.muted', false); } wake(); applyVol(); });
  el.mute.addEventListener('click', () => { if (!P.sound) { wake(); P.muted = false; } else P.muted = !P.muted; store.set('mf.muted', P.muted); applyVol(); });
  $('#tune')?.addEventListener('click', () => { wake(); applyVol(); });
  $('#tunex')?.addEventListener('click', () => { el.snd.hidden = true; store.set('mf.sound.ask', false); });
  addEventListener('pointerdown', () => { if (!P.sound && !store.get('mf.sound.nowake', false)) { /* any gesture permits sound */ P.sound = true; store.set('mf.sound', true); applyVol(); el.snd.hidden = true; } }, { once: true, capture: true });
  v.addEventListener('ended', onEnded); v.addEventListener('error', onError); v.addEventListener('playing', () => { el.load.hidden = true; el.screen.classList.remove('ld'); });
  v.addEventListener('waiting', () => { clearTimeout(timers.wait); timers.wait = setTimeout(() => { if (!v.paused) el.screen.classList.add('ld'); }, 700); });
  setInterval(tick, 250); setInterval(watchdog, 5000);
  $('#lti')?.addEventListener('click', () => { lowerOff = false; store.set('mf.lt.off', false); showLower(14000, true); });
  $('#ltx')?.addEventListener('click', () => { lowerOff = true; store.set('mf.lt.off', true); el.lower.classList.remove('peek'); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden && P.ch && P.mode === 'live' && !P.parked) sync(); });
}
function wake() { if (!P.sound) { P.sound = true; store.set('mf.sound', true); } el.snd.hidden = true; v.muted = P.muted; v.play().catch(() => { }); }
function applyVol() { const q = !P.sound || P.muted; v.volume = P.vol; v.muted = q; paintVol(); document.documentElement.dataset.muted = q ? '1' : '0'; }
function paintVol() { const q = !P.sound || P.muted; el.mute.textContent = q || P.vol === 0 ? '🔇' : P.vol < .5 ? '🔉' : '🔊'; el.mute.setAttribute('aria-label', q ? 'Unmute' : 'Mute'); el.mute.setAttribute('aria-pressed', String(q)); el.vol.style.setProperty('--v', el.vol.value + '%'); }
function stopAll() { P.gen++; clearTimeout(timers.next); clearTimeout(timers.fill); if (P.stopAd) { P.stopAd(); P.stopAd = null; } try { v.pause(); v.removeAttribute('src'); v.load(); } catch { } v.hidden = true; el.art.hidden = true; el.ident.hidden = true; el.ad.hidden = true; el.screen.classList.remove('ld', 'isad'); stallN = 0; lastT = -1; }
export async function tune(chId, { silent = false } = {}) {
  const ch = channelOf(chId); if (!ch) return; P.ch = ch; P.mode = 'live'; P.vod = null; vault.visitChannel(chId); store.set('mf.last', chId);
  document.documentElement.style.setProperty('--ch', ch.color); el.screen.dataset.ch = chId;
  if (!silent) flip(ch);
  el.bug.innerHTML = `${badge(ch.color, 34, theme()?.planetTint)}<span class="bn"><b>${esc(ch.name.toUpperCase())}</b><small>${esc(D.brand.name.toUpperCase())}</small></span><span class="live">● LIVE</span>`;
  shownCards.clear(); hostSaid.clear();
  emit('tuning', ch); await sync();
}
function flip(ch) { el.screen.classList.add('flip'); setTimeout(() => el.screen.classList.remove('flip'), 380); }
export async function sync() {
  if (P.mode !== 'live' || !P.ch || P.parked) return; const ch = P.ch; const my = ++P.gen; clearTimeout(timers.next);
  const t = now(); let b = await blockAt(ch.id, t); if (my !== P.gen) return;
  if (!b) { slate('No lineup published for this time yet. The curator is working on it. Back shortly.'); timers.next = setTimeout(sync, 15000); return; }
  b = await resolveBlock(ch.id, b, t); if (my !== P.gen) return;
  P.block = b; const stillSame = P.slot && P.slot._b === b.s && !inPod(b, t);
  if (inPod(b, t)) { P.slot = null; enterBreak(b, my); emit('tuned', { ch, block: b, slot: null, ad: true }); return; }
  const sl = slotAt(b, t); P.slot = sl && { ...sl, _b: b.s };
  stopAll(); P.gen = my; // stopAll bumps gen; restore so this render is current
  if (!sl) { showIdent(b, null); timers.next = setTimeout(sync, 2000); return; }
  const boundary = (b.pod && t < b.pod ? Math.min(sl.end, b.pod) : sl.end);
  timers.next = setTimeout(sync, Math.max(250, boundary - now() + 60));
  renderSlot(b, sl, my); emit('tuned', { ch, block: b, slot: sl, ad: false });
}
function slate(msg) { stopAll(); el.ident.hidden = false; el.ident.innerHTML = `<div class="idc slateerr"><div class="bars">${['#c0c0c0', '#c0c000', '#00c0c0', '#00c000', '#c000c0', '#c00000', '#0000c0'].map(c => `<i style="background:${c}"></i>`).join('')}</div><p>${esc(msg)}</p></div>`; }
function enterBreak(b, my) {
  stopAll(); P.gen = my; el.screen.classList.add('isad'); const ch = P.ch; el.lower.classList.remove('peek'); el.up.classList.remove('show');
  P.stopAd = runBreak(el.ad, b.e, { channelName: ch.name, channel: ch.id, block: b });
  timers.next = setTimeout(sync, Math.max(250, b.e - now() + 80));
}
function showIdent(b, sl) { el.ident.hidden = false; const ch = P.ch; const nb = b?.e; el.ident.innerHTML = `<div class="idc"><div class="idp">${badge(ch.color, 128, theme()?.planetTint)}</div><div class="idn">${esc(ch.name)}</div><div class="idx">${esc(D.brand.name)} · station break</div><div class="idu">${nb ? 'Up next at ' + ET(nb) : ''}</div></div>`; el.lower.style.display = 'none'; }
function renderSlot(b, sl, my) {
  const ch = P.ch; el.lower.style.display = ''; el.up.classList.remove('show');
  if (sl.id === '~ident') { showIdent(b, sl); setLower(b, sl, null); return; }
  const it = itemOf(sl.id); if (!it) { showIdent(b, sl); return; }
  setLower(b, sl, it);
  if (it.kind === 'image') { el.art.hidden = false; const rem = Math.max(5, (sl.end - now()) / 1000); el.art.innerHTML = `<div class="artbg" style="background-image:url('${esc(it.media)}')"></div><div class="artimg" style="background-image:url('${esc(it.media)}');animation-duration:${rem + 4}s"></div>`; preloadNext(b, sl); return; }
  loadMedia(it, sl, my, (now() - sl.start) / 1000, false);
}
function loadMedia(it, sl, my, offset, isRetry, tries = 0) {
  v.hidden = it.kind === 'audio'; el.screen.classList.toggle('isaudio', it.kind === 'audio'); el.art.hidden = it.kind !== 'audio'; if (it.kind === 'audio') el.art.innerHTML = `<div class="audioviz"><div class="disc" style="--c:${P.ch?.color || '#D9B445'}"></div><div class="bars">${Array.from({ length: 18 }, (_, i) => `<i style="animation-delay:${(i * .11) % 1}s"></i>`).join('')}</div></div>`;
  el.load.hidden = false; el.screen.classList.add('ld'); v.src = it.media; v.preload = 'auto'; v.load();
  const onMeta = () => { if (my !== P.gen && P.mode === 'live') return; const o = P.mode === 'live' ? (now() - sl.start) / 1000 : offset; if (isFinite(v.duration) && o < v.duration - 1) v.currentTime = Math.max(0, o); else if (isFinite(v.duration) && P.mode === 'live') { fillRest(sl, my); return; } applyVol(); v.play().then(() => { if (!P.sound && store.get('mf.sound.ask', true)) el.snd.hidden = false; }).catch(() => { v.muted = true; el.snd.hidden = false; v.play().catch(() => { }); }); };
  v.addEventListener('loadedmetadata', onMeta, { once: true }); v._retry = { it, sl, my, tries };
  preloadNext(P.block, sl);
}
function preloadNext(b, sl) { try { const nx = sl.next; if (!nx) return; const n = itemOf(nx[0]); if (n?.kind === 'image') { const i = new Image(); i.src = n.media; } } catch { } }
function onEnded() { if (P.mode === 'vod') { emit('vodended', P.vod); return; } const sl = P.slot; if (!sl) return; const left = (sl.end - now()) / 1000; if (left > 20) fillRest(sl, P.gen); }
function fillRest(sl, my) { // the file ended early (probe rounding): never dead air. Play a short filler from this channel until the slot ends.
  const ch = P.ch, left = (sl.end - now()) / 1000; const pool = D.items.filter(i => i.ch === ch.id && i.kind === 'video' && i.dur <= left + 5 && i.dur >= 20 && i.id !== sl.id); const f = pool[Math.floor(Math.random() * pool.length)];
  if (!f || my !== P.gen) { showIdent(P.block, sl); return; }
  el.ident.hidden = true; toast(`Filler: “${f.title.slice(0, 44)}” until ${ET(sl.end)}`); loadMedia(f, { ...sl, start: now() }, my, 0, true);
}
function onError() {
  if (P.mode === 'vod') { toast('This title could not be loaded right now.'); emit('voderror', P.vod); return; }
  const r = v._retry; if (!r || r.my !== P.gen) return; const { it, sl, my } = r;
  if (r.tries < 2 && now() < sl.end - 15000) { setTimeout(() => { if (my === P.gen) { loadMedia(it, sl, my, 0, true, r.tries + 1); v._retry.tries = r.tries + 1; } }, 2500 * (r.tries + 1)); return; }
  try { navigator.sendBeacon?.((D.brand.apiOrigin || '') + '/api/mediaerr', new Blob([JSON.stringify({ id: it.id, url: it.media })], { type: 'application/json' })); } catch { }
  fillRest(sl, my);
}
function watchdog() { if (v.hidden || v.paused || v.ended || !v.src || P.mode === 'vod' && false) { stallN = 0; return; } if (v.currentTime === lastT) { if (++stallN >= 4 && P.slot && P.mode === 'live' && now() < P.slot.end - 15000) { const o = Math.max(0, (now() - P.slot.start) / 1000); v.currentTime = o; v.load(); v.addEventListener('loadedmetadata', () => { v.currentTime = o; v.play().catch(() => { }); }, { once: true }); stallN = 0; } } else stallN = 0; lastT = v.currentTime; }
// ---- lower third: kicker, title, meta, rotating "Why this is on" cards, host intro
const FACT = { declassified: ['DECLASSIFIED', 'Primary-source government record'], disputed: ['DISPUTED', 'Documented facts; interpretation contested'], theory: ['THEORY / FOLKLORE', 'Presented as culture, not fact'] };
/** Park the TV (stop all media) while another page needs the speakers, e.g. a watch-party room. unpark() rejoins live. */
export function park() { P.parked = true; if (P.mode === 'vod' && P.vod) vault.setPos(P.vod.id, v.currentTime, P.vod.dur); P.mode = 'live'; P.vod = null; el.screen.classList.remove('vod'); stopAll(); P.gen++; }
export function unpark() { if (!P.parked) return; P.parked = false; sync(); }
export const factInfo = (k) => FACT[k];
function setLower(b, sl, it) {
  const ch = P.ch; const k = $('#ltk'), t = $('#ltt'), m = $('#ltm'), w = $('#ltw'), r = $('#ltr'), n = $('#ltn');
  const kick = sl?.inter ? 'Interstitial · short film' : b.n ? `${b.nn || 'Themed night'}` : ({ film: 'Feature presentation', episodes: 'Episodes', shorts: 'Short films', gallery: 'Gallery', music: 'Music by the hour' }[b.f] || 'On air');
  if (!it) { el.lower.style.display = 'none'; return; }
  k.textContent = `${kick}${b.t && b.f !== 'film' ? ' · ' + b.t.replace(/^[^:]+: /, '') : ''}`.slice(0, 80);
  t.textContent = it.title; m.textContent = [it.creator && it.creator !== 'Unknown' ? it.creator : '', it.year || '', it.dur ? fmtDur(it.dur) : ''].filter(Boolean).join(' · ');
  const sp = sponsorFor(ch.id, b.n); n.textContent = sp ? `Presented by ${sp.name}` : '';
  const f = it.fact ? FACT[it.fact] : null; el.fact.hidden = !f; if (f) { el.fact.textContent = f[0]; el.fact.dataset.f = it.fact; el.fact.title = f[1]; }
  const cards = [];
  cards.push(['Why this is on', sl.why || (it.theme ? `Part of “${it.theme}” on ${ch.name}.` : `Airing on ${ch.name}.`), 'ai']);
  cards.push(['How it\'s public domain', it.basis || it.license || '', '']);
  const nx = sl.next && sl.next[0] !== '~ident' ? itemOf(sl.next[0]) : null; cards.push(['Watch next', nx ? `${nx.title} at ${ET(sl.next[1])}. Or watch “${it.title.slice(0, 40)}” from the start in the catalogue.` : `Next block at ${ET(b.e)}.`, '']);
  el.lower._cards = cards; el.lower._ci = 0; paintCard(); showLower(11000);
  // host intro in the first 25 s of a block
  const bk = ch.id + b.s; if (!hostSaid.has(bk) && now() - b.s < 25000) { hostSaid.add(bk); hostIntro(b); }
}
function paintCard() { const c = el.lower._cards?.[el.lower._ci]; if (!c) return; $('#ltw').innerHTML = `<span class="cl">${esc(c[0])}${c[2] === 'ai' ? '<em title="Written by the daily curator from stored, cited metadata">curated</em>' : ''}</span><span class="cb">${esc(c[1])}</span>`; }
function showLower(ms, force = false) { if (lowerOff && !force) return; el.lower.classList.add('peek'); clearTimeout(timers.lt); timers.lt = setTimeout(() => el.lower.classList.remove('peek'), ms); }
function hostIntro(b) { const ch = P.ch; el.host.innerHTML = `<div class="hc"><span class="hn">${esc(ch.host.name)}<em>AI host</em></span><span class="ht">${esc(b.h)}</span></div>`; el.host.hidden = false; el.host.classList.add('on'); setTimeout(() => { el.host.classList.remove('on'); setTimeout(() => el.host.hidden = true, 600); }, 14000);
  if (vault.vault().prefs.hostVoice && 'speechSynthesis' in window && P.sound && !P.muted) { try { speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(b.h); u.rate = .95; u.volume = Math.min(1, P.vol); speechSynthesis.speak(u); } catch { } } }
// ---- per-250ms tick: progress bar, up-next, card rotation, vault watch-time
function tick() {
  const t = now(); if (P.mode === 'vod') { if (!v.hidden) { const pct = (v.currentTime / (v.duration || 1)) * 100; el.prog.style.width = pct + '%'; emit('vodtick', { t: v.currentTime, d: v.duration }); } trackWatch(); return; }
  const sl = P.slot; if (!sl) return; const p = Math.min(1, Math.max(0, (t - sl.start) / (sl.end - sl.start))); el.prog.style.width = (p * 100) + '%';
  const left = sl.end - t; el.up.classList.toggle('show', !!sl.next && left < 20000 && left > 0 && P.block?.f !== 'gallery' && sl.id !== '~ident');
  if (sl.next && left < 20000) { const nx = sl.next[0] === '~ident' ? null : itemOf(sl.next[0]); $('#unT').textContent = nx ? nx.title : 'Station break'; $('#unTime').textContent = ET(sl.next[1]); } else if (!sl.next && P.block && P.block.pod && left < 20000) { $('#unT').textContent = 'Ad break'; $('#unTime').textContent = ET(P.block.pod); el.up.classList.add('show'); }
  const el_ = t - sl.start; const fr = el_ / (sl.end - sl.start); for (const [k, at] of [['c1', .34], ['c2', .68]]) { const key = sl.id + sl.start + k; if (fr > at && !shownCards.has(key)) { shownCards.add(key); el.lower._ci = (el.lower._ci + 1) % (el.lower._cards?.length || 1); paintCard(); showLower(9000); } }
  if (!shownCards.has(sl.id + sl.start + 'n') && el_ > 5000) { shownCards.add(sl.id + sl.start + 'n'); el.lower._ci = 1; paintCard(); }
  trackWatch();
}
function trackWatch() { const t = performance.now(); if (t - lastTrack < 1000) return; lastTrack = t; if (document.hidden || v.hidden || v.paused || v.ended || !v.src) return; const id = P.mode === 'vod' ? P.vod?.id : P.slot?.id; if (!id || id === '~ident') return; vault.track(id, 1, { pos: P.mode === 'vod' ? v.currentTime : (now() - (P.slot?.start || 0)) / 1000, live: P.mode === 'live', ch: P.ch?.id }); }
// ---- on-demand ("Watch from the start"), with a pre-roll on hosted titles
export async function playVod(item, { pos = 0, preroll = true } = {}) {
  stopAll(); P.mode = 'vod'; P.vod = item; el.screen.classList.add('vod'); el.bug.querySelector('.live') && (el.bug.querySelector('.live').textContent = 'ON DEMAND');
  const start = () => { stopAll(); P.mode = 'vod'; el.screen.classList.add('vod'); v.hidden = item.kind === 'audio'; el.load.hidden = false; el.screen.classList.add('ld'); v.src = item.media; v.addEventListener('loadedmetadata', () => { v.currentTime = Math.min(pos, (v.duration || 1) - 2); applyVol(); v.play().catch(() => { v.muted = true; el.snd.hidden = false; v.play().catch(() => { }); }); }, { once: true }); setLowerVod(item); emit('vodstart', item); };
  if (preroll && item.dur >= 600 && D.ads.enabled && D.ads.break.vodPreroll !== false) { el.ad.hidden = false; el.screen.classList.add('isad'); const end = now() + D.ads.break.spotSeconds * 1000; P.stopAd = runBreak(el.ad, end, { channelName: 'Before your film', channel: item.ch }); timers.fill = setTimeout(() => { if (P.vod === item) { if (P.stopAd) P.stopAd(); P.stopAd = null; el.ad.hidden = true; el.screen.classList.remove('isad'); start(); } }, D.ads.break.spotSeconds * 1000); }
  else start();
}
function setLowerVod(it) { el.lower.style.display = ''; $('#ltk').textContent = 'On demand'; $('#ltt').textContent = it.title; $('#ltm').textContent = [it.creator, it.year, fmtDur(it.dur)].filter(Boolean).join(' · '); el.lower._cards = [['How it\'s public domain', it.basis || '', '']]; el.lower._ci = 0; paintCard(); showLower(8000); $('#ltn').textContent = ''; el.fact.hidden = !it.fact; if (it.fact) { el.fact.textContent = FACT[it.fact][0]; el.fact.dataset.f = it.fact; } }
export function backToLive() { if (P.mode === 'vod' && P.vod) vault.setPos(P.vod.id, v.currentTime, P.vod.dur); P.mode = 'live'; P.vod = null; el.screen.classList.remove('vod'); stopAll(); P.gen++; sync(); }
export const vodSeek = (s) => { if (P.mode === 'vod') v.currentTime = Math.max(0, Math.min((v.duration || 1e9) - 1, s)); };
export const vodToggle = () => (v.paused ? v.play() : v.pause());
export const media = () => v;
export const seekBy = (d) => { if (P.mode === 'vod') vodSeek(v.currentTime + d); };
export async function pip() { if (document.pictureInPictureElement) return document.exitPictureInPicture(); if (v.hidden || !v.src) return toast('Picture-in-picture works while a film or episode is playing.'); try { await v.requestPictureInPicture(); } catch (e) { toast('Picture-in-picture unavailable: ' + (e.message || e)); } }
export function fullscreen() { const s = $('#screen'); if (document.fullscreenElement) return document.exitFullscreen(); (s.requestFullscreen || s.webkitRequestFullscreen)?.call(s); }
let castReady = false, castLoading = null;
export async function cast() {
  const it = P.mode === 'vod' ? P.vod : (P.slot && itemOf(P.slot.id)); if (!it || it.kind === 'image') return toast('Casting works while a film, episode or recording is playing.');
  if (!castLoading) castLoading = new Promise((res) => { window.__onGCastApiAvailable = (ok) => { if (!ok) return res(false); cast.framework.CastContext.getInstance().setOptions({ receiverApplicationId: chrome.cast.media.DEFAULT_MEDIA_RECEIVER_APP_ID, autoJoinPolicy: chrome.cast.AutoJoinPolicy.ORIGIN_SCOPED }); castReady = true; res(true); }; const s = document.createElement('script'); s.src = 'https://www.gstatic.com/cv/js/sender/v1/cast_sender.js?loadCastFramework=1'; s.onerror = () => res(false); document.head.appendChild(s); setTimeout(() => res(false), 6000); });
  const ok = await castLoading; if (!ok) return toast('Chromecast needs Chrome or Edge on the same Wi-Fi as your TV. On iPhone, use AirPlay from full screen.');
  try { const c = cast.framework.CastContext.getInstance(); if (!c.getCurrentSession()) await c.requestSession(); const s = c.getCurrentSession(); const mi = new chrome.cast.media.MediaInfo(it.media, it.kind === 'audio' ? 'audio/mpeg' : 'video/mp4'); mi.metadata = new chrome.cast.media.GenericMediaMetadata(); mi.metadata.title = it.title; const rq = new chrome.cast.media.LoadRequest(mi); rq.currentTime = P.mode === 'vod' ? v.currentTime : Math.max(0, (now() - P.slot.start) / 1000); rq.autoplay = true; await s.loadMedia(rq); toast('Casting ' + it.title); } catch (e) { if (e !== 'cancel') toast('No cast device selected.'); }
}
export function sleep(min) { clearTimeout(timers.sleep); if (!min) { toast('Sleep timer off'); return; } timers.sleep = setTimeout(() => { let k = 1; const f = setInterval(() => { k -= .1; v.volume = Math.max(0, P.vol * k); if (k <= 0) { clearInterval(f); v.pause(); stopAll(); el.ident.hidden = false; el.ident.innerHTML = `<div class="idc"><div class="idn">Sleeping</div><div class="idu"><button class="btn" id="wakebtn">Tap to rejoin live</button></div></div>`; $('#wakebtn').onclick = () => { P.mode = 'live'; sync(); applyVol(); }; } }, 400); }, min * 60000); toast(`Sleep timer: ${min} min`); }
