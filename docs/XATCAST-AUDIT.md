# XatCast audit (for ManeFrame v1)

Audited Nov 25, 2026. **Read-only.** XatCast is not modified, redeployed or restarted by any of this.

## Where the code actually is
- Not a repo called `xatcast`, and not on GitHub Pages. The code is the private repo `charlesanthonyleone/xatvision` (local checkout `/workspace/xv-sched`, copy at `/workspace/maneframe/xatcast-src/`, minus node_modules, .git and screenshots).
- Runtime: Node 24 (TypeScript run directly) serving the static player *and* the API from one process (`src/server.ts`, 206 dense lines). Contabo `/opt/xatvision`, compose project `xatvision`: `app` (1 CPU / 1 GB, read-only fs), `postgres:16` (0.5 CPU / 512 MB), `llama-gw` (socat relay to host-only llama-server, Qwen2.5-3B), `caddy` (TLS for tv.xatmarket.com **and** maps.xatmarket.com).
- Deploy: `scripts/pass.sh` = tsc → validate → contentcheck → commit → rebase → `tar | scp` to Contabo → `docker compose up -d --build app` → browser QA (chtest/playtest) → gaptest → admincheck → routecheck → push.
- Production API checked (GET only): 29 channels, 3,188 catalogue items, `/healthz` reports 0 rule violations, API latency about 130 ms.

## How I read it
Five passes, each with a different goal. I want to be straight that passes 2-5 were targeted, not 5 full line-by-line reads of every file. The vendored libraries (three.js, astronomy.js, Sky.js, Water.js, qrcode.js, bip39) are not reviewed.
1. **Structure:** every file in `src/`, `public/`, `scripts/`, plus the Caddy, compose and Dockerfile config and the data files.
2. **Playback and clock:** `schedule.ts`, `stations.ts`, `rules.ts`, and the `app.js` render/load/filler/volume/PiP/cast paths.
3. **Social, live and official:** `social.ts`, `social.js`, `xcid.js`, `livedir.ts`, `official.ts`, rooms/SSE/skip/vote/request in `server.ts`, `db.ts`.
4. **Rendered UI:** headless-Chrome screenshots of the live site at 1440 and 390, console errors, plus the CSS/HTML for header, strip and chat.
5. **Data and rights:** the full production catalogue (3,188 items) checked against a brand-safety and rights regex, plus per-station counts and durations.

## Feature inventory: how it works → what's weak

