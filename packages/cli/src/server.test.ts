import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { aggregateReport, type WrappedReport } from '@aideck/shared';
import { describe, expect, test } from 'vitest';
import type { AgentScanProgress } from './scanners/index.js';
import { createScanCoordinator, startLocalPreviewServer } from './server.js';

function makeSampleReport(): WrappedReport {
  return aggregateReport(
    [
      {
        agent: 'antigravity',
        sessionId: 'ag-1',
        timestamp: Date.UTC(2026, 4, 10, 14, 0, 0),
        modelFamily: 'gemini',
        turns: 12,
        toolCalls: 8,
        inputTokens: 1000,
        outputTokens: 500,
      },
      {
        agent: 'claude-code',
        sessionId: 'cc-1',
        timestamp: Date.UTC(2026, 5, 2, 23, 30, 0),
        modelFamily: 'claude',
        turns: 6,
        toolCalls: 4,
        inputTokens: 600,
        outputTokens: 300,
      },
    ],
    2026,
  );
}

interface ParsedSseEvent {
  event: string;
  data: unknown;
}

function parseSseBlock(block: string): ParsedSseEvent | null {
  const lines = block.split('\n').filter((l) => l.length > 0);
  if (lines.length === 0) return null;
  let event = 'message';
  const dataLines: string[] = [];
  for (const line of lines) {
    if (line.startsWith('event:')) {
      event = line.slice('event:'.length).trim();
    } else if (line.startsWith('data:')) {
      dataLines.push(line.slice('data:'.length).trim());
    }
  }
  if (dataLines.length === 0) return null;
  return {
    event,
    data: JSON.parse(dataLines.join('\n')),
  };
}

async function readSseStream(
  url: string,
  onFirstChunk?: () => void,
): Promise<{ contentType: string | null; events: ParsedSseEvent[] }> {
  const res = await fetch(url);
  expect(res.status).toBe(200);
  const contentType = res.headers.get('content-type');
  const reader = res.body?.getReader();
  expect(reader).toBeDefined();

  const decoder = new TextDecoder();
  let buffer = '';
  let fired = false;
  const events: ParsedSseEvent[] = [];

  while (reader) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    let idx: number;
    while ((idx = buffer.indexOf('\n\n')) !== -1) {
      const block = buffer.slice(0, idx);
      buffer = buffer.slice(idx + 2);
      const parsed = parseSseBlock(block);
      if (parsed) {
        events.push(parsed);
        if (!fired) {
          fired = true;
          onFirstChunk?.();
        }
      }
    }
  }

  return { contentType, events };
}

