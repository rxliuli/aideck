import fs from 'node:fs';
import path from 'node:path';
import { classifyModelFamily, type NormalizedTurnEvent } from '@aideck/shared';
import { querySqliteReadOnly } from '../sqlite.js';
import { isTimestampInYear, parseTimestampMs } from './fs-utils.js';
import type { AgentScanner } from './types.js';

export const cursorScanner: AgentScanner = {
  id: 'cursor',
  async scan({ paths, year }) {
    const events: NormalizedTurnEvent[] = [];
    let detected = false;
    let filesScanned = 0;

    for (const userDir of paths.cursorUserDirs) {
      const dbPath = path.join(userDir, 'globalStorage', 'state.vscdb');
      if (!fs.existsSync(dbPath)) continue;
      detected = true;
      filesScanned++;

      const rows = await querySqliteReadOnly(
        dbPath,
        "SELECT key, value FROM cursorDiskKV WHERE key LIKE 'composerData:%'",
      );

      for (const row of rows) {
        if (typeof row.value !== 'string') continue;
        try {
          const data = JSON.parse(row.value) as Record<string, unknown>;
          const ts = parseTimestampMs(data.createdAt ?? data.lastUpdatedAt);
          if (!ts || !isTimestampInYear(ts, year)) continue;
          const headers = Array.isArray(data.fullConversationHeadersOnly)
            ? data.fullConversationHeadersOnly
            : Array.isArray(data.conversation)
              ? data.conversation
              : [];
          if (headers.length === 0 && !data.text) continue;

          const modelCfg = data.modelConfig as Record<string, unknown> | undefined;
          const modelRaw =
            typeof modelCfg?.modelName === 'string' ? modelCfg.modelName : undefined;
          const sessionId =
            typeof data.composerId === 'string' ? data.composerId : String(row.key);
          const turns = Math.max(1, Math.ceil(headers.length / 2));

          events.push({
            agent: 'cursor',
            sessionId,
            timestamp: ts,
            modelRaw,
            modelFamily: classifyModelFamily(modelRaw, 'cursor'),
            turns,
            toolCalls: 0,
          });
        } catch {
          // skip invalid composer json
        }
      }
    }

    return { agent: 'cursor', events, detected, filesScanned };
  },
};
