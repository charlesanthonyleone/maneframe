import { $, $$, esc, fmtT, fmtD, dur as fmtDur, clock, etDate, addDays, toast } from './util.js';
import { D, channelOf } from './data.js';
import { now, dayBlocks } from './lineup.js';
import * as vault from './vault.js';
import { slot } from './ads.js';
import { card, rail, chBadge, href, tierChip, factChip, TIER, ring, itemByRef, empty, head, poster, synopsis } from './ui.js';
import { watch } from './main.js';
import * as Achv from './achv.js';
const natural = (a, b) => a.title.localeCompare(b.title, undefined, { numeric: true });
export async function t(el, args) {
  const it = itemByRef(args[0]); if (!it) { el.innerHTML = empty('We could not find that title. It may have been removed from the catalogue.', '<a class="btn" href="#/browse">Browse the catalogue</a>'); return; }
  const ch = channelOf(it.ch); const w = vault.progress(it.id); const col = vault.isCollected(it.id); const tier = TIER[it.tier] || TIER.declared;
  const eps = it.series ? (D.series.get(it.series) || []).slice().sort(natural) : []; const epi = eps.findIndex(e => e.id === it.id); const nextEp = epi >= 0 ? eps[epi + 1] : null;
  const rel = D.items.filter(i => i.id !== it.id && i.kind !== 'image' && !(it.series && i.series === it.series) && (i.theme === it.theme || i.ch === it.ch)).sort((a, b) => ((b.theme === it.theme) - (a.theme === it.theme)) || Math.abs((a.year || 0) - (it.year || 0)) - Math.abs((b.year || 0) - (it.year || 0))).slice(0, 14);
  const cols = Object.keys(vault.vault().collections);
  const mem = Achv.A.ready ? Achv.membership(it.id) : { frs: [], people: [], canon: null };
  const fr0 = Achv.slotFrac([it.id]); const own = w?.done ? 'Finished ✓' : fr0 > 0 ? `${Math.round(fr0 * 100)}% watched` : 'Not started';
  const memHtml = (mem.frs.length || mem.people.length || mem.canon) ? `<section class="panel tmem"><div class="lbl">Collections &amp; trophies</div><div class="tmo"><span>This title</span>${Achv.bar(w?.done ? 1 : fr0)}<em>${own}</em></div>
   ${mem.canon ? `<a class="tmc ${Achv.canonDone(mem.canon) ? 'done' : ''}" href="#/worlds"><span>✦</span><b>Must-watch canon</b><small>${esc(mem.canon.why)} · ${Achv.canonDone(mem.canon) ? 'badge earned' : 'finish it (about 90%) for the badge'}</small></a>` : ''}
   ${mem.frs.map(f => { const q = Achv.frProg(f); return `<a class="tmo" href="#/franchise/${f.id}"><span>${esc(f.name)}</span>${Achv.bar(q.pct)}<em>${q.done} of ${q.total}</em></a>`; }).join('')}
   ${mem.people.map(pp => { const q = Achv.personProg(pp); return `<a class="tmo" href="#/person/${pp.id}"><span>${esc(pp.name)}</span>${Achv.bar(q.pct)}<em>${q.done} of ${q.total}</em></a>`; }).join('')}</section>` : '';
  document.title = `${it.title}: ${D.brand.name}`;
  el.innerHTML = `<article class="tpage" style="--ch:${ch?.color || '#D9B445'}"><div class="thero"><div class="tbg" style="background-image:url('${esc(it.thumb || '')}')"></div><div class="tmain panel orn">${poster(it)}
  <div class="tinfo"><div class="tchips">${tierChip(it)}${factChip(it)}${ch ? `<a class="chipx" href="#/c/${ch.id}">${esc(ch.name)}</a>` : ''}${it.theme ? `<a class="chipx" href="#/browse?theme=${encodeURIComponent(it.theme)}">${esc(it.theme)}</a>` : ''}</div>
  <h1>${esc(it.title)}</h1><div class="tmeta">${[it.year, it.creator && it.creator !== 'Unknown' ? esc(it.creator) : '', it.dur ? fmtDur(it.dur) : '', it.era ? it.era + 's' : ''].filter(Boolean).join(' · ')}</div>
  <p class="tdesc">${esc(synopsis(it))}</p>
  ${it.subjects?.length ? `<div class="chips tsub">${it.subjects.map(s => `<a class="chip" href="#/browse?q=${encodeURIComponent(s)}">${esc(s)}</a>`).join('')}</div>` : ''}
  <div class="tbtns"><button class="btn" id="tplay" type="button">▶ ${w && w.pos > 20 && !w.done ? 'Continue from ' + clock(w.pos) : 'Watch now'}</button>${w && w.pos > 20 ? '<button class="btn ghost" id="tstart" type="button">From the start</button>' : ''}<button class="btn ghost" id="tcol" type="button">${col ? '★ In your Vault' : '☆ Collect'}</button><button class="btn ghost" id="twd" type="button">${w?.done ? '✓ Watched' : 'Mark watched'}</button>${it.party !== false && D.brand.features.watchParties ? '<button class="btn ghost" id="tpar" type="button">⌘ Start a watch party</button>' : ''}<button class="btn ghost" id="tshare" type="button">Copy link</button></div>
  ${nextEp ? `<p class="tnext">Next episode: <a href="${href(nextEp)}">${esc(nextEp.title)}</a></p>` : ''}</div></div></div>
  <div class="tcols"><div class="tleft">
   <section class="panel tpd"><div class="lbl">Why this is free to show</div><h2>${esc(tier[0])}: public domain basis</h2><p>${esc(it.basis || tier[2])}</p>${it.tier === 'declared' ? '<p class="declnote"><b>Uploader-declared.</b> This basis comes from the archive uploader and has not been independently verified by us. Report a problem if you know otherwise.</p>' : ''}<p class="dim">${esc(tier[2])}</p>
   <dl class="tdl"><div><dt>Licence</dt><dd>${it.licenseUrl ? `<a href="${esc(it.licenseUrl)}" target="_blank" rel="noopener">${esc(it.license || 'Public Domain')}</a>` : esc(it.license || 'Public Domain')}</dd></div><div><dt>Source</dt><dd><a href="${esc(it.sourceUrl)}" target="_blank" rel="noopener">${esc(it.sourceName || 'Source')}</a></dd></div>${it.attribution ? `<div><dt>Credit</dt><dd>${esc(it.attribution)}</dd></div>` : ''}<div><dt>Item ID</dt><dd><code>${esc(it.id)}</code></dd></div></dl>
   <p class="dim">Think this title shouldn't be here? <a href="mailto:${esc(D.brand.legal.dmcaAgent)}?subject=${encodeURIComponent('Rights question: ' + it.title + ' (' + it.id + ')')}">Tell us</a> and it is pulled for review the same day. <a href="#/legal/rights">How we verify.</a></p></section>
   ${memHtml}
   <section class="panel tair" id="tair"><div class="lbl">Where it airs next</div><div id="tairl"><span class="spin"></span></div></section>
   ${eps.length > 1 ? `<section class="panel tser"><div class="lbl">Series</div><h2>${esc(it.series)}</h2><div class="tserh">${(() => { const c = vault.checklist(eps); return ring(c.pct, 56, `${c.done}/${c.total}`) + `<span>${c.done} of ${c.total} watched · <a href="#/series/${encodeURIComponent(it.series)}">Open the series checklist</a></span>`; })()}</div></section>` : ''}
  </div><aside class="tside">${slot('title-side')}${cols.length ? `<section class="panel tcoll"><div class="lbl">Add to a collection</div><div class="chips">${cols.map(c => `<button class="chip" data-col="${esc(c)}" type="button">${esc(c)}</button>`).join('')}</div></section>` : ''}</aside></div>
  ${rail('More like this', rel.map(i => card(i)))}</article>`;
  $('#tplay').onclick = () => watch(it, w && !w.done && w.pos > 20 ? w.pos : 0); $('#tstart')?.addEventListener('click', () => watch(it, 0));
  $('#tcol').onclick = () => { const c = vault.collect(it.id); $('#tcol').textContent = c ? '★ In your Vault' : '☆ Collect'; };
  $('#twd').onclick = () => { const d = !vault.progress(it.id)?.done; vault.markWatched(it.id, d); $('#twd').textContent = d ? '✓ Watched' : 'Mark watched'; };
  $('#tpar')?.addEventListener('click', () => { location.hash = `#/parties?new=${encodeURIComponent(it.slug || it.id)}`; });
  $('#tshare').onclick = async () => { try { await navigator.clipboard.writeText(location.href); toast('Link copied'); } catch { toast(location.href); } };
  $$('[data-col]', el).forEach(b => b.onclick = () => { vault.addToCollection(b.dataset.col, it.id); toast(`Added to “${b.dataset.col}”`); });
  // upcoming airings
  const today = etDate(now()); const chans = [it.ch, ...(it.also || [])]; const hits = [];
  for (let d = 0; d < 4; d++) for (const cid of chans) { const bl = await dayBlocks(cid, addDays(today, d)); for (const b of bl) for (const s of b.it) if (s[0] === it.id && s[2] > now()) hits.push({ ch: channelOf(cid), s: s[1], e: s[2], b }); }
  hits.sort((a, b) => a.s - b.s); $('#tairl').innerHTML = hits.length ? `<ul class="tairl">${hits.slice(0, 5).map(h => `<li><a href="#/c/${h.ch.id}">${chBadge(h.ch, 28)}</a><span><b>${fmtD(h.s)} · ${fmtT(h.s)}</b><small>${esc(h.ch.name)}${h.b.n ? ' · ' + esc(h.b.nn) : ''}</small></span>${now() >= h.s ? '<span class="chipx live">On now</span>' : ''}</li>`).join('')}</ul>` : `<p class="dim">Not on the next four days of lineups. Watch it on demand any time.</p>`;
}
export async function series(el, args) {
  const name = args[0]; const eps = (D.series.get(name) || []).slice().sort(natural); if (!eps.length) { el.innerHTML = empty('Series not found.', '<a class="btn" href="#/browse">Browse</a>'); return; }
  const ch = channelOf(eps[0].ch); const cl = vault.checklist(eps); const hrs = eps.reduce((a, e) => a + e.dur, 0) / 3600;
  const row = (e, i) => { const w = vault.progress(e.id); return `<li class="ser ${w?.done ? 'done' : ''}"><button class="sck" data-ck="${esc(e.id)}" type="button" aria-pressed="${!!w?.done}" aria-label="Mark ${esc(e.title)} watched">${w?.done ? '✓' : ''}</button><a class="sth" href="${href(e)}"><img loading="lazy" src="${esc(e.thumb)}" alt="" onerror="this.remove()"></a><a class="sti" href="${href(e)}"><b>${esc(e.title)}</b><small>${[e.year, fmtDur(e.dur), w?.pos > 20 && !w.done ? 'resume at ' + clock(w.pos) : ''].filter(Boolean).join(' · ')}</small></a><button class="btn ghost sm" data-pl="${esc(e.id)}" type="button">▶ Play</button></li>`; };
  el.innerHTML = `<div class="spage" style="--ch:${ch?.color}">${head(name, `${eps.length} episodes · ${hrs.toFixed(1)} hours${ch ? ` · <a href="#/c/${ch.id}">${esc(ch.name)}</a>` : ''}`, 'Series checklist')}<div class="panel orn serh">${ring(cl.pct, 84, `${cl.done}/${cl.total}`)}<div><b>${cl.done} of ${cl.total} watched</b><p class="dim">Finish every episode (3+) to earn the Box Set achievement. Tick episodes you saw elsewhere.</p></div></div><ol class="serl panel">${eps.map(row).join('')}</ol></div>`;
  el.onclick = (e) => { const c = e.target.closest('[data-ck]'); if (c) { const id = c.dataset.ck; const d = !vault.progress(id)?.done; vault.markWatched(id, d); c.setAttribute('aria-pressed', String(d)); c.textContent = d ? '✓' : ''; c.closest('.ser').classList.toggle('done', d); const k = vault.checklist(eps); $('.serh b').textContent = `${k.done} of ${k.total} watched`; return; } const p = e.target.closest('[data-pl]'); if (p) watch(D.byId.get(p.dataset.pl), 0); };
}
