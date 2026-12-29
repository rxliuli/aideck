export type PosterFormat = 'card' | 'og';

export interface PosterPreviewKeyParts {
  displayModel: string;
  lang: string;
  format: PosterFormat;
  theme: string;
  handle?: string;
}

export function buildPosterPreviewKey(parts: PosterPreviewKeyParts): string {
  return `${parts.displayModel}|${parts.lang}|${parts.format}|${parts.theme}|${parts.handle ?? ''}`;
}

export function getAlternatePosterFormat(format: PosterFormat): PosterFormat {
  return format === 'card' ? 'og' : 'card';
}

export interface PosterPreviewDimensions {
  width: number;
  height: number;
}

export function getPosterDimensions(format: PosterFormat): PosterPreviewDimensions {
  return format === 'card' ? { width: 900, height: 1200 } : { width: 1200, height: 630 };
}

export interface PosterCacheEntryBase {
  url: string;
}

export interface PosterPreviewCacheOptions {
  maxEntries?: number;
  revokeUrl?: (url: string) => void;
}

export interface PosterCacheLoadResult<T extends PosterCacheEntryBase> {
  entry: T;
  fromCache: boolean;
}

const DEFAULT_MAX_ENTRIES = 12;

/**
 * Bounded LRU cache for rendered poster previews with:
 * - In-flight promise deduplication across active renders & background pre-renders
 * - Generation guard so renders finishing after `clear()` immediately revoke their URLs
 * - Automatic `URL.revokeObjectURL` cleanup on eviction and `clear()`
 */
export class PosterPreviewCache<T extends PosterCacheEntryBase> {
  private readonly maxEntries: number;
  private readonly revokeUrl: (url: string) => void;
  private readonly entries = new Map<string, T>();
  private readonly inflight = new Map<string, Promise<T | null>>();
  private generation = 0;

  constructor(options: PosterPreviewCacheOptions = {}) {
    this.maxEntries = Math.max(2, options.maxEntries ?? DEFAULT_MAX_ENTRIES);
    this.revokeUrl =
      options.revokeUrl ??
      ((url: string) => {
        if (typeof URL !== 'undefined' && typeof URL.revokeObjectURL === 'function') {
          URL.revokeObjectURL(url);
        }
      });
  }

  get size(): number {
    return this.entries.size;
  }

  has(key: string): boolean {
    return this.entries.has(key);
  }

  peek(key: string): T | undefined {
    return this.entries.get(key);
  }

  get(key: string): T | undefined {
    const existing = this.entries.get(key);
    if (!existing) return undefined;
    // Refresh recency for LRU ordering
    this.entries.delete(key);
    this.entries.set(key, existing);
    return existing;
  }

  snapshot(): ReadonlyMap<string, T> {
    return new Map(this.entries);
  }

  async getOrRender(
    key: string,
    render: () => Promise<T>,
    onUpdate?: (snapshot: ReadonlyMap<string, T>) => void,
  ): Promise<PosterCacheLoadResult<T> | null> {
    const cached = this.get(key);
    if (cached) {
      return { entry: cached, fromCache: true };
    }

    const existingPromise = this.inflight.get(key);
    if (existingPromise) {
      const entry = await existingPromise;
      return entry ? { entry, fromCache: false } : null;
    }

    const gen = this.generation;
    const promise: Promise<T | null> = (async (): Promise<T | null> => {
      const rendered = await render();
      if (gen !== this.generation) {
        this.revokeUrl(rendered.url);
        return null;
      }
      const prev = this.entries.get(key);
      if (prev && prev.url !== rendered.url) {
        this.revokeUrl(prev.url);
      }
      this.entries.delete(key);
      this.entries.set(key, rendered);
      this.evictOverflow(key);
      onUpdate?.(this.snapshot());
      return rendered;
    })();

    const tracked = promise.finally(() => {
      if (this.inflight.get(key) === tracked) {
        this.inflight.delete(key);
      }
    });

    this.inflight.set(key, tracked);
    const entry = await tracked;
    return entry ? { entry, fromCache: false } : null;
  }

  clear(): void {
    this.generation += 1;
    this.inflight.clear();
    for (const entry of this.entries.values()) {
      this.revokeUrl(entry.url);
    }
    this.entries.clear();
  }

  private evictOverflow(protectedKey: string): void {
    while (this.entries.size > this.maxEntries) {
      const oldestKey = this.entries.keys().next().value;
      if (oldestKey === undefined || oldestKey === protectedKey) break;
      const evicted = this.entries.get(oldestKey);
      this.entries.delete(oldestKey);
      if (evicted) {
        this.revokeUrl(evicted.url);
      }
    }
  }
}
