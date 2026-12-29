import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DEFAULT_YEAR, type WrappedReport } from '@aideck/shared';
import { ALL_SCANNERS, type AgentScanProgress } from './scanners/index.js';
import {
  loadLocalShareState,
  saveLocalShareState,
  type LocalShareStateEntry,
} from './share-state.js';

const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.ico': 'image/x-icon',
};

function resolveWebDistDir(): string {
  const here = path.dirname(fileURLToPath(import.meta.url));
  const candidates = [
    path.join(here, 'web'),
    path.resolve(here, '..', '..', 'web', 'dist'),
  ];
  for (const dir of candidates) {
    if (fs.existsSync(path.join(dir, 'index.html'))) return dir;
  }
  return candidates[0]!;
}

export interface ScanDonePayload {
  report: WrappedReport;
  elapsedMs: number;
}

export interface ScanStateSnapshot {
  status: 'scanning' | 'ready';
  totalAgents: number;
  completedAgents: AgentScanProgress[];
  report?: WrappedReport;
  elapsedMs?: number;
}

export interface ScanStreamListeners {
  onAgent: (progress: AgentScanProgress) => void;
  onDone: (payload: ScanDonePayload) => void;
  onError?: (err: Error) => void;
}

export interface ScanCoordinator {
  getState(): ScanStateSnapshot;
  subscribe(listeners: ScanStreamListeners): () => void;
  emitProgress(progress: AgentScanProgress): void;
  complete(payload: ScanDonePayload): void;
  fail(err: unknown): void;
}

export function createScanCoordinator(
  totalAgents = ALL_SCANNERS.length,
): ScanCoordinator {
  let status: 'scanning' | 'ready' = 'scanning';
  const completedAgents: AgentScanProgress[] = [];
  let report: WrappedReport | undefined;
  let elapsedMs: number | undefined;
  const listeners = new Set<ScanStreamListeners>();

  return {
    getState(): ScanStateSnapshot {
      return {
        status,
        totalAgents,
        completedAgents: [...completedAgents],
        ...(report ? { report } : {}),
        ...(elapsedMs !== undefined ? { elapsedMs } : {}),
      };
    },
    subscribe(sub: ScanStreamListeners): () => void {
      if (status === 'ready') {
        return () => {};
      }
      listeners.add(sub);
      return () => {
        listeners.delete(sub);
      };
    },
    emitProgress(progress: AgentScanProgress): void {
      if (status === 'ready') return;
      completedAgents.push(progress);
      for (const sub of [...listeners]) {
        try {
          sub.onAgent(progress);
        } catch {
          // ignore broken subscriber
        }
      }
    },
    complete(payload: ScanDonePayload): void {
      if (status === 'ready') return;
      status = 'ready';
      report = payload.report;
      elapsedMs = payload.elapsedMs;
      const current = [...listeners];
      listeners.clear();
      for (const sub of current) {
        try {
          sub.onDone(payload);
        } catch {
          // ignore broken subscriber
        }
      }
    },
    fail(err: unknown): void {
      if (status === 'ready') return;
      const error = err instanceof Error ? err : new Error(String(err));
      const current = [...listeners];
      listeners.clear();
      for (const sub of current) {
        try {
          sub.onError?.(error);
        } catch {
          // ignore broken subscriber
        }
      }
    },
  };
}

export interface LocalServerHandle {
  url: string;
  port: number;
  close: () => Promise<void>;
}

export type StartLocalPreviewServerOptions =
  | {
      report: WrappedReport;
      scan?: undefined;
      port?: number;
      shareEndpoint?: string;
      shareStateFile?: string;
    }
  | {
      scan: ScanCoordinator;
      report?: undefined;
      port?: number;
      shareEndpoint?: string;
      shareStateFile?: string;
    };

const DEFAULT_PUBLIC_ORIGIN = 'https://aideck.rxliuli.com';

function writeSseEvent(
  res: http.ServerResponse,
  event: string,
  data: unknown,
): void {
  if (res.writableEnded || res.destroyed) return;
  res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
}

