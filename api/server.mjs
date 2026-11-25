// ManeFrame backend: static files + small JSON API. Zero dependencies (Node 20+). One process, state in a JSON file.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import crypto from 'node:crypto';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = +process.env.PORT || 8080, HOST = process.env.HOST || '0.0.0.0';
const VAR = process.env.DATA_DIR || path.join(ROOT, 'var'); fs.mkdirSync(VAR, { recursive: true });
const ADMIN_KEY = process.env.MF_ADMIN_KEY || '';
const STATE_FILE = path.join(VAR, 'state.json');
const rd = (p) => JSON.parse(fs.readFileSync(path.join(ROOT, p), 'utf8'));
const catalog = rd('data/catalog.json').items; const byId = new Map(catalog.map(i => [i.id, i]));
let S = { theme: { active: null, previous: null, at: 0 }, votes: {}, requests: [], ranks: {}, mediaerr: {}, curator: { last: null, mode: 'deterministic' }, votesToday: { d: '', n: 0 } };
try { S = Object.assign(S, JSON.parse(fs.readFileSync(STATE_FILE, 'utf8'))); } catch { }
let dirty = false; const markDirty = () => { dirty = true; };
setInterval(() => { if (S.playSeen) { const today = ymdET(Date.now()); for (const k of Object.keys(S.playSeen)) if (!k.endsWith('|' + today)) delete S.playSeen[k]; } }, 3600e3);
setInterval(() => { if (!dirty) return; dirty = false; try { fs.writeFileSync(STATE_FILE + '.tmp', JSON.stringify(S)); fs.renameSync(STATE_FILE + '.tmp', STATE_FILE); } catch (e) { console.error('save failed', e.message); } }, 5000);
const brand = rd('brand.json'); if (!S.theme.active) S.theme.active = brand.activeTheme || 'default';

