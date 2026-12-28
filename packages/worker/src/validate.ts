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
const VALID_LANGS = new Set(['zh', 'en', 'jp'] as const);
const VALID_ARCHETYPES = new Set([
  'night-alchemist',
  'parallel-commander',
  'terminal-sprinter',
  'polyglot-summoner',
  'marathon-debugger',
  'daylight-craftsman',
] as const);

export const MAX_SHARE_PAYLOAD_BYTES = 16 * 1024;
export const MAX_OG_IMAGE_BYTES = 512 * 1024;
export const MAX_SHARE_UPLOAD_BYTES = 600 * 1024;

export interface ValidatedOgImage {
  bytes: Uint8Array;
  contentType: 'image/png' | 'image/jpeg' | 'image/webp';
  ext: 'png' | 'jpg' | 'webp';
}

export interface StoredShareRecord {
  report: WrappedReport;
  editTokenHash?: string;
  ogKey?: string;
  ogContentType?: string;
  updatedAt: number;
}

function clampInt(v: unknown, min: number, max: number): number {
  const n = typeof v === 'number' && Number.isFinite(v) ? Math.round(v) : min;
  return Math.max(min, Math.min(max, n));
}

export function sanitizeHandle(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const cleaned = raw
    .trim()
    .replace(/^@+/, '')
    .replace(/[^\p{L}\p{N}_.\- ]/gu, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 32);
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

  const lang = VALID_LANGS.has(o.lang as 'zh' | 'en' | 'jp')
    ? (o.lang as 'zh' | 'en' | 'jp')
    : undefined;

  return {
    version: 1,
    year,
    generatedAt: new Date().toISOString(),
    ...(lang ? { lang } : {}),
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

export async function readBoundedBytes(
  request: Request,
  maxBytes: number,
): Promise<Uint8Array<ArrayBuffer>> {
  const lenHeader = request.headers.get('content-length');
  if (lenHeader && Number(lenHeader) > maxBytes) {
    throw new Error('Payload too large');
  }
  const reader = request.body?.getReader();
  if (!reader) return new Uint8Array(new ArrayBuffer(0));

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
  const merged = new Uint8Array(new ArrayBuffer(total));
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return merged;
}

export async function readBoundedJson(
  request: Request,
  maxBytes = MAX_SHARE_PAYLOAD_BYTES,
): Promise<unknown> {
  const bytes = await readBoundedBytes(request, maxBytes);
  if (bytes.byteLength === 0) return null;
  const text = new TextDecoder().decode(bytes);
  return JSON.parse(text);
}

/**
 * Validates raw image bytes strictly by magic number (PNG, JPEG, or WebP) and size.
 */
export function validateOgImageBytes(bytes: Uint8Array): ValidatedOgImage | null {
  if (bytes.byteLength < 12 || bytes.byteLength > MAX_OG_IMAGE_BYTES) {
    return null;
  }
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return { bytes, contentType: 'image/png', ext: 'png' };
  }
  // JPEG: FF D8 FF
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return { bytes, contentType: 'image/jpeg', ext: 'jpg' };
  }
  // WebP: RIFF....WEBP
  if (
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return { bytes, contentType: 'image/webp', ext: 'webp' };
  }
  return null;
}

export interface ParsedSharePayload {
  report: WrappedReport;
  ogImage?: ValidatedOgImage;
  editTokenFromBody?: string;
}

/**
 * Parses either multipart/form-data (report JSON + optional ogImage file)
 * or legacy application/json (report JSON only) with strict byte ceilings.
 */
export async function parseShareUploadRequest(
  request: Request,
): Promise<ParsedSharePayload> {
  const ct = (request.headers.get('content-type') || '').toLowerCase();

  if (ct.includes('multipart/form-data')) {
    const rawBytes = await readBoundedBytes(request, MAX_SHARE_UPLOAD_BYTES);
    const synthetic = new Response(rawBytes, {
      headers: { 'Content-Type': request.headers.get('content-type') || '' },
    });
    const form = await synthetic.formData();
    const reportEntry = form.get('report');
    if (typeof reportEntry !== 'string') {
      throw new Error('Invalid WrappedReport payload');
    }
    if (new TextEncoder().encode(reportEntry).byteLength > MAX_SHARE_PAYLOAD_BYTES) {
      throw new Error('Payload too large');
    }
    let parsedReport: unknown;
    try {
      parsedReport = JSON.parse(reportEntry);
    } catch {
      throw new Error('Invalid WrappedReport payload');
    }
    const clean = sanitizeWrappedReport(parsedReport);
    if (!clean) {
      throw new Error('Invalid WrappedReport payload');
    }

    let ogImage: ValidatedOgImage | undefined;
    const imgEntry = form.get('ogImage');
    if (imgEntry && typeof imgEntry !== 'string') {
      if (imgEntry.size > MAX_OG_IMAGE_BYTES) {
        throw new Error('Payload too large');
      }
      const buf = new Uint8Array(await imgEntry.arrayBuffer());
      const validated = validateOgImageBytes(buf);
      if (!validated) {
        throw new Error('Invalid OG image format');
      }
      ogImage = validated;
    }

    const tokenEntry = form.get('editToken');
    const editTokenFromBody =
      typeof tokenEntry === 'string' && tokenEntry.trim().length > 0
        ? tokenEntry.trim()
        : undefined;

    return { report: clean, ogImage, editTokenFromBody };
  }

  const raw = await readBoundedJson(request, MAX_SHARE_PAYLOAD_BYTES);
  const clean = sanitizeWrappedReport(raw);
  if (!clean) {
    throw new Error('Invalid WrappedReport payload');
  }
  return { report: clean };
}

/**
 * Reads either the new envelope StoredShareRecord or legacy bare WrappedReport from KV.
 */
export function parseStoredShare(raw: string): StoredShareRecord | null {
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object') return null;
    if (parsed.report && typeof parsed.report === 'object') {
      const report = parsed.report as WrappedReport;
      if (report.version !== 1) return null;
      return {
        report,
        editTokenHash:
          typeof parsed.editTokenHash === 'string' ? parsed.editTokenHash : undefined,
        ogKey: typeof parsed.ogKey === 'string' ? parsed.ogKey : undefined,
        ogContentType:
          typeof parsed.ogContentType === 'string' ? parsed.ogContentType : undefined,
        updatedAt:
          typeof parsed.updatedAt === 'number' && Number.isFinite(parsed.updatedAt)
            ? parsed.updatedAt
            : Date.parse(report.generatedAt) || 0,
      };
    }
    if (parsed.version === 1) {
      const report = parsed as unknown as WrappedReport;
      return {
        report,
        updatedAt: Date.parse(report.generatedAt) || 0,
      };
    }
    return null;
  } catch {
    return null;
  }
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

export function generateEditToken(byteLen = 24): string {
  const bytes = new Uint8Array(byteLen);
  crypto.getRandomValues(bytes);
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export async function hashEditToken(token: string): Promise<string> {
  const data = new TextEncoder().encode(token);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export function extractBearerToken(request: Request): string | undefined {
  const auth = request.headers.get('Authorization');
  if (!auth) return undefined;
  const match = auth.match(/^Bearer\s+([A-Za-z0-9_-]{16,128})$/);
  return match?.[1];
}
