import { describe, expect, test } from 'bun:test';
import { generateShareId, sanitizeWrappedReport } from './validate.js';

describe('worker share payload sanitizer', () => {
  test('strips arbitrary/sensitive extra fields and keeps valid anonymized counts', () => {
    const dirty = {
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

    const clean = sanitizeWrappedReport(dirty);
    expect(clean).not.toBeNull();
    expect((clean as unknown as Record<string, unknown>).secretPrompt).toBeUndefined();
    expect((clean as unknown as Record<string, unknown>).repoPath).toBeUndefined();
    expect(clean?.handle).toBe('rxliuliscript');
    expect(clean?.agents[0]?.name).toBe('Antigravity');
  });

  test('generates cryptographically random URL-safe 8-char IDs', () => {
    const a = generateShareId(8);
    const b = generateShareId(8);
    expect(a).toMatch(/^[2-9a-hjkmnpqrstuvwxyz]{8}$/);
    expect(a).not.toBe(b);
  });
});
