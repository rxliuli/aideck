import fs from 'node:fs';
import { classifyModelFamily, type NormalizedTurnEvent } from '@aideck/shared';
import { querySqliteReadOnly } from '../sqlite.js';
import { isTimestampInYear, parseTimestampMs } from './fs-utils.js';
import type { AgentScanner } from './types.js';

export const hermesScanner: AgentScanner = {
  id: 'hermes',
  async scan({ paths, year }) {
    const events: NormalizedTurnEvent[] = [];
    let detected = false;
    let filesScanned = 0;

    for (const dbPath of paths.hermesDb) {
      if (!fs.existsSync(dbPath)) continue;
      detected = true;
      filesScanned++;

      const rows = await querySqliteReadOnly(
        dbPath,
        'SELECT id, model, started_at, message_count, tool_call_count, input_tokens, output_tokens FROM sessions',
      );

      for (const row of rows) {
        const ts = parseTimestampMs(row.started_at);
        if (!ts || !isTimestampInYear(ts, year)) continue;
        const modelRaw = typeof row.model === 'string' ? row.model : undefined;
        const turns =
          typeof row.message_count === 'number' && row.message_count > 0
            ? Math.max(1, Math.ceil(row.message_count / 2))
            : 1;
        const toolCalls =
          typeof row.tool_call_count === 'number' ? row.tool_call_count : 0;
        const inputTokens =
          typeof row.input_tokens === 'number' ? row.input_tokens : 0;
        const outputTokens =
          typeof row.output_tokens === 'number' ? row.output_tokens : 0;

        events.push({
          agent: 'hermes',
          sessionId: String(row.id ?? ts),
          timestamp: ts,
          modelRaw,
          modelFamily: classifyModelFamily(modelRaw, 'hermes'),
          turns,
          toolCalls,
          inputTokens,
          outputTokens,
        });
      }
    }

    return { agent: 'hermes', events, detected, filesScanned };
  },
};
