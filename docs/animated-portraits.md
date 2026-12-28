# Animated Cel-Shaded SSR Portraits — Trial & Asset Delivery Plan

This document captures the single-character trial for **Gemini** (`packages/web/public/assets/gemini.jpg`) before deciding whether to generate the remaining 5 characters (`claude`, `gpt`, `grok`, `deepseek`, `qwen`).

---

## 1. Gemini Single-Character Trial Metrics

- **Source illustration**: `packages/web/public/assets/gemini.jpg` (`1024×1536`, 2:3, `433 KB`)
- **Generator**: Google Flow — *Animate Image* (Omni 1.2 Flash, 12 credits, 4.0s 720×1280 raw output = `3.07 MB`)
- **Post-processing (`ffmpeg`)**:
  - Seamless ping-pong loop: forward `0.0s → 2.0s` (wink → happy blink → both eyes open + breeze hair/ear sway + star sparkles) followed by reverse `2.0s → 0.0s` (omitting the duplicate turnaround frame) → **3.96s @ 24 fps** (`95` frames).
  - Cropped `720×1080` (`y=80`, 2:3) to match the static JPG aspect ratio and scaled to `540×810` (`1.34×` over the `404px` desktop card width), audio stripped (`-an`).
  - H.264 (`libx264 -profile:v high -level 4.0 -pix_fmt yuv420p -preset slow -crf 24 -tune animation -movflags +faststart`) + VP9 WebM (`libvpx-vp9 -b:v 0 -crf 35`).

| Asset | Resolution / Format | Duration | File Size | Notes |
| --- | --- | --- | ---: | --- |
| `gemini.jpg` (static baseline) | 1024×1536 JPEG | — | **433 KB** | Zero-latency baseline & `<video poster>` |
| `gemini-raw.mp4` (Flow raw) | 720×1280 H.264 + AAC | 4.03s | 3,070 KB | Not committed |
| `gemini.mp4` (optimized) | 540×810 H.264, muted, `faststart` | 3.96s | **450 KB** | Safari / iOS / universal fallback |
| `gemini.webm` (optimized) | 540×810 VP9, muted | 3.96s | **423 KB** | Chromium / Firefox primary source |

### Projected 6-Character Budget

| Bundle Scope | Static JPGs (6×) | Animated Loops (6×) | Total |
| --- | ---: | ---: | ---: |
| `npx aideck` npm tarball (`packages/cli/dist/web`) | ~2.60 MB | **0 KB** (explicitly stripped at build) | **~2.60 MB** |
| External CDN / R2 bucket (MP4 + WebM for all 6) | — | ~2.7 MB MP4 + ~2.5 MB WebM = **~5.2 MB** | ~5.2 MB on CDN |
| Per-page active bandwidth (1 character viewed) | ~433 KB | **+423–450 KB** (lazy per-character, skipped under `prefers-reduced-motion: reduce`) | ~0.86 MB |

---

## 2. Progressive Enhancement Behavior (`SsrCard.tsx`)

- **Zero-latency baseline**: Static `<img src="/assets/<id>.jpg">` is always mounted underneath.
- **Progressive `<video>` upgrade**:
  - Mounts `<video autoplay loop muted playsinline poster="/assets/<id>.jpg" width="540" height="810">` only when `persona.animatedPortrait` is configured, the card is unlocked, and `prefers-reduced-motion: reduce` is not active.
  - Fades in via compositor-only `opacity` once `loadeddata` / `canplay` fires, preventing any white flash or layout shift (CLS = 0).
  - Pauses automatically when the card is flipped to the backside (`flipped === true`), and stops immediately if the user toggles OS reduced motion at runtime.
  - Falls back silently to the static JPG on any 404/network/decode error (attaching `onError` on both `<video>` and the final `<source>`), hiding the toggle so broken states never surface.
