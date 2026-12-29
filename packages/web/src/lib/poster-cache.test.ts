import { describe, expect, it, vi } from 'vitest';
import {
  PosterPreviewCache,
  buildPosterPreviewKey,
  getAlternatePosterFormat,
  getPosterDimensions,
} from './poster-cache';

interface TestEntry {
  url: string;
  tag: string;
}

describe('poster-cache', () => {
  it('builds stable keys and resolves alternate formats and dimensions', () => {
    expect(
      buildPosterPreviewKey({
        displayModel: 'gemini',
        lang: 'en',
        format: 'card',
        theme: 'light',
      }),
    ).toBe('gemini|en|card|light|');
    expect(
      buildPosterPreviewKey({
        displayModel: 'gemini',
        lang: 'en',
        format: 'og',
        theme: 'night',
        handle: 'rxliuli',
      }),
    ).toBe('gemini|en|og|night|rxliuli');

    expect(getAlternatePosterFormat('card')).toBe('og');
    expect(getAlternatePosterFormat('og')).toBe('card');
    expect(getPosterDimensions('card')).toEqual({ width: 900, height: 1200 });
    expect(getPosterDimensions('og')).toEqual({ width: 1200, height: 630 });
  });

  it('returns cached entries without re-rendering and deduplicates concurrent renders', async () => {
    const revoked: string[] = [];
    const cache = new PosterPreviewCache<TestEntry>({
      revokeUrl: (url) => revoked.push(url),
    });

    let resolveRender!: (entry: TestEntry) => void;
    const render = vi.fn(
      () =>
        new Promise<TestEntry>((resolve) => {
          resolveRender = resolve;
        }),
    );

    const onUpdate = vi.fn();
    const p1 = cache.getOrRender('k1', render, onUpdate);
    const p2 = cache.getOrRender('k1', render, onUpdate);
    expect(render).toHaveBeenCalledTimes(1);

    resolveRender({ url: 'blob:k1', tag: 'first' });
    const [r1, r2] = await Promise.all([p1, p2]);

    expect(r1).toEqual({ entry: { url: 'blob:k1', tag: 'first' }, fromCache: false });
    expect(r2).toEqual({ entry: { url: 'blob:k1', tag: 'first' }, fromCache: false });
    expect(onUpdate).toHaveBeenCalledTimes(1);

    const r3 = await cache.getOrRender('k1', render, onUpdate);
    expect(r3).toEqual({ entry: { url: 'blob:k1', tag: 'first' }, fromCache: true });
    expect(render).toHaveBeenCalledTimes(1);
    expect(revoked).toEqual([]);
  });

  it('evicts least-recently-used entries and revokes their object URLs', async () => {
    const revoked: string[] = [];
    const cache = new PosterPreviewCache<TestEntry>({
      maxEntries: 2,
      revokeUrl: (url) => revoked.push(url),
    });

    await cache.getOrRender('k1', async () => ({ url: 'blob:1', tag: '1' }));
    await cache.getOrRender('k2', async () => ({ url: 'blob:2', tag: '2' }));
    // Touch k1 so k2 becomes least-recently-used
    expect(cache.get('k1')?.url).toBe('blob:1');

    await cache.getOrRender('k3', async () => ({ url: 'blob:3', tag: '3' }));

    expect(cache.has('k1')).toBe(true);
    expect(cache.has('k2')).toBe(false);
    expect(cache.has('k3')).toBe(true);
    expect(revoked).toEqual(['blob:2']);
  });

  it('revokes cached and late-resolving in-flight URLs on clear()', async () => {
    const revoked: string[] = [];
    const cache = new PosterPreviewCache<TestEntry>({
      revokeUrl: (url) => revoked.push(url),
    });

    await cache.getOrRender('cached', async () => ({ url: 'blob:cached', tag: 'c' }));

    let resolveSlow!: (entry: TestEntry) => void;
    const slowPromise = cache.getOrRender(
      'slow',
      () =>
        new Promise<TestEntry>((resolve) => {
          resolveSlow = resolve;
        }),
    );

    cache.clear();
    expect(cache.size).toBe(0);
    expect(revoked).toEqual(['blob:cached']);

    resolveSlow({ url: 'blob:late', tag: 'late' });
    const lateResult = await slowPromise;
    expect(lateResult).toBeNull();
    expect(cache.size).toBe(0);
    expect(revoked).toEqual(['blob:cached', 'blob:late']);
  });

  it('cleans up inflight state when render fails so subsequent attempts can retry', async () => {
    const cache = new PosterPreviewCache<TestEntry>({ revokeUrl: () => {} });
    await expect(
      cache.getOrRender('flaky', async () => {
        throw new Error('encode failed');
      }),
    ).rejects.toThrow('encode failed');

    const ok = await cache.getOrRender('flaky', async () => ({
      url: 'blob:retry',
      tag: 'ok',
    }));
    expect(ok).toEqual({ entry: { url: 'blob:retry', tag: 'ok' }, fromCache: false });
  });
});