/* ---------- helpers ---------- */
const MIME = { '.apk': 'application/vnd.android.package-archive', '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json', '.txt': 'text/plain; charset=utf-8', '.md': 'text/markdown; charset=utf-8', '.xml': 'application/xml', '.ico': 'image/x-icon' };
const send = (res, code, body, headers = {}) => { const b = typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body); res.writeHead(code, { 'content-type': typeof body === 'object' && !Buffer.isBuffer(body) ? 'application/json; charset=utf-8' : 'text/plain; charset=utf-8', 'cache-control': 'no-store', ...headers }); res.end(b); };
const readBody = (req, max = 20000) => new Promise((ok, no) => { let n = 0; const ch = []; req.on('data', (c) => { n += c.length; if (n > max) { no(new Error('too large')); req.destroy(); } else ch.push(c); }); req.on('end', () => { try { ok(ch.length ? JSON.parse(Buffer.concat(ch).toString()) : {}); } catch { no(new Error('bad json')); } }); req.on('error', no); });
const safeEq = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && crypto.timingSafeEqual(x, y); };
const isAdmin = (req) => ADMIN_KEY && safeEq(req.headers['x-admin-key'] || '', ADMIN_KEY);
const ip = (req) => (req.headers['x-forwarded-for'] || '').split(',')[0].trim() || req.socket.remoteAddress;
const buckets = new Map();
const limit = (key, per, max) => { const t = Date.now(); let b = buckets.get(key); if (!b || t - b.t > per) b = { t, n: 0 }; b.n++; buckets.set(key, b); return b.n <= max; };
setInterval(() => { const t = Date.now(); for (const [k, b] of buckets) if (t - b.t > 120000) buckets.delete(k); }, 60000);
const clean = (s, n) => String(s ?? '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, n);
const BAD = /(fuck|shit|cunt|nigg|fagg|retard|rape|nazi|kike|whore)/i;
const dev = (s) => /^[\w-]{8,64}$/.test(String(s || '')) ? String(s) : null;
const ymdET = (t = Date.now()) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(t);

/* ---------- viewers ---------- */
const beats = new Map(); // dev -> {ch, t}
const viewersByCh = () => { const t = Date.now(), out = {}; let total = 0; for (const [d, b] of beats) { if (t - b.t > 75000) { beats.delete(d); continue; } out[b.ch] = (out[b.ch] || 0) + 1; total++; } return { total, byChannel: out }; };

/* ---------- chat votes ---------- */
const lineupCache = new Map();
const blockOf = (ch, s) => { const ds = ymdET(s); for (const d of [ds]) { const k = d + '/' + ch; if (!lineupCache.has(k)) { try { lineupCache.set(k, JSON.parse(fs.readFileSync(path.join(ROOT, 'data/lineup', d, ch + '.json'), 'utf8'))); } catch { lineupCache.set(k, null); } if (lineupCache.size > 80) lineupCache.delete(lineupCache.keys().next().value); } const f = lineupCache.get(k); const b = f?.blocks.find(b => b.s === s); if (b) return b; } return null; };
const voteKey = (ch, s) => `${ch}@${s}`;
const tally = (ch, s) => { const v = S.votes[voteKey(ch, s)]; const counts = []; let total = 0; if (v) for (const o of Object.values(v.by)) { counts[o] = (counts[o] || 0) + 1; total++; } return { counts: Array.from({ length: Math.max(counts.length, 1) }, (_, i) => counts[i] || 0), total, closes: s - 90000 }; };
const winner = (ch, s) => { const v = S.votes[voteKey(ch, s)]; if (!v) return -1; if (v.frozen !== undefined) return v.frozen; const t = tally(ch, s); let best = 0; t.counts.forEach((n, i) => { if (n > t.counts[best]) best = i; }); const r = t.total ? (best === 0 ? -1 : best - 1) : -1; if (Date.now() >= s - 90000) { v.frozen = r; markDirty(); } return r; };
const pruneVotes = () => { const cut = Date.now() - 3 * 86400e3; for (const k of Object.keys(S.votes)) if (+k.split('@')[1] < cut) delete S.votes[k]; };
setInterval(pruneVotes, 3600e3);

/* ---------- parties ---------- */
const rooms = new Map();
const ALPHA = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const code6 = () => { for (;;) { const c = Array.from({ length: 6 }, () => ALPHA[crypto.randomInt(ALPHA.length)]).join(''); if (!rooms.has(c)) return c; } };
const roomState = (r) => ({ playing: r.playing, pos: r.pos, at: r.at });
const chatRooms = new Map(); const chanIds = new Set((rd('data/channels.json') || []).map((c) => c.id));
const chatRoom = (id) => { let r = chatRooms.get(id); if (!r) chatRooms.set(id, r = { msgs: [], clients: new Set(), seq: 0, muted: new Set() }); return r; };
const chatBcast = (r, o) => { const d = `data: ${JSON.stringify(o)}\n\n`; for (const c of r.clients) { try { c.res.write(d); } catch { } } };
const bcast = (r, o) => { const d = `data: ${JSON.stringify(o)}\n\n`; for (const c of r.clients) { try { c.res.write(d); } catch { } } };
const viewersOf = (r) => r.clients.size;
setInterval(() => { const t = Date.now(); for (const [c, r] of rooms) { if (r.ended ? t - r.endedAt > 600e3 : t - r.touched > 3 * 3600e3 && !r.clients.size) { for (const x of r.clients) { try { x.res.end(); } catch { } } rooms.delete(c); } } }, 60000);
setInterval(() => { for (const r of rooms.values()) for (const c of r.clients) { try { c.res.write(': hb\n\n'); } catch { } } }, 20000);

/* ---------- curator job ---------- */
let curatorBusy = false;
const lineupDays = () => { let n = 0; for (let i = 0; i < 14; i++) { const d = ymdET(Date.now() + i * 86400e3); if (fs.existsSync(path.join(ROOT, 'data/lineup', d + '.json'))) n++; } return n; };
function runCurator(why) {
  if (curatorBusy) return; curatorBusy = true; const t0 = Date.now();
  const p = spawn('nice', ['-n', '15', process.execPath, path.join(ROOT, 'curator/build-lineup.mjs'), 'extend', '21'], { cwd: ROOT, env: { ...process.env } });
  let out = ''; p.stdout.on('data', d => out += d); p.stderr.on('data', d => out += d);
  p.on('close', (c) => { curatorBusy = false; lineupCache.clear(); S.curator = { last: new Date().toISOString(), mode: process.env.MF_LLM_KEY ? 'deterministic + LLM polish' : 'deterministic', why, ok: c === 0, ms: Date.now() - t0, tail: out.split('\n').slice(-2).join(' ') }; markDirty(); console.log('curator', why, c, out.split('\n').slice(-1)[0]); });
}
setInterval(() => { const h = +new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hour: 'numeric', hour12: false }).format(Date.now()) % 24; const today = ymdET(); if (S.curator.day !== today && (h >= 3 || lineupDays() < 10)) { S.curator.day = today; runCurator('daily'); } else if (lineupDays() < 7) runCurator('coverage'); }, 5 * 60000);
setTimeout(() => { if (lineupDays() < 10) runCurator('startup'); }, 4000);

