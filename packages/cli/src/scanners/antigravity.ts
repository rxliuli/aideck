import fs from 'node:fs';
import path from 'node:path';
import { classifyModelFamily, type NormalizedTurnEvent } from '@aideck/shared';
import { isTimestampInYear, parseTimestampMs, readJsonlLines } from './fs-utils.js';
import type { AgentScanner } from './types.js';

export const antigravityScanner: AgentScanner = {
  id: 'antigravity',
  async scan({ paths, year }) {
    const events: NormalizedTurnEvent[] = [];
    let detected = false;
    let filesScanned = 0;
    const yearStartMs = Date.UTC(year, 0, 1);

    for (const brainDir of paths.antigravityBrains) {
      if (!fs.existsSync(brainDir)) continue;
      detected = true;
      let convs: fs.Dirent[];
      try {
        convs = await fs.promises.readdir(brainDir, { withFileTypes: true });
      } catch {
        continue;
      }

      for (const conv of convs) {
        if (!conv.isDirectory()) continue;
        const transcriptPath = path.join(
          brainDir,
          conv.name,
          '.system_generated',
          'logs',
          'transcript.jsonl',
        );
        let stat: fs.Stats;
        try {
          stat = await fs.promises.stat(transcriptPath);
        } catch {
          continue;
        }
        if (stat.mtimeMs < yearStartMs) continue;
        filesScanned++;

        await readJsonlLines(transcriptPath, (obj) => {
          if (obj.type !== 'PLANNER_RESPONSE') return;
          const ts = parseTimestampMs(obj.created_at);
          if (!ts || !isTimestampInYear(ts, year)) return;
          const modelRaw = typeof obj.model === 'string' ? obj.model : undefined;
          const toolCalls = Array.isArray(obj.tool_calls) ? obj.tool_calls.length : 0;
          const inputTokens =
            typeof obj.input_tokens === 'number' ? obj.input_tokens : 0;
          const outputTokens =
            typeof obj.output_tokens === 'number' ? obj.output_tokens : 0;

          events.push({
            agent: 'antigravity',
            sessionId: conv.name,
            timestamp: ts,
            modelRaw,
            modelFamily: classifyModelFamily(modelRaw, 'antigravity'),
            turns: 1,
            toolCalls,
            inputTokens,
            outputTokens,
          });
        });
      }
    }

    return { agent: 'antigravity', events, detected, filesScanned };
  },
};
