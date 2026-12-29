import { describe, expect, test } from 'vitest';
import { aggregateReport, classifyModelFamily, computeRarity, normalizeRarity } from './index.js';

describe('classifyModelFamily', () => {
  test('maps model strings accurately and separates agent tools from model families', () => {
    expect(classifyModelFamily('claude-sonnet-4-6')).toBe('claude');
    expect(classifyModelFamily('copilot/claude-sonnet-4')).toBe('claude');
    expect(classifyModelFamily('gemini-4-neon-high')).toBe('gemini');
    expect(classifyModelFamily('gemini-helium-medium')).toBe('gemini');
    expect(classifyModelFamily('gpt-6.2-sol')).toBe('gpt');
    expect(classifyModelFamily('gpt-5.3-codex', 'codex')).toBe('gpt');
    expect(classifyModelFamily('o3-mini')).toBe('gpt');
    expect(classifyModelFamily('deepseek-flash')).toBe('deepseek');
    expect(classifyModelFamily('deepseek-v4-flash')).toBe('deepseek');
    expect(classifyModelFamily('grok-4-code')).toBe('grok');
    expect(classifyModelFamily('huihui_ai/Qwen3.6-abliterated:35b')).toBe('qwen');
    expect(classifyModelFamily(undefined, 'codex')).toBe('gpt');
    expect(classifyModelFamily(undefined, 'claude-code')).toBe('claude');
  });
});

describe('aggregateReport', () => {
  test('aggregates turns, active days, longest battle, and 12-month ribbon for target year only', () => {
    const events = [
      {
        agent: 'antigravity' as const,
        sessionId: 's1',
        timestamp: Date.UTC(2026, 2, 10, 1, 30),
        modelFamily: 'gemini' as const,
        turns: 20,
        toolCalls: 40,
      },
      {
        agent: 'codex' as const,
        sessionId: 's2',
        timestamp: Date.UTC(2026, 7, 19, 2, 15),
        modelFamily: 'gpt' as const,
        turns: 5,
        toolCalls: 12,
      },
      {
        agent: 'pi' as const,
        sessionId: 's3',
        timestamp: Date.UTC(2025, 11, 20, 10, 0),
        modelFamily: 'deepseek' as const,
        turns: 99,
        toolCalls: 100,
      },
    ];

    const report = aggregateReport(events, 2026);
    expect(report.year).toBe(2026);
    expect(report.primaryModel).toBe('gemini');
    expect(report.syncPct).toBe(80);
    expect(report.totalSessions).toBe(2);
    expect(report.activeDays).toBe(2);
    expect(report.totalToolCalls).toBe(52);
    expect(report.longestBattle.turns).toBe(20);
    expect(report.monthlyDominant[2]).toBe('gemini');
    expect(report.monthlyDominant[7]).toBe('gpt');
    expect(report.monthlyDominant[11]).toBeNull();
    expect(report.rarity).toBe('R');
  });

  test('computes SSR > SR > R tiers and maps legacy UR to SSR', () => {
    expect(computeRarity(60, 10)).toBe('SSR');
    expect(computeRarity(10, 120)).toBe('SSR');
    expect(computeRarity(20, 5)).toBe('SR');
    expect(computeRarity(5, 30)).toBe('SR');
    expect(computeRarity(19, 29)).toBe('R');

    expect(normalizeRarity('SSR')).toBe('SSR');
    expect(normalizeRarity('UR')).toBe('SSR');
    expect(normalizeRarity('SR')).toBe('SR');
    expect(normalizeRarity('R')).toBe('R');
    expect(normalizeRarity('UNKNOWN')).toBe('SSR');
  });
});