describe('local preview server', () => {
  test('GET /api/report returns scanning state while scan runs and ready state once completed', async () => {
    const coordinator = createScanCoordinator(3);
    const srv = await startLocalPreviewServer({ scan: coordinator });

    try {
      const firstProgress: AgentScanProgress = {
        agent: 'antigravity',
        name: 'Antigravity',
        detected: true,
        sessions: 42,
        filesScanned: 42,
        completed: 1,
        total: 3,
      };
      coordinator.emitProgress(firstProgress);

      const scanningRes = await fetch(`${srv.url}/api/report`);
      expect(scanningRes.status).toBe(200);
      expect(scanningRes.headers.get('cache-control')).toBe('no-store');
      const scanningBody = (await scanningRes.json()) as {
        mode: string;
        status: string;
        totalAgents: number;
        completedAgents: AgentScanProgress[];
        report?: WrappedReport;
      };
      expect(scanningBody.mode).toBe('local');
      expect(scanningBody.status).toBe('scanning');
      expect(scanningBody.totalAgents).toBe(3);
      expect(scanningBody.completedAgents).toEqual([firstProgress]);
      expect(scanningBody.report).toBeUndefined();

      const report = makeSampleReport();
      coordinator.complete({ report, elapsedMs: 321 });

      const readyRes = await fetch(`${srv.url}/api/report`);
      expect(readyRes.status).toBe(200);
      expect(readyRes.headers.get('cache-control')).toBe('no-store');
      const readyBody = (await readyRes.json()) as {
        mode: string;
        status: string;
        report: WrappedReport;
      };
      expect(readyBody.mode).toBe('local');
      expect(readyBody.status).toBe('ready');
      expect(readyBody.report.totalSessions).toBe(2);
      expect(readyBody.report.primaryModel).toBe('gemini');
    } finally {
      await srv.close();
    }
  });

  test('supports backwards-compatible pre-computed { report } mode on /api/report and /api/scan-stream', async () => {
    const report = makeSampleReport();
    const srv = await startLocalPreviewServer({ report });

    try {
      const res = await fetch(`${srv.url}/api/report`);
      expect(res.status).toBe(200);
      const body = (await res.json()) as {
        mode: string;
        status: string;
        report: WrappedReport;
      };
      expect(body.mode).toBe('local');
      expect(body.status).toBe('ready');
      expect(body.report.totalSessions).toBe(2);

      const sse = await readSseStream(`${srv.url}/api/scan-stream`);
      expect(sse.contentType).toContain('text/event-stream');
      const agentEvents = sse.events.filter((e) => e.event === 'agent');
      const doneEvents = sse.events.filter((e) => e.event === 'done');
      expect(agentEvents).toHaveLength(2);
      expect(doneEvents).toHaveLength(1);
      expect((doneEvents[0]!.data as { report: WrappedReport }).report.primaryModel).toBe(
        'gemini',
      );
    } finally {
      await srv.close();
    }
  });

  test('GET /api/scan-stream replays completed agents, streams live agent events, and closes on done', async () => {
    const coordinator = createScanCoordinator(3);
    const srv = await startLocalPreviewServer({ scan: coordinator });

    try {
      const p1: AgentScanProgress = {
        agent: 'antigravity',
        name: 'Antigravity',
        detected: true,
        sessions: 1,
        filesScanned: 3,
        completed: 1,
        total: 3,
      };
      const p2: AgentScanProgress = {
        agent: 'cursor',
        name: 'Cursor',
        detected: false,
        sessions: 0,
        filesScanned: 0,
        completed: 2,
        total: 3,
      };
      const p3: AgentScanProgress = {
        agent: 'claude-code',
        name: 'Claude Code',
        detected: true,
        sessions: 1,
        filesScanned: 2,
        completed: 3,
        total: 3,
      };

      // Completed before client subscribes — must be replayed immediately
      coordinator.emitProgress(p1);

      const report = makeSampleReport();
      const sse = await readSseStream(`${srv.url}/api/scan-stream`, () => {
        // Trigger remaining progress + completion once the first replayed event arrives
        queueMicrotask(() => {
          coordinator.emitProgress(p2);
          coordinator.emitProgress(p3);
          coordinator.complete({ report, elapsedMs: 412 });
        });
      });

      expect(sse.contentType).toContain('text/event-stream');
      expect(sse.events.map((e) => e.event)).toEqual([
        'agent',
        'agent',
        'agent',
        'done',
      ]);
      expect(sse.events[0]!.data).toEqual(p1);
      expect(sse.events[1]!.data).toEqual(p2);
      expect(sse.events[2]!.data).toEqual(p3);
      const doneData = sse.events[3]!.data as {
        report: WrappedReport;
        elapsedMs: number;
      };
      expect(doneData.elapsedMs).toBe(412);
      expect(doneData.report.totalSessions).toBe(2);
      expect(doneData.report.primaryModel).toBe('gemini');
    } finally {
      await srv.close();
    }
  });

  test('GET /api/scan-stream emits only detected agents + done when scan already finished', async () => {
    const coordinator = createScanCoordinator(2);
    const srv = await startLocalPreviewServer({ scan: coordinator });

    try {
      coordinator.emitProgress({
        agent: 'antigravity',
        name: 'Antigravity',
        detected: true,
        sessions: 1,
        filesScanned: 2,
        completed: 1,
        total: 2,
      });
      coordinator.emitProgress({
        agent: 'hermes',
        name: 'Hermes',
        detected: false,
        sessions: 0,
        filesScanned: 0,
        completed: 2,
        total: 2,
      });
      coordinator.complete({ report: makeSampleReport(), elapsedMs: 95 });

      const sse = await readSseStream(`${srv.url}/api/scan-stream`);
      expect(sse.events.map((e) => e.event)).toEqual(['agent', 'done']);
      expect((sse.events[0]!.data as AgentScanProgress).agent).toBe('antigravity');
      expect((sse.events[1]!.data as { elapsedMs: number }).elapsedMs).toBe(95);
    } finally {
      await srv.close();
    }
  });

  test('persists and reloads local share state via /api/share-state across restarts', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'aideck-share-state-'));
    const stateFile = path.join(tmpDir, 'share-state.json');
    const report = makeSampleReport();
    const srv = await startLocalPreviewServer({ report, shareStateFile: stateFile });

    try {
      const initialRes = await fetch(`${srv.url}/api/share-state?year=2026`);
      expect(initialRes.status).toBe(200);
      expect(await initialRes.json()).toEqual({ state: null });

      const saveRes = await fetch(`${srv.url}/api/share-state`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          year: 2026,
          state: {
            id: 'abc12345',
            editToken: 'tok_secret_1234567890123456',
            url: 'https://aideck.rxliuli.com/s/abc12345',
            handle: 'rxliuli',
            updatedAt: 1700000000000,
          },
        }),
      });
      expect(saveRes.status).toBe(200);

      const loadedRes = await fetch(`${srv.url}/api/share-state?year=2026`);
      expect(loadedRes.status).toBe(200);
      const loaded = (await loadedRes.json()) as {
        state: { id: string; editToken: string; handle?: string } | null;
      };
      expect(loaded.state?.id).toBe('abc12345');
      expect(loaded.state?.editToken).toBe('tok_secret_1234567890123456');
      expect(loaded.state?.handle).toBe('rxliuli');
    } finally {
      await srv.close();
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});