export async function startLocalPreviewServer(
  opts: StartLocalPreviewServerOptions,
): Promise<LocalServerHandle> {
  const webDist = resolveWebDistDir();
  const shareApiBase =
    opts.shareEndpoint ||
    process.env.AIDECK_SHARE_URL ||
    DEFAULT_PUBLIC_ORIGIN;
  const animatedAssetsBaseUrl =
    process.env.AIDECK_MEDIA_BASE_URL ||
    `${shareApiBase.replace(/\/+$/, '')}/assets/live`;

  const coordinator =
    opts.scan ??
    (() => {
      const precomputed = createScanCoordinator(ALL_SCANNERS.length);
      precomputed.complete({ report: opts.report, elapsedMs: 0 });
      return precomputed;
    })();

  const activeStreams = new Set<http.ServerResponse>();

  const server = http.createServer(async (req, res) => {
    const reqUrl = new URL(req.url || '/', 'http://127.0.0.1');
    const pathname = reqUrl.pathname;

    if (pathname === '/api/report' && req.method === 'GET') {
      const state = coordinator.getState();
      res.writeHead(200, {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
      });
      if (state.status === 'ready' && state.report) {
        res.end(
          JSON.stringify({
            mode: 'local',
            status: 'ready',
            report: state.report,
            shareApiBase,
            animatedAssetsBaseUrl,
          }),
        );
      } else {
        res.end(
          JSON.stringify({
            mode: 'local',
            status: 'scanning',
            totalAgents: state.totalAgents,
            completedAgents: state.completedAgents,
            shareApiBase,
            animatedAssetsBaseUrl,
          }),
        );
      }
      return;
    }

    if (pathname === '/api/scan-stream' && req.method === 'GET') {
      res.writeHead(200, {
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-cache',
        Connection: 'keep-alive',
        'X-Accel-Buffering': 'no',
      });
      res.flushHeaders?.();

      const state = coordinator.getState();

      if (state.status === 'ready' && state.report) {
        if (state.completedAgents.length > 0) {
          for (const item of state.completedAgents) {
            if (item.detected) {
              writeSseEvent(res, 'agent', item);
            }
          }
        } else {
          const total = state.report.agents.length;
          state.report.agents.forEach((ag, idx) => {
            writeSseEvent(res, 'agent', {
              agent: ag.id,
              name: ag.name,
              detected: true,
              sessions: ag.sessions,
              filesScanned: ag.sessions,
              completed: idx + 1,
              total,
            } satisfies AgentScanProgress);
          });
        }
        writeSseEvent(res, 'done', {
          report: state.report,
          elapsedMs: state.elapsedMs ?? 0,
        });
        res.end();
        return;
      }

      activeStreams.add(res);
      for (const item of state.completedAgents) {
        writeSseEvent(res, 'agent', item);
      }

      const unsubscribe = coordinator.subscribe({
        onAgent: (progress) => {
          writeSseEvent(res, 'agent', progress);
        },
        onDone: (payload) => {
          writeSseEvent(res, 'done', payload);
          activeStreams.delete(res);
          if (!res.writableEnded && !res.destroyed) {
            res.end();
          }
        },
        onError: (err) => {
          writeSseEvent(res, 'scan-error', { message: err.message });
          activeStreams.delete(res);
          if (!res.writableEnded && !res.destroyed) {
            res.end();
          }
        },
      });

      req.on('close', () => {
        unsubscribe();
        activeStreams.delete(res);
      });
      return;
    }

    if (pathname === '/api/share-state' && req.method === 'GET') {
      const year = Number(reqUrl.searchParams.get('year') || DEFAULT_YEAR);
      const state = Number.isInteger(year)
        ? loadLocalShareState(shareApiBase, year, opts.shareStateFile)
        : null;
      res.writeHead(200, {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
      });
      res.end(JSON.stringify({ state }));
      return;
    }

    if (pathname === '/api/share-state' && req.method === 'POST') {
      try {
        const chunks: Buffer[] = [];
        let total = 0;
        for await (const chunk of req) {
          const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
          total += buf.length;
          if (total > 8192) {
            res.writeHead(413, { 'Content-Type': 'application/json; charset=utf-8' });
            res.end(JSON.stringify({ error: 'Payload too large' }));
            return;
          }
          chunks.push(buf);
        }
        const parsed = JSON.parse(Buffer.concat(chunks).toString('utf8')) as {
          year?: number;
          state?: LocalShareStateEntry;
        };
        const year = Number(parsed.year);
        const st = parsed.state;
        if (
          !Number.isInteger(year) ||
          !st ||
          typeof st.id !== 'string' ||
          typeof st.editToken !== 'string' ||
          typeof st.url !== 'string'
        ) {
          res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({ error: 'Invalid share state payload' }));
          return;
        }
        saveLocalShareState(
          shareApiBase,
          year,
          {
            id: st.id,
            editToken: st.editToken,
            url: st.url,
            handle: typeof st.handle === 'string' ? st.handle : undefined,
            updatedAt: typeof st.updatedAt === 'number' ? st.updatedAt : Date.now(),
          },
          opts.shareStateFile,
        );
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ ok: true }));
      } catch {
        res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ error: 'Malformed JSON' }));
      }
      return;
    }

    if (pathname === '/api/health') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ok: true }));
      return;
    }

    // Serve static SPA assets from webDist (return true 404 for missing /assets/* files)
    const safeRel = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
    const candidate = path.resolve(webDist, safeRel);
    const insideWeb = candidate.startsWith(path.resolve(webDist));
    const fileExists =
      insideWeb && fs.existsSync(candidate) && fs.statSync(candidate).isFile();

    if (!fileExists && pathname.startsWith('/assets/')) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Asset not found');
      return;
    }

    const targetFile = fileExists ? candidate : path.join(webDist, 'index.html');

    if (!fs.existsSync(targetFile)) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Web bundle not built yet. Run `pnpm run build` first.');
      return;
    }

    const ext = path.extname(targetFile).toLowerCase();
    res.writeHead(200, {
      'Content-Type': MIME[ext] || 'application/octet-stream',
      'Cache-Control': ext === '.html' ? 'no-store' : 'public, max-age=3600',
    });
    fs.createReadStream(targetFile).pipe(res);
  });

  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(opts.port ?? 0, '127.0.0.1', () => resolve());
  });

  const addr = server.address();
  const port = typeof addr === 'object' && addr ? addr.port : opts.port ?? 4319;
  const url = `http://127.0.0.1:${port}`;

  return {
    url,
    port,
    close: () =>
      new Promise<void>((resolve) => {
        for (const stream of activeStreams) {
          if (!stream.writableEnded && !stream.destroyed) {
            stream.end();
          }
        }
        activeStreams.clear();
        server.close(() => resolve());
      }),
  };
}
