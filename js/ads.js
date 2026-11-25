// Ad infrastructure. Everything is driven by /ads.json. Until a network tag is filled in, house ads run (placeholders for sponsors).
// TV breaks: IMA SDK (Google Ad Manager / AdSense for Video) → built-in VAST player (any SSP) → house ads. Display slots: AdSense / GAM → house.
import { $, esc, store, clock, uid, toast } from './util.js';
import { D } from './data.js';
import { crest } from './art.js';
import { now } from './lineup.js';
const cfg = () => D.ads;
export const consent = () => store.get('mf.consent', { personalized: false, decided: false });
export const setConsent = (v) => store.set('mf.consent', { ...v, decided: true });
let imaLoad = null;
const loadIMA = () => imaLoad ||= new Promise((res, rej) => { const s = document.createElement('script'); s.src = cfg().networks.ima.sdk; s.onload = () => res(window.google?.ima); s.onerror = () => rej(new Error('IMA blocked')); document.head.appendChild(s); setTimeout(() => rej(new Error('IMA timeout')), 6000); });
const houseCard = (h, extra = '') => `<a class="house" style="--hue:${h.hue}" href="${esc(h.url)}" ${/^https?:|^mailto:/.test(h.url) ? 'target="_blank" rel="noopener sponsored"' : ''}>${crest(40)}<span class="hk">${esc(h.kicker)}</span><b class="ht">${esc(h.title)}</b><span class="hb">${esc(h.body)}</span><span class="hc">${esc(h.cta)} →</span>${extra}</a>`;
export function sponsorFor(channel, night) { const s = cfg().sponsorships; return (night && s.nights.find(n => n.night === night && (!n.channel || n.channel === channel))) || s.channels.find(c => c.channel === channel) || null; }
export function breaksEnabledFor(ch) { const c = cfg(); return c.enabled && c.break.tiers[ch.adTier]; }
let sess = 0;
/** Run an ad break inside `host` until the shared clock reaches endMs. Returns a stop() function. */
export function runBreak(host, endMs, ctx) {
  const run = ++sess; const A = cfg(); const spot = A.break.spotSeconds; let stopped = false; const cleanup = []; const alive = () => !stopped && run === sess;
  host.innerHTML = `<div class="adbreak"><div class="abh"><span class="abl">Ad break</span><span class="abc" id="abcount"></span><span class="abx" id="abinfo"></span></div><div class="abstage" id="abstage"></div><div class="abfoot"><span>${esc(ctx.channelName)}</span><span id="abback"></span></div></div>`; host.hidden = false;
  const stage = $('#abstage', host), cnt = $('#abcount', host), info = $('#abinfo', host), back = $('#abback', host);
  const tick = setInterval(() => { const left = (endMs - now()) / 1000; cnt.textContent = left > 0 ? `Back in ${clock(left)}` : ''; back.textContent = ''; }, 250); cleanup.push(() => clearInterval(tick));
  const houseLoop = async (fromIdx = 0) => { const list = A.house; let i = fromIdx; while (alive() && now() < endMs - 1500) { const h = list[i % list.length]; const left = Math.min(spot, (endMs - now()) / 1000); stage.innerHTML = `<div class="hslot">${houseCard(h)}</div>`; info.textContent = `Ad ${Math.min(i + 1, A.break.spots)} of ${A.break.spots} · ${A.houseAds.label}`; i++; if (i > A.break.spots + 1 && left > 12) { stage.innerHTML = `<div class="hslot slate"><div class="sl">${crest(54)}<b>${esc(D.brand.name)}</b><span>Back in a moment</span></div></div>`; info.textContent = ''; } await new Promise(r => { const t = setTimeout(r, Math.max(2000, left * 1000)); cleanup.push(() => clearTimeout(t)); }); if (i >= A.break.spots) { stage.innerHTML = `<div class="hslot slate"><div class="sl">${crest(54)}<b>${esc(D.brand.name)}</b><span>Back in a moment</span></div></div>`; info.textContent = ''; return; } } };
  (async () => {
    const n = A.networks; let played = false;
    try {
      if (n.ima.enabled && (n.ima.adTagUrl || n.ima.useTest)) played = await runIMA(stage, info, n.ima.adTagUrl || n.ima.testTagUrl, endMs, alive, cleanup);
      else if (n.vast.enabled && n.vast.tagUrl) played = await runVAST(stage, info, n.vast.tagUrl, endMs, alive, cleanup);
    } catch (e) { console.warn('ad provider failed, house fallback:', e.message); }
    if (alive()) await houseLoop(played ? A.break.spots - 1 : 0);
  })();
  return () => { stopped = true; cleanup.forEach(f => { try { f(); } catch { } }); host.hidden = true; host.innerHTML = ''; };
}
const ping = (u) => { try { const i = new Image(); i.src = u; } catch { } };
async function vastFetch(url, depth = 0) {
  const t = url.replace('[TIMESTAMP]', Date.now()).replace('[CACHEBUSTER]', Math.random().toString().slice(2));
  const txt = await (await fetch(t, { credentials: 'omit' })).text(); const doc = new DOMParser().parseFromString(txt, 'text/xml');
  const wrap = doc.querySelector('Wrapper VASTAdTagURI'); if (wrap && depth < 3) { const inner = await vastFetch(wrap.textContent.trim(), depth + 1); inner.imp.push(...[...doc.querySelectorAll('Impression')].map(x => x.textContent.trim())); return inner; }
  const files = [...doc.querySelectorAll('MediaFile')].filter(m => /video\/mp4/.test(m.getAttribute('type') || '')).map(m => ({ u: m.textContent.trim(), h: +m.getAttribute('height') || 0 })).sort((a, b) => Math.abs(a.h - 480) - Math.abs(b.h - 480));
  if (!files.length) throw new Error('no playable creative');
  const ev = {}; doc.querySelectorAll('Tracking').forEach(t => (ev[t.getAttribute('event')] ||= []).push(t.textContent.trim()));
  return { file: files[0].u, imp: [...doc.querySelectorAll('Impression')].map(x => x.textContent.trim()), ev, click: doc.querySelector('ClickThrough')?.textContent.trim(), err: [...doc.querySelectorAll('Error')].map(x => x.textContent.trim()), skip: doc.querySelector('Linear')?.getAttribute('skipoffset') };
}
async function runVAST(stage, info, tag, endMs, alive, cleanup) {
  const v = await vastFetch(tag); if (!alive()) return false;
  stage.innerHTML = `<video class="advid" playsinline muted autoplay></video>${v.click ? `<a class="adlearn" target="_blank" rel="noopener sponsored" href="${esc(v.click)}">Learn more</a>` : ''}`;
  const el = $('video', stage); el.src = v.file; el.muted = !$('#vol')?.value || document.documentElement.dataset.muted === '1'; cleanup.push(() => { el.pause(); el.removeAttribute('src'); el.load(); });
  const fired = new Set(); const fire = (n) => { if (fired.has(n)) return; fired.add(n); (v.ev[n] || []).forEach(ping); };
  await new Promise((res) => { el.onplaying = () => { v.imp.forEach(ping); fire('start'); }; el.ontimeupdate = () => { const p = el.currentTime / (el.duration || 1); if (p > .25) fire('firstQuartile'); if (p > .5) fire('midpoint'); if (p > .75) fire('thirdQuartile'); info.textContent = `Ad · ${clock((el.duration || 0) - el.currentTime)}`; if (now() >= endMs - 300) res(); }; el.onended = () => { fire('complete'); res(); }; el.onerror = () => { v.err.forEach(ping); res(); }; el.play().catch(() => res()); });
  return fired.has('complete');
}
/** Google Ad Manager / AdSense-for-video tags want honest signals: page URL, correlator, and whether the player is muted (vpmute). plcmt=2 = accompanying content (a live TV channel the viewer tuned, not a clicked video). */
export function decorateTag(tag) { try { const u = new URL(tag); if (!/doubleclick\.net|googleadservices|googlesyndication/.test(u.hostname)) return tag; const q = u.searchParams; const muted = document.documentElement.dataset.muted !== '0'; q.set('correlator', String(Date.now())); if (!q.has('description_url')) q.set('description_url', location.origin + '/'); q.set('vpmute', muted ? '1' : '0'); if (!q.has('plcmt')) q.set('plcmt', '2'); q.set('vpa', 'auto'); if (!consent().personalized) q.set('npa', '1'); return u.toString(); } catch { return tag; } }
async function runIMA(stage, info, tag, endMs, alive, cleanup) {
  tag = decorateTag(tag);
  const ima = await loadIMA(); if (!ima || !alive()) return false; if (!consent().personalized) { try { ima.settings.setNonPersonalizedAd(ima.ImaSdkSettings?.NonPersonalizedAd?.BLOCK ?? 1); } catch { } }
  stage.innerHTML = `<div class="imac" id="imac"></div><video class="advid" id="imav" playsinline muted></video>`; const c = $('#imac', stage), v = $('#imav', stage);
  const adc = new ima.AdDisplayContainer(c, v); adc.initialize(); const loader = new ima.AdsLoader(adc); const req = new ima.AdsRequest(); req.adTagUrl = tag; req.linearAdSlotWidth = stage.clientWidth || 640; req.linearAdSlotHeight = stage.clientHeight || 360;
  return new Promise((res) => { let mgr; const done = (ok) => { try { mgr?.destroy(); } catch { } res(ok); }; cleanup.push(() => { try { mgr?.destroy(); } catch { } });
    loader.addEventListener(ima.AdsManagerLoadedEvent.Type.ADS_MANAGER_LOADED, (e) => { mgr = e.getAdsManager(v); mgr.addEventListener(ima.AdErrorEvent.Type.AD_ERROR, (ev) => { console.warn('IMA mgr error', ev.getError?.().getMessage?.()); done(false); }); mgr.addEventListener(ima.AdEvent.Type.ALL_ADS_COMPLETED, () => done(true)); mgr.addEventListener(ima.AdEvent.Type.STARTED, () => { info.textContent = 'Ad'; }); try { mgr.init(req.linearAdSlotWidth, req.linearAdSlotHeight, ima.ViewMode.NORMAL); mgr.start(); } catch { done(false); } }, false);
    loader.addEventListener(ima.AdErrorEvent.Type.AD_ERROR, (ev) => { console.warn('IMA ad error', ev.getError?.().getMessage?.()); done(false); }, false); loader.requestAds(req); const t = setInterval(() => { if (now() >= endMs - 300) { clearInterval(t); done(true); } }, 300); cleanup.push(() => clearInterval(t)); });
}
/** Display slot HTML (fixed size to avoid layout shift). name must exist in ads.json slots. */
export function slot(name, extraClass = '') {
  const A = cfg(); const s = A.slots[name]; if (!s || !A.enabled || !A.display?.enabled) return '';
  const id = uid('ad'); const [w, h] = s.size, [mw, mh] = s.mobile;
  const content = A.networks.adsense.enabled && A.networks.adsense.client ? `<ins class="adsbygoogle" style="display:inline-block;width:${w}px;height:${h}px" data-ad-client="${esc(A.networks.adsense.client)}" data-ad-slot="${esc(A.networks.adsense.slots?.[name] || '')}"></ins>`
    : (A.houseAds.enabled ? houseCard(A.house[(name.length + id.length) % A.house.length]) : '');
  if (A.networks.adsense.enabled) queueMicrotask(() => { try { (window.adsbygoogle = window.adsbygoogle || []).push({}); } catch { } });
  return `<aside class="adslot ${extraClass}" data-slot="${esc(name)}" style="--w:${w}px;--h:${h}px;--mw:${mw}px;--mh:${mh}px" aria-label="Advertisement"><span class="adtag">${esc(A.houseAds.label)}</span><div class="adbox">${content}</div></aside>`;
}
export async function initAdSense() { const a = cfg().networks.adsense; if (!a.enabled || !a.client) return; const s = document.createElement('script'); s.async = true; s.crossOrigin = 'anonymous'; s.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(a.client)}`; document.head.appendChild(s); }
