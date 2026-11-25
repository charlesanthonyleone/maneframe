// Achievements: worlds > franchises/series > seasons > titles, people, and a must-watch canon. All progress is derived from the Vault's watch
// records (a title counts as finished at ~90% watched, or when marked watched), so it works for anonymous viewers and survives export/import.
import { D } from './data.js';
import { jget, emit, toast as _toast, esc } from './util.js';
import * as V from './vault.js';
export const A = { worlds: [], fr: new Map(), people: [], canon: [], locked: [], ready: false, wmap: new Map() };
export const TIERS = {
  movie: { label: 'Feature', icon: '★', c: '#cfd8e6', xp: 100 }, canon: { label: 'Must-watch', icon: '✦', c: '#e9c46a', xp: 75 },
  season: { label: 'Season', icon: '◑', c: '#7bd0ff', xp: 150 }, series: { label: 'Series', icon: '▤', c: '#6ea8ff', xp: 250 },
  franchise: { label: 'Franchise', icon: '♛', c: '#e9c46a', xp: 400 }, world: { label: 'Completionist', icon: '✪', c: '#ffd36b', xp: 1000 },
  person: { label: 'Filmography', icon: '☻', c: '#ff9ec4', xp: 300 }
};
const alive = (slot) => slot.filter(id => D.byId.has(id));
export async function loadWorlds() {
  let w; try { w = await jget('/data/worlds.json'); } catch { w = { worlds: [], franchises: [], people: [], canon: [], locked: [] }; }
  const fix = (o) => { o.slots = o.slots.map(alive).filter(s => s.length); return o; };
  A.fr = new Map(); for (const f of w.franchises) { fix(f); if (f.parts) { f.parts = f.parts.map(fix).filter(p => p.slots.length >= 3 && !(f.parts.length === 1 && p.slots.length === f.slots.length)); } if (f.slots.length >= 3) A.fr.set(f.id, f); }
  A.worlds = w.worlds.map(x => ({ ...x, franchises: x.franchises.filter(id => A.fr.has(id)) })).filter(x => x.franchises.length);
  A.people = w.people.map(fix).filter(p => p.slots.length >= 3);
  A.canon = w.canon.map(c => ({ ...c, ids: alive(c.ids) })).filter(c => c.ids.length);
  A.locked = w.locked; A.ready = true; A.wmap = new Map();
  for (const f of A.fr.values()) for (const s of f.slots) for (const id of s) { if (!A.wmap.has(id)) A.wmap.set(id, []); A.wmap.get(id).push(f.id); }
  buildTrophies(); return A;
}
const W = () => V.vault().watch;
export const slotDone = (s) => s.some(id => W()[id]?.done);
export function slotFrac(s) { let m = 0; for (const id of s) { const w = W()[id]; if (!w) continue; if (w.done) return 1; const d = w.dur || D.byId.get(id)?.dur || 0; if (d) m = Math.max(m, Math.min(.98, Math.max(w.sec || 0, w.pos || 0) / d)); } return m; }
export function prog(slots) { let d = 0, sum = 0; for (const s of slots) { if (slotDone(s)) { d++; sum++; } else sum += slotFrac(s); } return { done: d, total: slots.length, pct: slots.length ? sum / slots.length : 0, complete: slots.length > 0 && d === slots.length }; }
export const frProg = (f) => prog(f.slots);
export const worldSlots = (w) => w.franchises.flatMap(id => A.fr.get(id).slots);
export function worldProg(w) { const fs = w.franchises.map(id => A.fr.get(id)); const ps = fs.map(frProg); const d = ps.filter(p => p.complete).length; const all = prog(worldSlots(w)); return { done: d, total: fs.length, pct: all.pct, titles: all, complete: d === fs.length }; }
export const personProg = (p) => prog(p.slots);
export const canonDone = (c) => c.ids.some(id => W()[id]?.done);
export const canonProg = () => ({ done: A.canon.filter(canonDone).length, total: A.canon.length });
const featuresDone = () => Object.entries(W()).filter(([id, w]) => w.done && (D.byId.get(id)?.dur || 0) >= 2400 && D.byId.get(id)?.kind === 'video').length;
let T = [];
const mk = (id, tier, name, blurb, test, pr, href) => T.push({ id, tier, name, blurb, test, prog: pr, href });
function buildTrophies() {
  T = [];
  for (const [n, nm, b] of [[1, 'First Feature', 'Finish one whole feature film (40 minutes or more).'], [5, 'Movie Night', 'Finish five feature films.'], [10, 'Cinephile', 'Finish ten feature films.'], [25, 'Film Buff', 'Finish twenty-five feature films.']])
    mk(`movie:${n}`, 'movie', nm, b, () => featuresDone() >= n, () => ({ d: Math.min(n, featuresDone()), t: n }), '#/browse');
  for (const c of A.canon) mk(`canon:${c.id}`, 'canon', `Canon: ${c.name}`, `Finish ${c.name}, a must-watch (${c.why}).`, () => canonDone(c), () => ({ d: canonDone(c) ? 1 : 0, t: 1 }), `#/t/${encodeURIComponent(D.byId.get(c.ids[0]).slug || c.ids[0])}`);
  const nC = A.canon.length;
  for (const [k, nm] of [[3, 'Canon Initiate'], [Math.min(8, nC), 'Canon Scholar'], [nC, 'Canon Keeper']]) if (k >= 3) mk(`canonset:${k}`, 'canon', nm, `Finish ${k === nC ? 'every' : k} must-watch title${k === 1 ? '' : 's'} (${nC} on ManeFrame).`, () => canonProg().done >= k, () => ({ d: Math.min(k, canonProg().done), t: k }), '#/worlds');
  for (const f of A.fr.values()) {
    for (const p of f.parts || []) mk(`season:${f.id}:${p.id}`, 'season', `${f.name}: ${p.name}`, `Finish all ${p.slots.length} titles in ${p.name} of ${f.name}.`, () => prog(p.slots).complete, () => { const q = prog(p.slots); return { d: q.done, t: q.total }; }, `#/franchise/${f.id}`);
    const isS = f.kind === 'series'; mk(`${isS ? 'series' : 'franchise'}:${f.id}`, isS ? 'series' : 'franchise', isS ? `Whole Series: ${f.name}` : `Whole Collection: ${f.name}`, `Finish all ${f.slots.length} titles of ${f.name}.`, () => frProg(f).complete, () => { const q = frProg(f); return { d: q.done, t: q.total }; }, `#/franchise/${f.id}`);
  }
  for (const w of A.worlds) mk(`world:${w.id}`, 'world', `Completionist: ${w.name}`, `Complete every collection in ${w.name} (${w.franchises.length}).`, () => worldProg(w).complete, () => { const q = worldProg(w); return { d: q.done, t: q.total }; }, `#/world/${w.id}`);
  for (const p of A.people) mk(`person:${p.id}`, 'person', `Complete ${p.name}`, `Finish all ${p.slots.length} of ${p.name}'s titles on ManeFrame.`, () => personProg(p).complete, () => { const q = personProg(p); return { d: q.done, t: q.total }; }, `#/person/${p.id}`);
}
export const allTrophies = () => T;
export const unlockedAt = (id) => V.trophies()[id] || 0;
export function trophyStats() { const u = T.filter(t => unlockedAt(t.id)).length; return { unlocked: u, total: T.length }; }
const q = []; let showing = false;
function showToast(t) {
  let el = document.getElementById('trophyToast'); if (!el) { el = document.createElement('a'); el.id = 'trophyToast'; el.setAttribute('role', 'status'); el.setAttribute('aria-live', 'polite'); document.body.appendChild(el); }
  const ti = TIERS[t.tier]; el.href = '#/trophies'; el.style.setProperty('--tc', ti.c);
  el.innerHTML = `<span class="tt-ic">${ti.icon}</span><span class="tt-tx"><small>Trophy unlocked · ${esc(ti.label)}</small><b>${esc(t.name)}</b><em>${esc(t.blurb)}</em></span><span class="tt-xp">+${ti.xp} XP</span>`;
  el.classList.add('on'); setTimeout(() => { el.classList.remove('on'); setTimeout(() => { showing = false; next(); }, 400); }, 5200);
}
function next() { if (showing || !q.length) return; showing = true; showToast(q.shift()); }
let busy = false;
export function check() {
  if (!A.ready || busy) return; busy = true;
  try {
    const tr = V.trophies(); let any = false; const fresh = [];
    for (const t of T) if (!tr[t.id] && t.test()) { tr[t.id] = Date.now(); fresh.push(t); any = true; }
    if (any) { for (const t of fresh) { V.grantXP(TIERS[t.tier].xp); } V.vault().trophies = tr; fresh.forEach(t => emit('trophy', t)); q.push(...fresh.slice(0, 6)); if (fresh.length > 6) _toast(`+${fresh.length - 6} more trophies in your trophy case`, 4200); next(); V.persist(); }
  } finally { busy = false; }
}
export function init() { V.onProgress(check); setTimeout(check, 1200); }
// helper: which collections does a title belong to (for the title page)
export function membership(id) {
  const frs = (A.wmap.get(id) || []).map(fid => A.fr.get(fid)); const people = A.people.filter(p => p.slots.some(s => s.includes(id))); const canon = A.canon.find(c => c.ids.includes(id));
  return { frs, people, canon };
}
export const bar = (pct, cls = '') => `<span class="pgb ${cls}" role="progressbar" aria-valuenow="${Math.round(pct * 100)}" aria-valuemin="0" aria-valuemax="100"><i style="width:${Math.round(pct * 100)}%"></i></span>`;
