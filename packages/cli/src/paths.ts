import os from 'node:os';
import path from 'node:path';

export interface ResolvedAgentPaths {
  claudeProjects: string[];
  codexSessions: string[];
  antigravityBrains: string[];
  geminiCliTmp: string[];
  opencodeDb: string[];
  cursorUserDirs: string[];
  vscodeUserDirs: string[];
  piSessions: string[];
  hermesDb: string[];
  grokBotDirs: string[];
  grokCliDirs: string[];
}

function appSupportRoot(
  appName: string,
  platform: NodeJS.Platform,
  home: string,
  env: NodeJS.ProcessEnv,
): string {
  if (platform === 'darwin') {
    return path.join(home, 'Library', 'Application Support', appName, 'User');
  }
  if (platform === 'win32') {
    const appData = env.APPDATA || path.join(home, 'AppData', 'Roaming');
    return path.join(appData, appName, 'User');
  }
  const xdgConfig = env.XDG_CONFIG_HOME || path.join(home, '.config');
  return path.join(xdgConfig, appName, 'User');
}

function dedupe(list: (string | undefined)[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of list) {
    if (!item) continue;
    const resolved = path.resolve(item);
    if (!seen.has(resolved)) {
      seen.add(resolved);
      out.push(resolved);
    }
  }
  return out;
}

export function resolveAgentPaths(
  opts?: { home?: string; platform?: NodeJS.Platform; env?: NodeJS.ProcessEnv },
): ResolvedAgentPaths {
  const home = opts?.home ?? os.homedir();
  const platform = opts?.platform ?? process.platform;
  const env = opts?.env ?? process.env;

  const xdgData = env.XDG_DATA_HOME || path.join(home, '.local', 'share');
  const localAppData = env.LOCALAPPDATA || path.join(home, 'AppData', 'Local');

  return {
    claudeProjects: dedupe([
      env.CLAUDE_CONFIG_DIR ? path.join(env.CLAUDE_CONFIG_DIR, 'projects') : undefined,
      path.join(home, '.claude', 'projects'),
      path.join(home, '.config', 'claude', 'projects'),
    ]),
    codexSessions: dedupe([
      env.CODEX_HOME ? path.join(env.CODEX_HOME, 'sessions') : undefined,
      path.join(home, '.codex', 'sessions'),
    ]),
    antigravityBrains: dedupe([
      path.join(home, '.gemini', 'antigravity-cli', 'brain'),
      path.join(home, '.gemini', 'antigravity', 'brain'),
      path.join(home, '.gemini', 'antigravity-ide', 'brain'),
    ]),
    geminiCliTmp: dedupe([
      env.GEMINI_CLI_HOME ? path.join(env.GEMINI_CLI_HOME, 'tmp') : undefined,
      env.GEMINI_DATA_DIR ? path.join(env.GEMINI_DATA_DIR, 'tmp') : undefined,
      path.join(home, '.gemini', 'tmp'),
    ]),
    opencodeDb: dedupe([
      env.OPENCODE_DB,
      env.OPENCODE_DATA_DIR ? path.join(env.OPENCODE_DATA_DIR, 'opencode.db') : undefined,
      path.join(xdgData, 'opencode', 'opencode.db'),
      platform === 'win32' ? path.join(localAppData, 'opencode', 'opencode.db') : undefined,
    ]),
    cursorUserDirs: dedupe([
      env.CURSOR_DATA_PATH,
      appSupportRoot('Cursor', platform, home, env),
    ]),
    vscodeUserDirs: dedupe([
      env.VSCODE_DATA_PATH,
      appSupportRoot('Code', platform, home, env),
      appSupportRoot('Code - Insiders', platform, home, env),
    ]),
    piSessions: dedupe([
      env.PI_AGENT_DIR ? path.join(env.PI_AGENT_DIR, 'sessions') : undefined,
      path.join(home, '.pi', 'agent', 'sessions'),
    ]),
    hermesDb: dedupe([
      env.HERMES_HOME ? path.join(env.HERMES_HOME, 'state.db') : undefined,
      path.join(home, '.hermes', 'state.db'),
    ]),
    grokBotDirs: dedupe([
      env.GROKBOT_DATA_PATH,
      platform === 'darwin'
        ? path.join(home, 'Library', 'Application Support', 'Grok Bot')
        : platform === 'win32'
          ? path.join(env.APPDATA || path.join(home, 'AppData', 'Roaming'), 'Grok Bot')
          : path.join(env.XDG_CONFIG_HOME || path.join(home, '.config'), 'Grok Bot'),
    ]),
    grokCliDirs: dedupe([
      env.GROK_HOME,
      path.join(home, '.grok'),
    ]),
  };
}
