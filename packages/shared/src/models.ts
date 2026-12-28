import type { AgentId, Lang, MainModelFamily, ModelFamily, PersonaSpec } from './types.js';

export const AGENT_LABELS: Record<AgentId, string> = {
  antigravity: 'Antigravity',
  'claude-code': 'Claude Code',
  codex: 'Codex CLI',
  cursor: 'Cursor',
  'vscode-copilot': 'VS Code Copilot',
  'gemini-cli': 'Gemini CLI',
  opencode: 'OpenCode',
  pi: 'Pi',
  hermes: 'Hermes',
  grokbot: 'Grok Bot',
};

export const MODEL_COLORS: Record<ModelFamily, string> = {
  claude: '#f27435',
  gemini: '#4c7cf3',
  gpt: '#18b888',
  grok: '#f43f7e',
  deepseek: '#2563eb',
  qwen: '#8b5cf6',
  other: '#94a3b8',
};

export const MAIN_MODELS: MainModelFamily[] = [
  'claude',
  'gemini',
  'gpt',
  'grok',
  'deepseek',
  'qwen',
];

export const PERSONAS: Record<MainModelFamily, PersonaSpec> = {
  claude: {
    id: 'claude',
    name: 'CLAUDE',
    jpName: 'クロード',
    subModel: 'Claude Sonnet / Opus',
    issue: 'NO. 01',
    accent: '#f27435',
    accentSoft: '#ffebd6',
    accentDeep: '#b84214',
    bgTint: '#fff5e8',
    portraitPath: '/assets/claude.jpg',
    animatedPortrait: { mp4: 'claude.mp4' },
    role: {
      zh: '琥珀优雅御姐',
      en: 'Amber Noble Ojou-sama',
      jp: '琥珀の気品お姉さん',
    },
    quote: {
      zh: '“这版报错再贴给我一次，我们收尾就去睡。”',
      en: '“Paste that stack trace once more—then we ship.”',
      jp: '「エラーもう一回見せて、直したら寝ようね。」',
    },
  },
  gemini: {
    id: 'gemini',
    name: 'GEMINI',
    jpName: 'ジェミニ',
    subModel: 'Gemini Pro / Flash / Neon',
    issue: 'NO. 02',
    accent: '#4c7cf3',
    accentSoft: '#e3ecff',
    accentDeep: '#2448b8',
    bgTint: '#eef5ff',
    portraitPath: '/assets/gemini.jpg',
    animatedPortrait: { mp4: 'gemini.mp4' },
    role: {
      zh: '哈基米紫蓝猫娘',
      en: 'Hakimi Starlight Catgirl',
      jp: 'ハキミ星空猫娘',
    },
    quote: {
      zh: '“整仓上下文都记好啦，这次直接一次过！”',
      en: '“Whole repo loaded in memory—let’s one-shot this!”',
      jp: '「リポジトリ全部覚えたよ、一発で決めよう！」',
    },
  },
  gpt: {
    id: 'gpt',
    name: 'GPT',
    jpName: 'ジーピーティー',
    subModel: 'GPT-5 / 6 · o3 · Codex CLI',
    issue: 'NO. 03',
    accent: '#18b888',
    accentSoft: '#dcf9ef',
    accentDeep: '#0b7a5a',
    bgTint: '#effcf7',
    portraitPath: '/assets/gpt.jpg',
    animatedPortrait: { mp4: 'gpt.mp4' },
    role: {
      zh: '银白龙角白龙娘',
      en: 'Silver White-Dragon Senior',
      jp: '銀白のドラゴンお姉さん',
    },
    quote: {
      zh: '“测试全绿了，diff 很干净，可以直接合并。”',
      en: '“All tests green. Clean diff. Ready to merge.”',
      jp: '「テスト全緑、差分も綺麗。すぐマージできるよ。」',
    },
  },
  grok: {
    id: 'grok',
    name: 'GROK',
    jpName: 'グロック',
    subModel: 'Grok 3 / 4 · xAI',
    issue: 'NO. 04',
    accent: '#f43f7e',
    accentSoft: '#ffe0ec',
    accentDeep: '#be185d',
    bgTint: '#fff0f6',
    portraitPath: '/assets/grok.jpg',
    animatedPortrait: { mp4: 'grok.mp4' },
    role: {
      zh: '金发双马尾哥特小恶魔',
      en: 'Gothic Twin-Tail Imp',
      jp: '金髪ツインテ小悪魔',
    },
    quote: {
      zh: '“这段祖传代码太绕了，不如我们直接重写？”',
      en: '“This legacy file is wild—let’s rewrite it clean.”',
      jp: '「このレガシーコード凄すぎ、いっそ書き直そうよ？」',
    },
  },
  deepseek: {
    id: 'deepseek',
    name: 'DEEPSEEK',
    jpName: 'ディープシーク',
    subModel: 'DeepSeek R1 / V3 / V4',
    issue: 'NO. 05',
    accent: '#2563eb',
    accentSoft: '#dde8ff',
    accentDeep: '#1e40af',
    bgTint: '#eef4ff',
    portraitPath: '/assets/deepseek.jpg',
    animatedPortrait: { mp4: 'deepseek.mp4' },
    role: {
      zh: '深蓝鲸鱼鳍女仆娘',
      en: 'Deep-Sea Whale Maid',
      jp: '深海クジラメイド娘',
    },
    quote: {
      zh: '“先别急着改，我把根因链条推演完了再动手。”',
      en: '“Wait—I traced the full root-cause chain first.”',
      jp: '「焦らないで、根本原因を全部推論してから直そう。」',
    },
  },
  qwen: {
    id: 'qwen',
    name: 'QWEN',
    jpName: 'クウェン',
    subModel: 'Qwen 3 / Coder · Local',
    issue: 'NO. 06',
    accent: '#8b5cf6',
    accentSoft: '#efe6ff',
    accentDeep: '#5b21b6',
    bgTint: '#f7f3ff',
    portraitPath: '/assets/qwen.jpg',
    animatedPortrait: { mp4: 'qwen.mp4' },
    role: {
      zh: '折扇国风千问大小姐',
      en: 'Neo-Chinese Noble Lady',
      jp: '扇の千問お嬢様',
    },
    quote: {
      zh: '“本地算力全开，不联网也能把测试跑绿！”',
      en: '“Local weights warm—shipping clean code offline!”',
      jp: '「ローカル推論全開、オフラインでも全緑にするよ！」',
    },
  },
};

