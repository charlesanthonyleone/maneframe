#!/usr/bin/env node
// usage: node curator/build-lineup.mjs [fromDate] [days]   → writes data/lineup/*.json
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { buildRange, CURATOR_VERSION } from './lineup.mjs';
import { addDays } from './timeutil.mjs';
const root = new URL('..', import.meta.url).pathname;
const R = (p) => JSON.parse(readFileSync(root + p, 'utf8'));
const cat = R('data/catalog.json').items.concat(R('data/gallery.json').items); const channels = R('data/channels.json'); const ads = R('ads.json');
const premieres = existsSync(root + 'data/premieres.json') ? R('data/premieres.json').premieres : [];
const from = process.argv[2] || '2026-11-24'; const days = +(process.argv[3] || 10);
const stFile = root + 'data/lineup/state.json'; mkdirSync(root + 'data/lineup', { recursive: true });
const state = process.argv[4] === 'continue' && existsSync(stFile) ? JSON.parse(readFileSync(stFile, 'utf8')) : { lastUsed: {}, ends: {} };
const catalog = cat.filter(i => i.kind !== 'image'); const gallery = cat.filter(i => i.kind === 'image');
const res = buildRange({ from, days, catalog, gallery, channels, premieres, state, opts: { adTiers: ads.break.tiers } });
for (const d of res.days) {
  mkdirSync(`${root}data/lineup/${d.ds}`, { recursive: true });
  writeFileSync(`${root}data/lineup/${d.ds}.json`, JSON.stringify({ date: d.ds, curator: CURATOR_VERSION, generated: new Date().toISOString(), channels: d.light }));
  for (const [id, blocks] of Object.entries(d.full)) writeFileSync(`${root}data/lineup/${d.ds}/${id}.json`, JSON.stringify({ date: d.ds, ch: id, blocks }));
}
writeFileSync(stFile, JSON.stringify(state));
writeFileSync(root + 'data/lineup/index.json', JSON.stringify({ from, to: addDays(from, days - 1), curator: CURATOR_VERSION, generated: new Date().toISOString() }));
console.log(`built ${days} days from ${from}; log lines: ${res.log.length}`); console.log(res.log.slice(0, 25).join('\n'));
