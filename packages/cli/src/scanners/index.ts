import { aggregateReport, type WrappedReport } from '@aideck/shared';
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

export interface FullScanOutput {
  report: WrappedReport;
  perAgent: AgentScanResult[];
  elapsedMs: number;
}

export async function runLocalScan(opts?: {
  year?: number;
  paths?: ResolvedAgentPaths;
}): Promise<FullScanOutput> {
  const start = Date.now();
  const year = opts?.year ?? new Date().getFullYear();
  const paths = opts?.paths ?? resolveAgentPaths();

  const perAgent = await Promise.all(
    ALL_SCANNERS.map((scanner) =>
      scanner.scan({ paths, year }).catch(
        (): AgentScanResult => ({
          agent: scanner.id,
          events: [],
          detected: false,
          filesScanned: 0,
        }),
      ),
    ),
  );

  const allEvents = perAgent.flatMap((r) => r.events);
  const report = aggregateReport(allEvents, year);

  return {
    report,
    perAgent,
    elapsedMs: Date.now() - start,
  };
}
