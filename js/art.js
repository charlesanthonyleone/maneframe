// Original artwork: ringed-planet channel logos inside a gold lion-crest frame, and the lion crest itself.
import { uid, esc } from './util.js';
const shade = (hex, k) => { const n = parseInt(hex.slice(1), 16); let r = n >> 16, g = n >> 8 & 255, b = n & 255; const f = k < 0 ? 0 : 255, t = Math.abs(k); r = Math.round((f - r) * t + r); g = Math.round((f - g) * t + g); b = Math.round((f - b) * t + b); return `#${(1 << 24 | r << 16 | g << 8 | b).toString(16).slice(1)}`; };
/** A ringed planet. tint: optional theme tint {ring,blend,ornament}. */
export function saturn(c, size = 24, tint = null, id = uid('p')) {
  const ring = tint?.ring ? mix(c, tint.ring, tint.blend ?? .2) : shade(c, .55); const hi = shade(c, .6), lo = shade(c, -.72), mid = shade(c, -.25);
  return `<svg class="planet" width="${size}" height="${size}" viewBox="0 0 64 64" aria-hidden="true"><defs>
<radialGradient id="${id}b" cx="36%" cy="30%" r="78%"><stop offset="0" stop-color="${hi}"/><stop offset=".32" stop-color="${c}"/><stop offset=".72" stop-color="${mid}"/><stop offset="1" stop-color="${lo}"/></radialGradient>
<linearGradient id="${id}r" x1="0" x2="1"><stop offset="0" stop-color="${ring}" stop-opacity=".25"/><stop offset=".5" stop-color="${shade(ring, .5)}"/><stop offset="1" stop-color="${ring}" stop-opacity=".4"/></linearGradient>
<clipPath id="${id}c"><circle cx="32" cy="32" r="14.5"/></clipPath><clipPath id="${id}t"><rect x="0" y="0" width="64" height="32"/></clipPath>
<radialGradient id="${id}g"><stop offset="0" stop-color="${c}" stop-opacity=".55"/><stop offset="1" stop-color="${c}" stop-opacity="0"/></radialGradient></defs>
<circle cx="32" cy="32" r="26" fill="url(#${id}g)"/>
<g transform="rotate(-24 32 32)"><ellipse cx="32" cy="32" rx="28" ry="7.6" fill="none" stroke="url(#${id}r)" stroke-width="2.6" clip-path="url(#${id}t)" opacity=".8"/></g>
<circle cx="32" cy="32" r="14.5" fill="url(#${id}b)"/>
<g clip-path="url(#${id}c)" opacity=".5"><path d="M14 26q18 -5 36 0" stroke="${lo}" stroke-width="2.2" fill="none"/><path d="M14 34q18 -4 36 1" stroke="${hi}" stroke-width="1.4" fill="none" opacity=".6"/><path d="M14 40q18 -4 36 1" stroke="${lo}" stroke-width="1.6" fill="none"/></g>
<circle cx="32" cy="32" r="14.5" fill="none" stroke="${shade(c, .35)}" stroke-opacity=".35" stroke-width=".6"/>
<g transform="rotate(-24 32 32)"><path d="M4 32a28 7.6 0 0 0 56 0" fill="none" stroke="url(#${id}r)" stroke-width="2.8"/><path d="M8.5 32a23.5 5.4 0 0 0 47 0" fill="none" stroke="${ring}" stroke-opacity=".5" stroke-width=".9"/></g>
${tint?.ornament === 'bauble' ? `<circle cx="32" cy="14" r="2.4" fill="#C62828" stroke="#FFE08A" stroke-width=".8"/>` : ''}</svg>`;
}
function mix(a, b, k) { const pa = parseInt(a.slice(1), 16), pb = parseInt(b.slice(1), 16); const c = (s) => Math.round(((pa >> s) & 255) * (1 - k) + ((pb >> s) & 255) * k); return `#${(1 << 24 | c(16) << 16 | c(8) << 8 | c(0)).toString(16).slice(1)}`; }
/** Channel badge: the planet in a gold lion-crest frame (double ring, jewelled ticks). */
export function badge(c, size = 44, tint = null, opts = {}) {
  const id = uid('bg'); const inner = Math.round(size * .74);
  return `<span class="badge${opts.live ? ' live' : ''}" style="--bs:${size}px"><svg class="bframe" viewBox="0 0 100 100" width="${size}" height="${size}" aria-hidden="true"><defs><linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="var(--gold-hi)"/><stop offset=".5" stop-color="var(--gold)"/><stop offset="1" stop-color="var(--gold-lo)"/></linearGradient><radialGradient id="${id}f" cx=".5" cy=".4" r=".7"><stop offset="0" stop-color="#0d1f3d"/><stop offset="1" stop-color="#040a15"/></radialGradient></defs>
<circle cx="50" cy="50" r="48" fill="url(#${id}f)" stroke="url(#${id})" stroke-width="2.4"/><circle cx="50" cy="50" r="42.5" fill="none" stroke="url(#${id})" stroke-width=".9" opacity=".8"/>
${Array.from({ length: 12 }, (_, i) => { const a = i * Math.PI / 6; return `<path d="M${50 + 45.2 * Math.sin(a)} ${50 - 45.2 * Math.cos(a)} l${2.2 * Math.cos(a) - 0} ${2.2 * Math.sin(a)} l-2.2 2.2 l-2.2 -2.2Z" transform="rotate(0)" fill="none"/><circle cx="${50 + 45.2 * Math.sin(a)}" cy="${50 - 45.2 * Math.cos(a)}" r="${i % 3 ? 1.1 : 1.9}" fill="url(#${id})"/>`; }).join('')}</svg><span class="bplanet">${saturn(c, inner, tint)}</span></span>`;
}
/** Brand mark (Saturn). The lion crest stays as a secondary emblem on the Vault card only. */
export const mark = (size = 40, cls = '') => `<img class="crest mark ${cls}" src="/assets/mark.svg" width="${size}" height="${size}" alt="" decoding="async">`;
export const crest = (size = 32, cls = '') => `<img class="crest ${cls}" src="/assets/crest.svg" width="${size}" height="${size}" alt="" decoding="async">`;
export const diamond = `<svg class="dia" viewBox="0 0 24 8" width="24" height="8" aria-hidden="true"><path d="M0 4h8M16 4h8" stroke="currentColor" stroke-width=".8"/><path d="M12 0.5l3.5 3.5-3.5 3.5-3.5-3.5z" fill="currentColor"/></svg>`;
