import {
  AGENT_LABELS,
  MAIN_MODELS,
  type AgentId,
  type MainModelFamily,
  type ModelFamily,
  type WrappedReport,
} from '@aideck/shared';

const VALID_MODELS = new Set<ModelFamily>([...MAIN_MODELS, 'other']);
const VALID_AGENTS = new Set<AgentId>(Object.keys(AGENT_LABELS) as AgentId[]);
const VALID_RARITIES = new Set(['UR', 'SSR', 'SR'] as const);
const VALID_ARCHETYPES = new Set([
  'night-alchemist',
  'parallel-commander',
  'terminal-sprinter',
  'polyglot-summoner',
  'marathon-debugger',
  'daylight-craftsman',
] as const);

export const MAX_SHARE_PAYLOAD_BYTES = 16 * 1024;

function clampInt(v: unknown, min: number, max: number): number {
  const n = typeof v === 'number' && Number.isFinite(v) ? Math.round(v) : min;
  return Math.max(min, Math.min(max, n));
}

function sanitizeHandle(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const cleaned = raw.trim().replace(/^@+/, '').replace(/[^a-zA-Z0-9_.-]/g, '').slice(0, 32);
  return cleaned || undefined;
}

/**
 * Strictly whitelists and sanitizes an incoming WrappedReport payload so that
 * no unexpected text, prompts, or file paths can ever be persisted in KV.
 */
