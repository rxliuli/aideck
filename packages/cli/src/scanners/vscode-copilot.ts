import fs from 'node:fs';
import path from 'node:path';
import { classifyModelFamily, type NormalizedTurnEvent } from '@aideck/shared';
import {
  isTimestampInYear,
  parseTimestampMs,
  readJsonlLines,
} from './fs-utils.js';
import type { AgentScanner } from './types.js';

export const vscodeCopilotScanner: AgentScanner = {
  id: 'vscode-copilot',
  async scan({ paths, year }) {
    const events: NormalizedTurnEvent[] = [];
    let detected = false;
    let filesScanned = 0;
    const yearStartMs = Date.UTC(year, 0, 1);

    const chatDirs: string[] = [];
    for (const userDir of paths.vscodeUserDirs) {
      if (!fs.existsSync(userDir)) continue;
      detected = true;

      const emptyDir = path.join(userDir, 'globalStorage', 'emptyWindowChatSessions');
      if (fs.existsSync(emptyDir)) chatDirs.push(emptyDir);

      const wsDir = path.join(userDir, 'workspaceStorage');
      if (fs.existsSync(wsDir)) {
        try {
          const workspaces = await fs.promises.readdir(wsDir, { withFileTypes: true });
          for (const ws of workspaces) {
            if (!ws.isDirectory()) continue;
            const cs = path.join(wsDir, ws.name, 'chatSessions');
            if (fs.existsSync(cs)) chatDirs.push(cs);
          }
        } catch {
          // ignore
        }
      }
    }

    for (const dir of chatDirs) {
      let files: string[];
      try {
        files = await fs.promises.readdir(dir);
      } catch {
        continue;
      }

      for (const file of files) {
        if (!file.endsWith('.json') && !file.endsWith('.jsonl')) continue;
        const full = path.join(dir, file);
        let stat: fs.Stats;
        try {
          stat = await fs.promises.stat(full);
        } catch {
          continue;
        }
        if (stat.mtimeMs < yearStartMs) continue;
        filesScanned++;
        const fallbackSessionId = path.basename(file, path.extname(file));

        if (file.endsWith('.json')) {
          try {
            const raw = await fs.promises.readFile(full, 'utf8');
            const doc = JSON.parse(raw) as Record<string, unknown>;
            const sessionId =
              typeof doc.sessionId === 'string' ? doc.sessionId : fallbackSessionId;
            const reqs = Array.isArray(doc.requests) ? doc.requests : [];
            const fallbackTs = parseTimestampMs(doc.creationDate ?? doc.lastMessageDate);

            for (const req of reqs) {
              if (!req || typeof req !== 'object') continue;
              const r = req as Record<string, unknown>;
              const ts = parseTimestampMs(r.timestamp) ?? fallbackTs;
              if (!ts || !isTimestampInYear(ts, year)) continue;
              const modelRaw = typeof r.modelId === 'string' ? r.modelId : undefined;
              const resp = Array.isArray(r.response) ? r.response : [];
              let toolCalls = 0;
              for (const part of resp) {
                if (
                  part &&
                  typeof part === 'object' &&
                  String((part as Record<string, unknown>).kind ?? '').includes('tool')
                ) {
                  toolCalls++;
                }
              }
              events.push({
                agent: 'vscode-copilot',
                sessionId,
                timestamp: ts,
                modelRaw,
                modelFamily: classifyModelFamily(modelRaw, 'vscode-copilot'),
                turns: 1,
                toolCalls,
              });
            }
          } catch {
            // ignore broken file
          }
        } else {
          // Newer VS Code delta-patched .jsonl format (kind: 0 snapshot, kind: 1/2 updates)
          let sessionId = fallbackSessionId;
          let currentModel: string | undefined;
          let fallbackTs: number | null = null;
          let turnsFound = 0;

          await readJsonlLines(full, (obj) => {
            const v = obj.v as Record<string, unknown> | undefined;
            if (obj.kind === 0 && v && typeof v === 'object') {
              if (typeof v.sessionId === 'string') sessionId = v.sessionId;
              fallbackTs = parseTimestampMs(v.creationDate);
              const reqs = Array.isArray(v.requests) ? v.requests : [];
              for (const req of reqs) {
                if (!req || typeof req !== 'object') continue;
                const r = req as Record<string, unknown>;
                const ts = parseTimestampMs(r.timestamp) ?? fallbackTs;
                if (!ts || !isTimestampInYear(ts, year)) continue;
                const modelRaw = typeof r.modelId === 'string' ? r.modelId : currentModel;
                turnsFound++;
                events.push({
                  agent: 'vscode-copilot',
                  sessionId,
                  timestamp: ts,
                  modelRaw,
                  modelFamily: classifyModelFamily(modelRaw, 'vscode-copilot'),
                  turns: 1,
                  toolCalls: 0,
                });
              }
            } else if (
              Array.isArray(obj.k) &&
              obj.k.includes('selectedModel') &&
              v &&
              typeof v === 'object'
            ) {
              if (typeof v.identifier === 'string') currentModel = v.identifier;
            } else if (
              Array.isArray(obj.k) &&
              obj.k[0] === 'requests' &&
              Array.isArray(obj.v)
            ) {
              for (const req of obj.v) {
                if (!req || typeof req !== 'object') continue;
                const r = req as Record<string, unknown>;
                const ts = parseTimestampMs(r.timestamp) ?? fallbackTs;
                if (!ts || !isTimestampInYear(ts, year)) continue;
                const modelRaw = typeof r.modelId === 'string' ? r.modelId : currentModel;
                turnsFound++;
                events.push({
                  agent: 'vscode-copilot',
                  sessionId,
                  timestamp: ts,
                  modelRaw,
                  modelFamily: classifyModelFamily(modelRaw, 'vscode-copilot'),
                  turns: 1,
                  toolCalls: 0,
                });
              }
            }
          });

          if (turnsFound === 0 && fallbackTs && isTimestampInYear(fallbackTs, year) && currentModel) {
            events.push({
              agent: 'vscode-copilot',
              sessionId,
              timestamp: fallbackTs,
              modelRaw: currentModel,
              modelFamily: classifyModelFamily(currentModel, 'vscode-copilot'),
              turns: 1,
              toolCalls: 0,
            });
          }
        }
      }
    }

    return { agent: 'vscode-copilot', events, detected, filesScanned };
  },
};
