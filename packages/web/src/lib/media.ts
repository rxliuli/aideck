import type { PersonaSpec } from '@aideck/shared';

export interface ResolvedAnimatedPortrait {
  mp4: string;
  poster: string;
  webm?: string;
}

declare global {
  interface Window {
    __AIDECK_MEDIA_BASE__?: string;
  }
}

export const DEFAULT_ANIMATED_ASSETS_BASE = '/assets/live';

function joinAssetUrl(base: string, file: string): string {
  const cleanFile = file.replace(/^\/+/, '');
  const cleanBase = base.trim().replace(/\/+$/, '');
  if (!cleanBase) return `${DEFAULT_ANIMATED_ASSETS_BASE}/${cleanFile}`;
  return `${cleanBase}/${cleanFile}`;
}

/**
 * Resolves the active base URL for externally hosted (e.g. Cloudflare R2 / Worker CDN)
 * or local dev preview animated portrait loops.
 *
 * Priority:
 * 1. Explicit override passed from bootstrap / prop (e.g. local CLI `AIDECK_MEDIA_BASE_URL`)
 * 2. URL query param `?mediaBase=...` (for quick CDN / preview testing)
 * 3. `window.__AIDECK_MEDIA_BASE__` runtime injection
 * 4. `VITE_ANIMATED_ASSETS_BASE_URL` build-time env var
 * 5. Default relative `/assets/live` (present in local dev/Worker preview, stripped from npm tarball)
 */
export function resolveAnimatedAssetsBaseUrl(override?: string): string {
  const explicit = override?.trim();
  if (explicit) return explicit;

  if (typeof window !== 'undefined') {
    const param = new URLSearchParams(window.location.search).get('mediaBase')?.trim();
    if (param) return param;
    const runtimeBase = window.__AIDECK_MEDIA_BASE__?.trim();
    if (runtimeBase) return runtimeBase;
  }

  const envBase = (import.meta.env?.VITE_ANIMATED_ASSETS_BASE_URL as string | undefined)?.trim();
  if (envBase) return envBase;

  return DEFAULT_ANIMATED_ASSETS_BASE;
}

export function resolveAnimatedPortraitUrls(
  persona: PersonaSpec,
  baseUrlOverride?: string,
): ResolvedAnimatedPortrait | null {
  const spec = persona.animatedPortrait;
  if (!spec?.mp4) return null;

  const base = resolveAnimatedAssetsBaseUrl(baseUrlOverride);
  const posterFile = spec.mp4.replace(/\.mp4$/i, '-poster.jpg');
  return {
    mp4: joinAssetUrl(base, spec.mp4),
    poster: joinAssetUrl(base, posterFile),
    webm: spec.webm ? joinAssetUrl(base, spec.webm) : undefined,
  };
}
