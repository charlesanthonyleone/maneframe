// Lineup access: day files are immutable. The shared clock is simply Date.now() (+ server skew when the API is reachable).
import { jget, etDate, addDays, bus } from './util.js';
import { D } from './data.js';
const light = new Map(), full = new Map(); export let skew = 0;
export const now = () => Date.now() + skew;
export async function syncClock() { try { const t0 = Date.now(); const r = await jget((D.brand.apiOrigin || '') + '/api/time'); skew = r.t - (t0 + Date.now()) / 2; } catch { skew = 0; } }
export async function dayIndex(ds) { if (!light.has(ds)) light.set(ds, jget(`/data/lineup/${ds}.json`).catch(() => null)); return light.get(ds); }
export async function dayFull(ds, ch) { const k = ds + '/' + ch; if (!full.has(k)) full.set(k, jget(`/data/lineup/${ds}/${ch}.json`).catch(() => null)); return full.get(k); }
/** The block on air on `ch` at time t (searches today then yesterday for a block spilling past midnight). */
export async function blockAt(ch, t = now()) {
  const ds = etDate(t);
  for (const d of [ds, addDays(ds, -1), addDays(ds, 1)]) { const f = await dayFull(d, ch); const b = f?.blocks.find(b => t >= b.s && t < b.e); if (b) return b; }
  return null;
}
export async function nextBlock(ch, b) { return blockAt(ch, b.e + 1000); }
const votes = new Map();
/** Chat-voted alternates: the server freezes the winner 90 s before the block starts. Without the API, everyone gets the default (index 0 = scheduled block). */
export async function resolveBlock(ch, b, t = now()) {
  if (!b.alts) return { ...b, choice: -1 };
  let choice = -1; const key = ch + b.s;
  if (t >= b.s - 90000) { if (!votes.has(key)) votes.set(key, jget(`${D.brand.apiOrigin || ''}/api/vote/result?ch=${ch}&s=${b.s}`).then(r => r.choice).catch(() => -1)); choice = await votes.get(key); }
  if (choice >= 0 && b.alts[choice]) { const a = b.alts[choice]; return { ...b, t: a.t, f: a.f, th: a.th, h: a.h, it: a.it, choice }; }
  return { ...b, choice: -1 };
}
export function slotAt(b, t = now()) { const i = b.it.findIndex(x => t >= x[1] && t < x[2]); const s = b.it[i]; return s ? { i, s, id: s[0], start: s[1], end: s[2], why: s[3], inter: s[4] ? 1 : 0, offset: (t - s[1]) / 1000, next: b.it[i + 1] } : null; }
export const inPod = (b, t = now()) => !!b.pod && t >= b.pod && t < b.e;
export const itemOf = (id) => D.byId.get(id);
export async function dayBlocks(ch, ds) { return (await dayFull(ds, ch))?.blocks || []; }
