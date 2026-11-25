// Collections, worlds, people and the trophy case.
import { $, $$, esc, dur as fmtDur, clock } from './util.js';
import { D, channelOf } from './data.js';
import * as V from './vault.js';
import * as A from './achv.js';
import { card, rail, href, head, empty, poster } from './ui.js';
const T = A.TIERS;
const pct = (p) => Math.round(p * 100);
const bestItem = (slot) => { let b = null, bf = -1; for (const id of slot) { const it = D.byId.get(id); if (!it) continue; const f = V.progress(id)?.done ? 2 : (V.progress(id)?.pos || 0) / (it.dur || 1); if (f > bf) { bf = f; b = it; } } return b || D.byId.get(slot[0]); };
const trophyChip = (t) => { const on = A.unlockedAt(t.id); const p = t.prog(); return `<li class="tcase ${on ? 'on' : ''}" style="--tc:${T[t.tier].c}"><span class="tc-ic">${on ? T[t.tier].icon : '🔒'}</span><span class="tc-tx"><b>${esc(t.name)}</b><small>${esc(t.blurb)}</small>${on ? `<em>Unlocked ${new Date(on).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}</em>` : A.bar(p.d / p.t, 'sm') + `<em>${p.d} of ${p.t}</em>`}</span><span class="tc-t">${esc(T[t.tier].label)}</span></li>`; };
const trophiesFor = (pred) => A.allTrophies().filter(pred);
const nextUp = (list) => { const r = list.find(t => !A.unlockedAt(t.id)); return r; };
function worldCard(w) {
  const p = A.worldProg(w); const nT = A.worldSlots(w).length;
  return `<a class="wcard" href="#/world/${w.id}" style="--wc:${w.color}"><span class="wc-ic">${w.icon}</span><span class="wc-b"><b>${esc(w.name)}</b><small>${esc(w.blurb)}</small></span>${A.bar(p.pct)}<span class="wc-m">${p.titles.done} of ${nT} titles · ${p.done}/${p.total} collections${p.complete ? ' · <b class="gold">Completionist</b>' : ''}</span></a>`;
}
export const lockedCard = (l) => `<a class="wcard locked" href="#/world/${l.id}"><span class="wc-ic">🔒</span><span class="wc-b"><b>${esc(l.name)}</b><small>${esc(l.blurb)}</small></span><span class="wc-soon">Coming soon</span></a>`;
function personCard(p) { const q = A.personProg(p); return `<a class="pcard" href="#/person/${p.id}"><span class="pc-av">${esc(p.name.split(/\s+/).map(x => x[0]).slice(0, 2).join(''))}</span><span class="pc-b"><b>${esc(p.name)}</b><small>${esc(p.role)}</small></span>${A.bar(q.pct, 'sm')}<span class="pc-m">${q.done} of ${q.total}${q.complete ? ' ✓' : ''}</span></a>`; }
export const collectionsSection = () => !A.A.ready || !A.A.worlds.length ? '' : `<section class="rail cols"><div class="rh"><h2>Collections &amp; Trophies</h2><span class="rs">Finish things. Earn trophies. Worlds, series and people to complete.</span><a class="rm" href="#/worlds">See all →</a></div>
  <div class="wgrid">${A.A.worlds.map(worldCard).join('')}${A.A.locked.slice(0, 3).map(lockedCard).join('')}</div>
  <div class="prow">${A.A.people.slice(0, 6).map(personCard).join('')}</div></section>`;

