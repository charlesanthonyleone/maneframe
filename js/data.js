import { jget } from './util.js';
export const D = { brand: null, ads: null, channels: [], byCh: {}, items: [], byId: new Map(), bySlug: new Map(), gallery: [], series: new Map(), official: [], coming: null, premieres: [], ready: null };
export async function loadAll() {
  const [brand, ads, channels, cat, gal, official] = await Promise.all([jget('/brand.json'), jget('/ads.json'), jget('/data/channels.json'), jget('/data/catalog.json'), jget('/data/gallery.json'), jget('/data/official.json').catch(() => [])]);
  Object.assign(D, { brand, ads, channels, official });
  D.items = cat.items.concat(gal.items); D.gallery = gal.items;
  for (const c of channels) D.byCh[c.id] = c;
  for (const i of D.items) { D.byId.set(i.id, i); if (i.slug) D.bySlug.set(i.slug, i); }
  for (const i of cat.items) if (i.series) { const k = i.series; if (!D.series.has(k)) D.series.set(k, []); D.series.get(k).push(i); }
  try { const tm = await jget('/data/thumbs/index.json'); D.thumbs = new Set(tm); for (const i of D.items) if (D.thumbs.has(i.id)) { i.rawThumb = i.thumb; i.thumb = `/data/thumbs/${encodeURIComponent(i.id)}.jpg`; } } catch { D.thumbs = new Set(); }
  try { const dk = await jget('/data/thumbs/dark.json'); for (const id of dk) { const it = D.byId.get(id); if (it) { it.darkThumb = true; it.thumb = ''; } } } catch { }
  try { D.coming = await jget('/data/coming.json'); D.premieres = (await jget('/data/premieres.json')).premieres; } catch { }
  return D;
}
export const channelOf = (id) => D.byCh[id];
export function visibleChannels(theme) {
  const m = new Date(); const md = `${String(m.getMonth() + 1).padStart(2, '0')}-${String(m.getDate()).padStart(2, '0')}`;
  return D.channels.filter(c => { if (c.hidden) return false; if (!c.seasonal) return true; if (theme?.channels?.includes(c.id)) return true; const { from_, until } = c.seasonal; return from_ <= until ? md >= from_ && md <= until : md >= from_ || md <= until; });
}
export const GROUPS = [['core', 'Core'], ['history', 'History & Record'], ['gallery', 'Galleries (stills)'], ['midnight', 'After Dark'], ['seasonal', 'Seasonal']];
export const search = (q, { ch, kind = 'v' } = {}) => { q = q.toLowerCase().trim(); if (!q) return []; const w = q.split(/\s+/); return D.items.filter(i => i.kind !== 'image' && (!ch || i.ch === ch) && w.every(x => (i.title + ' ' + (i.creator || '') + ' ' + (i.series || '') + ' ' + (i.theme || '') + ' ' + (i.year || '')).toLowerCase().includes(x))).slice(0, 200); };
