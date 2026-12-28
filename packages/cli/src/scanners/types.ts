import type { AgentId, NormalizedTurnEvent } from '@aideck/shared';
import type { ResolvedAgentPaths } from '../paths.js';

export interface ScannerContext {
  paths: ResolvedAgentPaths;
  year: number;
}

export interface AgentScanResult {
  agent: AgentId;
  events: NormalizedTurnEvent[];
  detected: boolean;
  filesScanned: number;
}

export interface AgentScanner {
  id: AgentId;
  scan(ctx: ScannerContext): Promise<AgentScanResult>;
}
