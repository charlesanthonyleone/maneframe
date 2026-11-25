import { $, $$, esc, fmtT, fmtD, dur as fmtDur, etDate, addDays } from './util.js';
import { D, channelOf, visibleChannels } from './data.js';
import { now, dayBlocks, itemOf } from './lineup.js';
import * as vault from './vault.js';
import { slot } from './ads.js';
import { card, chBadge, href, rail, ring, empty } from './ui.js';
import { tuneTo } from './main.js';
import { current as theme } from './theme.js';
const DOW = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
export async function channel(el, args) {
  const ch = channelOf(args[0]); if (!ch) { el.innerHTML = empty('That channel does not exist.', '<a class="btn" href="#/">Back to TV</a>'); return; }
  const lib = D.items.filter(i => i.ch === ch.id || (i.also || []).includes(ch.id)).filter(i => i.kind !== 'image'); const gal = D.items.filter(i => i.kind === 'image' && i.ch === ch.id);
  const hrs = lib.reduce((a, i) => a + (i.dur || 0), 0) / 3600; const cl = vault.checklist(lib);
  const borrow = (ch.borrow || []).map(channelOf).filter(Boolean);
  el.innerHTML = `<div class="chpage" style="--ch:${ch.color}"><header class="chhero panel orn"><div class="chb">${chBadge(ch, 112, true)}</div><div class="cht"><div class="lbl">${esc(({ core: 'Core channel', history: 'History & Record', midnight: 'After Dark', seasonal: 'Seasonal', gallery: 'Gallery channel (stills)' })[ch.group] || 'Channel')}</div><h1>${esc(ch.name)}</h1><p>${esc(ch.tagline)}</p><div class="chm"><span><b>${lib.length}</b> titles</span><span><b>${Math.round(hrs)}</b> hours${gal.length ? ` + ${gal.length} gallery images` : ''}</span><span>Host: <b>${esc(ch.host.name)}</b> <em>(AI host)</em></span>${ch.limited ? '<span class="limited">Limited library: titles repeat; more join as they clear</span>' : ''}</div><div class="chbtn"><button class="btn" id="ctune" type="button">▶ Tune in</button><a class="btn ghost" href="#/browse?ch=${ch.id}">Browse the library</a></div></div><div class="chr">${ring(cl.pct, 84, `${cl.done}/${cl.total}`)}<small>Your checklist</small></div></header>
  ${ch.nights?.length ? `<section class="rail"><div class="rh"><h2>Themed nights</h2></div><div class="prow">${ch.nights.map(n => `<div class="panel orn nightc"><span class="chipx night">${DOW[n.dow] ? DOW[n.dow] + 's' : 'Weekly'}${n.from_h != null ? ` · ${hh(n.from_h)} to ${hh(n.to_h)}` : ''}</span><b>${esc(n.name)}</b><p>${esc(n.blurb)}</p></div>`).join('')}</div></section>` : ''}
  <section class="rail"><div class="rh"><h2>Today's lineup</h2><span class="rs">Eastern time · ${esc(ch.host.name)} introduces each block</span></div><div id="clineup" class="clu"><span class="spin"></span></div></section>
  ${slot('catalogue-inline')}
  ${rail('From the library', lib.slice().sort((a, b) => (b.dur || 0) - (a.dur || 0)).slice(0, 14).map(i => card(i, { showCh: false })), { more: `#/browse?ch=${ch.id}` })}
  ${borrow.length ? `<section class="rail"><div class="rh"><h2>Also airs from</h2><span class="rs">When ${esc(ch.name)} runs short, it borrows from these</span></div><div class="chips">${borrow.map(b => `<a class="chip" href="#/c/${b.id}">${esc(b.name)}</a>`).join('')}</div></section>` : ''}</div>`;
  $('#ctune').onclick = () => tuneTo(ch.id);
  const today = etDate(now()); const blocks = [...(await dayBlocks(ch.id, today))].filter(b => b.e > now() - 3600e3); const nxt = await dayBlocks(ch.id, addDays(today, 1));
  const all = blocks.concat(nxt.slice(0, 6)).slice(0, 18);
  $('#clineup').innerHTML = all.length ? all.map(b => { const live = now() >= b.s && now() < b.e; const first = itemOf(b.it[0]?.[0]); return `<div class="clr ${live ? 'live' : ''}"><div class="clt"><b>${fmtT(b.s)}</b><small>${fmtD(b.s)}</small>${live ? '<span class="chipx live">On now</span>' : ''}</div><div class="clb"><div class="cln">${esc(b.t)}${b.n ? ` <span class="chipx night">${esc(b.nn)}</span>` : ''}${b.prem ? ' <span class="chipx live">Premiere</span>' : ''}</div><div class="clm">${esc(b.f)} · ${b.it.filter(i => i[0] !== '~ident').length} item${b.it.length > 1 ? 's' : ''}${first ? ' · starts with ' + esc(first.title) : ''}</div></div></div>`; }).join('') : `<p style="color:var(--ink3)">No lineup published for today yet.</p>`;
}
const hh = (h) => h === 0 || h === 24 ? 'midnight' : h === 12 ? 'noon' : h > 12 ? (h - 12) + ' PM' : h + ' AM';
