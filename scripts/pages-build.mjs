#!/usr/bin/env node
// Builds the GitHub Pages bundle into ./_site. ManeFrame is a root-absolute app (/js/main.js, /data/catalog.json),
// and a Pages project site lives under a sub-path (/maneframe/), so this script copies the static files and prefixes every
// root-absolute reference with the base. It also installs a static-mode shim: the live API (chat, votes, watch parties,
// leaderboards) is not on Pages, so those calls resolve instantly instead of producing 404s.
//   usage: MF_BASE=/maneframe MF_ORIGIN=https://charlesanthonyleone.github.io/maneframe node scripts/pages-build.mjs
import fs from 'node:fs'; import path from 'node:path'; import { execFileSync } from 'node:child_process';
const R = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..'); const OUT = path.join(R, '_site');
const BASE = (process.env.MF_BASE ?? '/maneframe').replace(/\/$/, ''); const ORIGIN = process.env.MF_ORIGIN || `https://charlesanthonyleone.github.io${BASE}`;
// 1. crawlable static pages + sitemap against the real public origin
execFileSync('node', [path.join(R, 'scripts/gen-static.mjs')], { cwd: R, stdio: 'inherit', env: { ...process.env, MF_ORIGIN: ORIGIN } });
fs.rmSync(OUT, { recursive: true, force: true }); fs.mkdirSync(OUT, { recursive: true });
const SKIP = new Set(['.git', '.github', '_site', 'node_modules', 'api', 'curator', 'scripts', 'docs', 'firetv', 'Dockerfile', 'docker-compose.yml', 'docker-compose.tunnel.yml', 'README.md', '.gitignore', '.dockerignore']);
const QUAR = new Set(JSON.parse(fs.readFileSync(path.join(R, 'data/quarantine.json'), 'utf8')).map((x) => x.id));
const skipFile = (rel) => (/^data\/thumbs\/.+\.(jpg|webp|png)$/.test(rel) && QUAR.has(path.basename(rel).replace(/\.(jpg|webp|png)$/, ''))) || /\.(log|pid|apk)$/.test(rel) || /^data\/new-candidates/.test(rel) || /^data\/(ingest-extra|ingest-midnight)\.json$/.test(rel) || rel === 'data/lineup/state.json';
const copy = (src, dst, rel = '') => { for (const e of fs.readdirSync(src, { withFileTypes: true })) { const r = rel ? rel + '/' + e.name : e.name; if (!rel && SKIP.has(e.name)) continue; if (e.isDirectory()) { fs.mkdirSync(path.join(dst, e.name), { recursive: true }); copy(path.join(src, e.name), path.join(dst, e.name), r); } else if (!skipFile(r)) fs.copyFileSync(path.join(src, e.name), path.join(dst, e.name)); } };
copy(R, OUT);
// 2. prefix root-absolute references
const TOP = '(?:data|js|css|assets|themes|download|watch|channels|about|api|sw\\.js|brand\\.json|ads\\.json|ads\\.txt|site\\.webmanifest|healthz|robots\\.txt|sitemap\\.xml)';
const reQ = new RegExp('(["\'`(=])/(?=' + TOP + '\\b)', 'g');             // "/js/x", '/data/x', `/api/x`, url(/assets/x)
let n = 0;
const walk = (d) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const f = path.join(d, e.name); if (e.isDirectory()) { if (e.name === 'thumbs') continue; walk(f); continue; }
  if (!/\.(html|js|mjs|css|json|webmanifest|txt|xml|svg)$/.test(e.name)) continue; if (/^data\/lineup\//.test(path.relative(OUT, f))) continue;
  let s = fs.readFileSync(f, 'utf8'); const o = s; s = s.replace(reQ, `$1${BASE}/`);
  if (e.name === 'sw.js') s = s.replace("['/',", `['${BASE}/',`); if (e.name === 'site.webmanifest') s = s.replace('"start_url": "/"', `"start_url": "${BASE}/"`);
  if (/\.html$/.test(e.name)) s = s.replace(new RegExp(`(href|src|action)="/(?!/|${BASE.slice(1)}/)`, "g"), `$1="${BASE}/`);
  if (s !== o) { fs.writeFileSync(f, s); n++; } } };
walk(OUT); console.log(`rewrote ${n} files with base "${BASE}"`);
// 3. static-mode shim, loaded first in index.html
fs.writeFileSync(path.join(OUT, 'js/static-shim.js'), `// GitHub Pages bundle: there is no ManeFrame API here. Calls to it resolve at once (no network, no 404 noise); the app already handles a failed call.
(function () { var A = '${BASE}/api/', H = '${BASE}/healthz'; window.__MF_STATIC = true; document.documentElement.classList.add('mfstatic', 'nochat');
  var st = document.createElement('style'); st.textContent = '#bchat,#bparty,a[href="#/ranks"],a[href="#/parties"],a[href="#/vote"]{display:none!important}'; document.head.appendChild(st);
  var f = window.fetch.bind(window); window.fetch = function (u, o) { var s = typeof u === 'string' ? u : (u && u.url) || ''; try { s = new URL(s, location.href).pathname; } catch (e) { } if (s.indexOf(A) === 0 || s === H) return Promise.resolve(new Response('{"error":"static"}', { status: 503, headers: { 'content-type': 'application/json' } })); return f(u, o); };
  var sb = navigator.sendBeacon && navigator.sendBeacon.bind(navigator); if (sb) navigator.sendBeacon = function (u, d) { return String(u).indexOf(A) === -1 ? sb(u, d) : true; };
  var ES = window.EventSource; window.EventSource = function (u) { var s = String(u); if (s.indexOf(A) === -1) return new ES(u); var o = { readyState: 2, close: function () { }, addEventListener: function () { }, removeEventListener: function () { } }; setTimeout(function () { if (o.onerror) o.onerror(new Event('error')); }, 0); return o; };
})();
`);
const idx = path.join(OUT, 'index.html'); let h = fs.readFileSync(idx, 'utf8'); h = h.replace('<link rel="stylesheet"', `<script src="${BASE}/js/static-shim.js"></script><link rel="stylesheet"`); fs.writeFileSync(idx, h);
fs.writeFileSync(path.join(OUT, '.nojekyll'), '');
fs.writeFileSync(path.join(OUT, '404.html'), fs.readFileSync(idx, 'utf8').replace('<title>', '<!-- not found: back to the TV --><title>'));
// 4. robots + ads.txt point at the real origin
const rp = path.join(OUT, 'robots.txt'); fs.writeFileSync(rp, `User-agent: *\nAllow: /\nSitemap: ${ORIGIN}/sitemap.xml\n`);
let sz = 0; const du = (d) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const f = path.join(d, e.name); e.isDirectory() ? du(f) : sz += fs.statSync(f).size; } }; du(OUT); console.log(`_site ${(sz / 1048576).toFixed(1)} MB`);