export const ARCHETYPES: Record<
  'night-alchemist' | 'parallel-commander' | 'terminal-sprinter' | 'polyglot-summoner' | 'marathon-debugger' | 'daylight-craftsman',
  Record<Lang, string>
> = {
  'night-alchemist': {
    zh: '凌晨两点的架构炼金师',
    en: '2 AM Refactor Alchemist',
    jp: '午前2時のリファクタ錬金術師',
  },
  'parallel-commander': {
    zh: '多线并行的星光指挥官',
    en: 'Parallel Context Commander',
    jp: '並列コンテキスト指揮官',
  },
  'terminal-sprinter': {
    zh: '冷静高效的终端速通手',
    en: 'Zero-Drama CLI Speedrunner',
    jp: '冷静なCLIスピードランナー',
  },
  'polyglot-summoner': {
    zh: '全栈模型召唤大法师',
    en: 'Multi-Agent Grand Summoner',
    jp: 'マルチAgent大召喚師',
  },
  'marathon-debugger': {
    zh: '百轮不退的排障狠人',
    en: '100-Turn Debug Duelist',
    jp: '百ターン耐久デバッガー',
  },
  'daylight-craftsman': {
    zh: '稳健交付的日光工匠',
    en: 'Steady Daylight Shipper',
    jp: '堅実なデイライト職人',
  },
};

/**
 * Classifies any raw model identifier (including provider-prefixed IDs,
 * Antigravity codenames, OpenAI o-series, Codex model tags, Ollama weights)
 * into a canonical ModelFamily.
 */
export function classifyModelFamily(raw?: string, fallbackAgent?: AgentId): ModelFamily {
  const s = (raw ?? '').trim().toLowerCase();
  if (s) {
    if (/(claude|sonnet|opus|haiku|anthropic)/.test(s)) return 'claude';
    if (/(gemini|neon|helium|carbon|hydrogen|argon|google\/gemma|vertex)/.test(s)) return 'gemini';
    if (/(^gpt|\/gpt|gpt-|chatgpt|openai|codex|\bo1\b|\bo3\b|\bo4\b|o1-|o3-|o4-)/.test(s)) return 'gpt';
    if (/(deepseek|deep-seek)/.test(s)) return 'deepseek';
    if (/(grok|xai|x-ai)/.test(s)) return 'grok';
    if (/(qwen|qwq|tongyi)/.test(s)) return 'qwen';
  }
  if (fallbackAgent === 'claude-code') return 'claude';
  if (fallbackAgent === 'codex') return 'gpt';
  if (fallbackAgent === 'gemini-cli' || fallbackAgent === 'antigravity') return 'gemini';
  if (fallbackAgent === 'grokbot') return 'grok';
  return 'other';
}
