import { describe, expect, test } from 'vitest';
import {
  constantTimeEqual,
  generateEditToken,
  generateShareId,
  hashEditToken,
  parseShareUploadRequest,
  parseStoredShare,
  sanitizeHandle,
  sanitizeWrappedReport,
  validateOgImageBytes,
} from './validate.js';

function makeDirtyPayload() {
  return {
    version: 1,
    year: 2026,
    primaryModel: 'gemini',
    rarity: 'UR',
    syncPct: 68,
    totalSessions: 420,
    totalTurns: 5000,
    activeDays: 210,
    totalToolCalls: 8200,
    totalTokens: 12000000,
    peakHour: 1,
    lateNightPct: 33,
    handle: '@rxliuli<script>',
    secretPrompt: 'SHOULD BE STRIPPED',
    repoPath: '/Users/dev/secret',
    longestBattle: { turns: 180, date: '2026.08.19', agent: 'antigravity', modelFamily: 'gemini' },
    models: [{ family: 'gemini', turns: 3400, sessions: 300, sharePct: 68, tokens: 8000000 }],
    agents: [{ id: 'antigravity', name: 'HACKED', sessions: 300, turns: 3400, toolCalls: 5000, topModel: 'gemini' }],
    monthlyDominant: Array(12).fill('gemini'),
    archetypeId: 'night-alchemist',
  };
}

describe('worker share payload sanitizer', () => {
  test('strips arbitrary/sensitive extra fields and keeps valid anonymized counts', () => {
    const clean = sanitizeWrappedReport(makeDirtyPayload());
    expect(clean).not.toBeNull();
    expect((clean as unknown as Record<string, unknown>).secretPrompt).toBeUndefined();
    expect((clean as unknown as Record<string, unknown>).repoPath).toBeUndefined();
    expect(clean?.handle).toBe('rxliuliscript');
    expect(clean?.agents[0]?.name).toBe('Antigravity');
    expect(clean?.rarity).toBe('SSR');
  });

  test('supports Unicode display handles while stripping unsafe punctuation', () => {
    expect(sanitizeHandle('  @琉璃_dev  ')).toBe('琉璃_dev');
    expect(sanitizeHandle('<b>Test User</b>')).toBe('bTest Userb');
    expect(sanitizeHandle('   ')).toBeUndefined();
  });

  test('generates cryptographically random URL-safe 8-char IDs', () => {
    const a = generateShareId(8);
    const b = generateShareId(8);
    expect(a).toMatch(/^[2-9a-hjkmnpqrstuvwxyz]{8}$/);
    expect(a).not.toBe(b);
  });

  test('generates and hashes edit tokens with constant-time comparison', async () => {
    const token = generateEditToken();
    expect(token.length).toBeGreaterThanOrEqual(24);
    const h1 = await hashEditToken(token);
    const h2 = await hashEditToken(token);
    const h3 = await hashEditToken(`${token}x`);
    expect(constantTimeEqual(h1, h2)).toBe(true);
    expect(constantTimeEqual(h1, h3)).toBe(false);
  });

  test('validates PNG, JPEG, and WebP magic bytes and rejects non-images', () => {
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
    const jpg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0]);
    const webp = new Uint8Array([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50]);
    const fake = new TextEncoder().encode('<svg onload=alert(1)></svg>');

    expect(validateOgImageBytes(png)?.ext).toBe('png');
    expect(validateOgImageBytes(jpg)?.ext).toBe('jpg');
    expect(validateOgImageBytes(webp)?.ext).toBe('webp');
    expect(validateOgImageBytes(fake)).toBeNull();
  });

  test('parses multipart share upload with report JSON and OG image', async () => {
    const fd = new FormData();
    fd.set('report', JSON.stringify(makeDirtyPayload()));
    const fakeJpg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4, 5, 6, 7, 8]);
    fd.set('ogImage', new File([fakeJpg], 'og.jpg', { type: 'image/jpeg' }));

    const req = new Request('https://aideck.rxliuli.com/api/share', {
      method: 'POST',
      body: fd,
    });
    const parsed = await parseShareUploadRequest(req);
    expect(parsed.report.primaryModel).toBe('gemini');
    expect(parsed.ogImage?.contentType).toBe('image/jpeg');
    expect(parsed.ogImage?.ext).toBe('jpg');
  });

  test('parses both legacy bare WrappedReport and new envelope StoredShareRecord', () => {
    const clean = sanitizeWrappedReport(makeDirtyPayload())!;
    const legacy = parseStoredShare(JSON.stringify(clean));
    expect(legacy?.report.primaryModel).toBe('gemini');
    expect(legacy?.ogKey).toBeUndefined();

    const envelope = parseStoredShare(
      JSON.stringify({
        report: clean,
        editTokenHash: 'abc123',
        ogKey: 'og/test1234.jpg',
        ogContentType: 'image/jpeg',
        updatedAt: 1700000000000,
      }),
    );
    expect(envelope?.ogKey).toBe('og/test1234.jpg');
    expect(envelope?.editTokenHash).toBe('abc123');
    expect(envelope?.updatedAt).toBe(1700000000000);
  });
});
