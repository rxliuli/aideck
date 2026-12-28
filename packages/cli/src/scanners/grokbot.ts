import fs from 'node:fs';
import path from 'node:path';
import { classifyModelFamily, type NormalizedTurnEvent } from '@aideck/shared';
import {
  isTimestampInYear,
  parseTimestampMs,
  readJsonlLines,
  walkFiles,
} from './fs-utils.js';
import type { AgentScanner } from './types.js';

function decodeBase32(input: string): string {
  const alpha = 'abcdefghijklmnopqrstuvwxyz234567';
  let bits = '';
  for (const ch of input.toLowerCase()) {
    const idx = alpha.indexOf(ch);
    if (idx >= 0) bits += idx.toString(2).padStart(5, '0');
  }
  const bytes: number[] = [];
  for (let i = 0; i + 8 <= bits.length; i += 8) {
    bytes.push(parseInt(bits.slice(i, i + 8), 2));
  }
  return Buffer.from(bytes).toString('utf8');
}

export const grokBotScanner: AgentScanner = {
  id: 'grokbot',
  async scan({ paths, year }) {
    const events: NormalizedTurnEvent[] = [];
    let detected = false;
    let filesScanned = 0;

    // 1. Grok Bot desktop app (cloud-backed sandbox; reads local roster & reliability session metadata)
    for (const appDir of paths.grokBotDirs) {
      if (!fs.existsSync(appDir)) continue;
      detected = true;

      const persistDir = path.join(appDir, 'sand-client-persistence');
      if (fs.existsSync(persistDir)) {
        try {
          const files = await fs.promises.readdir(persistDir);
          for (const f of files) {
            if (!f.endsWith('.blob')) continue;
            const decodedKey = decodeBase32(f.replace(/\.blob$/, ''));
            if (!decodedKey.endsWith('.roster.last-roster')) continue;
            filesScanned++;
            try {
              const raw = JSON.parse(
                await fs.promises.readFile(path.join(persistDir, f), 'utf8'),
              ) as Record<string, unknown>;
              const val = raw.value as Record<string, unknown> | undefined;
              const rows = Array.isArray(val?.rows) ? val.rows : [];
              for (const row of rows) {
                if (!row || typeof row !== 'object') continue;
                const r = row as Record<string, unknown>;
                const id = typeof r.id === 'string' ? r.id : `grokbot-${filesScanned}`;
                const created = parseTimestampMs(r.createdAt);
                const updated = parseTimestampMs(r.updatedAt);
                const tsList = [created, updated].filter(
                  (t): t is number => t !== null && isTimestampInYear(t, year),
                );
                if (tsList.length === 0) continue;
                // Dedupe same-day created/updated into distinct day ticks
                const seenDays = new Set<string>();
                for (const ts of tsList) {
                  const dk = new Date(ts).toISOString().slice(0, 10);
                  if (seenDays.has(dk)) continue;
                  seenDays.add(dk);
                  events.push({
                    agent: 'grokbot',
                    sessionId: id,
                    timestamp: ts,
                    modelRaw: 'grok',
                    modelFamily: 'grok',
                    turns: 1,
                    toolCalls: 0,
                  });
                }
              }
            } catch {
              // skip invalid blob
            }
          }
        } catch {
          // ignore
        }
      }

      // Also check dune-reliability session logs (each file = an app session)
      const relSessDir = path.join(appDir, 'dune-reliability', 'sessions');
      if (fs.existsSync(relSessDir)) {
        try {
          const files = await fs.promises.readdir(relSessDir);
          for (const f of files) {
            if (!f.endsWith('.json')) continue;
            filesScanned++;
            try {
              const doc = JSON.parse(
                await fs.promises.readFile(path.join(relSessDir, f), 'utf8'),
              ) as Record<string, unknown>;
              const ts = parseTimestampMs(doc.startedAtMs ?? doc.heartbeatAtMs);
              if (!ts || !isTimestampInYear(ts, year)) continue;
              events.push({
                agent: 'grokbot',
                sessionId: `app-${path.basename(f, '.json')}`,
                timestamp: ts,
                modelRaw: 'grok',
                modelFamily: 'grok',
                turns: 1,
                toolCalls: 0,
              });
            } catch {
              // ignore
            }
          }
        } catch {
          // ignore
        }
      }
    }

    // 2. Grok CLI (~/.grok) if present
    for (const cliDir of paths.grokCliDirs) {
      if (!fs.existsSync(cliDir)) continue;
      detected = true;
      const files = await walkFiles(cliDir, (_, name) => name.endsWith('.jsonl'), 4);
      for (const file of files) {
        filesScanned++;
        const sessionId = path.relative(cliDir, file);
        await readJsonlLines(file, (obj) => {
          if (obj.role !== 'assistant' && obj.type !== 'assistant') return;
          const ts = parseTimestampMs(obj.timestamp ?? obj.createdAt ?? obj.created_at);
          if (!ts || !isTimestampInYear(ts, year)) return;
          const modelRaw = typeof obj.model === 'string' ? obj.model : 'grok';
          events.push({
            agent: 'grokbot',
            sessionId,
            timestamp: ts,
            modelRaw,
            modelFamily: classifyModelFamily(modelRaw, 'grokbot'),
            turns: 1,
            toolCalls: 0,
          });
        });
      }
    }

    return { agent: 'grokbot', events, detected, filesScanned };
  },
};
