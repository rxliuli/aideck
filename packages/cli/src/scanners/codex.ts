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

export const codexScanner: AgentScanner = {
  id: 'codex',
  async scan({ paths, year }) {
    const events: NormalizedTurnEvent[] = [];
    let detected = false;
    let filesScanned = 0;
    const yearStartMs = Date.UTC(year, 0, 1);

    for (const root of paths.codexSessions) {
      if (!fs.existsSync(root)) continue;
      detected = true;
      const files = await walkFiles(root, (_, name) => name.endsWith('.jsonl'), 5);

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
        let pendingToolCalls = 0;
        let sessionHasTurn = false;
        let sessionFirstTs: number | null = null;

        await readJsonlLines(file, (obj) => {
          const ts = parseTimestampMs(obj.timestamp);
          const payload = obj.payload as Record<string, unknown> | undefined;

          if (obj.type === 'turn_context' && typeof payload?.model === 'string') {
            currentModel = payload.model;
          }

          if (ts && !sessionFirstTs && isTimestampInYear(ts, year)) {
            sessionFirstTs = ts;
          }

          if (
            obj.type === 'response_item' &&
            (payload?.type === 'function_call' || payload?.type === 'custom_tool_call')
          ) {
            pendingToolCalls++;
          }

          if (
            obj.type === 'response_item' &&
            (payload?.type === 'agent_message' ||
              (payload?.type === 'message' && payload?.role === 'assistant'))
          ) {
            if (!ts || !isTimestampInYear(ts, year)) return;
            sessionHasTurn = true;
            events.push({
              agent: 'codex',
              sessionId,
              timestamp: ts,
              modelRaw: currentModel,
              modelFamily: classifyModelFamily(currentModel, 'codex'),
              turns: 1,
              toolCalls: pendingToolCalls,
            });
            pendingToolCalls = 0;
          }

          if (
            obj.type === 'event_msg' &&
            payload?.type === 'token_count' &&
            ts &&
            isTimestampInYear(ts, year)
          ) {
            const info = payload.info as Record<string, unknown> | undefined;
            const last = info?.last_token_usage as Record<string, unknown> | undefined;
            if (last) {
              const inputTokens =
                typeof last.input_tokens === 'number' ? last.input_tokens : 0;
              const outputTokens =
                typeof last.output_tokens === 'number' ? last.output_tokens : 0;
              if (inputTokens > 0 || outputTokens > 0) {
                const prev = events[events.length - 1];
                if (prev && prev.agent === 'codex' && prev.sessionId === sessionId) {
                  prev.inputTokens = (prev.inputTokens ?? 0) + inputTokens;
                  prev.outputTokens = (prev.outputTokens ?? 0) + outputTokens;
                }
              }
            }
          }
        });

        if (!sessionHasTurn && sessionFirstTs) {
          events.push({
            agent: 'codex',
            sessionId,
            timestamp: sessionFirstTs,
            modelRaw: currentModel,
            modelFamily: classifyModelFamily(currentModel, 'codex'),
            turns: 1,
            toolCalls: pendingToolCalls,
          });
        }
      }
    }

    return { agent: 'codex', events, detected, filesScanned };
  },
};
