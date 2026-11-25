// Fails if user-facing files carry legacy brand names, unsupported claims, or leftovers. Run: node scripts/brandlint.mjs
import fs from 'node:fs'; import path from 'node:path';
const R = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const BAD = [[/xatcast|xatvision|xat\.tv/i, 'legacy brand'], [/licensing fund/i, 'unsupported claim'], [/lorem ipsum|TODO|FIXME/i, 'leftover'], [/\bguaranteed\b.*\b(revenue|income)/i, 'income claim']];
const SKIP = /^(\.git|node_modules|docs|data\/lineup|watch|channels|about|var|scripts\/brandlint)/; const OK = /\.(html|js|mjs|css|json|md|txt|svg|webmanifest)$/;
let bad = 0; (function walk(d) { for (const f of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, f.name), rel = path.relative(R, p); if (SKIP.test(rel)) continue; if (f.isDirectory()) walk(p); else if (OK.test(f.name) && !/catalog|thumbs|enrich|quarantine|yt-sports|ingest|new-cand|sitemap/.test(rel)) { const t = fs.readFileSync(p, 'utf8').split('\n'); t.forEach((l, i) => BAD.forEach(([re, why]) => { if (re.test(l) && !/^README/.test(rel)) { console.log(`${rel}:${i + 1} [${why}] ${l.trim().slice(0, 100)}`); bad++; } })); } } })(R);
console.log(bad ? `${bad} problem(s)` : 'brandlint: clean'); process.exit(bad ? 1 : 0);
