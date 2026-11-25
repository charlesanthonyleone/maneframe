// Built-in room chat: one room per channel, live over Server-Sent Events. No third-party iframe, no sign-up, works anywhere ManeFrame loads.
import { $, esc, store } from './util.js';
import { api, post, deviceId } from './ui.js';
import * as V from './vault.js';
let es = null, cur = null, box = null, pollT = null, fb = null, gotInit = false;
function startPoll(chId) { clearInterval(pollT); let last = 0, first = true; const tick = async () => { if (cur !== chId) { clearInterval(pollT); return; } try { const d = await (await fetch(api(`/api/chat/${chId}?since=${last}`), { cache: 'no-store' })).json(); if (first) { paintAll(d.msgs || []); first = false; } else (d.msgs || []).forEach(addMsg); last = d.last || last; const n = $('#rcn'); if (n) n.textContent = `${d.n || 1} here`; } catch { } }; tick(); pollT = setInterval(tick, 4000); }
const hhmm = (t) => new Date(t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', timeZone: 'America/New_York' });
const row = (m) => `<li class="rcm" data-id="${m.id}"><b class="rcn lv${Math.min(11, m.lv || 1)}">${esc(m.n)}</b><span class="rct">${esc(m.t)}</span><time>${hhmm(m.at)}</time></li>`;
const paintAll = (msgs) => { const l = $('#rclist'); if (!l) return; l.innerHTML = msgs.length ? msgs.map(row).join('') : '<li class="rcempty">Nobody has spoken yet. Say hello.</li>'; l.scrollTop = l.scrollHeight; };
const addMsg = (m) => { const l = $('#rclist'); if (!l) return; l.querySelector('.rcempty')?.remove(); const stick = l.scrollHeight - l.scrollTop - l.clientHeight < 80; l.insertAdjacentHTML('beforeend', row(m)); while (l.children.length > 120) l.firstChild.remove(); if (stick) l.scrollTop = l.scrollHeight; };
export function mount(el) {
  box = el; const name = () => V.vault().handle || store.get('mf.chatname', '') || '';
  el.innerHTML = `<div class="rc"><div class="rchead"><span id="rcroom">Room</span><span id="rcn" class="dim"></span></div><ul class="rclist" id="rclist" aria-live="polite"></ul><form class="rcform" id="rcform" autocomplete="off"><input id="rcname" maxlength="20" placeholder="Name" aria-label="Your chat name" value="${esc(name())}"><input id="rctext" maxlength="200" placeholder="Say something nice…" aria-label="Message"><button class="btn" type="submit">Send</button></form><div class="rcnote" id="rcnote">Be kind. No links. One message every few seconds.</div></div>`;
  $('#rcform').onsubmit = async (e) => { e.preventDefault(); const t = $('#rctext').value.trim(), n = $('#rcname').value.trim(); if (!t || !cur) return; store.set('mf.chatname', n); const note = $('#rcnote'); try { await post(`/api/chat/${cur}`, { dev: deviceId(), name: n || 'Viewer', text: t, lv: V.level() }); $('#rctext').value = ''; note.textContent = 'Be kind. No links. One message every few seconds.'; } catch (er) { note.textContent = er?.message?.replace(/^.*?:/, '') || 'Could not send. Try again.'; } };
}
export function join(chId, chName) {
  if (!box || !chId || chId === cur) return; cur = chId; gotInit = false; clearInterval(pollT); if (es) es.close(); const r = $('#rcroom'); if (r) r.textContent = `${chName} room`;
  paintAll([]); const open = () => { es = new EventSource(api(`/api/chat/${chId}/events`)); es.onmessage = (e) => { let d; try { d = JSON.parse(e.data); } catch { return; } if (d.type === 'init') { gotInit = true; paintAll(d.msgs); const n = $('#rcn'); if (n) n.textContent = `${d.n} here`; } else if (d.type === 'msg') addMsg(d.msg); else if (d.type === 'n') { const n = $('#rcn'); if (n) n.textContent = `${d.n} here`; } }; es.onerror = () => { const n = $('#rcn'); if (n) n.textContent = 'reconnecting…'; }; clearTimeout(fb); fb = setTimeout(() => { if (!gotInit && cur === chId) { if (es) es.close(); es = null; startPoll(chId); } }, 6000); }; open();
}
export function leave() { clearInterval(pollT); clearTimeout(fb); if (es) es.close(); es = null; cur = null; }