- **Accessible Live / Static toggle**: Rendered outside the card's `role="button"` container so toggling never triggers a card flip or nested interactive control warning; uses explicit action labels (`Switch to static portrait` / `Switch to live portrait`) without conflicting `aria-pressed`.
- **Configurable media base URL (`packages/web/src/lib/media.ts`)**:
  1. Explicit prop / local CLI `/api/report` bootstrap (`AIDECK_MEDIA_BASE_URL`)
  2. Query string `?mediaBase=https://...` (for staging/CDN checks)
  3. Runtime `window.__AIDECK_MEDIA_BASE__`
  4. Build-time `VITE_ANIMATED_ASSETS_BASE_URL`
  5. Default `/assets/live` (available in local web dev & Worker preview; stripped from `packages/cli/dist/web`).

---

## 3. Hosting Strategy: Cloudflare R2 / Worker CDN vs npm Bundle

| Option | npm Tarball Impact | Cache / Range Requests | Cost & Scalability | Recommendation |
| --- | --- | --- | --- | --- |
| **Bundle in `npx aideck` npm tarball** | +2.7–5.2 MB (+100–200%) | Local disk | Slows `npx` cold start for every CLI user | **Reject** (actively stripped by `packages/cli` build) |
| **Workers Static Assets (`packages/web/public/assets/live`)** | **0 KB** (stripped from CLI) | Served by Cloudflare edge | Free up to 25 MB/file; adds binary files to git repo | **OK for 1-character trial only** |
| **Cloudflare R2 public bucket (`media.aideck.dev`)** | **0 KB** | Native HTTP `206 Partial Content`, `Cache-Control: public, max-age=31536000, immutable`, CORS `*` | Free tier: 10 GB storage, 0 egress fees; keeps git repo clean | **Recommended for all 6 characters** |

### Recommended Production Setup (When Scaling to All 6 Characters)

1. Create an R2 bucket `aideck-media` and attach custom domain `https://media.aideck.dev` (or proxy `/media/*` through `packages/worker` with R2 binding + edge cache).
2. Upload versioned loops (`portraits/v1/<id>.mp4`, `portraits/v1/<id>.webm`) with:
   - `Cache-Control: public, max-age=31536000, immutable`
   - `Access-Control-Allow-Origin: *` (required if client-side canvas/WebCodecs export ever reads video frames).
3. Configure:
   - Web build (`packages/web`): `VITE_ANIMATED_ASSETS_BASE_URL=https://media.aideck.dev/portraits/v1`
   - Local CLI (`packages/cli/src/server.ts`): default `AIDECK_MEDIA_BASE_URL` to `https://media.aideck.dev/portraits/v1` so `npx aideck` users get live cards when online and instant static JPGs when offline, with **zero npm package bloat**.
4. Remove trial video binaries from git once uploaded to R2.

---

## 4. Optional MP4 Export for X (Alongside PNG)

Should `ShareModal` support exporting a short MP4 video for X alongside the current 3:4 / 16:9 HD PNG?

- **Current baseline (keep as default)**: Instant 2D Canvas PNG export (`900×1200` and `1200×630`) works 100% offline in <100 ms, supports clipboard paste (`Copy PNG to Paste`), and works identically on Safari/Chrome/Firefox/mobile.
- **Option A — Client-side composited MP4 (`WebCodecs VideoEncoder` + `mp4-muxer`)**:
  - Composites the looping portrait video frame-by-frame onto the 900×1200 SSR card Canvas (same layout as `poster.ts`), encodes 4s @ 24fps H.264 `yuv420p` (`~600–900 KB`, X-compliant MP4), zero server CPU cost.
  - Caveats: Requires CORS headers on R2 media, ~15 KB JS dependency (`mp4-muxer`), ~1.5–3s encode time, and graceful hide/fallback on browsers without `VideoEncoder` H.264 support (older Firefox/Linux).
- **Option B — Direct download of raw character loop**:
  - Zero encoding complexity, but lacks the user's personalized stats/SYNC%/month ribbon overlay — less viral on X.
- **Recommendation**: **Ship PNG-only in Phase 1** (already fast, universal, and zero extra dependencies). If the owner approves all 6 animated portraits and R2 hosting, add **Option A (`Export 4s MP4 for X`)** in Phase 2 as a progressive button gated on `'VideoEncoder' in window` + CORS-enabled R2 assets, so X posts get the full animated SSR card with personalized stats!
