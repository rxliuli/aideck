import { DEFAULT_YEAR, type AgentId, type WrappedReport } from '@aideck/shared';

export interface ScanProgressItem {
  agent: AgentId;
  name: string;
  detected: boolean;
  sessions: number;
  filesScanned: number;
  completed: number;
  total: number;
}

export interface LocalBootstrap {
  mode: 'local';
  status?: 'scanning' | 'ready';
  report?: WrappedReport;
  totalAgents?: number;
  completedAgents?: ScanProgressItem[];
  shareApiBase: string;
  animatedAssetsBaseUrl?: string;
}

const DEFAULT_DEMO_YEAR = DEFAULT_YEAR;

export const DEMO_REPORT: WrappedReport = {
  version: 1,
  year: DEFAULT_DEMO_YEAR,
  generatedAt: `${DEFAULT_DEMO_YEAR}-12-28T12:00:00.000Z`,
  handle: 'rxliuli',
  primaryModel: 'gemini',
  rarity: 'SSR',
  syncPct: 54,
  totalSessions: 1428,
  totalTurns: 12460,
  activeDays: 294,
  totalToolCalls: 18640,
  totalTokens: 98400000,
  peakHour: 1,
  peakHourLabel: '01:00 AM',
  lateNightPct: 34,
  longestBattle: {
    turns: 186,
    date: `${DEFAULT_DEMO_YEAR}.08.19`,
    agent: 'antigravity',
    modelFamily: 'gemini',
  },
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
      peakHourLabel: '01:00 AM',
      lateNightPct: 36,
      longestBattle: { turns: 186, date: `${DEFAULT_DEMO_YEAR}.08.19`, agent: 'antigravity', modelFamily: 'gemini' },
      agents: [{ id: 'antigravity', name: 'Antigravity', sessions: 810, turns: 6728 }],
    },
    {
      family: 'claude',
      turns: 3115,
      sessions: 380,
      sharePct: 25,
      tokens: 24000000,
      activeDays: 142,
      toolCalls: 3400,
      peakHour: 23,
      peakHourLabel: '11:00 PM',
      lateNightPct: 28,
      longestBattle: { turns: 124, date: `${DEFAULT_DEMO_YEAR}.05.12`, agent: 'vscode-copilot', modelFamily: 'claude' },
      agents: [{ id: 'vscode-copilot', name: 'VS Code Copilot', sessions: 380, turns: 3115 }],
    },
    {
      family: 'deepseek',
      turns: 1495,
      sessions: 162,
      sharePct: 12,
      tokens: 11200000,
      activeDays: 88,
      toolCalls: 2600,
      peakHour: 16,
      peakHourLabel: '04:00 PM',
      lateNightPct: 14,
      longestBattle: { turns: 92, date: `${DEFAULT_DEMO_YEAR}.09.03`, agent: 'pi', modelFamily: 'deepseek' },
      agents: [{ id: 'pi', name: 'Pi', sessions: 162, turns: 1495 }],
    },
    {
      family: 'gpt',
      turns: 748,
      sessions: 52,
      sharePct: 6,
      tokens: 5100000,
      activeDays: 31,
      toolCalls: 1100,
      peakHour: 15,
      peakHourLabel: '03:00 PM',
      lateNightPct: 10,
      longestBattle: { turns: 64, date: `${DEFAULT_DEMO_YEAR}.03.18`, agent: 'codex', modelFamily: 'gpt' },
      agents: [{ id: 'codex', name: 'Codex CLI', sessions: 52, turns: 748 }],
    },
    {
      family: 'qwen',
      turns: 374,
      sessions: 24,
      sharePct: 3,
      tokens: 2100000,
      activeDays: 16,
      toolCalls: 340,
      peakHour: 21,
      peakHourLabel: '09:00 PM',
      lateNightPct: 18,
      longestBattle: { turns: 42, date: `${DEFAULT_DEMO_YEAR}.04.22`, agent: 'opencode', modelFamily: 'qwen' },
      agents: [{ id: 'opencode', name: 'OpenCode', sessions: 24, turns: 374 }],
    },
  ],
  agents: [
    { id: 'antigravity', name: 'Antigravity', sessions: 810, turns: 6900, toolCalls: 11200, topModel: 'gemini' },
    { id: 'vscode-copilot', name: 'VS Code Copilot', sessions: 380, turns: 2800, toolCalls: 3400, topModel: 'claude' },
    { id: 'pi', name: 'Pi', sessions: 162, turns: 1700, toolCalls: 2600, topModel: 'deepseek' },
    { id: 'codex', name: 'Codex CLI', sessions: 52, turns: 680, toolCalls: 1100, topModel: 'gpt' },
    { id: 'opencode', name: 'OpenCode', sessions: 24, turns: 380, toolCalls: 340, topModel: 'qwen' },
  ],
  monthlyDominant: [
    'claude', 'claude', 'gemini', 'gemini', 'claude', 'gemini',
    'gemini', 'deepseek', 'gemini', 'claude', 'gemini', 'gemini',
  ],
  archetypeId: 'night-alchemist',
};

