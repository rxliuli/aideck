import { describe, expect, test } from 'bun:test';
import {
  MAIN_MODELS,
  type ModelSummary,
  type WrappedReport,
} from '@aideck/shared';
import {
  getTopModel,
  resolveCardView,
  resolveSortedCardViews,
  sortMainModelsByUsage,
} from './view-model';

function makeModelSummary(
  overrides: Partial<ModelSummary> & Pick<ModelSummary, 'family'>,
): ModelSummary {
  return {
    turns: 0,
    sessions: 0,
    sharePct: 0,
    tokens: 0,
    activeDays: 0,
    toolCalls: 0,
    peakHour: 12,
    peakHourLabel: '12:00 PM',
    lateNightPct: 0,
    longestBattle: {
      turns: 0,
      date: '2026.01.01',
      agent: 'antigravity',
      modelFamily: overrides.family,
    },
    agents: [],
    ...overrides,
  };
}

function makeReport(overrides: Partial<WrappedReport> = {}): WrappedReport {
  return {
    version: 1,
    year: 2026,
    generatedAt: '2026-12-28T00:00:00.000Z',
    primaryModel: 'gemini',
    rarity: 'UR',
    syncPct: 58,
    totalSessions: 100,
    totalTurns: 1000,
    activeDays: 30,
    totalToolCalls: 500,
    totalTokens: 100000,
    peakHour: 14,
    peakHourLabel: '02:00 PM',
    lateNightPct: 10,
    longestBattle: {
      turns: 40,
      date: '2026.05.01',
      agent: 'antigravity',
      modelFamily: 'gemini',
    },
    models: [],
    agents: [],
    monthlyDominant: Array(12).fill(null),
    archetypeId: 'daylight-craftsman',
    ...overrides,
  };
}