const epRow = (slot, n) => { const it = bestItem(slot); if (!it) return ''; const w = V.progress(it.id); const done = A.slotDone(slot); const fr = A.slotFrac(slot);
  return `<li class="ep ${done ? 'done' : ''}"><span class="ep-n">${n}</span><a class="ep-th" href="${href(it)}">${poster(it, 'ep-p')}${fr > 0 && !done ? `<span class="cpr"><i style="width:${pct(fr)}%"></i></span>` : ''}</a><a class="ep-b" href="${href(it)}"><b>${esc(it.title)}</b><small>${[it.year, it.dur ? fmtDur(it.dur) : '', it.creator && it.creator !== 'Unknown' ? it.creator : ''].filter(Boolean).map(esc).join(' · ')}</small></a><span class="ep-s">${done ? '<span class="ep-ok">✓ Finished</span>' : fr > 0 ? `<span class="ep-pg">${pct(fr)}%</span>` : '<span class="ep-no">Not started</span>'}</span></li>`; };
const nextSlot = (slots) => slots.find(s => !A.slotDone(s));
const hero = (kick, title, sub, p, extra = '', cta = '') => `<div class="chero panel orn"><div class="ch-main"><div class="lbl">${esc(kick)}</div><h1>${esc(title)}</h1><p>${sub}</p>${cta}</div><div class="ch-prog"><div class="ch-ring" style="--p:${pct(p.pct)}%">${pct(p.pct)}<small>%</small></div><b>${p.done} of ${p.total}</b><span>${p.complete ? 'Complete' : 'finished'}</span></div>${extra}</div>`;

