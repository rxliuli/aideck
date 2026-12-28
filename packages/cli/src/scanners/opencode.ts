import fs from 'node:fs';
import { classifyModelFamily, type NormalizedTurnEvent } from '@aideck/shared';
import { querySqliteReadOnly } from '../sqlite.js';
import { isTimestampInYear, parseTimestampMs } from './fs-utils.js';
import type { AgentScanner } from './types.js';

export const opencodeScanner: AgentScanner = {
  id: 'opencode',
  async scan({ paths, year }) {
    const events: NormalizedTurnEvent[] = [];
    let detected = false;
    let filesScanned = 0;

    for (const dbPath of paths.opencodeDb) {
      if (!fs.existsSync(dbPath)) continue;
      detected = true;
      filesScanned++;

      const rows = await querySqliteReadOnly(
        dbPath,
        'SELECT session_id, time_created, data FROM message',
      );

      for (const row of rows) {
        if (typeof row.data !== 'string') continue;
        const ts = parseTimestampMs(row.time_created);
        if (!ts || !isTimestampInYear(ts, year)) continue;
        try {
          const data = JSON.parse(row.data) as Record<string, unknown>;
          if (data.role !== 'assistant') continue;
          const modelObj = data.model as Record<string, unknown> | undefined;
          const modelRaw =
            typeof data.modelID === 'string'
              ? data.modelID
              : typeof modelObj?.modelID === 'string'
                ? modelObj.modelID
                : undefined;
          const tokens = data.tokens as Record<string, unknown> | undefined;
          events.push({
            agent: 'opencode',
            sessionId: String(row.session_id ?? 'default'),
            timestamp: ts,
            modelRaw,
            modelFamily: classifyModelFamily(modelRaw, 'opencode'),
            turns: 1,
            toolCalls: 0,
            inputTokens: typeof tokens?.input === 'number' ? tokens.input : 0,
            outputTokens: typeof tokens?.output === 'number' ? tokens.output : 0,
          });
        } catch {
          // ignore invalid json
        }
      }
    }

    return { agent: 'opencode', events, detected, filesScanned };
  },
};
