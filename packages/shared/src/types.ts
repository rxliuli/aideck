export type ModelFamily =
  | 'claude'
  | 'gemini'
  | 'gpt'
  | 'grok'
  | 'deepseek'
  | 'qwen'
  | 'other';

export type MainModelFamily = Exclude<ModelFamily, 'other'>;

export type AgentId =
  | 'antigravity'
  | 'claude-code'
  | 'codex'
  | 'cursor'
  | 'vscode-copilot'
  | 'gemini-cli'
  | 'opencode'
  | 'pi'
  | 'hermes'
  | 'grokbot';

export type Lang = 'zh' | 'en' | 'jp';

export interface NormalizedTurnEvent {
  agent: AgentId;
  sessionId: string;
  timestamp: number; // Unix ms
  modelRaw?: string;
  modelFamily: ModelFamily;
  turns: number;
  toolCalls: number;
  inputTokens?: number;
  outputTokens?: number;
}

export interface AgentSummary {
  id: AgentId;
  name: string;
  sessions: number;
  turns: number;
  toolCalls: number;
  topModel: ModelFamily;
}

export interface ModelSummary {
  family: ModelFamily;
  turns: number;
  sessions: number;
  sharePct: number;
  tokens: number;
  activeDays: number;
  toolCalls: number;
  peakHour: number;
  peakHourLabel: string;
  lateNightPct: number;
  longestBattle: LongestBattle;
  agents: { id: AgentId; name: string; sessions: number; turns: number }[];
}

export interface LongestBattle {
  turns: number;
  date: string; // YYYY.MM.DD
  agent: AgentId;
  modelFamily: ModelFamily;
}

export type CardRarity = 'SSR' | 'SR' | 'R';

/**
 * Strictly anonymized summary report safe for local display and optional /s/<id> sharing.
 * Contains ZERO prompts, ZERO code snippets, ZERO file paths, and ZERO project names.
 */
export interface WrappedReport {
  version: 1;
  year: number;
  generatedAt: string; // ISO string
  lang?: Lang; // Language selected when sharing so OG metadata & /s/:id match
  handle?: string; // Optional user-provided display handle when sharing
  primaryModel: MainModelFamily;
  rarity: CardRarity;
  syncPct: number;
  totalSessions: number;
  totalTurns: number;
  activeDays: number;
  totalToolCalls: number;
  totalTokens: number;
  peakHour: number; // 0..23
  peakHourLabel: string; // e.g. "01:00 AM"
  lateNightPct: number; // % of turns between 23:00 and 04:59
  longestBattle: LongestBattle;
  models: ModelSummary[];
  agents: AgentSummary[];
  /** 12 entries (Jan..Dec), dominant model family or null when inactive */
  monthlyDominant: (ModelFamily | null)[];
  archetypeId:
    | 'night-alchemist'
    | 'parallel-commander'
    | 'terminal-sprinter'
    | 'polyglot-summoner'
    | 'marathon-debugger'
    | 'daylight-craftsman';
}

export interface AnimatedPortraitSpec {
  /** Filename (e.g. "gemini.mp4") resolved against the animated media base URL */
  mp4: string;
  /** Optional WebM filename (e.g. "gemini.webm") for smaller VP9/AV1 delivery */
  webm?: string;
}

export interface PersonaSpec {
  id: MainModelFamily;
  name: string;
  jpName: string;
  subModel: string;
  issue: string;
  accent: string;
  accentSoft: string;
  accentDeep: string;
  bgTint: string;
  portraitPath: string;
  animatedPortrait?: AnimatedPortraitSpec;
  role: Record<Lang, string>;
  quote: Record<Lang, string>;
}
