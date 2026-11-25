// Shared view building blocks.
import { esc, dur as fmtDur, store, $ } from './util.js';
import { D, channelOf } from './data.js';
import * as vault from './vault.js';
import { badge } from './art.js';
import { current as theme } from './theme.js';
export const itemByRef = (ref) => D.bySlug.get(ref) || D.byId.get(ref);
export const href = (it) => `#/t/${encodeURIComponent(it.slug || it.id)}`;
export const chBadge = (ch, size = 40, live = false) => `<span class="badge${live ? ' live' : ''}" style="--bs:${size}px;--ch:${ch.color}">${badge(ch.color, size, theme()?.planetTint)}</span>`;
export const TIER = {
  verified: ['Verified', 'ok', 'Published before 1931, or a US federal work. Public domain on the face of the law.'],
  declared: ['Declared', 'warn', 'US work from 1931 or later that the uploader declared public domain (no notice or not renewed). Verify at the source if you plan to reuse it.'],
  attributed: ['Attributed licence', 'ok', 'Free to use with the attribution shown (Creative Commons).']
};
export const tierChip = (it) => { const t = TIER[it.tier] || TIER.declared; return `<span class="chipx ${t[1]}" title="${esc(t[2])}">${t[0]}</span>`; };
export const factChip = (it) => it.fact ? `<span class="chipx f-${it.fact}">${esc({ declassified: 'Declassified', disputed: 'Disputed', theory: 'Theory / folklore' }[it.fact] || it.fact)}</span>` : '';
export function card(it, { showCh = true, cls = '' } = {}) {
  const ch = channelOf(it.ch); const w = vault.progress(it.id); const pct = w && w.dur ? Math.min(100, w.pos / w.dur * 100) : 0;
  const col = vault.isCollected(it.id);
  return `<a class="card ${cls}" href="${href(it)}" style="--ch:${ch?.color || '#D9B445'}" data-id="${esc(it.id)}">
  <span class="cth"><span class="cph">${esc((it.title || '?').replace(/^(the|a|an)\s+/i, '').slice(0, 1).toUpperCase())}</span><img loading="lazy" decoding="async" src="${esc(it.thumb || '')}" alt="${esc(it.title)}" onerror="this.remove()">
  ${it.dur ? `<span class="cdur">${fmtDur(it.dur)}</span>` : ''}${it.kind === 'audio' ? '<span class="cdur a">♪ Audio</span>' : ''}${col ? '<span class="ccol" title="In your Vault">★</span>' : ''}${w?.done ? '<span class="cdone" title="Watched">✓</span>' : ''}
  ${pct ? `<span class="cpr"><i style="width:${pct}%"></i></span>` : ''}</span>
  <span class="cti">${esc(it.title)}</span><span class="cme">${[it.year, it.creator && it.creator !== 'Unknown' ? it.creator : ''].filter(Boolean).map(esc).join(' · ')}</span>
  ${showCh && ch ? `<span class="cch"><i></i>${esc(ch.name)}</span>` : ''}</a>`;
}
export const rail = (title, items, { sub = '', more = '', cls = '' } = {}) => items.length ? `<section class="rail ${cls}"><div class="rh"><h2>${esc(title)}</h2>${sub ? `<span class="rs">${sub}</span>` : ''}${more ? `<a class="rm" href="${more}">See all →</a>` : ''}</div><div class="rr">${items.join('')}</div></section>` : '';
export const head = (title, sub = '', kicker = '') => `<header class="vh">${kicker ? `<div class="lbl">${esc(kicker)}</div>` : ''}<h1>${esc(title)}</h1>${sub ? `<p>${sub}</p>` : ''}</header>`;
export const empty = (msg, cta = '') => `<div class="empty panel"><p>${msg}</p>${cta}</div>`;
export function ring(pct, size = 64, label = '') { const r = size / 2 - 5, c = 2 * Math.PI * r; return `<svg class="ring" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" role="img" aria-label="${Math.round(pct * 100)}%"><circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="rgba(255,255,255,.1)" stroke-width="5"/><circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="url(#rg)" stroke-width="5" stroke-linecap="round" stroke-dasharray="${c}" stroke-dashoffset="${c * (1 - pct)}" transform="rotate(-90 ${size / 2} ${size / 2})"/><defs><linearGradient id="rg" x1="0" x2="1"><stop offset="0" stop-color="#FBEFB5"/><stop offset="1" stop-color="#D9B445"/></linearGradient></defs><text x="50%" y="52%" text-anchor="middle" dominant-baseline="middle" fill="#F4EBD7" font-size="${size / 4.2}" font-weight="800" font-family="Manrope">${label || Math.round(pct * 100) + '%'}</text></svg>`; }
export const api = (p) => (D.brand.apiOrigin || '') + p;
export const post = async (p, body, headers = {}) => { const r = await fetch(api(p), { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) }); if (!r.ok) throw new Error(r.status); return r.json(); };
export const getj = async (p, headers = {}) => { const r = await fetch(api(p), { headers }); if (!r.ok) throw new Error(r.status); return r.json(); };
export const deviceId = () => { let d = store.get('mf.dev', null); if (!d) { d = (crypto.randomUUID?.() || Math.random().toString(36).slice(2) + Date.now().toString(36)); store.set('mf.dev', d); } return d; };
export const when = (ms, fmtT, fmtD) => `${fmtD(ms)} ${fmtT(ms)}`;

/** Poster that can never be an empty frame: image on top of a crest + monogram in the channel colour. */
export function poster(it, cls = 'tposter') {
  const ch = channelOf(it.ch); const ini = (it.title || '?').replace(/^(the|a|an)\s+/i, '').slice(0, 1).toUpperCase();
  return `<div class="${cls}" style="--ch:${ch?.color || '#D9B445'}"><div class="mono"><span class="mi">${esc(ini)}</span><span class="my">${esc(it.year || '')}</span><small>${esc(ch?.name || '')}</small></div><img src="${esc(it.thumb || '')}" alt="${esc(it.title)} poster" loading="eager" onerror="this.remove()">${it.kind === 'audio' ? '<span class="cdur a">♪ Audio</span>' : ''}</div>`;
}
const KIND = (it) => it.kind === 'audio' ? 'recording' : it.dur >= 2400 ? 'feature film' : it.dur >= 600 ? 'programme' : 'short film';
/** A written synopsis: the cleaned archive description when there is one, otherwise a plain sentence built only from catalogue facts. */
export function synopsis(it) {
  const d = (it.desc || '').trim(); if (d.length >= 40) return d;
  const bits = [`${it.title} is a ${it.year ? it.year + ' ' : ''}${KIND(it)}${it.creator && it.creator !== 'Unknown' ? ` from ${it.creator}` : ''}${it.theme ? `, filed under ${it.theme.toLowerCase()}` : ''}.`];
  if (it.dur) bits.push(`It runs ${Math.round(it.dur / 60)} minutes.`);
  if (d) bits.unshift(d.replace(/\.?$/, '.'));
  return bits.join(' ');
}