/* ---------- static ---------- */
const zcache = new Map();
const serveStatic = (req, res, urlPath) => {
  let p = decodeURIComponent(urlPath); if (p === '/download') { res.writeHead(302, { location: '/download/' }); return res.end(); } if (p.endsWith('/')) p += 'index.html'; if (p === '') p = '/index.html';
  const full = path.normalize(path.join(ROOT, p)); if (!full.startsWith(ROOT + path.sep) && full !== ROOT) return send(res, 403, 'forbidden');
  const rel = path.relative(ROOT, full); if (/^(api|curator|scripts|var|firetv|\.git|node_modules)(\/|$)/.test(rel) || /(^|\/)\.(env|git)/.test(rel) || /^Dockerfile|docker-compose|\.log$/.test(rel) || rel.startsWith('data/ingest') || rel.startsWith('data/new-')) return send(res, 404, 'not found');
  fs.stat(full, (e, st) => { if (e || !st.isFile()) { if (!path.extname(p)) return serveStatic(req, res, '/index.html'); return send(res, 404, 'not found'); }
    const ext = path.extname(full); const type = MIME[ext] || 'application/octet-stream'; const etag = `W/"${st.size}-${st.mtimeMs | 0}"`;
    const cc = ext === '.html' || rel === 'sw.js' ? 'no-cache' : rel.startsWith('data/lineup/') ? 'public, max-age=60' : rel.startsWith('assets/') ? 'public, max-age=86400' : 'public, max-age=300, must-revalidate';
    if (req.headers['if-none-match'] === etag) { res.writeHead(304, { etag, 'cache-control': cc }); return res.end(); }
    const h = { 'content-type': type, ...(ext === '.apk' ? { 'content-disposition': 'attachment; filename="ManeFrame-FireTV.apk"' } : {}), etag, 'cache-control': cc, 'x-content-type-options': 'nosniff', 'referrer-policy': 'strict-origin-when-cross-origin' };
    const gz = /gzip/.test(req.headers['accept-encoding'] || '') && /^(text|application\/(json|javascript|xml|manifest)|image\/svg)/.test(type) && st.size > 600;
    if (!gz) { res.writeHead(200, { ...h, 'content-length': st.size }); return req.method === 'HEAD' ? res.end() : fs.createReadStream(full).pipe(res); }
    const z = zcache.get(full); if (z && z.etag === etag) { res.writeHead(200, { ...h, 'content-encoding': 'gzip', vary: 'accept-encoding', 'content-length': z.buf.length }); return req.method === 'HEAD' ? res.end() : res.end(z.buf); }
    fs.readFile(full, (er, buf) => { if (er) return send(res, 500, 'error'); const gb = zlib.gzipSync(buf, { level: 6 }); if (st.size < 3e6) { zcache.set(full, { etag, buf: gb }); if (zcache.size > 400) zcache.delete(zcache.keys().next().value); } res.writeHead(200, { ...h, 'content-encoding': 'gzip', vary: 'accept-encoding', 'content-length': gb.length }); res.end(req.method === 'HEAD' ? undefined : gb); });
  });
};

