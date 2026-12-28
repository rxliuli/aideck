import type { WrappedReport } from '@aideck/shared';

export interface LocalBootstrap {
  mode: 'local';
  report: WrappedReport;
  shareApiBase: string;
  animatedAssetsBaseUrl?: string;
}

export const DEMO_REPORT: WrappedReport = {
  version: 1,
  year: 2026,
  generatedAt: '2026-12-28T12:00:00.000Z',
  handle: 'rxliuli',
  primaryModel: 'gemini',
  rarity: 'UR',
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
    date: '2026.08.19',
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
      longestBattle: { turns: 186, date: '2026.08.19', agent: 'antigravity', modelFamily: 'gemini' },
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
      longestBattle: { turns: 124, date: '2026.05.12', agent: 'vscode-copilot', modelFamily: 'claude' },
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
      longestBattle: { turns: 92, date: '2026.09.03', agent: 'pi', modelFamily: 'deepseek' },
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
      longestBattle: { turns: 64, date: '2026.03.18', agent: 'codex', modelFamily: 'gpt' },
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
      longestBattle: { turns: 42, date: '2026.04.22', agent: 'opencode', modelFamily: 'qwen' },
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
    if (data && data.mode === 'local' && data.report) return data;
    return null;
  } catch {
    return null;
  }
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

export async function publishSharedReport(
  report: WrappedReport,
  shareApiBase: string,
): Promise<{ id: string; url: string }> {
  const base = shareApiBase.replace(/\/+$/, '');
  const endpoint = base ? `${base}/api/share` : '/api/share';
  const res = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(report),
  });
  if (!res.ok) {
    throw new Error(`Share endpoint returned HTTP ${res.status}`);
  }
  const data = (await res.json()) as { id: string; url?: string };
  const origin = base || window.location.origin;
  return {
    id: data.id,
    url: data.url || `${origin}/s/${data.id}`,
  };
}
