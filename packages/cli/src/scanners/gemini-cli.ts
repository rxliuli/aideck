import fs from 'node:fs';
import path from 'node:path';
import { classifyModelFamily, type NormalizedTurnEvent } from '@aideck/shared';
import { isTimestampInYear, parseTimestampMs, walkFiles } from './fs-utils.js';
import type { AgentScanner } from './types.js';

export const geminiCliScanner: AgentScanner = {
  id: 'gemini-cli',
  async scan({ paths, year }) {
    const events: NormalizedTurnEvent[] = [];
    let detected = false;
    let filesScanned = 0;
    const yearStartMs = Date.UTC(year, 0, 1);

    for (const root of paths.geminiCliTmp) {
      if (!fs.existsSync(root)) continue;
      detected = true;
      const files = await walkFiles(
        root,
        (full, name) =>
          name.endsWith('.json') &&
          (full.includes(`${path.sep}chats${path.sep}`) || name.startsWith('session-')),
        4,
      );

      for (const file of files) {
        let stat: fs.Stats;
        try {
          stat = await fs.promises.stat(file);
        } catch {
          continue;
        }
        if (stat.mtimeMs < yearStartMs) continue;
        filesScanned++;
        try {
          const doc = JSON.parse(await fs.promises.readFile(file, 'utf8')) as Record<
            string,
            unknown
          >;
          const sessionId =
            typeof doc.sessionId === 'string'
              ? doc.sessionId
              : path.relative(root, file);
          const fallbackTs = parseTimestampMs(doc.startTime ?? doc.lastUpdated);
          const msgs = Array.isArray(doc.messages) ? doc.messages : [];
          for (const m of msgs) {
            if (!m || typeof m !== 'object') continue;
            const msg = m as Record<string, unknown>;
            if (msg.type !== 'gemini' && msg.role !== 'model' && msg.role !== 'assistant') {
              continue;
            }
            const ts = parseTimestampMs(msg.timestamp) ?? fallbackTs;
            if (!ts || !isTimestampInYear(ts, year)) continue;
            const modelRaw = typeof msg.model === 'string' ? msg.model : undefined;
            const toolCalls = Array.isArray(msg.toolCalls) ? msg.toolCalls.length : 0;
            const tokens = msg.tokens as Record<string, unknown> | undefined;
            events.push({
              agent: 'gemini-cli',
              sessionId,
              timestamp: ts,
              modelRaw,
              modelFamily: classifyModelFamily(modelRaw, 'gemini-cli'),
              turns: 1,
              toolCalls,
              inputTokens: typeof tokens?.input === 'number' ? tokens.input : 0,
              outputTokens: typeof tokens?.output === 'number' ? tokens.output : 0,
            });
          }
        } catch {
          // ignore invalid json
        }
      }
    }

    return { agent: 'gemini-cli', events, detected, filesScanned };
  },
};