export async function fetchLocalReport(): Promise<LocalBootstrap | null> {
  try {
    const res = await fetch('/api/report', { cache: 'no-store' });
    if (!res.ok) return null;
    const data = (await res.json()) as LocalBootstrap;
    if (
      data &&
      data.mode === 'local' &&
      (data.status === 'scanning' || Boolean(data.report))
    ) {
      return data;
    }
    return null;
  } catch {
    return null;
  }
}

export interface LocalScanStreamHandlers {
  onAgent?: (item: ScanProgressItem) => void;
  onDone: (payload: { report: WrappedReport; elapsedMs: number }) => void;
  onError?: () => void;
}

export function subscribeLocalScanStream(
  handlers: LocalScanStreamHandlers,
): () => void {
  if (typeof EventSource === 'undefined') {
    handlers.onError?.();
    return () => {};
  }

  let closed = false;
  const es = new EventSource('/api/scan-stream');

  const cleanup = () => {
    if (closed) return;
    closed = true;
    es.close();
  };

  es.addEventListener('agent', (evt) => {
    if (closed) return;
    try {
      const data = JSON.parse((evt as MessageEvent).data) as ScanProgressItem;
      handlers.onAgent?.(data);
    } catch {
      // ignore malformed event payload
    }
  });

  es.addEventListener('done', (evt) => {
    if (closed) return;
    try {
      const data = JSON.parse((evt as MessageEvent).data) as {
        report?: WrappedReport;
        elapsedMs?: number;
      };
      cleanup();
      if (data?.report) {
        handlers.onDone({
          report: data.report,
          elapsedMs: data.elapsedMs ?? 0,
        });
      } else {
        handlers.onError?.();
      }
    } catch {
      cleanup();
      handlers.onError?.();
    }
  });

  es.addEventListener('scan-error', () => {
    if (closed) return;
    cleanup();
    handlers.onError?.();
  });

  es.addEventListener('error', () => {
    if (closed) return;
    cleanup();
    handlers.onError?.();
  });

  return cleanup;
}

export async function fetchSharedReport(id: string): Promise<WrappedReport | null> {
  try {
    const res = await fetch(`/api/share/${encodeURIComponent(id)}`);
    if (!res.ok) return null;
    return (await res.json()) as WrappedReport;
  } catch {
    return null;
  }
}

export interface SavedShareState {
  id: string;
  editToken: string;
  url: string;
  handle?: string;
  updatedAt: number;
}

const SHARE_STATE_STORAGE_KEY = 'aideck-share-state-v1';

function readLocalStorageShareMap(): Record<string, SavedShareState> {
  try {
    const raw = window.localStorage.getItem(SHARE_STATE_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, SavedShareState>) : {};
  } catch {
    return {};
  }
}