export async function worlds(el) {
  const st = A.trophyStats(); const cn = A.canonProg();
  el.innerHTML = `<div class="cpage">${head('Collections & Trophies', `Finish whole movies, whole seasons, whole series, whole worlds. ${st.unlocked} of ${st.total} trophies unlocked. <a href="#/trophies">Open your trophy case →</a>`, 'Achievements')}
  <section class="rail"><div class="rh"><h2>Worlds</h2><span class="rs">Complete every collection in a world to become its Completionist.</span></div><div class="wgrid">${A.A.worlds.map(worldCard).join('')}</div></section>
  <section class="rail"><div class="rh"><h2>The Must-Watch Canon</h2><span class="rs">${cn.done} of ${cn.total} finished · a badge for each, and three for the set</span></div><ul class="canon">${A.A.canon.map(c => { const d = A.canonDone(c); const it = D.byId.get(c.ids[0]); return `<li class="${d ? 'done' : ''}"><a href="${href(it)}"><span class="cn-ic">${d ? '✦' : '◇'}</span><span><b>${esc(c.name)}</b><small>${esc(c.why)}</small></span></a></li>`; }).join('')}</ul></section>
  <section class="rail"><div class="rh"><h2>People</h2><span class="rs">Finish everything of theirs on ManeFrame.</span></div><div class="prow big">${A.A.people.map(personCard).join('')}</div></section>
  <section class="rail"><div class="rh"><h2>Coming soon: licensed worlds</h2><span class="rs">Locked until the rights holders say yes. No media here yet.</span></div><div class="wgrid">${A.A.locked.map(lockedCard).join('')}</div></section></div>`;
}
export async function world(el, args) {
  const id = args[0]; const l = A.A.locked.find(x => x.id === id);
  if (l) { el.innerHTML = `<div class="cpage"><div class="chero panel orn locked"><div class="ch-main"><div class="lbl">Coming soon · licensed world</div><h1>${esc(l.name)}</h1><p>${esc(l.blurb)} This world is locked: there is no media here, and nothing from it is streaming on ManeFrame. Its collection and trophies open if and when the rights holders agree.</p><a class="btn ghost" href="#/vote">Vote to bring it here</a></div><div class="ch-prog lockbig">🔒</div></div>
    <section class="rail"><div class="rh"><h2>The trophies waiting inside</h2></div><ol class="ladder">${l.ladder.map((x, i) => `<li><span>${['★', '✦', '▤', '✪'][i] || '★'}</span><b>${esc(x)}</b><em>Locked</em></li>`).join('')}</ol></section>
    <p class="dim">${esc(l.name)} is a trademark of its respective owners. ManeFrame is not affiliated with or endorsed by them; this page is a placeholder.</p></div>`; return; }
  const w = A.A.worlds.find(x => x.id === id); if (!w) { el.innerHTML = empty('That world is not here.', '<a class="btn" href="#/worlds">All collections</a>'); return; }
  const p = A.worldProg(w); const ts = trophiesFor(t => t.id === `world:${w.id}`);
  el.innerHTML = `<div class="cpage" style="--wc:${w.color}">${hero('World', w.name, esc(w.blurb) + ` Finish every collection below to become the <b>${esc(w.name)}</b> Completionist.`, { done: p.done, total: p.total, pct: p.pct, complete: p.complete })}
   <section class="rail"><div class="rh"><h2>Collections in this world</h2><span class="rs">${p.titles.done} of ${p.titles.total} titles finished</span></div><div class="fgrid">${w.franchises.map(fid => { const f = A.A.fr.get(fid); const q = A.frProg(f); return `<a class="fcard" href="#/franchise/${f.id}"><b>${esc(f.name)}</b><small>${esc(f.blurb)}</small>${A.bar(q.pct)}<span>${q.done} of ${q.total}${q.complete ? ' · <b class="gold">Complete</b>' : ''}</span></a>`; }).join('')}</div></section>
   <section class="rail"><div class="rh"><h2>Trophies in this world</h2></div><ul class="tcases">${trophiesFor(t => t.id === `world:${w.id}` || w.franchises.some(fid => t.id.startsWith(`series:${fid}`) || t.id.startsWith(`franchise:${fid}`) || t.id.startsWith(`season:${fid}:`))).map(trophyChip).join('')}</ul></section></div>`;
}
export async function franchise(el, args) {
  const f = A.A.fr.get(args[0]); if (!f) { el.innerHTML = empty('That collection is not here.', '<a class="btn" href="#/worlds">All collections</a>'); return; }
  const p = A.frProg(f); const w = A.A.worlds.find(x => x.franchises.includes(f.id)); const nx = nextSlot(f.slots); const nit = nx && bestItem(nx);
  const cta = nit ? `<a class="btn" href="${href(nit)}">▶ ${A.slotFrac(nx) > 0 ? 'Continue' : p.done ? 'Next up' : 'Start'}: ${esc(nit.title.slice(0, 44))}</a>` : '<span class="chipx ok">Collection complete</span>';
  const inPart = new Set((f.parts || []).flatMap(pp => pp.slots.map(s => s[0])));
  let n = 0; const list = (slots) => `<ol class="eps">${slots.map(s => epRow(s, ++n)).join('')}</ol>`;
  const partsHtml = (f.parts || []).map(pp => { const q = A.prog(pp.slots); return `<section class="rail"><div class="rh"><h2>${esc(pp.name)}</h2><span class="rs">${q.done} of ${q.total} finished${q.complete ? ' · season trophy earned' : ''}</span></div>${A.bar(q.pct)}${list(pp.slots)}</section>`; }).join('');
  const rest = f.slots.filter(s => !inPart.has(s[0]));
  el.innerHTML = `<div class="cpage">${hero(f.kind === 'series' ? 'Series' : 'Collection', f.name, esc(f.blurb) + (w ? ` Part of <a href="#/world/${w.id}">${esc(w.name)}</a>.` : ''), p, '', cta)}
   <section class="rail"><div class="rh"><h2>Trophies</h2></div><ul class="tcases">${trophiesFor(t => t.id.startsWith(`series:${f.id}`) || t.id.startsWith(`franchise:${f.id}`) || t.id.startsWith(`season:${f.id}:`)).map(trophyChip).join('')}</ul></section>
   ${partsHtml}${rest.length ? `<section class="rail"><div class="rh"><h2>${(f.parts || []).length ? 'Other titles' : 'Every title'}</h2><span class="rs">${rest.length} titles, with your progress on each</span></div>${list(rest)}</section>` : ''}</div>`;
}
export async function person(el, args) {
  const pe = A.A.people.find(x => x.id === args[0]); if (!pe) { el.innerHTML = empty('That person is not here.', '<a class="btn" href="#/worlds">All collections</a>'); return; }
  const p = A.personProg(pe); const nx = nextSlot(pe.slots); const nit = nx && bestItem(nx); let n = 0;
  el.innerHTML = `<div class="cpage">${hero(pe.role, pe.name, `Everything of theirs on ManeFrame: ${pe.slots.length} titles. Finish them all for the <b>Complete ${esc(pe.name)}</b> trophy. This counts the titles we hold, not every film they ever made${pe.note ? ` (${esc(pe.note)})` : ''}.`, p, '', nit ? `<a class="btn" href="${href(nit)}">▶ ${p.done ? 'Next up' : 'Start'}: ${esc(nit.title.slice(0, 44))}</a>` : '<span class="chipx ok">Filmography complete</span>')}
   <section class="rail"><div class="rh"><h2>Trophy</h2></div><ul class="tcases">${trophiesFor(t => t.id === `person:${pe.id}`).map(trophyChip).join('')}</ul></section>
   <section class="rail"><div class="rh"><h2>Filmography on ManeFrame</h2></div><ol class="eps">${pe.slots.map(s => epRow(s, ++n)).join('')}</ol></section></div>`;
}
export async function trophies(el) {
  const all = A.allTrophies(); const st = A.trophyStats(); const un = all.filter(t => A.unlockedAt(t.id)).sort((a, b) => A.unlockedAt(b.id) - A.unlockedAt(a.id)); const lk = all.filter(t => !A.unlockedAt(t.id));
  const near = lk.map(t => ({ t, p: t.prog() })).filter(x => x.p.d > 0).sort((a, b) => b.p.d / b.p.t - a.p.d / a.p.t).slice(0, 6).map(x => x.t);
  const byTier = Object.keys(T).map(k => { const l = all.filter(t => t.tier === k); return `<span class="tcount" style="--tc:${T[k].c}"><i>${T[k].icon}</i><b>${l.filter(t => A.unlockedAt(t.id)).length}/${l.length}</b><small>${esc(T[k].label)}</small></span>`; }).join('');
  el.innerHTML = `<div class="cpage">${head('Trophy case', `${st.unlocked} of ${st.total} trophies unlocked. No coins: just things you finished. <a href="#/worlds">Browse collections →</a>`, 'Your profile')}
   <div class="tcounts">${byTier}</div>
   ${near.length ? `<section class="rail"><div class="rh"><h2>Closest to unlocking</h2></div><ul class="tcases">${near.map(trophyChip).join('')}</ul></section>` : ''}
   <section class="rail"><div class="rh"><h2>Unlocked</h2><span class="rs">${un.length}</span></div>${un.length ? `<ul class="tcases">${un.map(trophyChip).join('')}</ul>` : '<div class="empty panel"><p>Nothing yet. Finish a feature film (about 90% watched) to earn your first trophy.</p><a class="btn" href="#/browse">Browse the catalogue</a></div>'}</section>
   <section class="rail"><div class="rh"><h2>Still locked</h2><span class="rs">${lk.length}</span></div><ul class="tcases">${lk.map(trophyChip).join('')}</ul></section></div>`;
  return () => { };
}
export const trophyPreview = () => { const all = A.allTrophies(); const st = A.trophyStats(); const un = all.filter(t => A.unlockedAt(t.id)).sort((a, b) => A.unlockedAt(b.id) - A.unlockedAt(a.id)).slice(0, 6); return `<section class="rail"><div class="rh"><h2>Trophy case</h2><span class="rs">${st.unlocked} of ${st.total} unlocked</span><a class="rm" href="#/trophies">Open →</a></div>${un.length ? `<ul class="tcases">${un.map(trophyChip).join('')}</ul>` : '<p class="dim">Finish a whole feature film (about 90% watched) to earn your first trophy.</p>'}</section>`; };
