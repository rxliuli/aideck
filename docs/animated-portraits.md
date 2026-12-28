# Animated Cel-Shaded SSR Portraits — Assets & Delivery

All 6 coding-agent characters (`claude`, `gemini`, `gpt`, `grok`, `deepseek`, `qwen`) now ship with subtle, seamless 4-second cel-shaded animated portrait loops served directly via **Cloudflare Workers Static Assets** — no separate R2 bucket required, and **0 KB** added to the `npx aideck` npm tarball.

---

## 1. Per-Character Asset Inventory

- **Generator**: Google Flow — *Animate Image* (Omni 1.2 Flash, 12 credits/character)
- **Standardized `ffmpeg` spec**:
  - Seamless ping-pong loop: `0.0s → 2.0s → 0.0s` (dropping duplicate turnaround frame) → **3.96s @ 24 fps** (`95` frames), first frame aligned with static `.jpg` poster.
  - Aspect & resolution: `720×1080` crop → `540×810` (2:3 matching static JPGs, `1.34×` over the `404px` desktop card width).
  - Codec: Single-format muted H.264 High (`yuv420p`, `-preset slow -crf 24 -tune animation -movflags +faststart`, `-an`) — universal playback across Chrome, Safari/iOS, Firefox, and Edge without duplicating files as WebM.

| Character | Static JPG (`1024×1536`) | Animated MP4 (`540×810`, 3.96s) | Visual Motion Summary |
| --- | ---: | ---: | --- |
| `claude` | 442 KB | **457 KB** | Natural amber-eye blink, copper hair & black ribbon sway, warm golden crystal shimmer |
| `gemini` | 423 KB | **450 KB** | Wink → happy blink → both eyes open, purple-blue hair & cat-ear sway, prismatic star sparkle |
| `gpt` | 428 KB | **446 KB** | Gentle blink, silver hair & cherry petals drift, crystal butterfly wing flutter |
| `grok` | 434 KB | **489 KB** | Subtle smirk breathe, blonde twin-tails / bat wings / devil tail sway, twilight stars |
| `deepseek` | 433 KB | **529 KB** | Underwater float, natural blink, ear-fins & bubbles rise, whale orb glow |
| `qwen` | 414 KB | **476 KB** | Bright smile & blink, violet hair / hairpin tassels / fan tassel / silk sleeve sway |
| **Total (6 chars)** | **2.57 MB** | **2.78 MB** | Served via Workers Static Assets (`< 3 MB` total, 0 KB in npm tarball) |

---

## 2. Hosting & Zero npm Tarball Bloat

### Why Workers Static Assets (No Separate R2 Needed)
- All 6 H.264 MP4 loops total **2.78 MB** (`446–529 KB` per file), well below Cloudflare Workers Static Assets' 25 MB/file limit.
- Cloudflare's static assets edge serves `.mp4` natively with `ETag`, edge caching, and `206 Partial Content` range requests at zero extra infrastructure or custom domain setup.
- Single-format H.264 MP4 avoids doubling repository/asset weight with parallel WebM encodes while keeping 99.9%+ browser compatibility (including iOS Safari).

### Zero `npx aideck` Package Bloat
- `packages/cli/package.json` explicitly strips `dist/web/assets/live` during build (`rm -rf dist/web/assets/live`), keeping the npm tarball at static JPGs only (**0 KB** video delta).
- `packages/cli/src/server.ts` returns HTTP `404` for missing `/assets/*` files (rather than SPA `index.html`) and passes `AIDECK_MEDIA_BASE_URL` via `/api/report` so local CLI runs can optionally load live loops from the deployed Worker URL (`https://<worker-host>/assets/live`) when online and fall back silently to static JPGs when offline.

---

## 3. Progressive Enhancement Behavior (`SsrCard.tsx`)

- **Zero-latency baseline**: Static `<img src="/assets/<id>.jpg">` stays mounted underneath at all times.
- **Progressive `<video>` upgrade**:
  - Mounts `<video autoplay loop muted playsinline poster="/assets/<id>.jpg" width="540" height="810">` only when the card is unlocked and `prefers-reduced-motion: reduce` is inactive.
  - Fades in via compositor-only `opacity` on `loadeddata`/`canplay` (zero flash, CLS = 0).
  - Automatically pauses when flipped to the card backside and resumes on flip back.
  - Falls back cleanly to static JPG (and hides the toggle) on any 404/network/decode error, and respects runtime `prefers-reduced-motion: reduce` changes immediately.
- **Accessible `LIVE` / `STATIC` toggle**: Positioned outside the card's `role="button"` container so toggling never triggers a card flip or nested interactive controls.
- **Configurable media base URL (`packages/web/src/lib/media.ts`)**:
  1. Explicit prop / local CLI `/api/report` bootstrap (`AIDECK_MEDIA_BASE_URL`)
  2. Query param `?mediaBase=https://...`
  3. Runtime `window.__AIDECK_MEDIA_BASE__`
  4. Build-time `VITE_ANIMATED_ASSETS_BASE_URL`
  5. Default `/assets/live` (served by Vite dev / Cloudflare Workers Static Assets)

---

## 4. Optional MP4 Export for X (Future Phase 2)

- **Current baseline**: Keep instant 2D Canvas HD PNG export (`900×1200` and `1200×630`) as the default — works 100% offline in <100 ms with clipboard copy support across every browser.
- **Optional Phase 2**: If desired later, add a progressive `Export 4s MP4 for X` button gated on `'VideoEncoder' in window` using `WebCodecs` + `mp4-muxer` (~15 KB) to composite the looping portrait + personalized stats nameplate into a ~700 KB X-ready H.264 MP4 directly in the browser.