function writeLocalStorageShareMap(map: Record<string, SavedShareState>): void {
  try {
    window.localStorage.setItem(SHARE_STATE_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // ignore private browsing / quota errors
  }
}

export async function loadSavedShareState(
  year: number,
  isLocalMode: boolean,
): Promise<SavedShareState | null> {
  if (isLocalMode) {
    try {
      const res = await fetch(`/api/share-state?year=${encodeURIComponent(String(year))}`, {
        cache: 'no-store',
      });
      if (res.ok) {
        const data = (await res.json()) as { state?: SavedShareState | null };
        if (data?.state?.id && data.state.editToken) {
          return data.state;
        }
        return null;
      }
    } catch {
      // fall through to localStorage fallback
    }
  }
  const map = readLocalStorageShareMap();
  const entry = map[String(year)];
  return entry?.id && entry.editToken ? entry : null;
}

export async function saveShareState(
  year: number,
  state: SavedShareState,
  isLocalMode: boolean,
): Promise<void> {
  const map = readLocalStorageShareMap();
  map[String(year)] = state;
  writeLocalStorageShareMap(map);

  if (isLocalMode) {
    try {
      await fetch('/api/share-state', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ year, state }),
      });
    } catch {
      // ignore local persistence failure; localStorage still has a copy
    }
  }
}

export class ShareRateLimitError extends Error {
  constructor(message = 'Rate limited') {
    super(message);
    this.name = 'ShareRateLimitError';
  }
}

export interface PublishShareOptions {
  report: WrappedReport;
  shareApiBase: string;
  ogImage?: { blob: Blob; filename: string };
  existing?: { id: string; editToken: string } | null;
}

export interface PublishShareResult {
  id: string;
  url: string;
  editToken: string;
  updatedAt: number;
  updated: boolean;
  ogImageUrl?: string;
}

function buildShareFormData(
  report: WrappedReport,
  ogImage?: { blob: Blob; filename: string },
): FormData {
  const fd = new FormData();
  fd.set('report', JSON.stringify(report));
  if (ogImage) {
    fd.set('ogImage', ogImage.blob, ogImage.filename);
  }
  return fd;
}

export async function publishSharedReport(
  opts: PublishShareOptions,
): Promise<PublishShareResult> {
  const { report, shareApiBase, ogImage, existing } = opts;
  const base = shareApiBase.replace(/\/+$/, '');
  const origin = base || window.location.origin;

  // Attempt in-place overwrite when an existing share ID + editToken is cached
  if (existing?.id && existing.editToken) {
    const putUrl = base
      ? `${base}/api/share/${encodeURIComponent(existing.id)}`
      : `/api/share/${encodeURIComponent(existing.id)}`;
    const putRes = await fetch(putUrl, {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${existing.editToken}`,
      },
      body: buildShareFormData(report, ogImage),
    });

    if (putRes.status === 429) {
      throw new ShareRateLimitError();
    }

    if (putRes.ok) {
      const data = (await putRes.json()) as {
        id: string;
        url?: string;
        updatedAt?: number;
        ogImageUrl?: string;
      };
      return {
        id: data.id || existing.id,
        url: data.url || `${origin}/s/${existing.id}`,
        editToken: existing.editToken,
        updatedAt: data.updatedAt ?? Date.now(),
        updated: true,
        ogImageUrl: data.ogImageUrl,
      };
    }

    // Only fall back to creating a fresh share if the remote record expired (404) or token was invalidated (403)
    if (putRes.status !== 404 && putRes.status !== 403) {
      throw new Error(`Share endpoint returned HTTP ${putRes.status}`);
    }
  }

  const postUrl = base ? `${base}/api/share` : '/api/share';
  const res = await fetch(postUrl, {
    method: 'POST',
    body: buildShareFormData(report, ogImage),
  });
  if (res.status === 429) {
    throw new ShareRateLimitError();
  }
  if (!res.ok) {
    throw new Error(`Share endpoint returned HTTP ${res.status}`);
  }
  const data = (await res.json()) as {
    id: string;
    url?: string;
    editToken?: string;
    updatedAt?: number;
    ogImageUrl?: string;
  };
  return {
    id: data.id,
    url: data.url || `${origin}/s/${data.id}`,
    editToken: data.editToken ?? '',
    updatedAt: data.updatedAt ?? Date.now(),
    updated: false,
    ogImageUrl: data.ogImageUrl,
  };
}
