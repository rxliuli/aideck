import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export interface LocalShareStateEntry {
  id: string;
  editToken: string;
  url: string;
  handle?: string;
  updatedAt: number;
}

type ShareStateStore = Record<string, LocalShareStateEntry>;

export function resolveShareStatePath(overridePath?: string): string {
  if (overridePath) return overridePath;
  const cacheHome =
    process.env.XDG_CACHE_HOME?.trim() || path.join(os.homedir(), '.cache');
  return path.join(cacheHome, 'aideck', 'share-state.json');
}

function makeKey(shareApiBase: string, year: number): string {
  const normalizedBase = shareApiBase.replace(/\/+$/, '') || 'default';
  return `${normalizedBase}|${year}`;
}

function readStore(filePath: string): ShareStateStore {
  try {
    if (!fs.existsSync(filePath)) return {};
    const raw = fs.readFileSync(filePath, 'utf8');
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as ShareStateStore) : {};
  } catch {
    return {};
  }
}

export function loadLocalShareState(
  shareApiBase: string,
  year: number,
  overridePath?: string,
): LocalShareStateEntry | null {
  const filePath = resolveShareStatePath(overridePath);
  const store = readStore(filePath);
  const entry = store[makeKey(shareApiBase, year)];
  if (!entry || typeof entry.id !== 'string' || typeof entry.editToken !== 'string') {
    return null;
  }
  return entry;
}

export function saveLocalShareState(
  shareApiBase: string,
  year: number,
  entry: LocalShareStateEntry,
  overridePath?: string,
): void {
  const filePath = resolveShareStatePath(overridePath);
  const store = readStore(filePath);
  store[makeKey(shareApiBase, year)] = {
    id: entry.id,
    editToken: entry.editToken,
    url: entry.url,
    ...(entry.handle ? { handle: entry.handle } : {}),
    updatedAt: entry.updatedAt,
  };
  fs.mkdirSync(path.dirname(filePath), { recursive: true, mode: 0o700 });
  fs.writeFileSync(filePath, `${JSON.stringify(store, null, 2)}\n`, {
    encoding: 'utf8',
    mode: 0o600,
  });
}
