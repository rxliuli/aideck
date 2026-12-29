import { AGENT_LABELS, MAIN_MODELS } from './models.js';
import type {
  AgentId,
  AgentSummary,
  CardRarity,
  LongestBattle,
  MainModelFamily,
  ModelFamily,
  ModelSummary,
  NormalizedTurnEvent,
  WrappedReport,
} from './types.js';

function formatHour(hour: number): string {
  const h = ((hour % 24) + 24) % 24;
  const suffix = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${String(h12).padStart(2, '0')}:00 ${suffix}`;
}

function formatDateDot(ts: number): string {
  const d = new Date(ts);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}.${m}.${day}`;
}

function formatDayKey(ts: number): string {
  const d = new Date(ts);
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
}

function findPeakHour(hourBuckets: number[]): number {
  let peakHour = 22;
  let peakVal = -1;
  for (let h = 0; h < 24; h++) {
    if ((hourBuckets[h] ?? 0) > peakVal) {
      peakVal = hourBuckets[h] ?? 0;
      peakHour = h;
    }
  }
  return peakHour;
}

export function computeRarity(activeDays: number, sessions: number): CardRarity {
  if (activeDays >= 60 || sessions >= 120) return 'SSR';
  if (activeDays >= 20 || sessions >= 30) return 'SR';
  return 'R';
}

/**
 * Normalizes a persisted or incoming rarity value to the current `SSR > SR > R` tier set.
 * Maps legacy `'UR'` shares to `'SSR'` so existing shared links continue rendering cleanly.
 */
export function normalizeRarity(raw: unknown): CardRarity {
  if (raw === 'SSR' || raw === 'UR') return 'SSR';
  if (raw === 'SR') return 'SR';
  if (raw === 'R') return 'R';
  return 'SSR';
}

