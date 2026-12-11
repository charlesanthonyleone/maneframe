#!/usr/bin/env node
// usage: node curator/build-lineup.mjs [fromDate] [days]   → writes data/lineup/*.json
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { buildRange, CURATOR_VERSION } from './lineup.mjs';
import { addDays } from './timeutil.mjs';
import { readdirSync } from 'node:fs';
import { enabled as llmOn, polish } from './llm.mjs';
const root = new URL('..', import.meta.url).pathname;
const R = (p) => JSON.parse(readFileSync(root + p, 'utf8'));
const QUAR = new Set((existsSync(root + 'data/quarantine.json') ? R('data/quarantine.json') : []).map(x => x.id)); // rights/brand-safety holds: never schedulable
const cat = R('data/catalog.json').items.concat(R('data/gallery.json').items).filter(i => !QUAR.has(i.id) && i.tier !== 'declared'); const channels = R('data/channels.json'); const ads = R('ads.json');
const premieres = existsSync(root + 'data/premieres.json') ? R('data/premieres.json').premieres : [];
const EXTEND = process.argv[2] === 'extend'; // append-only: never rewrites a published day, so a schedule viewers already saw cannot change
const ymd = (t) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(t);
let from = process.argv[2] || '2026-11-24'; let days = +(process.argv[3] || 10);
if (EXTEND) { const horizon = +(process.argv[3] || 21); const today = ymd(Date.now()); const have = existsSync(root + 'data/lineup') ? readdirSync(root + 'data/lineup').filter(f => /^\d{4}-\d\d-\d\d\.json$/.test(f)).map(f => f.slice(0, 10)).sort() : []; const last = have.length ? have[have.length - 1] : addDays(today, -2); from = addDays(last, 1); days = Math.max(0, Math.round((Date.parse(addDays(today, horizon)) - Date.parse(from)) / 864e5)); if (days === 0) { console.log('lineups already cover the horizon'); process.exit(0); } }
const stFile = root + 'data/lineup/state.json'; mkdirSync(root + 'data/lineup', { recursive: true });
const state = (EXTEND || process.argv[4] === 'continue') && existsSync(stFile) ? JSON.parse(readFileSync(stFile, 'utf8')) : { lastUsed: {}, ends: {} };
const catalog = cat.filter(i => i.kind !== 'image'); const gallery = cat.filter(i => i.kind === 'image');
const res = buildRange({ from, days, catalog, gallery, channels, premieres, state, opts: { adTiers: ads.break.tiers } });
const itemById = new Map(cat.map(i => [i.id, i]));
// BUILD-TIME GUARD: every scheduled id must be a live, non-quarantined, non-declared catalogue or gallery item. Nothing is written if one is not.
{ const bad = new Map(); for (const d of res.days) for (const [id, blocks] of Object.entries(d.full)) for (const b of blocks) for (const x of (b.it || [])) if (!x[0].startsWith('~') && (!itemById.has(x[0]) || QUAR.has(x[0]))) { const k = x[0]; (bad.get(k) || bad.set(k, []).get(k)).push(`${d.ds}/${id}`); }
  if (bad.size) { console.error(`LINEUP GUARD: refusing to publish; ${bad.size} id(s) are quarantined or not in the live catalogue:`); for (const [k, v] of [...bad].slice(0, 20)) console.error(`  ${k}  (${v.length} slots, first ${v[0]})`); process.exit(2); } } const chById = Object.fromEntries(channels.map(c => [c.id, c]));
for (const d of res.days) {
  mkdirSync(`${root}data/lineup/${d.ds}`, { recursive: true });
  for (const [id, blocks] of Object.entries(d.full)) {
    if (llmOn()) for (const b of blocks) { if (!(b.prime || b.n || b.prem)) continue; const it = itemById.get(b.it[0]?.[0]); if (!it) continue; const facts = `${b.t}. ${it.year || ''} ${it.creator || ''}. ${(it.desc || '').slice(0, 280)} ${b.nb || ''}`; b.h = await polish(b.h, facts, chById[id].host); }
    writeFileSync(`${root}data/lineup/${d.ds}/${id}.json`, JSON.stringify({ date: d.ds, ch: id, blocks }));
  }
  writeFileSync(`${root}data/lineup/${d.ds}.json`, JSON.stringify({ date: d.ds, curator: CURATOR_VERSION + (llmOn() ? '+llm' : ''), generated: new Date().toISOString(), channels: d.light })); // light index last: a day appears only when complete
}
writeFileSync(stFile, JSON.stringify(state));
writeFileSync(root + 'data/lineup/index.json', JSON.stringify({ from, to: addDays(from, days - 1), curator: CURATOR_VERSION, generated: new Date().toISOString() }));
console.log(`built ${days} days from ${from}; log lines: ${res.log.length}`); console.log(res.log.slice(0, 25).join('\n'));
