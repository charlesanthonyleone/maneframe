import { $, $$, esc, fmtT, fmtD, dur as fmtDur, etDate, addDays, etParts } from './util.js';
import { D, visibleChannels, GROUPS, channelOf } from './data.js';
import { now, dayIndex, dayFull, itemOf } from './lineup.js';
import { slot } from './ads.js';
import { chBadge, href, factChip } from './ui.js';
import { current as theme } from './theme.js';
import { tuneTo } from './main.js';
import { saturn } from './art.js';

const PPM = 5.2, HRS = 6; // pixels per minute, hours shown
const midnightFast = (ds) => { const [y, m, d] = ds.split('-').map(Number); for (const h of [4, 5]) { const t = Date.UTC(y, m - 1, d, h); const p = etParts(t); if (p.hour === 0 && p.minute === 0) return t; } return Date.UTC(y, m - 1, d, 5); };
const ics = (title, s, e, desc) => { const f = (t) => new Date(t).toISOString().replace(/[-:]|\.\d{3}/g, ''); return `BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:-//ManeFrame//EN\r\nBEGIN:VEVENT\r\nUID:${s}-${Math.random().toString(36).slice(2)}@maneframe\r\nDTSTAMP:${f(Date.now())}\r\nDTSTART:${f(s)}\r\nDTEND:${f(e)}\r\nSUMMARY:${title.replace(/[\r\n,;]/g, ' ')}\r\nDESCRIPTION:${(desc || '').replace(/[\r\n,;]/g, ' ').slice(0, 300)}\r\nURL:${location.origin}/\r\nEND:VEVENT\r\nEND:VCALENDAR`; };
export async function guide(el, args, q) {
  const chs = visibleChannels(theme()); const today = etDate(now());
  let day = q.d || today; let startMs = q.t ? +q.t : Math.floor((now() - 30 * 60000) / 1800000) * 1800000;
  el.innerHTML = `<div class="guide"><header class="vh"><div class="lbl">Program guide</div><h1>Tonight on ${esc(D.brand.name)}</h1><p>Every channel, every block, in Eastern time. Click a block for what's in it; click a channel to tune in. Hosts are AI personas; "Why this is on" lines come from the curator.</p></header>
  <div class="gctl panel"><div class="gdays" id="gdays"></div><div class="gnav"><button class="btn ghost sm" id="gm" type="button">‹ 3h earlier</button><button class="btn sm" id="gn" type="button">Now</button><button class="btn ghost sm" id="gp" type="button">3h later ›</button></div></div>
  <div class="gwrap panel" id="gwrap"><div class="gscroll" id="gscroll"><div class="gin" id="gin"></div></div></div>
  <div class="glegend"><span class="chipx night">Themed night</span><span class="chipx live">Premiere</span><span><i class="pod"></i> ad break at the end of a block</span><span>Press Enter on a block for details</span></div>
  ${slot('guide-footer')}
  <div id="gdetail" class="gd panel orn" hidden></div></div>`;
  const days = Array.from({ length: 8 }, (_, i) => addDays(today, i));
  $('#gdays').innerHTML = days.map((d, i) => { const t = midnightFast(d) + 12 * 3600e3; return `<button type="button" class="dayb" data-d="${d}">${i === 0 ? 'Today' : i === 1 ? 'Tomorrow' : fmtD(t)}</button>`; }).join('');
  const paint = async () => {
    const d0 = etDate(startMs); const end = startMs + HRS * 3600e3; const ixs = await Promise.all([addDays(d0, -1), d0, addDays(d0, 1)].map(dayIndex)); const rows = {};
    for (const ix of ixs) if (ix) for (const [cid, bl] of Object.entries(ix.channels)) (rows[cid] ||= []).push(...bl);
    const W = HRS * 60 * PPM; const ticks = []; for (let t = startMs; t <= end; t += 1800e3) { ticks.push(`<span class="gtick" style="left:${(t - startMs) / 60000 * PPM}px">${fmtT(t)}</span>`); }
    const nowX = (now() - startMs) / 60000 * PPM; let html = `<div class="grow gtop" style="--w:${W}px"><div class="gch gcorner">${fmtD(startMs)}</div><div class="gtl"><div class="gticks">${ticks.join('')}</div></div></div>`;
    for (const [g, label] of GROUPS) { const list = chs.filter(c => c.group === g); if (!list.length) continue; html += `<div class="ggroup"><span>${esc(label)}</span></div>`;
      for (const c of list) { const bl = (rows[c.id] || []).filter(b => b[1] > startMs && b[0] < end).sort((a, b) => a[0] - b[0]); const seen = new Set(); html += `<div class="grow" style="--ch:${c.color};--w:${W}px"><button class="gch" data-ch="${c.id}" type="button" aria-label="Tune to ${esc(c.name)}">${chBadge(c, 30)}<span>${esc(c.name)}</span></button><div class="gtl">${bl.filter(b => !seen.has(b[0]) && seen.add(b[0])).map(b => { const L = Math.max(0, (b[0] - startMs) / 60000 * PPM), R = Math.min(W, (b[1] - startMs) / 60000 * PPM); const live = now() >= b[0] && now() < b[1]; return `<button class="gb ${b[4] ? 'night' : ''} ${b[5] & 1 ? 'prem' : ''} ${live ? 'now' : ''} ${b[1] <= Date.now() ? 'past' : ''}" style="left:${L}px;width:${R - L - 2}px" data-c="${c.id}" data-s="${b[0]}" data-e="${b[1]}" type="button" title="${esc(b[2])}, ${fmtT(b[0])} to ${fmtT(b[1])}"><b>${esc(b[2])}</b><small>${b[4] ? esc(b[6] || 'Night') + ' · ' : ''}${fmtT(b[0])}</small>${b[5] & 4 ? '<i class="pod"></i>' : ''}</button>`; }).join('')}${nowX > 0 && nowX < W ? '' : ''}</div></div>`; } }
    $('#gin').innerHTML = html + (nowX > 0 && nowX < W ? `<div class="gnow" style="left:calc(var(--gw) + ${nowX}px)"><span>NOW</span></div>` : ''); $('#gin').style.setProperty('--w', W + 'px');
    $$('.dayb').forEach(b => b.classList.toggle('on', b.dataset.d === etDate(startMs + 3600e3)));
  };
  const jump = (ms) => { startMs = ms; paint(); };
  $('#gdays').onclick = (e) => { const b = e.target.closest('[data-d]'); if (b) jump(b.dataset.d === today ? Math.floor((now() - 30 * 60000) / 1800000) * 1800000 : midnightFast(b.dataset.d) + 17 * 3600e3 + 0); };
  $('#gm').onclick = () => jump(startMs - 3 * 3600e3); $('#gp').onclick = () => jump(startMs + 3 * 3600e3); $('#gn').onclick = () => jump(Math.floor((now() - 30 * 60000) / 1800000) * 1800000);
  $('#gin').onclick = async (e) => { const ch = e.target.closest('.gch[data-ch]'); if (ch) { tuneTo(ch.dataset.ch); return; } const b = e.target.closest('.gb'); if (!b) return; openDetail(b); };
  async function openDetail(b) {
    const c = channelOf(b.dataset.c), s = +b.dataset.s, ee = +b.dataset.e; const box = $('#gdetail'); box.hidden = false; box.innerHTML = `<span class="spin"></span>`; box.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    const f = await dayFull(etDate(s), c.id) || await dayFull(addDays(etDate(s), -1), c.id); const blk = f?.blocks.find(x => x.s === s) || (await dayFull(addDays(etDate(s), 1), c.id))?.blocks.find(x => x.s === s);
    if (!blk) { box.innerHTML = `<p>Details unavailable.</p>`; return; }
    const lv = now() >= s && now() < ee; const items = blk.it.filter(i => i[0] !== '~ident').map(i => ({ it: itemOf(i[0]), s: i[1], e: i[2], why: i[3] })).filter(x => x.it);
    box.innerHTML = `<button class="ib sm gdx" type="button" aria-label="Close">×</button><div class="gdh">${chBadge(c, 56, lv)}<div><div class="lbl">${esc(c.name)} · ${fmtD(s)} · ${fmtT(s)} to ${fmtT(ee)}${blk.n ? ' · ' + esc(blk.nn) : ''}${blk.prem ? ' · Live premiere' : ''}</div><h2>${esc(blk.t)}</h2></div></div>${blk.h ? `<p class="gdhost"><b>${esc(c.host.name)} · AI host</b>${esc(blk.h)}</p>` : ''}${blk.nb ? `<p class="gdhost"><b>${esc(blk.nn)}</b>${esc(blk.nb)}</p>` : ''}
    <ol class="gdl">${items.slice(0, 14).map(x => `<li><a href="${href(x.it)}"><span class="gt">${fmtT(x.s)}</span><span><b>${esc(x.it.title)}</b><small>${[x.it.year, fmtDur(x.it.dur)].filter(Boolean).join(' · ')}${x.it.fact ? ' · ' + esc(x.it.fact) : ''}</small></span></a></li>`).join('')}${items.length > 14 ? `<li class="more">+ ${items.length - 14} more</li>` : ''}</ol>
    <div class="gda">${lv ? `<button class="btn" id="gtune" type="button">▶ Tune in now</button>` : `<button class="btn" id="gtune" type="button">Go to ${esc(c.name)}</button>`}<button class="btn ghost" id="gcal" type="button">Add to calendar (.ics)</button>${blk.alts ? '<span class="chipx night">Chat can vote on this block</span>' : ''}</div>`;
    $('.gdx', box).onclick = () => box.hidden = true; $('#gtune').onclick = () => tuneTo(c.id); $('#gcal').onclick = () => { const u = URL.createObjectURL(new Blob([ics(`${D.brand.name} ${c.name}: ${blk.t}`, s, ee, blk.h || '')], { type: 'text/calendar' })); const a = document.createElement('a'); a.href = u; a.download = `${c.id}-${s}.ics`; a.click(); setTimeout(() => URL.revokeObjectURL(u), 2000); };
  }
  await paint(); const sc = $('#gscroll'); const iv = setInterval(paint, 60000); return () => clearInterval(iv);
}