export function aggregateReport(
  events: NormalizedTurnEvent[],
  year: number,
): WrappedReport {
  const filtered = events.filter((e) => {
    if (!Number.isFinite(e.timestamp) || e.timestamp <= 0) return false;
    return new Date(e.timestamp).getFullYear() === year;
  });

  const activeDaySet = new Set<string>();
  const hourBuckets = new Array<number>(24).fill(0);
  const monthlyBuckets: Map<ModelFamily, number>[] = Array.from(
    { length: 12 },
    () => new Map<ModelFamily, number>(),
  );

  interface ModelAcc {
    turns: number;
    sessions: Set<string>;
    tokens: number;
    days: Set<string>;
    toolCalls: number;
    hours: number[];
    lateNightTurns: number;
    sessionTotals: Map<string, { turns: number; ts: number; agent: AgentId }>;
    agents: Map<AgentId, { sessions: Set<string>; turns: number }>;
  }

  const modelStats = new Map<ModelFamily, ModelAcc>();
  const agentStats = new Map<
    AgentId,
    {
      sessions: Set<string>;
      turns: number;
      toolCalls: number;
      models: Map<ModelFamily, number>;
    }
  >();
  const sessionTotals = new Map<
    string,
    { turns: number; ts: number; agent: AgentId; models: Map<ModelFamily, number> }
  >();

  let totalTurns = 0;
  let totalToolCalls = 0;
  let totalTokens = 0;
  let lateNightTurns = 0;

  for (const ev of filtered) {
    const turns = Math.max(1, ev.turns);
    const tools = Math.max(0, ev.toolCalls);
    const tokens = (ev.inputTokens ?? 0) + (ev.outputTokens ?? 0);
    const sessionKey = `${ev.agent}:${ev.sessionId}`;
    const dayKey = formatDayKey(ev.timestamp);

    totalTurns += turns;
    totalToolCalls += tools;
    totalTokens += tokens;

    activeDaySet.add(dayKey);

    const d = new Date(ev.timestamp);
    const hour = d.getHours();
    const month = d.getMonth();
    const isLate = hour >= 23 || hour <= 4;
    hourBuckets[hour] = (hourBuckets[hour] ?? 0) + turns;
    if (isLate) lateNightTurns += turns;

    const mBucket = monthlyBuckets[month]!;
    mBucket.set(ev.modelFamily, (mBucket.get(ev.modelFamily) ?? 0) + turns);

    let ms = modelStats.get(ev.modelFamily);
    if (!ms) {
      ms = {
        turns: 0,
        sessions: new Set(),
        tokens: 0,
        days: new Set(),
        toolCalls: 0,
        hours: new Array<number>(24).fill(0),
        lateNightTurns: 0,
        sessionTotals: new Map(),
        agents: new Map(),
      };
      modelStats.set(ev.modelFamily, ms);
    }
    ms.turns += turns;
    ms.sessions.add(sessionKey);
    ms.tokens += tokens;
    ms.days.add(dayKey);
    ms.toolCalls += tools;
    ms.hours[hour] = (ms.hours[hour] ?? 0) + turns;
    if (isLate) ms.lateNightTurns += turns;

    let mst = ms.sessionTotals.get(sessionKey);
    if (!mst) {
      mst = { turns: 0, ts: ev.timestamp, agent: ev.agent };
      ms.sessionTotals.set(sessionKey, mst);
    }
    mst.turns += turns;
    if (ev.timestamp > mst.ts) mst.ts = ev.timestamp;

    let mAg = ms.agents.get(ev.agent);
    if (!mAg) {
      mAg = { sessions: new Set(), turns: 0 };
      ms.agents.set(ev.agent, mAg);
    }
    mAg.sessions.add(sessionKey);
    mAg.turns += turns;

    let as = agentStats.get(ev.agent);
    if (!as) {
      as = { sessions: new Set(), turns: 0, toolCalls: 0, models: new Map() };
      agentStats.set(ev.agent, as);
    }
    as.sessions.add(sessionKey);
    as.turns += turns;
    as.toolCalls += tools;
    as.models.set(ev.modelFamily, (as.models.get(ev.modelFamily) ?? 0) + turns);

    let st = sessionTotals.get(sessionKey);
    if (!st) {
      st = { turns: 0, ts: ev.timestamp, agent: ev.agent, models: new Map() };
      sessionTotals.set(sessionKey, st);
    }
    st.turns += turns;
    if (ev.timestamp > st.ts) st.ts = ev.timestamp;
    st.models.set(ev.modelFamily, (st.models.get(ev.modelFamily) ?? 0) + turns);
  }

  // Per-model detailed breakdown sorted by turns desc
  const models: ModelSummary[] = Array.from(modelStats.entries())
    .map(([family, st]) => {
      const mPeak = findPeakHour(st.hours);
      let lbTurns = 0;
      let lbTs = Date.UTC(year, 0, 1);
      let lbAgent: AgentId = 'antigravity';
      for (const s of st.sessionTotals.values()) {
        if (s.turns > lbTurns) {
          lbTurns = s.turns;
          lbTs = s.ts;
          lbAgent = s.agent;
        }
      }
      const mAgents = Array.from(st.agents.entries())
        .map(([id, a]) => ({
          id,
          name: AGENT_LABELS[id],
          sessions: a.sessions.size,
          turns: a.turns,
        }))
        .sort((a, b) => b.sessions - a.sessions);

      const longestBattle: LongestBattle = {
        turns: lbTurns,
        date: formatDateDot(lbTs),
        agent: lbAgent,
        modelFamily: family,
      };

      return {
        family,
        turns: st.turns,
        sessions: st.sessions.size,
        sharePct: totalTurns > 0 ? Math.round((st.turns / totalTurns) * 100) : 0,
        tokens: st.tokens,
        activeDays: st.days.size,
        toolCalls: st.toolCalls,
        peakHour: mPeak,
        peakHourLabel: formatHour(mPeak),
        lateNightPct:
          st.turns > 0 ? Math.round((st.lateNightTurns / st.turns) * 100) : 0,
        longestBattle,
        agents: mAgents,
      };
    })
    .sort((a, b) => b.turns - a.turns);

  // Pick primary model among the 6 community-canon SSR characters
  const primaryEntry = models.find(
    (m): m is ModelSummary & { family: MainModelFamily } =>
      (MAIN_MODELS as string[]).includes(m.family),
  );
  const primaryModel: MainModelFamily = primaryEntry?.family ?? 'gemini';
  const syncPct = primaryEntry?.sharePct ?? 0;

  // Agent breakdown sorted by sessions desc
  const agents: AgentSummary[] = Array.from(agentStats.entries())
    .map(([id, st]) => {
      let topModel: ModelFamily = 'other';
      let topVal = -1;
      for (const [m, c] of st.models.entries()) {
        if (c > topVal) {
          topVal = c;
          topModel = m;
        }
      }
      return {
        id,
        name: AGENT_LABELS[id],
        sessions: st.sessions.size,
        turns: st.turns,
        toolCalls: st.toolCalls,
        topModel,
      };
    })
    .sort((a, b) => b.sessions - a.sessions);

  const peakHour = findPeakHour(hourBuckets);

  // Longest battle session overall
  let longestTurns = 0;
  let longestTs = Date.UTC(year, 0, 1);
  let longestAgent: AgentId = agents[0]?.id ?? 'antigravity';
  let longestModel: ModelFamily = primaryModel;
  for (const st of sessionTotals.values()) {
    if (st.turns > longestTurns) {
      longestTurns = st.turns;
      longestTs = st.ts;
      longestAgent = st.agent;
      let bestM: ModelFamily = primaryModel;
      let bestC = -1;
      for (const [m, c] of st.models.entries()) {
        if (c > bestC) {
          bestC = c;
          bestM = m;
        }
      }
      longestModel = bestM;
    }
  }

  // Monthly dominant model family
  const monthlyDominant: (ModelFamily | null)[] = monthlyBuckets.map((bucket) => {
    let best: ModelFamily | null = null;
    let max = 0;
    for (const [m, c] of bucket.entries()) {
      if (c > max) {
        max = c;
        best = m;
      }
    }
    return best;
  });

  const lateNightPct =
    totalTurns > 0 ? Math.round((lateNightTurns / totalTurns) * 100) : 0;

  const activeDays = activeDaySet.size;
  const rarity: CardRarity = computeRarity(activeDays, sessionTotals.size);

  let archetypeId: WrappedReport['archetypeId'] = 'daylight-craftsman';
  if (lateNightPct >= 28 || (peakHour >= 0 && peakHour <= 4)) {
    archetypeId = 'night-alchemist';
  } else if (agents.length >= 4) {
    archetypeId = 'polyglot-summoner';
  } else if (longestTurns >= 120) {
    archetypeId = 'marathon-debugger';
  } else if (totalToolCalls >= 5000) {
    archetypeId = 'terminal-sprinter';
  } else if (sessionTotals.size >= 300) {
    archetypeId = 'parallel-commander';
  }

  return {
    version: 1,
    year,
    generatedAt: new Date().toISOString(),
    primaryModel,
    rarity,
    syncPct,
    totalSessions: sessionTotals.size,
    totalTurns,
    activeDays,
    totalToolCalls,
    totalTokens,
    peakHour,
    peakHourLabel: formatHour(peakHour),
    lateNightPct,
    longestBattle: {
      turns: longestTurns,
      date: formatDateDot(longestTs),
      agent: longestAgent,
      modelFamily: longestModel,
    },
    models,
    agents,
    monthlyDominant,
    archetypeId,
  };
}
