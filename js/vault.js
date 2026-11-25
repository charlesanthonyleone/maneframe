// The Vault: watch time, progress, collections, checklists, achievements, XP and Pride Rewards. Anonymous by default (localStorage).
// Hook for the future optional cross-site encrypted account: exportVault()/importVault() move the whole thing as one JSON blob.
import { store, etDate, addDays, toast as _toast, emit, on } from './util.js';
const toast = (...a) => { if (!location.hash.startsWith('#/admin')) _toast(...a); };
import { D } from './data.js';
import { now } from './lineup.js';
const KEY = 'mf.vault.v1';
const blank = () => ({ v: 1, created: Date.now(), handle: null, xp: 0, secs: 0, watch: {}, collected: [], collections: {}, ach: {}, streak: { last: null, count: 0, best: 0 }, today: { d: null, sec: 0 }, channels: {}, claimed: {}, trophies: {}, voted: 0, parties: 0, prefs: { hostVoice: false, rankOptIn: false } });
let S = Object.assign(blank(), store.get(KEY, {}));
const save = () => { store.set(KEY, S); emit('vault', S); };
export const vault = () => S;
let _hook = null; export const onProgress = (f) => { _hook = f; };
export const grantXP = (n) => { S.xp += n; checkRewards(); };
export const persist = () => save();
export const trophies = () => (S.trophies ||= {});
export const LEVELS = [0, 100, 250, 450, 700, 1000, 1400, 1900, 2500, 3300, 4200];
export const REWARDS = [
  { id: 'lv2', at: 2, kind: 'level', name: 'Bronze Crest frame', blurb: 'A bronze crest frame around your Vault card.' },
  { id: 'lv3', at: 3, kind: 'level', name: 'Planet tint', blurb: 'Pick the colour of your profile planet.' },
  { id: 'lv4', at: 4, kind: 'level', name: 'Premiere reminders', blurb: 'One-tap reminders for every live premiere.' },
  { id: 'lv5', at: 5, kind: 'level', name: 'Silver Crest frame', blurb: 'A silver crest frame, and a second Vault collection shelf.' },
  { id: 'lv7', at: 7, kind: 'level', name: 'Gilded Crest frame', blurb: 'Gold filigree around your card on every leaderboard.' },
  { id: 'lv10', at: 10, kind: 'level', name: 'Founder Crest', blurb: 'The Founder Crest, and double votes on the request board.' },
  { id: 's3', at: 3, kind: 'streak', name: 'Ember badge', blurb: 'Three days in a row at the Court.' },
  { id: 's7', at: 7, kind: 'streak', name: 'Seven-day Crest + 100 XP', blurb: 'A full week of tuning in.', xp: 100 },
  { id: 's14', at: 14, kind: 'streak', name: 'Tide Keeper badge + 250 XP', blurb: 'Fourteen days. The sea knows your name.', xp: 250 },
  { id: 's30', at: 30, kind: 'streak', name: 'Ocean King / Queen crest + 600 XP', blurb: 'Thirty days. Gold on your name everywhere.', xp: 600 },
];
export const level = (xp = S.xp) => { let l = 1; LEVELS.forEach((t, i) => { if (xp >= t) l = i + 1; }); return Math.min(l, LEVELS.length); };
export const levelProgress = (xp = S.xp) => { const l = level(xp); const a = LEVELS[l - 1], b = LEVELS[l] ?? a + 1000; return { level: l, into: xp - a, need: b - a, pct: Math.min(1, (xp - a) / (b - a)) }; };
const started = () => Object.values(S.watch).filter(w => w.sec >= 60 || w.done).length;
const ACH = [
  ['first', 'First Light', 'Watch your first title.', () => started() >= 1],
  ['ten', 'Regular', 'Watch 10 different titles.', () => started() >= 10],
  ['fifty', 'Connoisseur', 'Watch 50 different titles.', () => started() >= 50],
  ['finish5', 'Finisher', 'Finish 5 titles.', () => done().length >= 5],
  ['finish25', 'Binge Finisher', 'Finish 25 titles.', () => done().length >= 25],
  ['hours10', 'Ten Hours', 'Watch for ten hours.', () => S.secs >= 36000],
  ['series', 'Box Set', 'Finish every episode of a series (3+ episodes).', () => seriesDone().length >= 1],
  ['eras', 'Time Traveller', 'Watch titles from 5 different decades.', () => new Set(done(true).map(i => i.era).filter(Boolean)).size >= 5],
  ['silent', 'Silent Era', 'Finish 3 films from before 1930.', () => done(true).filter(i => i.year && i.year < 1930).length >= 3],
  ['owl', 'Night Owl', 'Watch between midnight and 5 AM Eastern.', () => !!S.ach.__owl],
  ['dark', 'After Dark', 'Visit all seven midnight channels.', () => ['archives', 'nightmare', 'cult', 'spirituality', 'theology', 'forbidden', 'conspiracy'].every(c => S.channels[c])],
  ['surf', 'Channel Surfer', 'Tune to 15 different channels.', () => Object.keys(S.channels).length >= 15],
  ['declass', 'Declassified', 'Finish 3 titles marked Declassified.', () => done(true).filter(i => i.fact === 'declassified').length >= 3],
  ['collector', 'Collector', 'Collect 10 titles into your Vault.', () => S.collected.length >= 10],
  ['curator', 'Curator', 'Build a collection of 5 titles.', () => Object.values(S.collections).some(c => c.length >= 5)],
  ['voter', 'Voice of the Room', 'Cast a vote for the next block.', () => S.voted >= 1],
  ['party', 'Host with the Most', 'Start a watch party.', () => S.parties >= 1],
  ['st3', 'Ember', 'Reach a 3-day tune-in streak.', () => S.streak.best >= 3],
  ['st7', 'Seven Seas', 'Reach a 7-day streak.', () => S.streak.best >= 7],
  ['st30', 'Ocean Crown', 'Reach a 30-day streak.', () => S.streak.best >= 30],
];
export const ACHIEVEMENTS = ACH.map(([id, name, blurb]) => ({ id, name, blurb }));
function done(items = false) { const ids = Object.entries(S.watch).filter(([, w]) => w.done).map(([id]) => id); return items ? ids.map(i => D.byId.get(i)).filter(Boolean) : ids; }
export function seriesDone() { const out = []; for (const [name, eps] of D.series) if (eps.length >= 3 && eps.every(e => S.watch[e.id]?.done)) out.push(name); return out; }
const award = (xp, why) => { S.xp += xp; };
function checkAch() { for (const [id, name, , fn] of ACH) { if (!S.ach[id] && fn()) { S.ach[id] = Date.now(); award(100); toast(`Achievement unlocked: ${name}  +100 XP`, 5200); emit('achievement', id); } } }
function checkRewards() { const l = level(); for (const r of REWARDS) { if (S.claimed[r.id]) continue; const ok = r.kind === 'level' ? l >= r.at : S.streak.best >= r.at; if (ok) { S.claimed[r.id] = Date.now(); if (r.xp) S.xp += r.xp; toast(`Pride Reward unlocked: ${r.name}`, 5200); } } }
function bumpStreak(d) { if (S.streak.last === d) return; const y = addDays(d, -1); S.streak.count = S.streak.last === y ? S.streak.count + 1 : 1; S.streak.last = d; S.streak.best = Math.max(S.streak.best, S.streak.count); }
/** Called about once a second by the player while something is actually playing in a visible tab. */
export function track(itemId, sec, { pos, live = false, ch = null } = {}) {
  const it = D.byId.get(itemId); if (!it || it.kind === 'image' || !it.dur) return;
  const w = (S.watch[itemId] ||= { sec: 0, pos: 0, dur: it.dur, done: false, last: 0 });
  w.sec += sec; w.last = Date.now(); if (pos != null) w.pos = pos; S.secs += sec;
  const d = etDate(now()); if (S.today.d !== d) S.today = { d, sec: 0 }; S.today.sec += sec; if (S.today.sec >= 300) bumpStreak(d);
  if (ch) S.channels[ch] = S.channels[ch] || Date.now();
  const hr = new Date(now()).toLocaleString('en-US', { timeZone: 'America/New_York', hour: 'numeric', hour12: false }); if (+hr % 24 < 5 && S.today.sec > 120 && !S.ach.__owl) S.ach.__owl = Date.now();
  if (!w.done && (w.sec >= it.dur * .9 || (pos != null && pos >= it.dur * .9 && w.sec >= it.dur * .4))) { w.done = true; award(50); toast(`Finished “${it.title.slice(0, 40)}”  +50 XP`); emit('finished', it); save(); setTimeout(() => _hook && _hook(), 1500); }
  else if (Math.floor(w.sec / 60) !== Math.floor((w.sec - sec) / 60)) award(2);
  if (Math.floor(S.secs) % 15 === 0) { checkAch(); checkRewards(); }
  if (Math.floor(S.secs) % 5 === 0) save();
}
export const visitChannel = (ch) => { if (!S.channels[ch]) { S.channels[ch] = Date.now(); checkAch(); save(); } };
export const progress = (id) => S.watch[id] || null;
export function continueList(limit = 12) { return Object.entries(S.watch).filter(([, w]) => !w.done && w.pos > 20 && w.sec >= 60 && w.pos < (w.dur || 1e9) * .93).sort((a, b) => b[1].last - a[1].last).slice(0, limit).map(([id, w]) => ({ item: D.byId.get(id), w })).filter(x => x.item); }
export const setPos = (id, pos, dur) => { const w = (S.watch[id] ||= { sec: 0, pos: 0, dur, done: false, last: 0 }); w.pos = pos; w.last = Date.now(); save(); };
export const markWatched = (id, v = true) => { const it = D.byId.get(id); const w = (S.watch[id] ||= { sec: 0, pos: 0, dur: it?.dur || 0, done: false, last: Date.now() }); const was = w.done; w.done = v; if (v && !was) award(50); save(); checkAch(); _hook && _hook(); };
export const isCollected = (id) => S.collected.includes(id);
export function collect(id) { if (isCollected(id)) S.collected = S.collected.filter(x => x !== id); else { S.collected.push(id); award(5); toast('Collected into your Vault'); } checkAch(); save(); return isCollected(id); }
export function addToCollection(name, id) { const c = (S.collections[name] ||= []); if (!c.includes(id)) c.push(id); checkAch(); save(); }
export const newCollection = (name) => { S.collections[name] ||= []; save(); };
export const removeFromCollection = (name, id) => { S.collections[name] = (S.collections[name] || []).filter(x => x !== id); save(); };
export const noteVote = () => { S.voted++; checkAch(); save(); };
export const noteParty = () => { S.parties++; checkAch(); save(); };
export const setHandle = (h) => { S.handle = h.replace(/[^\w\- ]/g, '').slice(0, 24) || null; save(); };
export const setPref = (k, v) => { S.prefs[k] = v; save(); };
export function checklist(items) { const n = items.length; const d = items.filter(i => S.watch[i.id]?.done).length; return { done: d, total: n, pct: n ? d / n : 0 }; }
export const exportVault = () => JSON.stringify(S);
export const importVault = (j) => { S = Object.assign(blank(), JSON.parse(j)); save(); };
export const resetVault = () => { S = blank(); save(); };
export const accountHook = { mode: 'anonymous', provider: null, /* future: Leone ID encrypted sync: push(exportVault()) / pull() */ };
checkAch();
