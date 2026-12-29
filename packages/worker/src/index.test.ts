import { describe, expect, test } from 'vitest';
import worker, { buildSharePageMeta } from './index.js';
import { sanitizeWrappedReport } from './validate.js';

function createMockEnv(opts?: { limit?: number }) {
  const kvStore = new Map<string, string>();
  const r2Store = new Map<string, { bytes: Uint8Array; contentType?: string; etag: string }>();
  const rateCounts = new Map<string, number>();
  const limitMax = opts?.limit ?? 10;

  const env = {
    SHARES: {
      async get(key: string) {
        return kvStore.get(key) ?? null;
      },
      async put(key: string, value: string) {
        kvStore.set(key, value);
      },
    },
    OG_IMAGES: {
      async put(
        key: string,
        value: ArrayBuffer | ArrayBufferView,
        putOpts?: { httpMetadata?: { contentType?: string } },
      ) {
        const bytes =
          value instanceof Uint8Array
            ? new Uint8Array(value)
            : ArrayBuffer.isView(value)
              ? new Uint8Array(value.buffer, value.byteOffset, value.byteLength)
              : new Uint8Array(value);
        r2Store.set(key, {
          bytes,
          contentType: putOpts?.httpMetadata?.contentType,
          etag: `"etag-${bytes.byteLength}"`,
        });
      },
      async get(key: string) {
        const item = r2Store.get(key);
        if (!item) return null;
        return {
          body: item.bytes,
          httpEtag: item.etag,
          writeHttpMetadata(headers: Headers) {
            if (item.contentType) headers.set('Content-Type', item.contentType);
          },
        };
      },
      async delete(key: string) {
        r2Store.delete(key);
      },
    },
    SHARE_RATE_LIMITER: {
      async limit({ key }: { key: string }) {
        const next = (rateCounts.get(key) ?? 0) + 1;
        rateCounts.set(key, next);
        return { success: next <= limitMax };
      },
    },
    ASSETS: {
      async fetch() {
        return new Response(
          '<!doctype html><html><head><title>Base</title><meta property="og:title" content="Base" /><meta property="og:description" content="Base" /></head><body></body></html>',
          { headers: { 'Content-Type': 'text/html; charset=utf-8' } },
        );
      },
    },
  };

  return { env: env as unknown as Env, kvStore, r2Store };
}

function sampleReport(overrides: Record<string, unknown> = {}) {
  return {
    version: 1,
    year: 2026,
    primaryModel: 'gemini',
    rarity: 'SSR',
    syncPct: 62,
    totalSessions: 500,
    totalTurns: 4000,
    activeDays: 180,
    totalToolCalls: 9000,
    totalTokens: 15000000,
    peakHour: 2,
    lateNightPct: 35,
    longestBattle: { turns: 150, date: '2026.07.12', agent: 'antigravity', modelFamily: 'gemini' },
    models: [{ family: 'gemini', turns: 2500, sessions: 300, sharePct: 62, tokens: 9000000 }],
    agents: [{ id: 'antigravity', name: 'Antigravity', sessions: 300, turns: 2500, toolCalls: 5000, topModel: 'gemini' }],
    monthlyDominant: Array(12).fill('gemini'),
    archetypeId: 'night-alchemist',
    ...overrides,
  };
}