| # | Feature | How it works | Weakness |
|---|---|---|---|
| 1 | **Channels** | 16 PD stations in `stations.ts` (art, war, sports, music, comedy, sci-fi, news, classics, nature, space, americana, atlas, flight, wild, poster, botanica) plus farm, harbor, rails, health and firehouse; each has a colour and a 24h "grid" function → SlotType. 8 official channels (Pathé, NFB, MLB Vault, NFL/XFL, INDYCAR/NASCAR, MLS, NHL, LoL) are in `official.ts`. | Channel list is hard-coded in TS in 3 places (stations, official, client). Grids are cable-clone formulas, so there are no editorial "nights". |
| 2 | **Broadcast clock** | `Scheduler.day()` builds each ET day deterministically (seeded shuffle, `hash(station+date)`), chaining Mon→Sun, with a 4-week rotation from 5 Jan 2026. Everyone sees the same item at the same second. Client fetches `/api/now`, computes skew, seeks `#t=offset`. | **Not curated, just shuffled.** The same 4-week loop repeats forever. No discovery, no topics, no daily freshness. Schedule is code, not data, so it can't be edited, previewed or published ahead. A cache key bug class is possible at DST (they wrote `schedsweep` to catch it). |
| 3 | **Playback engine** | `<video>` with the IA mp4. Watchdog: if currentTime stalls 4×5 s it reloads at the live offset. On error it retries twice, then swaps `_512kb.mp4` → full mp4, then `/api/filler` picks a random item from the same station until the slot ends. `loadNoCut` lets a file finish up to 15 min after its slot. SMPTE "technical difficulties" slate. | Fallback is a random filler from the same station, with no ad logic and no premiere logic. IA throttling is the main risk and there is no mirror. No quality ladder, no preload of the next item, so hard cuts. |
| 4 | **Sound/volume** | Autoplay muted → "Turn on sound" prompt (dismissible, remembered); slider + mute, stored in localStorage; `stopAll()` pauses and strips every media element on channel change, so there is no audio overlap. | Good. One media element at a time. YouTube path has its own volume bridge, which is the only place overlap could occur. |
| 5 | **Channel strip + Channels/Guide dropdowns** | `#stations` buttons, each with a generated Saturn SVG and now-playing line; two header dropdowns (`ddch`, `ddgd`). "My channels" lets you reorder and hide; keys 1-9 follow your order. | Strip is a horizontal scroll with no hint of what's off-screen. On 390 px the controls bar overflows and is clipped (seen in screenshot). With 29 channels the strip needs grouping. |
| 6 | **Guide** | `/guide`: 6 h-wide grid, 300 px/hour, per station, programme detail popover, "Watch now", reminders (`remind.js`: local notification 5 min before + .ics). | The grid is a flat table of 29 rows × 48 h with no sections. No fact/theory labels, no ad-break markers, no premieres. |
| 7 | **Chat** | xat `Flirt` group embedded in an `<iframe src="https://xat.com/embed/chat.php#id=4&gn=Flirt" width=650 height=486>` beside the player (desktop) and in a pane on mobile; hide-able (C key); pop-out. | Third-party embed. It is blank in headless Chrome and logged a 403 plus an X-Frame-Options refusal for `https://xat.com/`. There is no fallback UI when it doesn't load. Fixed 650×486 intrinsic size. The app cannot read chat messages, so chat-voting can't be done via chat. |
| 8 | **Together rooms** | `?room=CODE` (random 6-char). SSE hub (`/api/live`), presence list with random adjective-noun nicknames, per-channel emoji reactions. Rooms follow the channel (`/api/room/tune`). Friends: device ECDSA/ECDH keys in IndexedDB, QR/link key exchange, encrypted mailbox relay (blobs ≤14 days). Screen share: signed-in host → up to 8 viewers, WebRTC P2P star, rights-confirm, report/takedown/strikes/bans. | Rooms are channel-tuning only. You can't pick a title, and there is no synced pause/play, no licence flag, and no registered viewer count. In-memory only (lost on restart). P2P star won't scale past ~8. |
| 9 | **Live viewers** | `/api/beat` 30 s per-tab heartbeat → in-memory counts (90 s expiry) + batched `beats` table; SSE `/api/occupancy` in the eye widget (`live-viewers.js`). | In-memory, so counts reset on deploy. Fine at tiny scale. |
| 10 | **Vote to skip / Movie Night vote** | Skip: 5 device votes → admin sees a Skip control (viewers never skip). Movie Night: pick tomorrow's 8 PM film among 4 candidates; tally in Postgres; frozen at ET midnight. | Voting only for one 8 PM slot. Skip votes are in RAM. |
| 11 | **Sports/official** | YouTube IFrame API for owner-permitted channels; live detection by scraping `/live` (no key); `embedcheck.py` blocks embeds that disable embedding; replays from `yt-sports.json`; fallback = paired local PD station after a few misses. | Scraping `/live` is brittle. NFL/FIFA block embeds. A different volume/overlap path (see 4). |
| 12 | **Live Directory** (`/live`) | `livedir.ts` health-checks free sources every 15 min (YouTube owner channels that are live now and embeddable, radio streams via Radio-Browser that must answer with audio, podcasts via RSS, IA PD/CC movies via the archive.org embed). Dead entries are hidden. | Large and impressive, but it is a separate page that isn't connected to the TV or guide. |
| 13 | **Saving** | `ui.js` + `xcid.js`: save channels and items with source+licence+file; stored AES-GCM encrypted in IndexedDB; optional sync of ciphertext to an account (12-word recovery phrase). | Strong crypto, weak product: a flat list. There is no progress, no checklist and no collection concept. |
| 14 | **Accounts** | Passkeys (WebAuthn verified in-house), Leone ID (ES256 id_token verified in-house), sessions in Postgres. | In-house WebAuthn verification is a risk. Optional, so fine. ManeFrame keeps only the hook. |
| 15 | **PiP** | `requestPictureInPicture` on the `<video>`; webkit presentation-mode fallback; toasts explaining that YouTube and stills can't PiP. | Works only for local video. |
| 16 | **Chromecast** | Cast SDK; loads the current item with `currentTime = live offset`. YouTube channels open on YouTube. | Cast receives a single item, then goes stale when the slot changes unless `castLoad()` is re-run (it is, on `load()`). iOS gets AirPlay advice only. |
| 17 | **Clips** | Timestamped share links `?clip=ID&a=&b=`. | Clips of YouTube items link out. No clip rendering. |
| 18 | **Sleep timer, key shortcuts, theater, fullscreen, lower-third, trivia** | `app.js`/`ui.js`. Trivia from archive metadata only. | Trivia is metadata-only, so thin. |
| 19 | **Streaks/badges** | `badges.js`, localStorage only. | Streak only. No XP rewards or achievements beyond that. |
| 20 | **Stats page** | `stats.html` + `/api/admin/stats`: byStation minutes from `beats`, top items, requests; admin-token gated. | Private and fine. Not user-visible. |
| 21 | **Viewer requests** | `/api/request` honeypot + 2.5 s timing + rate-limit; IA links only; admin review. | Good pattern. ManeFrame reuses honeypot/timing/rate limit. |
| 22 | **Rights/QA** | `rules.ts` per-channel regex+year+licence rules; `/healthz` returns 503 on any violation; `contentcheck`, `rightscheck`, `embedcheck`, `gaptest`, `schedsweep`, `routecheck`, `qa_browser`. | Excellent gates, and ManeFrame keeps the idea. **Rights gap:** the production catalogue contains Betty Boop (≈20 cartoons), Popeye (5), Felix, Looney Tunes "Daffy the Commando" (Warner, 1943), Disney's "The Spirit of '43", Superman 1941, and Bell System science films, all tagged "Public Domain" from IA's uploader declaration. Betty Boop and Popeye are active trademarks and several of those shorts are likely still under renewed copyright. ManeFrame quarantines all of these by default. |
| 23 | **PWA** | Service worker caches shell only; manifest; store/android + ios wrappers. | `sw.js` shell list is hand-maintained (stale-list risk). |
| 24 | **Background scene** | three.js lake: real sky over NY via astronomy-engine, Yale star catalogue, ESO Milky Way (CC BY), Water shader. | Beautiful but heavy (687 KB three + Sky + Water + 7k-line Milky Way WebP) and always on, so it competes with the video for GPU on phones. Brand "Xat" is hard-wired. |
| 25 | **Brand** | `src/brand.ts` + `/brand.js` | Not actually the single source: 7 hard-coded "XatCast" strings in index.html alone; titles in 13 pages. The credits page once said "XatVision". |
| 26 | **Ads** | None. `privacy.html` says no ads. | No monetisation path at all. |
| 27 | **Infra/security** | CORS `*` on every JSON response (2 places), IP hashed in RAM only, no access logs, read-only container fs, admin Bearer token from env. | Stateful bits (votes, rooms, skips) are in RAM or Postgres in the app container. The app is one process: one slow/blocked event loop = 502 (it OOM-killed at 1 GB on Nov 3). |

