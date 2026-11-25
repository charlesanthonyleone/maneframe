// Backdrop: an original night-ocean scene. Independently twinkling multicolour stars, a photographic NASA moon (DOM layer) with a glint path on the water,
// layered waves, a distant ringed planet, optional snow. Cheap on purpose (canvas 2D drawn at reduced resolution, ~24 fps, pauses when hidden or reduced motion).
let cv, ctx, W = 0, H = 0, dpr = 1, cfg = null, stars = [], flakes = [], raf = 0, last = 0, t0 = performance.now(), running = false;
const reduce = matchMedia('(prefers-reduced-motion: reduce)');
const rnd = (a, b) => a + Math.random() * (b - a);
function seed() {
  stars = Array.from({ length: Math.round((cfg.stars?.count ?? 200) * Math.min(1.6, W / 1200 + .3)) }, () => ({ x: Math.random(), y: Math.random() * .62, r: rnd(.35, 1.5), p: rnd(0, 6.28), s: rnd(.4, 2.4), c: cfg.stars.palette[Math.random() * cfg.stars.palette.length | 0], a: rnd(.35, 1) }));
  flakes = cfg.snow ? Array.from({ length: Math.round(W / 14) }, () => ({ x: Math.random(), y: Math.random(), r: rnd(.8, 2.6), v: rnd(.02, .07), d: rnd(-.01, .01), p: rnd(0, 6) })) : [];
}
function resize() { W = innerWidth; H = innerHeight; dpr = W > 1100 ? .5 : W > 700 ? .65 : .8; /* soft backdrop: draw small, let the browser scale it up. Keeps CPU/GPU cost low on weak devices. */ cv.width = W * dpr; cv.height = H * dpr; cv.style.width = W + 'px'; cv.style.height = H + 'px'; ctx.setTransform(dpr, 0, 0, dpr, 0, 0); if (cfg) seed(); draw(0); placeMoon(); }
// The moon is a real photograph (NASA/JPL Galileo, public domain; see docs/CREDITS.md), laid over the canvas as a DOM element so it stays sharp
// even though the canvas is drawn small. The canvas keeps the stars, the water and the glint path under the moon's position (MX, MY).
let MX = 0, MY = 0, MR = 40, moonEl = null;
function placeMoon() {
  const wide = W >= 1100; MX = W * (wide ? .9 : .8); MY = H * (wide ? .27 : .19); /* wide screens: in the free margin beside the TV frame */ MR = Math.max(44, Math.min(96, Math.min(W, H) * .078));
  if (!moonEl) { moonEl = document.createElement('div'); moonEl.id = 'moon'; moonEl.setAttribute('aria-hidden', 'true');
    moonEl.innerHTML = '<div class="mi"><img alt="" decoding="async" draggable="false" src="/assets/moon/moon-512.webp" srcset="/assets/moon/moon-256.webp 256w, /assets/moon/moon-512.webp 512w, /assets/moon/moon-1024.webp 1024w"></div>'; cv.after(moonEl); }
  const d = MR * 2; moonEl.style.setProperty('--d', d + 'px'); moonEl.style.setProperty('--x', (MX - MR) + 'px'); moonEl.style.setProperty('--y', (MY - MR) + 'px');
  moonEl.querySelector('img').sizes = d + 'px'; moonEl.style.display = cfg && cfg.moon ? '' : 'none';
}
const hx = (h, a = 1) => { const n = parseInt(h.slice(1), 16); return `rgba(${n >> 16},${n >> 8 & 255},${n & 255},${a})`; };
function draw(t) {
  if (!cfg) return; const hz = H * .6; const g = ctx.createLinearGradient(0, 0, 0, hz); g.addColorStop(0, cfg.sky[0]); g.addColorStop(.6, cfg.sky[1]); g.addColorStop(1, cfg.sky[2]); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  const mx = MX, my = MY, mr = MR;
  // distant ringed planet
  { const px = W * .16, py = H * .24, pr = Math.max(34, Math.min(W, H) * .085); ctx.save(); ctx.globalAlpha = .55; ctx.translate(px, py); ctx.rotate(-.38);
    ctx.strokeStyle = hx(cfg.water.glint, .25); ctx.lineWidth = pr * .13; ctx.beginPath(); ctx.ellipse(0, 0, pr * 1.9, pr * .42, 0, Math.PI, 2 * Math.PI); ctx.stroke();
    const pg = ctx.createRadialGradient(-pr * .35, -pr * .35, pr * .1, 0, 0, pr); pg.addColorStop(0, hx(cfg.water.glint, .55)); pg.addColorStop(.55, hx(cfg.water.top, .9)); pg.addColorStop(1, 'rgba(2,6,14,.95)'); ctx.fillStyle = pg; ctx.beginPath(); ctx.arc(0, 0, pr, 0, 7); ctx.fill();
    ctx.strokeStyle = hx(cfg.water.glint, .38); ctx.lineWidth = pr * .13; ctx.beginPath(); ctx.ellipse(0, 0, pr * 1.9, pr * .42, 0, 0, Math.PI); ctx.stroke(); ctx.restore(); }
  // stars: each twinkles on its own phase and speed
  for (const s of stars) { const tw = .55 + .45 * Math.sin(t * s.s + s.p); ctx.globalAlpha = s.a * tw; ctx.fillStyle = s.c; const x = s.x * W, y = s.y * H; ctx.beginPath(); ctx.arc(x, y, s.r, 0, 7); ctx.fill(); if (s.r > 1.15 && tw > .85) { ctx.globalAlpha = s.a * .35; ctx.fillRect(x - s.r * 3, y - .4, s.r * 6, .8); ctx.fillRect(x - .4, y - s.r * 3, .8, s.r * 6); } }
  ctx.globalAlpha = 1;
  // ocean
  const wg = ctx.createLinearGradient(0, hz, 0, H); wg.addColorStop(0, cfg.water.top); wg.addColorStop(1, cfg.water.bottom); ctx.fillStyle = wg; ctx.fillRect(0, hz, W, H - hz);
  const hg = ctx.createLinearGradient(0, hz - 40, 0, hz + 30); hg.addColorStop(0, 'rgba(255,255,255,0)'); hg.addColorStop(.55, hx(cfg.water.glint, .16)); hg.addColorStop(1, 'rgba(255,255,255,0)'); ctx.fillStyle = hg; ctx.fillRect(0, hz - 40, W, 70);
  // moon glint path: many small crests that each shimmer independently
  if (cfg.moon) { for (let i = 0; i < 70; i++) { const k = i / 70, y = hz + 6 + k * k * (H - hz) * .9; const spread = (8 + k * 150); const x = mx + Math.sin(i * 12.9898 + t * .6 + k * 9) * spread * .45; const w = 10 + k * 70; const a = (.5 - k * .35) * (.35 + .65 * Math.abs(Math.sin(t * (1.1 + (i % 7) * .22) + i))); ctx.fillStyle = hx(cfg.moonColor, a * .6); ctx.fillRect(x - w / 2, y, w, 1 + k * 1.8); } }
  for (let L = 0; L < 5; L++) { const y0 = hz + 10 + L * (H - hz) / 5.2; const amp = 1.2 + L * 1.3, k = .004 - L * .0004, sp = .35 + L * .12; ctx.beginPath(); ctx.moveTo(0, H); for (let x = 0; x <= W; x += 8) ctx.lineTo(x, y0 + Math.sin(x * k + t * sp + L) * amp + Math.sin(x * k * 2.3 - t * sp * 1.3) * amp * .5); ctx.lineTo(W, H); ctx.closePath(); ctx.fillStyle = hx(cfg.water.glint, .02 + L * .004); ctx.fill(); ctx.strokeStyle = hx(cfg.water.glint, .05 + L * .01); ctx.lineWidth = 1; ctx.stroke(); }
  if (flakes.length) { ctx.fillStyle = '#fff'; for (const f of flakes) { const y = ((f.y + t * f.v) % 1) * H, x = ((f.x + Math.sin(t * .4 + f.p) * .01 + t * f.d) % 1 + 1) % 1 * W; ctx.globalAlpha = .35 + f.r / 5; ctx.beginPath(); ctx.arc(x, y, f.r, 0, 7); ctx.fill(); } ctx.globalAlpha = 1; }
}
function loop(ts) { raf = requestAnimationFrame(loop); if (ts - last < 42) return; last = ts; draw((ts - t0) / 1000); }
export function startSky(canvas) { cv = canvas; ctx = cv.getContext('2d', { alpha: false }); addEventListener('resize', resize); document.addEventListener('visibilitychange', () => { document.hidden ? stop() : play(); }); reduce.addEventListener?.('change', () => (reduce.matches ? stop() : play())); resize(); }
function play() { if (running || reduce.matches || document.hidden || !cfg) return; running = true; raf = requestAnimationFrame(loop); }
function stop() { running = false; cancelAnimationFrame(raf); }
export function setBackdrop(b) { cfg = b; seed(); if (cv && W) placeMoon(); draw(0); stop(); play(); }
