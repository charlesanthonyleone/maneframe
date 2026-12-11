#!/usr/bin/env node
// Validates the lineups ON DISK: no quarantined, declared or unknown id may be scheduled. Exit 1 on any violation.
// Run after every curator build (the pipeline and the Dockerfile do), and by hand:  node scripts/lineup_guard.mjs
import { readFileSync, readdirSync, existsSync } from 'node:fs';
const root = new URL('..', import.meta.url).pathname; const R = (p) => JSON.parse(readFileSync(root + p, 'utf8'));
const QUAR = new Set(R('data/quarantine.json').map(x => x.id));
const live = new Map(R('data/catalog.json').items.concat(R('data/gallery.json').items).map(i => [i.id, i]));
let bad = 0, slots = 0; const seen = new Map();
for (const f of readdirSync(root + 'data/lineup')) { if (!/^\d{4}-\d\d-\d\d$/.test(f)) continue;
  for (const g of readdirSync(`${root}data/lineup/${f}`)) { const d = R(`data/lineup/${f}/${g}`);
    for (const b of d.blocks || []) for (const x of b.it || []) { slots++; const id = x[0]; const it = live.get(id);
      if (id.startsWith('~')) continue; if (QUAR.has(id) || !it || it.tier === 'declared') { bad++; if (!seen.has(id)) seen.set(id, `${f}/${g}`); } } } }
if (bad) { console.error(`lineup guard: ${bad} bad slot(s), ${seen.size} id(s):`); for (const [k, v] of seen) console.error(`  ${k}  first at ${v}`); process.exit(1); }
console.log(`lineup guard: ${slots} scheduled slots, all live and verified-or-attributed. OK`);