export function sanitizeWrappedReport(input: unknown): WrappedReport | null {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return null;
  const o = input as Record<string, unknown>;

  if (o.version !== 1) return null;
  const year = clampInt(o.year, 2020, 2099);

  const primaryModel = MAIN_MODELS.includes(o.primaryModel as MainModelFamily)
    ? (o.primaryModel as MainModelFamily)
    : null;
  if (!primaryModel) return null;

  const rarity = VALID_RARITIES.has(o.rarity as 'UR' | 'SSR' | 'SR')
    ? (o.rarity as 'UR' | 'SSR' | 'SR')
    : 'SSR';

  const archetypeId = VALID_ARCHETYPES.has(o.archetypeId as WrappedReport['archetypeId'])
    ? (o.archetypeId as WrappedReport['archetypeId'])
    : 'daylight-craftsman';

  const rawModels = Array.isArray(o.models) ? o.models.slice(0, 10) : [];
  const models = rawModels
    .map((item) => {
      if (!item || typeof item !== 'object') return null;
      const m = item as Record<string, unknown>;
      if (!VALID_MODELS.has(m.family as ModelFamily)) return null;
      const family = m.family as ModelFamily;
      const mPeak = clampInt(m.peakHour, 0, 23);
      const mh12 = mPeak % 12 === 0 ? 12 : mPeak % 12;
      const mlb = (m.longestBattle && typeof m.longestBattle === 'object'
        ? m.longestBattle
        : {}) as Record<string, unknown>;
      const mAgentsRaw = Array.isArray(m.agents) ? m.agents.slice(0, 12) : [];
      const mAgents = mAgentsRaw
        .map((ag) => {
          if (!ag || typeof ag !== 'object') return null;
          const a = ag as Record<string, unknown>;
          if (!VALID_AGENTS.has(a.id as AgentId)) return null;
          const id = a.id as AgentId;
          return {
            id,
            name: AGENT_LABELS[id],
            sessions: clampInt(a.sessions, 0, 1_000_000),
            turns: clampInt(a.turns, 0, 10_000_000),
          };
        })
        .filter((x): x is NonNullable<typeof x> => x !== null);

      return {
        family,
        turns: clampInt(m.turns, 0, 10_000_000),
        sessions: clampInt(m.sessions, 0, 1_000_000),
        sharePct: clampInt(m.sharePct, 0, 100),
        tokens: clampInt(m.tokens, 0, 100_000_000_000),
        activeDays: clampInt(m.activeDays, 0, 366),
        toolCalls: clampInt(m.toolCalls, 0, 100_000_000),
        peakHour: mPeak,
        peakHourLabel: `${String(mh12).padStart(2, '0')}:00 ${mPeak >= 12 ? 'PM' : 'AM'}`,
        lateNightPct: clampInt(m.lateNightPct, 0, 100),
        longestBattle: {
          turns: clampInt(mlb.turns, 0, 100_000),
          date:
            typeof mlb.date === 'string' && /^\d{4}\.\d{2}\.\d{2}$/.test(mlb.date)
              ? mlb.date
              : `${year}.01.01`,
          agent: VALID_AGENTS.has(mlb.agent as AgentId)
            ? (mlb.agent as AgentId)
            : 'antigravity',
          modelFamily: family,
        },
        agents: mAgents,
      };
    })
    .filter((x): x is NonNullable<typeof x> => x !== null);

  const rawAgents = Array.isArray(o.agents) ? o.agents.slice(0, 12) : [];
  const agents = rawAgents
    .map((item) => {
      if (!item || typeof item !== 'object') return null;
      const a = item as Record<string, unknown>;
      if (!VALID_AGENTS.has(a.id as AgentId)) return null;
      const id = a.id as AgentId;
      const topModel = VALID_MODELS.has(a.topModel as ModelFamily)
        ? (a.topModel as ModelFamily)
        : 'other';
      return {
        id,
        name: AGENT_LABELS[id],
        sessions: clampInt(a.sessions, 0, 1_000_000),
        turns: clampInt(a.turns, 0, 10_000_000),
        toolCalls: clampInt(a.toolCalls, 0, 100_000_000),
        topModel,
      };
    })
    .filter((x): x is NonNullable<typeof x> => x !== null);

  const rawMonths = Array.isArray(o.monthlyDominant) ? o.monthlyDominant : [];
  const monthlyDominant: (ModelFamily | null)[] = Array.from({ length: 12 }, (_, idx) => {
    const val = rawMonths[idx];
    return VALID_MODELS.has(val as ModelFamily) ? (val as ModelFamily) : null;
  });

  const lb = (o.longestBattle && typeof o.longestBattle === 'object'
    ? o.longestBattle
    : {}) as Record<string, unknown>;
  const lbDate =
    typeof lb.date === 'string' && /^\d{4}\.\d{2}\.\d{2}$/.test(lb.date)
      ? lb.date
      : `${year}.01.01`;
  const lbAgent = VALID_AGENTS.has(lb.agent as AgentId)
    ? (lb.agent as AgentId)
    : agents[0]?.id ?? 'antigravity';
  const lbModel = VALID_MODELS.has(lb.modelFamily as ModelFamily)
    ? (lb.modelFamily as ModelFamily)
    : primaryModel;

  const peakHour = clampInt(o.peakHour, 0, 23);
  const h12 = peakHour % 12 === 0 ? 12 : peakHour % 12;
  const peakHourLabel = `${String(h12).padStart(2, '0')}:00 ${peakHour >= 12 ? 'PM' : 'AM'}`;

  return {
    version: 1,
    year,
    generatedAt: new Date().toISOString(),
    handle: sanitizeHandle(o.handle),
    primaryModel,
    rarity,
    syncPct: clampInt(o.syncPct, 0, 100),
    totalSessions: clampInt(o.totalSessions, 0, 1_000_000),
    totalTurns: clampInt(o.totalTurns, 0, 10_000_000),
    activeDays: clampInt(o.activeDays, 0, 366),
    totalToolCalls: clampInt(o.totalToolCalls, 0, 100_000_000),
    totalTokens: clampInt(o.totalTokens, 0, 100_000_000_000),
    peakHour,
    peakHourLabel,
    lateNightPct: clampInt(o.lateNightPct, 0, 100),
    longestBattle: {
      turns: clampInt(lb.turns, 0, 100_000),
      date: lbDate,
      agent: lbAgent,
      modelFamily: lbModel,
    },
    models,
    agents,
    monthlyDominant,
    archetypeId,
  };
}

export async function readBoundedJson(
  request: Request,
  maxBytes = MAX_SHARE_PAYLOAD_BYTES,
): Promise<unknown> {
  const lenHeader = request.headers.get('content-length');
  if (lenHeader && Number(lenHeader) > maxBytes) {
    throw new Error('Payload too large');
  }
  const reader = request.body?.getReader();
  if (!reader) return null;

  const chunks: Uint8Array[] = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) {
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel();
        throw new Error('Payload too large');
      }
      chunks.push(value);
    }
  }
  const merged = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }
  const text = new TextDecoder().decode(merged);
  return JSON.parse(text);
}

const ID_ALPHABET = '23456789abcdefghjkmnpqrstuvwxyz';

export function generateShareId(length = 8): string {
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  let out = '';
  for (const b of bytes) {
    out += ID_ALPHABET[b % ID_ALPHABET.length];
  }
  return out;
}
