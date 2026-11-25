// Theme packages: palette, backdrop, ornaments, planet tints, effects. Apply with one call, revert instantly.
import { jget, store, emit, $ } from './util.js';
import { setBackdrop } from './sky.js';
let index = null, active = null, cache = {}, apiOrigin = '';
export const current = () => active;
export async function loadThemes(origin = '') { apiOrigin = origin; index = await jget('/themes/index.json'); return index; }
export async function getTheme(id) { if (!cache[id]) cache[id] = await jget(`/themes/${id}.json`); return cache[id]; }
export const list = () => index?.themes || [];
export function applyTheme(t, { persist = null } = {}) {
  const root = document.documentElement; for (const [k, v] of Object.entries(t.vars)) root.style.setProperty(k, v);
  root.dataset.theme = t.id; root.classList.toggle('fx-snow', !!t.effects?.snow); root.classList.toggle('fx-garland', !!t.effects?.garland);
  root.style.setProperty('--glow', t.effects?.glow ?? 1); root.style.setProperty('--vignette', t.effects?.vignette ?? .5);
  setBackdrop(t.backdrop); active = t;
  const bt = $('#themeBanner'); if (bt) { bt.textContent = t.bannerText || ''; bt.hidden = !t.bannerText; }
  const meta = document.querySelector('meta[name=theme-color]'); if (meta) meta.content = t.vars['--bg1'];
  emit('theme', t); if (persist) store.set('mf.theme.preview', persist === 'clear' ? null : t.id);
  return t;
}
/** Which theme should this visitor see? Local preview (admin) beats the published theme, which beats brand.json. */
export async function resolveInitial(brand) {
  const pv = store.get('mf.theme.preview', null); if (pv) { try { return await getTheme(pv); } catch { } }
  let id = brand.activeTheme || 'default';
  try { if (apiOrigin !== null) { const r = await jget((brand.apiOrigin || '') + '/api/theme'); if (r?.active) id = r.active; } } catch { }
  try { return await getTheme(id); } catch { return await getTheme('default'); }
}
