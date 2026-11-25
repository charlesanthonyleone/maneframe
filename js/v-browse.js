import { $, $$, esc, debounce, store, decade } from './util.js';
import { D, channelOf, visibleChannels } from './data.js';
import * as vault from './vault.js';
import { slot } from './ads.js';
import { card, head, empty } from './ui.js';
import { current as theme } from './theme.js';
const PAGE = 48;
export async function browse(el, args, q0) {
  const chs = visibleChannels(theme()); const f = { q: q0.q || '', ch: q0.ch || '', kind: q0.kind || '', era: q0.era || '', tier: q0.tier || '', theme: q0.theme || '', sort: q0.sort || 'rel', mine: q0.mine || '', party: q0.party || '' };
  const all = D.items.filter(i => i.kind !== 'image'); const eras = [...new Set(all.map(i => i.era).filter(Boolean))].sort();
  el.innerHTML = `<div class="browse">${head('Catalogue', `${all.length.toLocaleString()} titles across ${chs.length} channels. Every title lists why it is free to show and links to its source.`, 'Browse')}
  ${slot('catalogue-top')}<form class="bfilters panel" id="bf" onsubmit="return false"><label class="bq"><span class="sr">Search</span><input id="bq" type="search" placeholder="Search titles, creators, themes" value="${esc(f.q)}"></label>
  <label>Channel<select id="bch"><option value="">All channels</option>${chs.map(c => `<option value="${c.id}">${esc(c.name)}</option>`).join('')}</select></label>
  <label>Type<select id="bkind"><option value="">All</option><option value="film">Features (40m+)</option><option value="episode">Episodes (10-40m)</option><option value="short">Shorts (under 10m)</option><option value="audio">Audio</option><option value="series">Series (3+ episodes)</option></select></label>
  <label>Era<select id="bera"><option value="">Any era</option>${eras.map(e => `<option value="${e}">${e}s</option>`).join('')}</select></label>
  <label>Rights<select id="btier"><option value="">All</option><option value="verified">Verified only</option><option value="declared">Declared</option><option value="attributed">Attributed licence</option></select></label>
  <label>Show<select id="bmine"><option value="">Everything</option><option value="unwatched">Unwatched</option><option value="collected">Collected</option><option value="watched">Watched</option></select></label>
  <label>Sort<select id="bsort"><option value="rel">Relevance</option><option value="title">Title A-Z</option><option value="year">Newest first</option><option value="old">Oldest first</option><option value="long">Longest</option><option value="short">Shortest</option></select></label>
  <button class="btn ghost sm" id="breset" type="button">Reset</button></form>
  <div class="bmeta" id="bmeta"></div><div class="grid" id="bgrid"></div><div class="bmore"><button class="btn ghost" id="bmore" type="button" hidden>Show more</button></div></div>`;
  const sets = { bch: 'ch', bkind: 'kind', bera: 'era', btier: 'tier', bmine: 'mine', bsort: 'sort' }; for (const [id, k] of Object.entries(sets)) $('#' + id).value = f[k];
  let list = [], shown = 0;
  const fmtOf = (i) => i.kind === 'audio' ? 'audio' : i.dur >= 2400 ? 'film' : i.dur >= 600 ? 'episode' : 'short';
  const run = () => {
    const words = f.q.toLowerCase().split(/\s+/).filter(Boolean); const w = vault.vault().watch; const col = new Set(vault.vault().collected);
    list = all.filter(i => (!f.ch || i.ch === f.ch || (i.also || []).includes(f.ch)) && (!f.era || String(i.era) === f.era) && (!f.tier || i.tier === f.tier) && (!f.theme || i.theme === f.theme) && (!f.party || i.party) &&
      (!f.kind || (f.kind === 'series' ? !!i.series && D.series.get(i.series)?.length >= 3 : fmtOf(i) === f.kind)) && (!f.mine || (f.mine === 'unwatched' ? !w[i.id]?.done : f.mine === 'collected' ? col.has(i.id) : !!w[i.id]?.done)) &&
      (!words.length || words.every(x => (i.title + ' ' + (i.creator || '') + ' ' + (i.series || '') + ' ' + (i.theme || '') + ' ' + (i.year || '') + ' ' + (i.desc || '') + ' ' + (i.subjects || []).join(' ')).toLowerCase().includes(x))));
    const sc = { title: (a, b) => a.title.localeCompare(b.title), year: (a, b) => (b.year || 0) - (a.year || 0), old: (a, b) => (a.year || 9999) - (b.year || 9999), long: (a, b) => b.dur - a.dur, short: (a, b) => a.dur - b.dur }[f.sort];
    if (sc) list.sort(sc); else if (words.length) { const t = words.join(' '); list.sort((a, b) => (b.title.toLowerCase().includes(t) - a.title.toLowerCase().includes(t)) || ((b.tier === 'verified') - (a.tier === 'verified'))); } else { const q = (i) => (i.tier === 'verified' ? 2 : 0) + (i.desc ? 1 : 0) + (i.dur >= 2400 ? 2 : i.dur >= 600 ? 1 : 0) + (hash(i.id) % 1000) / 330; list.sort((a, b) => q(b) - q(a)); }
    shown = 0; $('#bgrid').innerHTML = ''; more(); const bits = [f.theme && `theme “${esc(f.theme)}”`, f.ch && esc(channelOf(f.ch)?.name)].filter(Boolean).join(' · ');
    $('#bmeta').innerHTML = `<b>${list.length.toLocaleString()}</b> title${list.length === 1 ? '' : 's'}${bits ? ' · ' + bits : ''}${f.theme ? ` <button class="btn ghost sm" id="cth" type="button">Clear theme</button>` : ''}`; $('#cth')?.addEventListener('click', () => { f.theme = ''; run(); sync(); });
    if (!list.length) $('#bgrid').innerHTML = empty('Nothing matches those filters. <button class="btn sm" id="r2" type="button">Reset filters</button>'), $('#r2')?.addEventListener('click', reset);
  };
  const day = new Date().getDate(); const hash = (s) => { let h = day * 2654435761; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };
  const more = () => { const chunk = list.slice(shown, shown + PAGE); let html = ''; chunk.forEach((i, n) => { html += card(i); if ((shown + n + 1) % 24 === 0) html += `<div class="gridad">${slot('catalogue-inline')}</div>`; }); $('#bgrid').insertAdjacentHTML('beforeend', html); shown += chunk.length; $('#bmore').hidden = shown >= list.length; $('#bmore').textContent = `Show more (${(list.length - shown).toLocaleString()} left)`; };
  const sync = () => { const p = new URLSearchParams(Object.entries(f).filter(([k, v]) => v && !(k === 'sort' && v === 'rel'))); history.replaceState(null, '', '#/browse' + (p.toString() ? '?' + p : '')); };
  const reset = () => { Object.keys(f).forEach(k => f[k] = k === 'sort' ? 'rel' : ''); $('#bq').value = ''; for (const id of Object.keys(sets)) $('#' + id).value = id === 'bsort' ? 'rel' : ''; run(); sync(); };
  $('#bq').addEventListener('input', debounce(() => { f.q = $('#bq').value; run(); sync(); }, 150)); for (const [id, k] of Object.entries(sets)) $('#' + id).addEventListener('change', () => { f[k] = $('#' + id).value; run(); sync(); });
  $('#breset').onclick = reset; $('#bmore').onclick = more; run();
}