## Flaws that matter most for ManeFrame (what "5x better" has to fix)
1. The TV is shuffled, not curated. There's no daily freshness and no editorial voice. → **Daily curator** produces immutable day files with themed nights, host intros, context cards.
2. Schedules are code. → **Lineups are data** (JSON per channel per day), so they can be published ahead, reviewed, locked, pinned.
3. No ads. → TV-style ad pods on the clock, VAST/IMA-ready player hook, display slots, sponsorships, ads.txt, config-driven.
4. Catalogue is invisible. Items only exist as airings. → Title pages, search, eras, collections, progress, checklists.
5. Rights risk. → Per-item rights basis + tier, deny-list quarantine, review flag, visible "Why this is public domain".
6. Layout: mobile controls clip, 29-channel strip is an undifferentiated scroll, the guide is a flat wall. → Grouped strip, a mobile-first layout, a sectioned guide.
7. Chat embed has no fallback and can't be read. → Same xat embed, but with a fallback pane and a pop-out, plus ManeFrame's own vote bar beside it.
8. Together rooms can't pick titles or sync playback, and have no licence flag. → Watch parties: pick a title, synced clock, per-title `groupViewing` flag, registered viewer count.
9. Heavy always-on 3D background. → Lightweight canvas ocean/starfield that pauses when the tab is hidden or the user prefers reduced motion.
10. Brand/theme not centralised. → `brand.json` + `themes/*.json` applied by CSS variables.

## What ManeFrame keeps from XatCast (proven)
Deterministic shared clock, offset seek, stall watchdog, filler-on-error, `loadNoCut`, one-media-element rule, volume persistence, honeypot+timing+rate-limit pattern, rights gates, IA sources + attribution, PWA shell, Saturn planets, Channels/Guide dropdowns, the always-visible channel strip, xat chat beside the player, sleep timer/keys/PiP/Cast.

## Data carried over (read-only copy)
`/workspace/maneframe/xatcast-src/data/prod-catalog.json`: the public catalogue API, fetched station by station: 3,188 items, 2,000-odd of them video/audio. Items on the deny-list are quarantined, and everything else is re-checked before it airs.
