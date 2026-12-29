import {
  AGENT_LABELS,
  MAIN_MODELS,
  computeRarity,
  normalizeRarity,
  type AgentId,
  type CardRarity,
  type LongestBattle,
  type MainModelFamily,
  type ModelSummary,
  type WrappedReport,
} from '@aideck/shared';

export interface ActiveCardView {
  model: MainModelFamily;
  isPrimary: boolean;
  unlocked: boolean;
  rank: number | null; // 1-based rank among used main models
  rarity: CardRarity | 'LOCKED';
  syncPct: number;
  shareLabel: string; // e.g. "63%", "<1%", "0%"
  activeDays: number;
  sessions: number;
  turns: number;
  toolCalls: number;
  peakHourLabel: string;
  lateNightPct: number;
  longestBattle: LongestBattle | null;
  agents: { id: AgentId; name: string; sessions: number }[];
}

interface ModelUsageMetric {
  model: MainModelFamily;
  catalogIndex: number;
  entry?: ModelSummary;
  sessions: number;
  sharePct: number;
  unlocked: boolean;
}

function finiteNonNegative(val: unknown): number {
  return typeof val === 'number' && Number.isFinite(val) && val > 0 ? val : 0;
}

function collectModelMetrics(report: WrappedReport): ModelUsageMetric[] {
  const modelsList = Array.isArray(report.models) ? report.models : [];
  const byFamily = new Map<MainModelFamily, ModelSummary>();

  for (const m of modelsList) {
    if ((MAIN_MODELS as readonly string[]).includes(m.family)) {
      const family = m.family as MainModelFamily;
      if (!byFamily.has(family)) {
        byFamily.set(family, m);
      }
    }
  }

  const fallbackPrimaryOnly = byFamily.size === 0;

  return MAIN_MODELS.map((model, catalogIndex) => {
    const entry = byFamily.get(model);
    const sessions = finiteNonNegative(entry?.sessions);
    let sharePct = finiteNonNegative(entry?.sharePct);

    if (
      fallbackPrimaryOnly &&
      model === report.primaryModel &&
      (finiteNonNegative(report.syncPct) > 0 || finiteNonNegative(report.totalSessions) > 0)
    ) {
      sharePct = finiteNonNegative(report.syncPct);
    }

    const unlocked =
      sessions > 0 ||
      sharePct > 0 ||
      (fallbackPrimaryOnly &&
        model === report.primaryModel &&
        finiteNonNegative(report.totalSessions) > 0);

    return {
      model,
      catalogIndex,
      entry,
      sessions,
      sharePct,
      unlocked,
    };
  });
}

function compareModelUsage(a: ModelUsageMetric, b: ModelUsageMetric): number {
  // 1. Unlocked models always appear before locked (0-session) models.
  if (a.unlocked !== b.unlocked) {
    return a.unlocked ? -1 : 1;
  }
  // 2. Primary key: exact per-model session count descending.
  if (a.sessions !== b.sessions) {
    return b.sessions - a.sessions;
  }
  // 3. Fallback key: summary share percentage descending (for summary-only shared payloads).
  if (a.sharePct !== b.sharePct) {
    return b.sharePct - a.sharePct;
  }
  // 4. Deterministic tie-breaker: canonical MAIN_MODELS catalog order.
  return a.catalogIndex - b.catalogIndex;
}

/**
 * Returns the 6 canonical main model families sorted by actual usage descending:
 *   1. Unlocked models before locked (0-session) models
 *   2. Exact per-model session count descending (accurately orders <1% models)
 *   3. Summary sharePct descending fallback when session counts are absent/equal
 *   4. Canonical MAIN_MODELS catalog order as deterministic tie-breaker
 */
export function sortMainModelsByUsage(report: WrappedReport): MainModelFamily[] {
  return collectModelMetrics(report)
    .sort(compareModelUsage)
    .map((m) => m.model);
}

/**
 * Returns the #1 top model aligned with usage-based sorting, falling back cleanly
 * to report.primaryModel (or the first canonical model) if no model has usage.
 */
export function getTopModel(report: WrappedReport): MainModelFamily {
  const sorted = collectModelMetrics(report).sort(compareModelUsage);
  const first = sorted[0];
  if (first?.unlocked) return first.model;
  if ((MAIN_MODELS as readonly string[]).includes(report.primaryModel)) {
    return report.primaryModel;
  }
  return MAIN_MODELS[0]!;
}

function buildCardView(
  report: WrappedReport,
  metric: ModelUsageMetric,
  rank: number | null,
): ActiveCardView {
  const { model, entry, unlocked, sessions, sharePct } = metric;

  if (!unlocked) {
    return {
      model,
      isPrimary: false,
      unlocked: false,
      rank: null,
      rarity: 'LOCKED',
      syncPct: 0,
      shareLabel: '0%',
      activeDays: 0,
      sessions: 0,
      turns: 0,
      toolCalls: 0,
      peakHourLabel: '—',
      lateNightPct: 0,
      longestBattle: null,
      agents: [],
    };
  }

  const isPrimary = rank === 1;
  const effectiveSessions =
    sessions > 0 ? sessions : isPrimary && !entry ? finiteNonNegative(report.totalSessions) : 0;
  const effectiveTurns =
    finiteNonNegative(entry?.turns) || (isPrimary && !entry ? finiteNonNegative(report.totalTurns) : 0);
  const activeDays = entry?.activeDays ?? (isPrimary ? report.activeDays : 0);

  const rarity: CardRarity = isPrimary
    ? normalizeRarity(report.rarity)
    : computeRarity(activeDays, effectiveSessions);

  const shareLabel =
    sharePct === 0 && (effectiveSessions > 0 || effectiveTurns > 0)
      ? '<1%'
      : `${sharePct}%`;

  const agents =
    entry?.agents && entry.agents.length > 0
      ? entry.agents.map((a) => ({
          id: a.id,
          name: AGENT_LABELS[a.id] ?? a.name,
          sessions: a.sessions,
        }))
      : report.agents
          .filter((a) => a.topModel === model)
          .map((a) => ({ id: a.id, name: AGENT_LABELS[a.id], sessions: a.sessions }));

  return {
    model,
    isPrimary,
    unlocked: true,
    rank,
    rarity,
    syncPct: sharePct,
    shareLabel,
    activeDays,
    sessions: effectiveSessions,
    turns: effectiveTurns,
    toolCalls: entry?.toolCalls ?? (isPrimary ? report.totalToolCalls : 0),
    peakHourLabel: entry?.peakHourLabel ?? (isPrimary ? report.peakHourLabel : '—'),
    lateNightPct: entry?.lateNightPct ?? (isPrimary ? report.lateNightPct : 0),
    longestBattle: entry?.longestBattle ?? (isPrimary ? report.longestBattle : null),
    agents,
  };
}

/**
 * Resolves all 6 main model cards sorted by actual usage descending, with
 * 1-based ranks assigned strictly across unlocked main models.
 */
export function resolveSortedCardViews(report: WrappedReport): ActiveCardView[] {
  const sorted = collectModelMetrics(report).sort(compareModelUsage);
  let unlockedRank = 0;
  return sorted.map((metric) => {
    const rank = metric.unlocked ? ++unlockedRank : null;
    return buildCardView(report, metric, rank);
  });
}

export function resolveCardView(
  report: WrappedReport,
  model: MainModelFamily,
): ActiveCardView {
  const views = resolveSortedCardViews(report);
  return views.find((v) => v.model === model)!;
}