/* ---------- router ---------- */
const server = http.createServer(async (req, res) => {
  const u = new URL(req.url, 'http://x'); const p = u.pathname; const q = u.searchParams;
  try {
    if (p === '/healthz') return send(res, 200, { ok: true, uptime: Math.round(process.uptime()), lineupDays: lineupDays(), rooms: rooms.size });
    if (!p.startsWith('/api/')) return serveStatic(req, res, p);
    const post = req.method === 'POST'; if (post && !limit('p:' + ip(req), 60000, 90)) return send(res, 429, { error: 'slow down' });
    if (p === '/api/time') return send(res, 200, { t: Date.now() });
    if (p === '/api/theme' && !post) return send(res, 200, S.theme);
    if (p === '/api/beat' && post) { const b = await readBody(req, 500); const d = dev(b.dev); if (d && /^[a-z0-9-]{2,24}$/.test(b.ch || '')) beats.set(d, { ch: b.ch, t: Date.now() }); return send(res, 200, { ok: 1 }); }
    if (p === '/api/viewers') return send(res, 200, viewersByCh());
    if (p === '/api/mediaerr' && post) { const b = await readBody(req, 1000); const id = clean(b.id, 120); if (byId.has(id) && limit('me:' + ip(req) + id, 3600e3, 1)) { S.mediaerr[id] = (S.mediaerr[id] || 0) + 1; markDirty(); } return send(res, 200, { ok: 1 }); }
    // chat vote
    if (p === '/api/vote/tally') { const s = +q.get('s'); const ch = q.get('ch'); if (!s || !ch) return send(res, 400, { error: 'bad' }); return send(res, 200, tally(ch, s)); }
    if (p === '/api/vote/result') { const s = +q.get('s'); const ch = q.get('ch'); return send(res, 200, { choice: winner(ch, s) }); }
    if (p === '/api/vote' && post) { const b = await readBody(req, 600); const d = dev(b.dev), s = +b.s, ch = clean(b.ch, 30), o = b.opt | 0; if (!d || !s || !ch) return send(res, 400, { error: 'bad' }); const blk = blockOf(ch, s); if (!blk?.alts) return send(res, 404, { error: 'no vote on that block' }); if (o < 0 || o > blk.alts.length) return send(res, 400, { error: 'bad option' }); if (Date.now() >= s - 90000) return send(res, 409, { error: 'closed' }); if (s - Date.now() > 3 * 3600e3) return send(res, 409, { error: 'not open yet' }); const v = (S.votes[voteKey(ch, s)] ||= { by: {} }); v.by[d] = o; const t = ymdET(); if (S.votesToday.d !== t) S.votesToday = { d: t, n: 0 }; S.votesToday.n++; markDirty(); return send(res, 200, tally(ch, s)); }
    // requests
    if (p === '/api/requests') { const d = dev(q.get('dev')); const sort = q.get('sort') || 'top'; let rows = S.requests.filter(r => sort === 'done' ? r.status !== 'open' : r.status === 'open'); rows = rows.slice().sort(sort === 'new' ? (a, b) => b.created - a.created : (a, b) => b.votes - a.votes || b.created - a.created).slice(0, 60); return send(res, 200, { rows: rows.map(r => ({ id: r.id, kind: r.kind, title: r.title, note: r.note, votes: r.votes, status: r.status, mine: !!(d && r.by[d]) })) }); }
    if (p === '/api/request' && post) { const b = await readBody(req, 1500); const d = dev(b.dev); const title = clean(b.title, 120); if (!d || title.length < 3 || BAD.test(title + b.note)) return send(res, 400, { error: 'bad request' }); if (!limit('rq:' + d, 86400e3, 5) || !limit('rqi:' + ip(req), 86400e3, 15)) return send(res, 429, { error: 'daily limit' }); if (S.requests.length > 2000) return send(res, 507, { error: 'full' }); const r = { id: crypto.randomBytes(5).toString('hex'), kind: ['title', 'channel', 'archive'].includes(b.kind) ? b.kind : 'title', title, note: clean(b.note, 300), votes: 1, by: { [d]: 1 }, status: 'open', created: Date.now() }; S.requests.push(r); markDirty(); return send(res, 200, { id: r.id }); }
    if (p === '/api/request/vote' && post) { const b = await readBody(req, 300); const d = dev(b.dev); const r = S.requests.find(x => x.id === b.id); if (!d || !r) return send(res, 404, { error: 'no' }); const w = Math.min(2, Math.max(1, b.w | 0)); if (r.by[d]) { r.votes -= r.by[d]; delete r.by[d]; } else { r.by[d] = w; r.votes += w; } markDirty(); return send(res, 200, { votes: r.votes }); }
    // ranks (self-reported, opt-in)
    if (p === '/api/ranks' && !post) { const board = q.get('board') || 'hours'; const key = { hours: 'secs', titles: 'finished', streak: 'best', level: 'level' }[board] || 'secs'; const rows = Object.values(S.ranks).filter(r => r.optIn).sort((a, b) => b[key] - a[key] || b.secs - a.secs).slice(0, 25).map(r => ({ handle: r.handle, secs: r.secs, finished: r.finished, best: r.best, level: r.level })); return send(res, 200, { rows }); }
    if (p === '/api/ranks' && post) { const b = await readBody(req, 600); const d = dev(b.dev); const handle = clean(b.handle, 24).replace(/[^\w\- ]/g, ''); if (!d) return send(res, 400, { error: 'bad' }); if (!b.optIn) { delete S.ranks[d]; markDirty(); return send(res, 200, { ok: 1 }); } if (handle.length < 2 || BAD.test(handle)) return send(res, 400, { error: 'pick another handle' }); if (Object.values(S.ranks).some(r => r.handle.toLowerCase() === handle.toLowerCase() && r !== S.ranks[d])) return send(res, 409, { error: 'handle taken' }); if (Object.keys(S.ranks).length > 5000 && !S.ranks[d]) return send(res, 507, { error: 'full' }); const n = (x, m) => Math.max(0, Math.min(m, +x || 0)); S.ranks[d] = { handle, optIn: true, secs: n(b.secs, 3e7), finished: n(b.finished, 5000), best: n(b.best, 4000), level: n(b.level, 11) || 1, t: Date.now() }; markDirty(); return send(res, 200, { ok: 1 }); }
    // parties
    let m;
    /* ----- title plays (feeds Top Hits) ----- */
    if (p === '/api/play' && post) { const b = await readBody(req, 300); const d = dev(b.dev); const id = clean(b.id, 120); if (!d || !byId.has(id)) return send(res, 400, { error: 'bad' }); const day = ymdET(Date.now()); const k = `${d}|${id}|${day}`; if (S.playSeen?.[k] || !limit('play:' + d, 60000, 30)) return send(res, 200, { ok: true, counted: false }); (S.playSeen ||= {})[k] = 1; const pl = (S.plays ||= {}); pl[id] = (pl[id] || 0) + 1; markDirty(); return send(res, 200, { ok: true, counted: true }); }
    if (p === '/api/plays' && !post) { const top = Object.entries(S.plays || {}).sort((a, b) => b[1] - a[1]).slice(0, 80); return send(res, 200, { top, total: Object.values(S.plays || {}).reduce((a, b) => a + b, 0) }); }
    /* ----- built-in room chat (per channel, SSE) ----- */
    if ((m = p.match(/^\/api\/chat\/([a-z0-9-]{2,24})(\/events)?$/))) {
      const cid = m[1]; if (!chanIds.has(cid)) return send(res, 404, { error: 'no such channel' });
      const cr = chatRoom(cid);
      if (!m[2] && req.method === 'GET') { const since = +new URL(req.url, 'http://x').searchParams.get('since') || 0; return send(res, 200, { msgs: cr.msgs.filter((x) => x.id > since).slice(-60), n: cr.clients.size, last: cr.seq }); }
      if (m[2]) { if (cr.clients.size >= 400) return send(res, 503, { error: 'room full' }); res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store', connection: 'keep-alive', 'x-accel-buffering': 'no' }); const c = { res }; cr.clients.add(c); res.write(`data: ${JSON.stringify({ type: 'init', msgs: cr.msgs.slice(-40), n: cr.clients.size })}\n\n`); chatBcast(cr, { type: 'n', n: cr.clients.size }); const ka = setInterval(() => { try { res.write(': k\n\n'); } catch { } }, 25000); req.on('close', () => { clearInterval(ka); cr.clients.delete(c); chatBcast(cr, { type: 'n', n: cr.clients.size }); }); return; }
      if (post) { const b = await readBody(req, 800); const d = dev(b.dev); const text = clean(b.text, 200).replace(/\s+/g, ' '); const name = clean(b.name, 20).replace(/[^\w\- ]/g, '').trim() || 'Viewer';
        if (!d || !text) return send(res, 400, { error: 'empty' });
        if (!limit('chat:' + d, 4000, 1) || !limit('chatq:' + d, 300000, 25) || !limit('chatip:' + ip(req), 60000, 30)) return send(res, 429, { error: 'Slow down a little.' });
        if (BAD.test(text + name) || /https?:\/\/|www\.|\.(com|net|org|ru|xyz)\b/i.test(text)) return send(res, 400, { error: 'Links and strong language are not allowed here.' });
        if (cr.muted.has(d)) return send(res, 200, { ok: true });
        const msg = { id: ++cr.seq, d: d.slice(0, 6), n: name, t: text, at: Date.now(), lv: Math.max(1, Math.min(11, +b.lv | 0 || 1)) }; cr.msgs.push(msg); if (cr.msgs.length > 120) cr.msgs.splice(0, cr.msgs.length - 120); chatBcast(cr, { type: 'msg', msg }); return send(res, 200, { ok: true }); }
      return send(res, 200, { msgs: cr.msgs.slice(-40), n: cr.clients.size }); }
    if (p === '/api/admin/chat/mute' && post) { if (!isAdmin(req)) return send(res, 401, { error: 'admin key required' }); const b = await readBody(req, 300); const cr = chatRoom(clean(b.ch, 24)); const d6 = clean(b.d, 6); for (const mm of cr.msgs) if (mm.d === d6) mm.t = '[removed]'; chatBcast(cr, { type: 'init', msgs: cr.msgs.slice(-40), n: cr.clients.size }); return send(res, 200, { ok: true }); }
    if (p === '/api/party' && !post) return send(res, 200, { rooms: [...rooms.values()].filter(r => !r.ended && r.clients.size).sort((a, b) => b.clients.size - a.clients.size).slice(0, 24).map(r => ({ code: r.code, name: r.name, item: r.item, viewers: viewersOf(r) })) });
    if (p === '/api/party' && post) { const b = await readBody(req, 600); const d = dev(b.dev); const it = byId.get(b.item); if (!d || !it || it.party === false) return send(res, 400, { error: 'This title cannot be shown in a party.' }); if (rooms.size >= 200 || !limit('pc:' + d, 3600e3, 6)) return send(res, 429, { error: 'too many rooms' }); const name = clean(b.name, 40) || 'Watch party'; if (BAD.test(name)) return send(res, 400, { error: 'bad name' }); const r = { code: code6(), hostKey: crypto.randomBytes(12).toString('hex'), name, item: it.id, playing: false, pos: 0, at: Date.now(), clients: new Set(), peak: 0, joined: new Set(), reactions: 0, created: Date.now(), touched: Date.now(), ended: false }; rooms.set(r.code, r); return send(res, 200, { code: r.code, hostKey: r.hostKey }); }
    if ((m = p.match(/^\/api\/party\/([A-Z0-9]{4,12})(\/(events|ctl|react|report))?$/))) {
      const r = rooms.get(m[1]); if (!r) return send(res, 404, { error: 'gone' }); const act = m[3]; r.touched = Date.now();
      if (!act) return send(res, 200, { code: r.code, name: r.name, item: r.item, state: roomState(r), viewers: viewersOf(r), ended: r.ended });
      if (act === 'report') return send(res, 200, { peak: r.peak, seconds: Math.round(((r.endedAt || Date.now()) - r.created) / 1000), reactions: r.reactions, joined: r.joined.size });
      if (act === 'events') { if (r.clients.size >= 300) return send(res, 503, { error: 'room full' }); res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store', connection: 'keep-alive', 'x-accel-buffering': 'no' }); const c = { res }; r.clients.add(c); const d = dev(q.get('dev')); if (d) r.joined.add(d); r.peak = Math.max(r.peak, r.clients.size); res.write(`data: ${JSON.stringify({ type: 'state', state: roomState(r), viewers: viewersOf(r), t: Date.now() })}\n\n`); bcast(r, { type: 'viewers', viewers: viewersOf(r) }); req.on('close', () => { r.clients.delete(c); bcast(r, { type: 'viewers', viewers: viewersOf(r) }); }); return; }
      if (act === 'react' && post) { const b = await readBody(req, 200); const d = dev(b.dev); if (!d || !['🎬', '😂', '😱', '👏', '❤️', '🔥'].includes(b.e) || !limit('re:' + d, 1000, 4)) return send(res, 200, { ok: 0 }); r.reactions++; bcast(r, { type: 'react', e: b.e }); return send(res, 200, { ok: 1 }); }
      if (act === 'ctl' && post) { const b = await readBody(req, 300); if (!b.hostKey || !safeEq(b.hostKey, r.hostKey)) return send(res, 403, { error: 'host only' }); const t = Date.now(); const cur = r.playing ? r.pos + (t - r.at) / 1000 : r.pos; if (b.action === 'play') { r.pos = Math.max(0, +b.pos || cur); r.playing = true; r.at = t; } else if (b.action === 'pause') { r.pos = Math.max(0, +b.pos || cur); r.playing = false; r.at = t; } else if (b.action === 'seek') { r.pos = Math.max(0, +b.pos || 0); r.at = t; } else if (b.action === 'end') { r.ended = true; r.endedAt = t; bcast(r, { type: 'end' }); return send(res, 200, { ok: 1 }); } else return send(res, 400, { error: 'bad action' }); bcast(r, { type: 'state', state: roomState(r), viewers: viewersOf(r), t }); return send(res, 200, { ok: 1 }); }
      return send(res, 405, { error: 'method' });
    }
    // admin
    if (p.startsWith('/api/admin/')) {
      if (!ADMIN_KEY) return send(res, 503, { error: 'admin disabled: MF_ADMIN_KEY not set' }); if (!limit('adm:' + ip(req), 60000, 30)) return send(res, 429, { error: 'slow' }); if (!isAdmin(req)) return send(res, 401, { error: 'bad key' });
      if (p === '/api/admin/status') { const v = viewersByCh(); return send(res, 200, { viewers: v.total, parties: [...rooms.values()].filter(r => !r.ended).length, votes: S.votesToday.d === ymdET() ? S.votesToday.n : 0, requests: S.requests.filter(r => r.status === 'open').length, curator: { ...S.curator, days: lineupDays() }, mediaerr: Object.entries(S.mediaerr).sort((a, b) => b[1] - a[1]).slice(0, 15).map(([id, n]) => ({ id, n })) }); }
      if (p === '/api/admin/theme' && post) { const b = await readBody(req, 300); const id = clean(b.id, 40); if (!/^[a-z0-9-]+$/.test(id) || !fs.existsSync(path.join(ROOT, 'themes', id + '.json'))) return send(res, 400, { error: 'unknown theme' }); if (b.revert) { S.theme = { active: id, previous: S.theme.active, at: Date.now() }; } else if (id !== S.theme.active) S.theme = { active: id, previous: S.theme.active, at: Date.now() }; markDirty(); return send(res, 200, S.theme); }
      if (p === '/api/admin/curate' && post) { runCurator('manual'); return send(res, 200, { started: !curatorBusy ? false : true }); }
      if (p === '/api/admin/request' && post) { const b = await readBody(req, 300); const r = S.requests.find(x => x.id === b.id); if (!r) return send(res, 404, { error: 'no' }); r.status = clean(b.status, 20) || 'open'; markDirty(); return send(res, 200, { ok: 1 }); }
    }
    return send(res, 404, { error: 'not found' });
  } catch (e) { if (!res.headersSent) send(res, e.message === 'too large' ? 413 : 400, { error: e.message }); else try { res.end(); } catch { } }
});
server.keepAliveTimeout = 65000; server.requestTimeout = 0; server.headersTimeout = 20000;
server.listen(PORT, HOST, () => console.log(`ManeFrame on ${HOST}:${PORT} · root ${ROOT} · admin ${ADMIN_KEY ? 'enabled' : 'DISABLED'}`));
const bye = () => { try { fs.writeFileSync(STATE_FILE, JSON.stringify(S)); } catch { } process.exit(0); }; process.on('SIGTERM', bye); process.on('SIGINT', bye);
