import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';

export async function walkFiles(
  rootDir: string,
  predicate: (fullPath: string, name: string) => boolean,
  maxDepth = 5,
): Promise<string[]> {
  const results: string[] = [];
  if (!fs.existsSync(rootDir)) return results;

  async function visit(dir: string, depth: number): Promise<void> {
    if (depth > maxDepth) return;
    let entries: fs.Dirent[];
    try {
      entries = await fs.promises.readdir(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        await visit(full, depth + 1);
      } else if (entry.isFile() && predicate(full, entry.name)) {
        results.push(full);
      }
    }
  }

  await visit(rootDir, 0);
  return results;
}

export async function readJsonlLines(
  filePath: string,
  onObject: (obj: Record<string, unknown>) => void,
): Promise<void> {
  let stream: fs.ReadStream | undefined;
  try {
    stream = fs.createReadStream(filePath, { encoding: 'utf8' });
    const rl = readline.createInterface({ input: stream, crlfDelay: Infinity });
    for await (const line of rl) {
      if (!line || line[0] !== '{') continue;
      try {
        const parsed = JSON.parse(line) as unknown;
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          onObject(parsed as Record<string, unknown>);
        }
      } catch {
        // skip malformed jsonl line
      }
    }
  } catch {
    // ignore unreadable file
  } finally {
    stream?.destroy();
  }
}

export function parseTimestampMs(raw: unknown): number | null {
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    // Seconds vs milliseconds heuristic
    return raw < 1e12 ? Math.round(raw * 1000) : Math.round(raw);
  }
  if (typeof raw === 'string' && raw.length > 0) {
    const n = Number(raw);
    if (Number.isFinite(n) && n > 1e8) {
      return n < 1e12 ? Math.round(n * 1000) : Math.round(n);
    }
    const parsed = Date.parse(raw);
    if (Number.isFinite(parsed)) return parsed;
  }
  return null;
}

export function isTimestampInYear(ts: number, year: number): boolean {
  return new Date(ts).getFullYear() === year;
}
