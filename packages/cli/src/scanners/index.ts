import {
  AGENT_LABELS,
  DEFAULT_YEAR,
  aggregateReport,
  type AgentId,
  type WrappedReport,
} from '@aideck/shared';
import { resolveAgentPaths, type ResolvedAgentPaths } from '../paths.js';
import { antigravityScanner } from './antigravity.js';
import { claudeCodeScanner } from './claude-code.js';
import { codexScanner } from './codex.js';
import { cursorScanner } from './cursor.js';
import { geminiCliScanner } from './gemini-cli.js';
import { grokBotScanner } from './grokbot.js';
import { hermesScanner } from './hermes.js';
import { opencodeScanner } from './opencode.js';
import { piScanner } from './pi.js';
import type { AgentScanResult, AgentScanner } from './types.js';
import { vscodeCopilotScanner } from './vscode-copilot.js';

export const ALL_SCANNERS: AgentScanner[] = [
  antigravityScanner,
  claudeCodeScanner,
  codexScanner,
  cursorScanner,
  vscodeCopilotScanner,
  geminiCliScanner,
  opencodeScanner,
  piScanner,
  hermesScanner,
  grokBotScanner,
];

export interface AgentScanProgress {
  agent: AgentId;
  name: string;
  detected: boolean;
  sessions: number;
  filesScanned: number;
  completed: number;
  total: number;
}

export interface FullScanOutput {
  report: WrappedReport;
  perAgent: AgentScanResult[];
  elapsedMs: number;
}

export async function runLocalScan(opts?: {
  year?: number;
  paths?: ResolvedAgentPaths;
  onAgentProgress?: (progress: AgentScanProgress) => void;
}): Promise<FullScanOutput> {
  const start = Date.now();
  const year = opts?.year ?? DEFAULT_YEAR;
  const paths = opts?.paths ?? resolveAgentPaths();
  const total = ALL_SCANNERS.length;
  let completed = 0;

  const perAgent = await Promise.all(
    ALL_SCANNERS.map(async (scanner) => {
      const result = await scanner.scan({ paths, year }).catch(
        (): AgentScanResult => ({
          agent: scanner.id,
          events: [],
          detected: false,
          filesScanned: 0,
        }),
      );

      completed += 1;
      if (opts?.onAgentProgress) {
        const sessionKeys = new Set<string>();
        for (const ev of result.events) {
          if (!Number.isFinite(ev.timestamp) || ev.timestamp <= 0) continue;
          if (new Date(ev.timestamp).getFullYear() !== year) continue;
          sessionKeys.add(`${ev.agent}:${ev.sessionId}`);
        }
        const sessions = sessionKeys.size;
        try {
          opts.onAgentProgress({
            agent: scanner.id,
            name: AGENT_LABELS[scanner.id],
            detected: result.detected || sessions > 0,
            sessions,
            filesScanned: result.filesScanned,
            completed,
            total,
          });
        } catch {
          // ignore listener errors so scanning completes cleanly
        }
      }

      return result;
    }),
  );

  const allEvents = perAgent.flatMap((r) => r.events);
  const report = aggregateReport(allEvents, year);

  return {
    report,
    perAgent,
    elapsedMs: Date.now() - start,
  };
}
