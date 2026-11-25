// ManeFrame 10-foot mode: spatial D-pad navigation + remote keys. Active only when <html class="tv"> (Fire TV app, TV user agents, or ?tv=1).
import { $, $$, store, toast } from './util.js';
import * as Player from './player.js';
export const isTV = () => document.documentElement.classList.contains('tv');
const SEL = 'a[href],button:not([disabled]),input:not([type=hidden]):not([disabled]),select,textarea,[tabindex]:not([tabindex="-1"])';
function vis(e) { if (e.closest('[hidden],[inert]')) return false; const r = e.getBoundingClientRect(); if (r.width < 4 || r.height < 4) return false; const s = getComputedStyle(e); if (s.visibility === 'hidden' || s.display === 'none' || s.pointerEvents === 'none' && e.tagName !== 'INPUT') return false; return r.bottom > -2000 && r.top < innerHeight + 3000; }
function cands() { return $$(SEL).filter(vis); }
function center(r) { return [r.left + r.width / 2, r.top + r.height / 2]; }
function move(dir) {
  const cur = document.activeElement && document.activeElement !== document.body && vis(document.activeElement) ? document.activeElement : null;
  const list = cands(); if (!list.length) return false;
  if (!cur) { const first = list.find(e => { const r = e.getBoundingClientRect(); return r.top >= 0 && r.top < innerHeight * .8; }) || list[0]; first.focus({ preventScroll: true }); reveal(first); return true; }
  const a = cur.getBoundingClientRect(), [ax, ay] = center(a); let best = null, bs = Infinity;
  for (const e of list) {
    if (e === cur || cur.contains(e) && e.tagName !== 'A' && e.tagName !== 'BUTTON') continue;
    const r = e.getBoundingClientRect(), [bx, by] = center(r); let dx = bx - ax, dy = by - ay, main, cross, ov;
    if (dir === 'ArrowRight') { if (r.left < a.right - a.width * .35 && dx <= 0) continue; if (dx <= 2) continue; main = Math.max(0, r.left - a.right); cross = Math.abs(dy); ov = Math.min(a.bottom, r.bottom) - Math.max(a.top, r.top); }
    else if (dir === 'ArrowLeft') { if (dx >= -2) continue; main = Math.max(0, a.left - r.right); cross = Math.abs(dy); ov = Math.min(a.bottom, r.bottom) - Math.max(a.top, r.top); }
    else if (dir === 'ArrowDown') { if (dy <= 2) continue; main = Math.max(0, r.top - a.bottom); cross = Math.abs(dx); ov = Math.min(a.right, r.right) - Math.max(a.left, r.left); }
    else { if (dy >= -2) continue; main = Math.max(0, a.top - r.bottom); cross = Math.abs(dx); ov = Math.min(a.right, r.right) - Math.max(a.left, r.left); }
    const score = main * 2 + cross * (ov > 0 ? .6 : 2.2) + (ov > 0 ? 0 : 200);
    if (score < bs) { bs = score; best = e; }
  }
  if (best) { best.focus({ preventScroll: true }); reveal(best); return true; }
  if (dir === 'ArrowDown' || dir === 'ArrowUp') { scrollBy({ top: dir === 'ArrowDown' ? innerHeight * .6 : -innerHeight * .6, behavior: 'smooth' }); return true; }
  return false;
}
let skipReveal = false;
function reveal(e) {
  if (skipReveal) return;
  const r = e.getBoundingClientRect(); const pad = 140;
  if (r.top < 90 + 20 || r.bottom > innerHeight - pad) e.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'smooth' });
  const sc = e.closest('.rail,.hrow,#srow,[data-scroll],.row'); if (sc && sc.scrollWidth > sc.clientWidth) { const x = e.offsetLeft - sc.clientWidth / 2 + e.clientWidth / 2; sc.scrollTo({ left: Math.max(0, x), behavior: 'smooth' }); }
}
function toggleChatBtn() { const b = $('#bchat'); if (b) b.click(); }
export function backNav() {
  const dd = $('.dd.open,.dd [aria-expanded=true]'); if (dd) { document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })); const a = $('#acct'); a && a.focus(); return true; }
  if (!$('#sres')?.hidden) { $('#sres').hidden = true; return true; }
  if (document.fullscreenElement) { document.exitFullscreen(); return true; }
  const h = location.hash || '#/';
  if (h !== '#/' && h !== '#') { history.length > 1 ? history.back() : (location.hash = '#/'); return true; }
  return false; // let the app exit
}
window.mfBack = () => backNav();
export function initTV() {
  if (!isTV()) return;
  if (!store.get('mf.tvinit', false)) { store.set('mf.tvinit', true); store.set('mf.nochat', true); }
  document.documentElement.classList.add('nochat');
  const hint = document.createElement('div'); hint.id = 'tvhint';
  hint.innerHTML = '<span><kbd>▲▼◀▶</kbd>Move</span><span><kbd>OK</kbd>Select</span><span><kbd>⏯</kbd>Mute / pause</span><span><kbd>≡</kbd>Chat</span><span><kbd>⟲</kbd>Back</span>';
  ($('#strip') || document.body).after(hint); setTimeout(() => hint.classList.add('hide'), 20000);
  addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return; const k = e.key; const inField = e.target.closest?.('input,textarea,select');
    if (k.startsWith('Arrow')) {
      if (inField && (k === 'ArrowLeft' || k === 'ArrowRight') && e.target.tagName !== 'SELECT') return;
      if (e.target.matches?.('input[type=range]') && (k === 'ArrowLeft' || k === 'ArrowRight')) return;
      e.preventDefault(); move(k); hint.classList.add('hide'); return;
    }
    if (inField) return;
    if (k === 'MediaPlayPause' || k === 'MediaPlay' || k === 'MediaPause') { e.preventDefault(); const vod = !$('#vodctl')?.hidden; (vod ? $('#vpp') : $('#vmute'))?.click(); }
    else if (k === 'MediaTrackNext' || k === 'ChannelUp' || k === 'PageUp') { e.preventDefault(); chan(1); }
    else if (k === 'MediaTrackPrevious' || k === 'ChannelDown' || k === 'PageDown') { e.preventDefault(); chan(-1); }
    else if (k === 'MediaFastForward') { e.preventDefault(); $('#vf10')?.click(); }
    else if (k === 'MediaRewind') { e.preventDefault(); $('#vb10')?.click(); }
    else if (k === 'ContextMenu' || k === 'F1' || k === 'Menu') { e.preventDefault(); toggleChatBtn(); }
    else if (k === 'Escape' || k === 'GoBack' || k === 'BrowserBack' || k === 'Backspace') { if (backNav()) e.preventDefault(); }
  }, true);
  const pick = () => { const home = (location.hash || '#/') === '#/' || location.hash === ''; const order = home ? ['#tune', '.sc.on', '#main .btn'] : ['#main .mh-slide.on .btn[data-w]', '#main .tmain .btn', '#main .btn:not(.ghost)', '#main a.card', '#main button']; for (const q of order) { const e = $(q); if (e && vis(e)) return e; } return null; };
  const settle = () => { let n = 0; const t = setInterval(() => { n++; const ae = document.activeElement; if (ae && ae !== document.body && vis(ae) && !ae.closest('#top')) { clearInterval(t); return; } const p = pick(); if (p) { skipReveal = true; p.focus({ preventScroll: true }); skipReveal = false; clearInterval(t); } else if (n > 14) clearInterval(t); }, 450); };
  addEventListener('hashchange', settle); settle();
  addEventListener('focusin', (e) => { if (e.target && e.target !== document.body) reveal(e.target); });
}
function chan(d) { const chs = $$('.sc[data-ch]'); if (!chs.length) return; const i = chs.findIndex(c => c.classList.contains('on')); const n = chs[(i + d + chs.length) % chs.length]; Player.tune(n.dataset.ch); toast(n.getAttribute('aria-label') || ''); }
