import { describe, expect, test } from 'bun:test';
import { resolveAgentPaths } from './paths.js';

describe('resolveAgentPaths cross-platform', () => {
  test('resolves macOS paths', () => {
    const p = resolveAgentPaths({ home: '/Users/dev', platform: 'darwin', env: {} });
    expect(p.cursorUserDirs[0]).toContain('/Users/dev/Library/Application Support/Cursor/User');
    expect(p.vscodeUserDirs[0]).toContain('/Users/dev/Library/Application Support/Code/User');
    expect(p.codexSessions[0]).toBe('/Users/dev/.codex/sessions');
  });

  test('resolves Windows paths with APPDATA & LOCALAPPDATA', () => {
    const p = resolveAgentPaths({
      home: '/C/Users/dev',
      platform: 'win32',
      env: { APPDATA: '/C/Users/dev/AppData/Roaming', LOCALAPPDATA: '/C/Users/dev/AppData/Local' },
    });
    expect(p.cursorUserDirs[0]).toContain('AppData/Roaming/Cursor/User');
    expect(p.opencodeDb.some((x) => x.includes('AppData/Local/opencode/opencode.db'))).toBe(true);
  });

  test('resolves Linux XDG paths and env overrides', () => {
    const p = resolveAgentPaths({
      home: '/home/dev',
      platform: 'linux',
      env: {
        XDG_CONFIG_HOME: '/home/dev/.cfg',
        XDG_DATA_HOME: '/home/dev/.data',
        CLAUDE_CONFIG_DIR: '/custom/claude',
      },
    });
    expect(p.claudeProjects[0]).toBe('/custom/claude/projects');
    expect(p.cursorUserDirs[0]).toBe('/home/dev/.cfg/Cursor/User');
    expect(p.opencodeDb[0]).toBe('/home/dev/.data/opencode/opencode.db');
  });
});
