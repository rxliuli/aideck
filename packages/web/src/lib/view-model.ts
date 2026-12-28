import {
  AGENT_LABELS,
  type AgentId,
  type LongestBattle,
  type MainModelFamily,
  type ModelSummary,
  type WrappedReport,
} from '@aideck/shared';

export interface ActiveCardView {
  model: MainModelFamily;
  isPrimary: boolean;
  unlocked: boolean;
  rank: number | null; // 1-based rank among used models
  rarity: 'UR' | 'SSR' | 'SR' | 'LOCKED';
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

export function resolveCardView(
  report: WrappedReport,
  model: MainModelFamily,
): ActiveCardView {
  const idx = report.models.findIndex((m) => m.family === model);
  const entry: ModelSummary | undefined = idx >= 0 ? report.models[idx] : undefined;
  const isPrimary = model === report.primaryModel;

  if (!entry || entry.sessions === 0) {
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

  const rarity: 'UR' | 'SSR' | 'SR' = isPrimary
    ? report.rarity
    : entry.sessions >= 100 || entry.activeDays >= 45
      ? 'SSR'
      : 'SR';

  const shareLabel =
    entry.sharePct === 0 && entry.turns > 0 ? '<1%' : `${entry.sharePct}%`;

  const agents =
    entry.agents && entry.agents.length > 0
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
    rank: idx + 1,
    rarity,
    syncPct: entry.sharePct,
    shareLabel,
    activeDays: entry.activeDays ?? (isPrimary ? report.activeDays : 0),
    sessions: entry.sessions,
    turns: entry.turns,
    toolCalls: entry.toolCalls ?? (isPrimary ? report.totalToolCalls : 0),
    peakHourLabel: entry.peakHourLabel ?? (isPrimary ? report.peakHourLabel : '—'),
    lateNightPct: entry.lateNightPct ?? (isPrimary ? report.lateNightPct : 0),
    longestBattle: entry.longestBattle ?? (isPrimary ? report.longestBattle : null),
    agents,
  };
}