describe('worker share lifecycle, R2 OG image, overwrite token, and rate limiting', () => {
  test('POST creates share + R2 OG image, PUT overwrites with valid token, rejects bad token', async () => {
    const { env, r2Store } = createMockEnv();
    const fakeJpg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4, 5, 6, 7, 8]);

    const fd1 = new FormData();
    fd1.set('report', JSON.stringify(sampleReport({ handle: 'rxliuli' })));
    fd1.set('ogImage', new File([fakeJpg], 'og.jpg', { type: 'image/jpeg' }));

    const createRes = await worker.fetch(
      new Request('https://aideck.rxliuli.com/api/share', {
        method: 'POST',
        headers: { 'CF-Connecting-IP': '1.2.3.4' },
        body: fd1,
      }),
      env,
    );
    expect(createRes.status).toBe(201);
    const created = (await createRes.json()) as {
      id: string;
      url: string;
      editToken: string;
      ogImageUrl?: string;
    };
    expect(created.id).toMatch(/^[2-9a-hjkmnpqrstuvwxyz]{8}$/);
    expect(created.editToken.length).toBeGreaterThanOrEqual(24);
    expect(created.ogImageUrl).toContain(`/og/${created.id}.jpg?v=`);
    expect(r2Store.has(`og/${created.id}.jpg`)).toBe(true);

    // GET /api/share/:id must NOT leak editToken or editTokenHash
    const getRes = await worker.fetch(
      new Request(`https://aideck.rxliuli.com/api/share/${created.id}`),
      env,
    );
    expect(getRes.status).toBe(200);
    const fetched = (await getRes.json()) as Record<string, unknown>;
    expect(fetched.handle).toBe('rxliuli');
    expect(fetched.editTokenHash).toBeUndefined();
    expect(fetched.editToken).toBeUndefined();

    // GET /og/:id.jpg serves R2 image bytes
    const ogRes = await worker.fetch(
      new Request(`https://aideck.rxliuli.com/og/${created.id}.jpg`),
      env,
    );
    expect(ogRes.status).toBe(200);
    expect(ogRes.headers.get('content-type')).toBe('image/jpeg');
    expect(ogRes.headers.get('cache-control')).toContain('immutable');

    // PUT with wrong editToken -> 403
    const badPut = await worker.fetch(
      new Request(`https://aideck.rxliuli.com/api/share/${created.id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer invalid-token-1234567890',
          'CF-Connecting-IP': '1.2.3.4',
        },
        body: JSON.stringify(sampleReport({ primaryModel: 'claude' })),
      }),
      env,
    );
    expect(badPut.status).toBe(403);

    // PUT with valid editToken -> 200 & overwrites report + replaces OG image
    const fakePng = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 9, 9, 9, 9]);
    const fd2 = new FormData();
    fd2.set('report', JSON.stringify(sampleReport({ primaryModel: 'claude', handle: 'rxliuli' })));
    fd2.set('ogImage', new File([fakePng], 'og.png', { type: 'image/png' }));

    const okPut = await worker.fetch(
      new Request(`https://aideck.rxliuli.com/api/share/${created.id}`, {
        method: 'PUT',
        headers: {
          Authorization: `Bearer ${created.editToken}`,
          'CF-Connecting-IP': '1.2.3.4',
        },
        body: fd2,
      }),
      env,
    );
    expect(okPut.status).toBe(200);
    const updated = (await okPut.json()) as { id: string; updated: boolean; ogImageUrl: string };
    expect(updated.id).toBe(created.id);
    expect(updated.updated).toBe(true);
    expect(updated.ogImageUrl).toContain(`/og/${created.id}.png?v=`);
    expect(r2Store.has(`og/${created.id}.png`)).toBe(true);
    expect(r2Store.has(`og/${created.id}.jpg`)).toBe(false);

    const afterGet = await worker.fetch(
      new Request(`https://aideck.rxliuli.com/api/share/${created.id}`),
      env,
    );
    const afterReport = (await afterGet.json()) as { primaryModel: string };
    expect(afterReport.primaryModel).toBe('claude');
  });

  test('buildSharePageMeta aligns og:description stats and language with report.lang', () => {
    const cleanEn = sanitizeWrappedReport(
      sampleReport({
        lang: 'en',
        activeDays: 294,
        totalSessions: 1428,
        longestBattle: { turns: 186, date: '2026.08.19', agent: 'antigravity', modelFamily: 'gemini' },
        models: [
          {
            family: 'gemini',
            turns: 6728,
            sessions: 810,
            sharePct: 54,
            tokens: 56000000,
            activeDays: 210,
            toolCalls: 11200,
            peakHour: 1,
            lateNightPct: 36,
            longestBattle: { turns: 186, date: '2026.08.19', agent: 'antigravity', modelFamily: 'gemini' },
            agents: [],
          },
        ],
      }),
    )!;
    const metaEn = buildSharePageMeta(
      {
        report: cleanEn,
        ogKey: 'og/test1234.jpg',
        updatedAt: 1700000000000,
      },
      'https://aideck.rxliuli.com',
    );
    expect(metaEn.htmlLang).toBe('en');
    expect(metaEn.title).toContain('Hakimi Starlight Catgirl');
    expect(metaEn.desc).toBe(
      '210 active days · 810 sessions · Longest battle 186 turns · Run npx -y aideck to pull yours!',
    );
    expect(metaEn.ogImage).toBe(
      'https://aideck.rxliuli.com/og/test1234.jpg?v=1700000000000',
    );
    expect(metaEn.hasCompositeOg).toBe(true);

    const cleanZh = sanitizeWrappedReport({ ...cleanEn, lang: 'zh' })!;
    const metaZh = buildSharePageMeta(
      { report: cleanZh, updatedAt: 1700000000000 },
      'https://aideck.rxliuli.com',
    );
    expect(metaZh.htmlLang).toBe('zh-CN');
    expect(metaZh.title).toContain('哈基米紫蓝猫娘');
    expect(metaZh.desc).toBe(
      '并肩写码 210 天 · 810 次会话 · 最长拉扯 186 轮 · 运行 npx -y aideck 抽你的卡！',
    );
  });

  test('enforces Cloudflare native SHARE_RATE_LIMITER on POST and PUT writes', async () => {
    const { env } = createMockEnv({ limit: 2 });

    for (let i = 0; i < 2; i++) {
      const res = await worker.fetch(
        new Request('https://aideck.rxliuli.com/api/share', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'CF-Connecting-IP': '9.9.9.9',
          },
          body: JSON.stringify(sampleReport()),
        }),
        env,
      );
      expect(res.status).toBe(201);
    }

    const blocked = await worker.fetch(
      new Request('https://aideck.rxliuli.com/api/share', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'CF-Connecting-IP': '9.9.9.9',
        },
        body: JSON.stringify(sampleReport()),
      }),
      env,
    );
    expect(blocked.status).toBe(429);
    expect(blocked.headers.get('retry-after')).toBe('60');
  });
});
