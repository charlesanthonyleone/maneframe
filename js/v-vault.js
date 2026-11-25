import { trophyPreview } from './v-collect.js';
import { bus } from './util.js';
import { $, $$, esc, fmtD, fmtT, dur as fmtDur, store, toast, etDate, addDays } from './util.js';
import { D, channelOf } from './data.js';
import * as V from './vault.js';
import { now } from './lineup.js';
import { slot, consent, setConsent } from './ads.js';
import { card, rail, head, ring, chBadge, href, empty, post, getj, deviceId } from './ui.js';
import { crest } from './art.js';
export const RANKS = ['Page', 'Squire', 'Herald', 'Knight', 'Banneret', 'Baron', 'Count', 'Duke', 'Regent', 'Lion', 'High Lion'];
const frameOf = (l) => l >= 10 ? 'founder' : l >= 7 ? 'gilded' : l >= 5 ? 'silver' : l >= 2 ? 'bronze' : 'plain';
const hm = (s) => s >= 3600 ? `${Math.floor(s / 3600)}h ${String(Math.floor(s % 3600 / 60)).padStart(2, '0')}m` : `${Math.floor(s / 60)}m`;
let vaultLive = null;
export async function vault(el) {
  await paintVault(el); const sigOf = () => { const S = V.vault(); return [S.xp, Math.floor(S.secs / 30), Object.keys(S.claimed).length, Object.keys(S.watch).length, S.handle, Object.keys(S.trophies || {}).length].join('|'); }; let last = sigOf(); const tick = () => { if (!location.hash.startsWith('#/vault') || !el.isConnected) return; const g = sigOf(); if (g !== last) { last = g; paintVault(el); } };
  vaultLive = tick; const h = () => vaultLive === tick && tick(); const iv = setInterval(tick, 4000); bus.addEventListener('vault', h);
  return () => { clearInterval(iv); bus.removeEventListener('vault', h); vaultLive = null; };
}
async function paintVault(el) {
  const S = V.vault(); const lp = V.levelProgress(); const doneN = Object.values(S.watch).filter(w => w.done).length; const day = etDate(now());
  const cont = V.continueList(12); const colItems = S.collected.map(id => D.byId.get(id)).filter(Boolean);
  const streakDots = Array.from({ length: 14 }, (_, i) => { const d = addDays(day, i - 13); const lit = S.streak.last && S.streak.count > 0 && d <= S.streak.last && d > addDays(S.streak.last, -S.streak.count); return `<i class="${lit ? 'on' : ''}" title="${d}"></i>`; }).join('');
  const bySeries = [...D.series.entries()].filter(([, e]) => e.length >= 3).map(([n, e]) => ({ n, e, c: V.checklist(e) })).filter(x => x.c.done > 0).sort((a, b) => b.c.pct - a.c.pct).slice(0, 8);
  const midnight = ['archives', 'nightmare', 'cult', 'spirituality', 'theology', 'forbidden', 'conspiracy'];
  el.innerHTML = `<div class="vault">${head('Your Vault', 'Watch time, checklists, collections and achievements. It lives on this device; nothing to sign up for. Export it any time.', 'Vault')}
  <section class="vcard panel orn f-${frameOf(lp.level)}"><div class="vcl">${crest(64)}<div><div class="rankl">${esc(RANKS[lp.level - 1] || 'Lion')} <span>· Level ${lp.level}</span></div><h2>${esc(S.handle || 'Anonymous viewer')}</h2><small class="dim">Level ${lp.level} · ${S.xp} XP${lp.level < V.LEVELS.length ? ` · ${lp.need - lp.into} XP to level ${lp.level + 1}` : ' · max level'}</small></div></div><div class="vring">${ring(lp.pct, 92, 'Lv ' + lp.level)}</div>
   <div class="vstats"><div><b>${hm(S.secs)}</b><small>watched</small></div><div><b>${Object.values(S.watch).filter(w => w.sec >= 60).length}</b><small>titles started</small></div><div><b>${doneN}</b><small>finished</small></div><div><b>${S.streak.count}</b><small>day streak (best ${S.streak.best})</small></div></div>
   <div class="vstreak"><span class="lbl">Last 14 days</span><div class="sdots">${streakDots}</div><small class="dim">A day counts after five minutes of watching.</small></div></section>
  ${trophyPreview()}
  ${rail('Continue watching', cont.map(x => card(x.item)))}
  <section class="rail"><div class="rh"><h2>Pride Rewards</h2><span class="rs">Earned by levelling up and by streaks</span></div><div class="rewards">${V.REWARDS.map(r => { const got = !!S.claimed[r.id]; return `<div class="rw ${got ? 'got' : ''}"><span class="rwi">${got ? '✦' : '🔒'}</span><b>${esc(r.name)}</b><small>${esc(r.blurb)}</small><em>${r.kind === 'level' ? 'Level ' + r.at : r.at + '-day streak'}</em></div>`; }).join('')}</div></section>
  <section class="rail"><div class="rh"><h2>Achievements</h2><span class="rs">${Object.keys(S.ach).filter(k => !k.startsWith('__')).length} of ${V.ACHIEVEMENTS.length}</span></div><div class="achs">${V.ACHIEVEMENTS.map(a => { const got = S.ach[a.id]; return `<div class="ach ${got ? 'got' : ''}"><span class="ai">${got ? '★' : '☆'}</span><span><b>${esc(a.name)}</b><small>${esc(a.blurb)}</small>${got ? `<em>${fmtD(got)}</em>` : ''}</span></div>`; }).join('')}</div></section>
  <section class="rail"><div class="rh"><h2>After Dark passport</h2><span class="rs">Visit all seven midnight channels</span></div><div class="passport">${midnight.map(id => { const c = channelOf(id); return c ? `<a class="pp ${S.channels[id] ? 'on' : ''}" href="#/c/${id}" style="--ch:${c.color}">${chBadge(c, 46)}<b>${esc(c.name)}</b><small>${S.channels[id] ? 'Visited' : 'Not yet'}</small></a>` : ''; }).join('')}</div></section>
  ${bySeries.length ? `<section class="rail"><div class="rh"><h2>Series checklists</h2></div><div class="sercards">${bySeries.map(x => `<a class="panel scard" href="#/series/${encodeURIComponent(x.n)}">${ring(x.c.pct, 50, `${x.c.done}/${x.c.total}`)}<b>${esc(x.n)}</b></a>`).join('')}</div></section>` : ''}
  ${rail('Collected', colItems.map(i => card(i)), { sub: `${colItems.length} saved` })}${colItems.length === 0 ? `<section class="rail"><div class="rh"><h2>Collected</h2></div>${empty('Nothing collected yet. Tap ☆ Collect on the player or on any title page.')}</section>` : ''}
  ${Object.entries(S.collections).map(([n, ids]) => rail(n, ids.map(id => D.byId.get(id)).filter(Boolean).map(i => card(i)), { sub: `${ids.length} titles` })).join('')}
  <section class="rail"><div class="rh"><h2>Collections</h2></div><form class="newcol" id="ncf"><input id="ncn" placeholder="New collection name (e.g. Rainy-day silents)" maxlength="40"><button class="btn sm" type="submit">Create</button></form></section>
  <div class="vlinks"><a class="btn ghost" href="#/ranks">Leaderboards</a><a class="btn ghost" href="#/account">Profile, export &amp; privacy</a></div></div>`;
  $('#ncf').onsubmit = (e) => { e.preventDefault(); const n = $('#ncn').value.trim(); if (!n) return; V.newCollection(n); toast(`Collection “${n}” created. Add titles from any title page.`); vault(el); };
}
export async function ranks(el) {
  const S = V.vault(); const opt = store.get('mf.ranks.in', false);
  el.innerHTML = `<div class="ranks">${head('Leaderboards', 'Opt in to appear by your handle. Only your handle and totals are shared; no account, no email. Leave any time.', 'Ranks')}
  <section class="panel orn rinfo"><div><b>Your standing</b><p class="dim">Level ${V.level()} · ${hm(S.secs)} watched · ${S.streak.best}-day best streak · ${Object.values(S.watch).filter(w => w.done).length} finished</p></div><form id="rf" class="rform"><input id="rh" placeholder="Pick a handle" maxlength="24" value="${esc(S.handle || '')}"><label class="chk"><input type="checkbox" id="rin" ${opt ? 'checked' : ''}> Show me on the boards</label><button class="btn sm" type="submit">Save</button></form></section>
  <div class="rtabs" id="rtabs"><button data-b="hours" class="on" type="button">Watch time</button><button data-b="titles" type="button">Titles finished</button><button data-b="streak" type="button">Best streak</button><button data-b="level" type="button">Level</button></div><div id="rboard" class="panel rboard"><span class="spin"></span></div></div>`;
  const load = async (b) => { const box = $('#rboard'); try { const r = await getj(`/api/ranks?board=${b}`); box.innerHTML = r.rows?.length ? `<ol>${r.rows.map((x, i) => `<li class="${i < 3 ? 'top' : ''}"><span class="rk">${i + 1}</span><span class="rn">${esc(x.handle)}<small>${esc(RANKS[(x.level || 1) - 1] || '')}</small></span><span class="rv">${b === 'hours' ? hm(x.secs) : b === 'titles' ? x.finished : b === 'streak' ? x.best + ' days' : 'Lv ' + x.level}</span></li>`).join('')}</ol>` : `<p class="dim" style="padding:24px;text-align:center">No one is on this board yet. Opt in above and be first.</p>`; } catch { box.innerHTML = `<p class="dim" style="padding:24px;text-align:center">Leaderboards need the ${esc(D.brand.name)} server, which is not reachable from here right now.</p>`; } };
  $('#rtabs').onclick = (e) => { const b = e.target.closest('[data-b]'); if (!b) return; $$('#rtabs button').forEach(x => x.classList.toggle('on', x === b)); load(b.dataset.b); };
  $('#rf').onsubmit = async (e) => { e.preventDefault(); V.setHandle($('#rh').value); const on = $('#rin').checked; store.set('mf.ranks.in', on); const s = V.vault(); if (on && !s.handle) return toast('Pick a handle first.'); try { await post('/api/ranks', { dev: deviceId(), handle: s.handle, optIn: on, secs: Math.round(s.secs), finished: Object.values(s.watch).filter(w => w.done).length, best: s.streak.best, level: V.level() }); toast(on ? 'You are on the boards' : 'Removed from the boards'); load($('#rtabs .on').dataset.b); } catch { toast('The server is not reachable; your choice is saved on this device.'); } };
  load('hours');
}
export async function account(el) {
  const S = V.vault(); const c = consent();
  el.innerHTML = `<div class="acct">${head('Profile, data & privacy', 'You are anonymous by default. Everything lives in this browser; export it to move it.', 'Account')}
  <section class="panel orn pset"><h2>Handle</h2><form id="hf" class="rform"><input id="hh" value="${esc(S.handle || '')}" placeholder="Anonymous" maxlength="24"><button class="btn sm" type="submit">Save</button></form></section>
  <section class="panel pset"><h2>Viewing preferences</h2><label class="chk"><input type="checkbox" id="pv" ${S.prefs.hostVoice ? 'checked' : ''}> Read the AI host's intros aloud (uses your browser's voice; off by default)</label><label class="chk"><input type="checkbox" id="plt" ${store.get('mf.lt.off', false) ? '' : 'checked'}> Show the on-screen "Why this is on" cards</label></section>
  <section class="panel pset"><h2>Ads</h2><p class="dim">Ads pay for the free library. Channels carry a short ad break between blocks, never in the middle of a film, and never on the sensitive channels. We do not need an account to show them.</p><label class="chk"><input type="checkbox" id="pad" ${c.personalized ? 'checked' : ''}> Allow personalised ads where an ad network offers them</label><p class="dim">Off by default. See <a href="#/legal/privacy">Privacy &amp; ads</a>.</p></section>
  <section class="panel pset"><h2>Your data</h2><div class="rform"><button class="btn" id="exp" type="button">Export my Vault (.json)</button><label class="btn ghost" for="imp">Import</label><input id="imp" type="file" accept="application/json" hidden><button class="btn ghost" id="rst" type="button">Erase this device's Vault</button></div><p class="dim">Account sync across devices (via Leone ID, encrypted, optional) is planned. The Vault already exports as one portable file for that.</p></section></div>`;
  $('#hf').onsubmit = (e) => { e.preventDefault(); V.setHandle($('#hh').value); toast('Saved'); };
  $('#pv').onchange = (e) => V.setPref('hostVoice', e.target.checked); $('#plt').onchange = (e) => store.set('mf.lt.off', !e.target.checked); $('#pad').onchange = (e) => setConsent({ personalized: e.target.checked });
  $('#exp').onclick = () => { const u = URL.createObjectURL(new Blob([V.exportVault()], { type: 'application/json' })); const a = document.createElement('a'); a.href = u; a.download = `${D.brand.name.toLowerCase()}-vault-${etDate(now())}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(u), 2000); };
  $('#imp').onchange = async (e) => { const f = e.target.files[0]; if (!f) return; try { V.importVault(await f.text()); toast('Vault imported'); account(el); } catch { toast('That file is not a valid Vault export.'); } };
  $('#rst').onclick = () => { if (confirm('Erase your Vault on this device? This cannot be undone.')) { V.resetVault(); toast('Vault erased'); account(el); } };
}
