import { $, $$, esc, fmtT, fmtD, dur as fmtDur, etDate, addDays, store, on } from './util.js';
import { D, visibleChannels, channelOf } from './data.js';
import { now, dayIndex, dayFull, itemOf } from './lineup.js';
import * as vault from './vault.js';
import { slot } from './ads.js';
import { card, rail, chBadge, href, factChip } from './ui.js';
import { current as theme } from './theme.js';
import { tuneTo } from './main.js';

const cd = (ms) => { const s = Math.max(0, Math.round((ms - now()) / 1000)); const d = Math.floor(s / 86400), h = Math.floor(s % 86400 / 3600), m = Math.floor(s % 3600 / 60); return d ? `${d}d ${h}h` : h ? `${h}h ${m}m` : `${m}m`; };
export async function home(el, args, q = {}) {
  const stops = [];
  const chs = visibleChannels(theme()); const today = etDate(now());
  el.innerHTML = `<div class="home">
  <div id="h-prime"></div><div id="h-cont"></div><section id="h-guide" class="embedsec"></section><section id="h-live" class="embedsec"></section><div id="h-nights"></div><div id="h-prem"></div>
  ${slot('home-shelf')}
  <div id="h-coming"></div><div id="h-more"></div></div>`;
  // the program guide and Live & Sports live on the TV page (two-page site)
  import('./v-guide.js').then(async (m) => { const st = await m.guide($('#h-guide'), [], q); if (st) stops.push(st); $$('#h-guide h1, #h-guide .vh h1').forEach(h => { const h2 = document.createElement('h2'); h2.innerHTML = h.innerHTML; h2.className = 'embh'; h.replaceWith(h2); }); }).catch(console.error);
  import('./v-social.js').then(async (m) => { const st = await m.live($('#h-live'), [], q); if (st) stops.push(st); $$('#h-live h1').forEach(h => { const h2 = document.createElement('h2'); h2.innerHTML = h.innerHTML; h2.className = 'embh'; h.replaceWith(h2); }); }).catch(console.error);
  // continue watching
  const cont = vault.continueList(12); $('#h-cont').innerHTML = rail('Continue watching', cont.map(x => card(x.item)), { sub: 'Pick up where you left off' });
  // themed nights this week (light index)
  (async () => {
    const days = [0, 1, 2, 3, 4, 5, 6].map(i => addDays(today, i)); const ixs = await Promise.all(days.map(d => dayIndex(d))); const out = [];
    days.forEach((d, i) => { const ix = ixs[i]; if (!ix) return; for (const [cid, blocks] of Object.entries(ix.channels)) { const ch = channelOf(cid); if (!ch || !chs.includes(ch)) continue; const nb = blocks.filter(b => b[4] && b[1] > now()); if (!nb.length) continue; out.push({ d, ch, name: nb[0][6] || 'Themed night', s: nb[0][0], e: nb[nb.length - 1][1], first: nb[0][2] }); } });
    out.sort((a, b) => a.s - b.s);
    const blurbOf = (o) => (o.ch.nights || []).find(n => n.name === o.name)?.blurb || '';
    $('#h-nights').innerHTML = out.length ? `<section class="rail"><div class="rh"><h2>Themed nights this week</h2><span class="rs">Curated blocks with a point of view</span></div><div class="rr nights">${out.slice(0, 10).map(o => `<button class="ncard" data-ch="${o.ch.id}" style="--ch:${o.ch.color}" type="button">${chBadge(o.ch, 44)}<span class="nt"><span class="lbl">${o.d === today ? 'Tonight' : fmtD(o.s)} · ${fmtT(o.s)}${o.e - o.s > 1 ? ' to ' + fmtT(o.e) : ''}</span><b>${esc(o.name)}</b><small>${esc(o.ch.name)}${blurbOf(o) ? ' · ' + esc(blurbOf(o)) : ''}</small></span></button>`).join('')}</div></section>` : '';
    $$('.ncard', el).forEach(b => b.onclick = () => tuneTo(b.dataset.ch));
  })();
  // prime time picks (8 PM ET marquee)
  (async () => {
    const t20 = new Date(); const [Y, M, Dd] = today.split('-').map(Number); const picks = ['classics', 'nightmare', 'scifi', 'comedy', 'cult', 'war', 'space', 'art'].filter(id => chs.some(c => c.id === id));
    const rows = await Promise.all(picks.map(async id => { const f = await dayFull(today, id); const b = f?.blocks?.find(b => b.prime) || f?.blocks?.find(b => b.f === 'film'); const it = b && itemOf(b.it[0][0]); return it && { ch: channelOf(id), b, it }; }));
    const ok = rows.filter(Boolean); if (!ok.length) return;
    $('#h-prime').innerHTML = `<section class="rail"><div class="rh"><h2>Tonight's marquee</h2><span class="rs">Today's feature presentations</span></div><div class="rr">${ok.map(({ ch, b, it }) => `<a class="card mq" href="${href(it)}" style="--ch:${ch.color}"><span class="cth"><img loading="lazy" src="${esc(it.thumb)}" alt="" onerror="this.remove()"><span class="cph">${esc(it.title[0])}</span><span class="cdur">${fmtT(b.s)}</span></span><span class="cti">${esc(it.title)}</span><span class="cme">${[it.year, fmtDur(it.dur)].filter(Boolean).join(' · ')}</span><span class="cch"><i></i>${esc(ch.name)} · ${fmtT(b.s)}</span></a>`).join('')}</div></section>`;
  })();
  // premieres
  const pr = (D.premieres || []).filter(p => { const [y, m, d] = p.date.split('-').map(Number); return new Date(`${p.date}T${p.time}:00-05:00`).getTime() > now() - 3 * 3600e3; }).slice(0, 4);
  if (pr.length) { $('#h-prem').innerHTML = `<section class="rail"><div class="rh"><h2>Live premieres</h2><span class="rs">One showing, the whole room in chat</span></div><div class="prow">${pr.map(p => { const ch = channelOf(p.channel); const at = new Date(`${p.date}T${p.time}:00-05:00`).getTime(); const it = D.byId.get(p.item); return `<a class="prem panel orn" href="#/premiere/${p.id}" style="--ch:${ch.color}"><span class="pth">${it?.thumb ? `<img loading="lazy" src="${esc(it.thumb)}" alt="" onerror="this.remove()">` : ''}</span><span class="pb"><span class="chipx live">${at <= now() ? 'On now' : 'In ' + cd(at)}</span><b>${esc(p.title)}</b><small>${fmtD(at)} · ${fmtT(at)} ET · ${esc(ch.name)}</small></span></a>`; }).join('')}</div></section>`; }
  // coming
  const C = D.coming; if (C) { const at = new Date(C.at).getTime(); $('#h-coming').innerHTML = `<section class="coming panel orn"><div class="cl"><div class="lbl">Coming to ${esc(D.brand.name)}</div><h2>${esc(C.headline)}</h2><p>${esc(C.blurb)}</p><div class="cdn"><b>${cd(at)}</b><span>until midnight</span></div></div><ul class="cmgl">${C.titles.map(t => `<li><b>${esc(t.t)}</b> <i>${t.y}</i><small>${esc(t.n)}</small></li>`).join('')}</ul><p class="fineprint">${esc(C.caveat)} <a href="${esc(C.source.url)}" target="_blank" rel="noopener">${esc(C.source.name)}</a></p></section>`; }
  // eras
  // rabbit holes + CTA
  const themes = [...new Set(D.items.filter(i => i.kind !== 'image' && i.theme).map(i => i.theme))]; const rnd = themes.sort((a, b) => ((etDate(now()) + a).length * 7919 + a.charCodeAt(0)) % 97 - ((etDate(now()) + b).length * 7919 + b.charCodeAt(0)) % 97).slice(0, 14);
  $('#h-more').innerHTML = `<section class="rail"><div class="rh"><h2>Rabbit holes</h2><span class="rs">Today's picks</span></div><div class="chips">${rnd.map(t => `<a class="chip" href="#/browse?theme=${encodeURIComponent(t)}">${esc(t)}</a>`).join('')}</div></section>
  <section class="cta3"><a class="panel orn" href="#/vault"><span class="lbl">Your Vault</span><b>Watch time, checklists, achievements</b><small>Level ${vault.level()} · ${Math.round(vault.vault().secs / 3600 * 10) / 10} hours watched. Stored on this device; nothing to sign up for.</small></a><a class="panel orn" href="#/vote"><span class="lbl">Request a title</span><b>Tell us what to license next</b><small>Vote on titles and channels; the most-wanted get a licensing push.</small></a><a class="panel orn" href="#/parties"><span class="lbl">Watch parties</span><b>Press play together</b><small>Share a room link; everyone stays in sync.</small></a></section>`;
  return () => stops.forEach(f => { try { f(); } catch { } });
}