describe('sortMainModelsByUsage & resolveSortedCardViews', () => {
  test('orders models by exact session count descending and accurately ranks <1% models', () => {
    // Mirrors real local scan where qwen has more turns than gpt (426 vs 233),
    // all three tail models round to sharePct: 0 (<1%), and "other" is present.
    const report = makeReport({
      primaryModel: 'gemini',
      models: [
        makeModelSummary({ family: 'gemini', sessions: 865, turns: 59740, sharePct: 58 }),
        makeModelSummary({ family: 'deepseek', sessions: 562, turns: 32950, sharePct: 32 }),
        makeModelSummary({ family: 'claude', sessions: 214, turns: 9670, sharePct: 9 }),
        makeModelSummary({ family: 'qwen', sessions: 25, turns: 426, sharePct: 0 }),
        makeModelSummary({ family: 'gpt', sessions: 26, turns: 233, sharePct: 0 }),
        makeModelSummary({ family: 'other', sessions: 9, turns: 128, sharePct: 0 }),
        makeModelSummary({ family: 'grok', sessions: 2, turns: 3, sharePct: 0 }),
      ],
    });

    expect(sortMainModelsByUsage(report)).toEqual([
      'gemini',
      'deepseek',
      'claude',
      'gpt',
      'qwen',
      'grok',
    ]);

    const views = resolveSortedCardViews(report);
    expect(views.map((v) => [v.model, v.rank, v.shareLabel, v.unlocked])).toEqual([
      ['gemini', 1, '58%', true],
      ['deepseek', 2, '32%', true],
      ['claude', 3, '9%', true],
      ['gpt', 4, '<1%', true],
      ['qwen', 5, '<1%', true],
      ['grok', 6, '<1%', true],
    ]);

    // resolveCardView stays consistent with sorted ranks (ignoring 'other')
    expect(resolveCardView(report, 'gpt').rank).toBe(4);
    expect(resolveCardView(report, 'qwen').rank).toBe(5);
    expect(resolveCardView(report, 'grok').rank).toBe(6);
    expect(getTopModel(report)).toBe('gemini');
  });

  test('breaks equal session count ties by canonical MAIN_MODELS catalog order', () => {
    const report = makeReport({
      models: [
        makeModelSummary({ family: 'qwen', sessions: 10, turns: 100, sharePct: 25 }),
        makeModelSummary({ family: 'grok', sessions: 10, turns: 50, sharePct: 25 }),
        makeModelSummary({ family: 'deepseek', sessions: 10, turns: 200, sharePct: 25 }),
        makeModelSummary({ family: 'claude', sessions: 10, turns: 10, sharePct: 25 }),
      ],
    });

    // Unlocked ties follow MAIN_MODELS order: claude, grok, deepseek, qwen;
    // locked models follow MAIN_MODELS order at the end: gemini, gpt.
    expect(sortMainModelsByUsage(report)).toEqual([
      'claude',
      'grok',
      'deepseek',
      'qwen',
      'gemini',
      'gpt',
    ]);
    expect(getTopModel(report)).toBe('claude');
  });

  test('places unlocked models first and 0-session locked models at the end in canonical order', () => {
    const report = makeReport({
      primaryModel: 'deepseek',
      models: [
        makeModelSummary({ family: 'qwen', sessions: 0, turns: 0, sharePct: 0 }),
        makeModelSummary({ family: 'deepseek', sessions: 42, turns: 400, sharePct: 70 }),
        makeModelSummary({ family: 'gpt', sessions: 18, turns: 120, sharePct: 30 }),
        makeModelSummary({ family: 'claude', sessions: 0, turns: 0, sharePct: 0 }),
      ],
    });

    expect(sortMainModelsByUsage(report)).toEqual([
      'deepseek',
      'gpt',
      'claude',
      'gemini',
      'grok',
      'qwen',
    ]);

    const views = resolveSortedCardViews(report);
    expect(views.slice(0, 2).every((v) => v.unlocked)).toBe(true);
    expect(views.slice(0, 2).map((v) => v.rank)).toEqual([1, 2]);
    expect(views.slice(2).every((v) => !v.unlocked && v.rank === null && v.rarity === 'LOCKED')).toBe(
      true,
    );
    expect(getTopModel(report)).toBe('deepseek');
  });

  test('falls back cleanly to sharePct descending when a shared payload only has summary percentages', () => {
    const report = makeReport({
      primaryModel: 'qwen',
      models: [
        makeModelSummary({ family: 'grok', sessions: 0, sharePct: 12 }),
        makeModelSummary({ family: 'qwen', sessions: 0, sharePct: 44 }),
        makeModelSummary({ family: 'claude', sessions: 0, sharePct: 44 }),
      ],
    });

    // claude and qwen tie at 44% -> canonical order puts claude first, then qwen, then grok;
    // remaining locked models follow in canonical order.
    expect(sortMainModelsByUsage(report)).toEqual([
      'claude',
      'qwen',
      'grok',
      'gemini',
      'gpt',
      'deepseek',
    ]);

    const views = resolveSortedCardViews(report);
    expect(views[0]?.unlocked).toBe(true);
    expect(views[0]?.rank).toBe(1);
    expect(views[0]?.shareLabel).toBe('44%');
    expect(views[3]?.unlocked).toBe(false);
    expect(getTopModel(report)).toBe('claude');
  });

  test('handles empty models array gracefully using primaryModel summary or canonical fallback', () => {
    const summaryOnly = makeReport({
      primaryModel: 'deepseek',
      syncPct: 100,
      totalSessions: 12,
      models: [],
    });
    expect(sortMainModelsByUsage(summaryOnly)).toEqual([
      'deepseek',
      'claude',
      'gemini',
      'gpt',
      'grok',
      'qwen',
    ]);
    expect(getTopModel(summaryOnly)).toBe('deepseek');

    const completelyEmpty = makeReport({
      primaryModel: 'grok',
      syncPct: 0,
      totalSessions: 0,
      models: [],
    });
    expect(sortMainModelsByUsage(completelyEmpty)).toEqual([...MAIN_MODELS]);
    expect(getTopModel(completelyEmpty)).toBe('grok');
  });

  test('aligns getTopModel with #1 highest session count even if report.primaryModel differed by turns', () => {
    const report = makeReport({
      primaryModel: 'claude', // e.g., more turns
      models: [
        makeModelSummary({ family: 'claude', sessions: 20, turns: 5000, sharePct: 70 }),
        makeModelSummary({ family: 'gpt', sessions: 80, turns: 2000, sharePct: 30 }),
      ],
    });

    expect(sortMainModelsByUsage(report).slice(0, 2)).toEqual(['gpt', 'claude']);
    expect(getTopModel(report)).toBe('gpt');
    expect(resolveCardView(report, 'gpt').isPrimary).toBe(true);
    expect(resolveCardView(report, 'gpt').rank).toBe(1);
    expect(resolveCardView(report, 'claude').isPrimary).toBe(false);
    expect(resolveCardView(report, 'claude').rank).toBe(2);
  });
});
