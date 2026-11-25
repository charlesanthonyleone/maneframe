// Generates crawlable static pages (/watch/<slug>/, /channels/<id>/, /about/) + sitemap.xml from the catalogue.
// The app itself is a hash-routed single page; these pages give search engines (and ad reviewers) real, original text per title.
// Each page links into the app. Run: node scripts/gen-static.mjs   (Dockerfile runs it at build time; output is gitignored)
import fs from 'node:fs'; import path from 'node:path';
const R = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const j = (p) => JSON.parse(fs.readFileSync(path.join(R, p), 'utf8'));
const brand = j('brand.json'), cat = j('data/catalog.json').items, chans = j('data/channels.json');
const ORIGIN = process.env.MF_ORIGIN || brand.canonicalOrigin;
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const dur = (s) => (s >= 3600 ? Math.floor(s / 3600) + 'h ' : '') + Math.round((s % 3600) / 60) + 'm';
const tierTxt = { verified: 'Verified public domain', declared: 'Declared public domain', attributed: 'Free to show, with attribution' };
const css = `body{margin:0;background:#050b16;color:#e8eefc;font:16px/1.6 system-ui,sans-serif}main{max-width:820px;margin:0 auto;padding:28px 20px}a{color:#e8c76a}h1{font:600 34px/1.15 Georgia,serif;color:#f3d98b}.k{letter-spacing:.14em;font-size:12px;color:#e8c76a;text-transform:uppercase}.meta{color:#9fb0cf}.b{display:inline-block;margin:14px 0;padding:10px 18px;border-radius:999px;background:#e8c76a;color:#07101f;font-weight:700;text-decoration:none}.box{border:1px solid #23324f;border-radius:12px;padding:12px 16px;margin:18px 0;background:#0a1730}img{max-width:100%;border-radius:10px}li{margin:4px 0}`;
const page = (title, desc, canon, body, ld) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)} · ${brand.name}</title><meta name="description" content="${esc(desc.slice(0, 300))}"><link rel="canonical" href="${ORIGIN}${canon}"><meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc.slice(0, 200))}"><link rel="icon" href="/assets/favicon.svg">${ld ? `<script type="application/ld+json">${JSON.stringify(ld)}</script>` : ''}<style>${css}</style></head><body><main><p class="k"><a href="/">${brand.name}</a> · ${esc(brand.tagline)}</p>${body}<p class="meta" style="margin-top:40px">${esc(brand.name)} shows public-domain works only. <a href="/#/legal/rights">How we check rights</a> · <a href="/#/legal/dmca">Report a problem</a></p></main></body></html>`;
const w = (rel, html) => { const f = path.join(R, rel, 'index.html'); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, html); };
fs.rmSync(path.join(R, 'watch'), { recursive: true, force: true }); fs.rmSync(path.join(R, 'channels'), { recursive: true, force: true });
const urls = ['/', '/about/']; const cn = Object.fromEntries(chans.map((c) => [c.id, c]));
for (const it of cat) {
  if (!it.slug) continue; const c = cn[it.ch]; const u = `/watch/${it.slug}/`; urls.push(u);
  const d = it.desc || `${it.title}${it.year ? ' (' + it.year + ')' : ''}${it.creator ? ', ' + it.creator : ''}: a public-domain ${it.kind || 'title'} streaming free on ${brand.name}.`;
  const body = `<p class="k">${esc(c?.name || it.theme || '')} channel</p><h1>${esc(it.title)}${it.year ? ` <span class="meta">(${it.year})</span>` : ''}</h1><p class="meta">${[it.creator, it.dur ? dur(it.dur) : '', it.kind].filter(Boolean).map(esc).join(' · ')}</p>${it.thumb ? `<p><img loading="lazy" alt="${esc(it.title)}" src="${esc(it.thumb)}" width="320"></p>` : ''}<p>${esc(d)}</p><div class="box"><b>${esc(tierTxt[it.tier] || 'Public domain')}.</b> ${esc(it.basis || '')} <a href="${esc(it.sourceUrl)}" rel="noopener nofollow">Source: ${esc(it.sourceName)}</a></div><a class="b" href="/#/t/${encodeURIComponent(it.slug)}">Watch free on ${brand.name} →</a>`;
  w(u, page(`${it.title}${it.year ? ' (' + it.year + ')' : ''}`, d, u, body, { '@context': 'https://schema.org', '@type': 'VideoObject', name: it.title, description: d.slice(0, 500), thumbnailUrl: it.thumb, duration: it.dur ? `PT${Math.floor(it.dur / 60)}M${it.dur % 60}S` : undefined, uploadDate: it.year ? `${it.year}-01-01` : undefined, url: ORIGIN + u }));
}
for (const c of chans) {
  const u = `/channels/${c.id}/`; urls.push(u); const its = cat.filter((x) => x.ch === c.id && x.slug).sort((a, b) => (b.desc ? 1 : 0) - (a.desc ? 1 : 0)).slice(0, 80);
  w(u, page(`${c.name} channel`, c.tagline, u, `<p class="k">Channel</p><h1>${esc(c.name)}</h1><p>${esc(c.tagline)}. Hosted by ${esc(c.host?.name || 'our AI host')}, a curator persona; schedules are generated daily and every title is public domain.</p><a class="b" href="/#/c/${c.id}">Watch ${esc(c.name)} live →</a><h2>On this channel</h2><ul>${its.map((x) => `<li><a href="/watch/${x.slug}/">${esc(x.title)}</a>${x.year ? ' (' + x.year + ')' : ''}</li>`).join('')}</ul>`));
}
w('/about/', page('About', brand.description, '/about/', `<h1>About ${brand.name}</h1><p>${esc(brand.description)}</p><p>Every title has a stated public-domain basis and a link to its source. Channels run on a shared clock so everyone is watching the same thing. Programme notes are generated from catalogue facts, not from guesses, and AI hosts are labelled as such.</p><p>Channels: ${chans.map((c) => `<a href="/channels/${c.id}/">${esc(c.name)}</a>`).join(', ')}.</p>`));
fs.writeFileSync(path.join(R, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map((u) => `<url><loc>${ORIGIN}${u}</loc></url>`).join('\n')}\n</urlset>\n`);
console.log('static pages:', urls.length);
