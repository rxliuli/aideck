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

export const claudeCodeScanner: AgentScanner = {
  id: 'claude-code',
  async scan({ paths, year }) {
    const events: NormalizedTurnEvent[] = [];
    let detected = false;
    let filesScanned = 0;
    const yearStartMs = Date.UTC(year, 0, 1);

    for (const root of paths.claudeProjects) {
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

        await readJsonlLines(file, (obj) => {
          if (obj.type !== 'assistant') return;
          const msg = obj.message as Record<string, unknown> | undefined;
          if (!msg) return;
          const ts = parseTimestampMs(obj.timestamp);
          if (!ts || !isTimestampInYear(ts, year)) return;
          const modelRaw = typeof msg.model === 'string' ? msg.model : undefined;
          const content = Array.isArray(msg.content) ? msg.content : [];
          let toolCalls = 0;
          for (const part of content) {
            if (part && typeof part === 'object' && (part as Record<string, unknown>).type === 'tool_use') {
              toolCalls++;
            }
          }
          const usage = msg.usage as Record<string, unknown> | undefined;
          const inputTokens =
            typeof usage?.input_tokens === 'number' ? usage.input_tokens : 0;
          const outputTokens =
            typeof usage?.output_tokens === 'number' ? usage.output_tokens : 0;

          events.push({
            agent: 'claude-code',
            sessionId,
            timestamp: ts,
            modelRaw,
            modelFamily: classifyModelFamily(modelRaw, 'claude-code'),
            turns: 1,
            toolCalls,
            inputTokens,
            outputTokens,
          });
        });
      }
    }

    return { agent: 'claude-code', events, detected, filesScanned };
  },
};
