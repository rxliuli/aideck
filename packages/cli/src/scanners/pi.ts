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

export const piScanner: AgentScanner = {
  id: 'pi',
  async scan({ paths, year }) {
    const events: NormalizedTurnEvent[] = [];
    let detected = false;
    let filesScanned = 0;
    const yearStartMs = Date.UTC(year, 0, 1);

    for (const root of paths.piSessions) {
      if (!fs.existsSync(root)) continue;
      detected = true;
      const files = await walkFiles(root, (_, name) => name.endsWith('.jsonl'), 4);

      for (const file of files) {
        let stat: fs.Stats;
        try {
          stat = await fs.promises.stat(file);
        } catch {
          continue;
        }
        if (stat.mtimeMs < yearStartMs) continue;
        filesScanned++;

        const sessionId = path.relative(root, file);
        let currentModel: string | undefined;

        await readJsonlLines(file, (obj) => {
          if (obj.type === 'model_change' && typeof obj.modelId === 'string') {
            currentModel = obj.modelId;
            return;
          }
          if (obj.type !== 'message') return;
          const msg = obj.message as Record<string, unknown> | undefined;
          if (!msg) return;
          const ts = parseTimestampMs(obj.timestamp);
          if (!ts || !isTimestampInYear(ts, year)) return;

          if (msg.role === 'toolResult') {
            const prev = events[events.length - 1];
            if (prev && prev.agent === 'pi' && prev.sessionId === sessionId) {
              prev.toolCalls += 1;
            }
            return;
          }

          if (msg.role !== 'assistant') return;
          const modelRaw =
            typeof msg.model === 'string'
              ? msg.model
              : typeof msg.provider === 'string'
                ? `${msg.provider}/${currentModel ?? ''}`
                : currentModel;
          const usage = msg.usage as Record<string, unknown> | undefined;
          const inputTokens =
            typeof usage?.input === 'number' ? usage.input : 0;
          const outputTokens =
            typeof usage?.output === 'number' ? usage.output : 0;

          events.push({
            agent: 'pi',
            sessionId,
            timestamp: ts,
            modelRaw,
            modelFamily: classifyModelFamily(modelRaw, 'pi'),
            turns: 1,
            toolCalls: 0,
            inputTokens,
            outputTokens,
          });
        });
      }
    }

    return { agent: 'pi', events, detected, filesScanned };
  },
};
