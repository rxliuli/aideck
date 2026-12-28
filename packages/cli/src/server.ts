import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { WrappedReport } from '@aideck/shared';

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

export interface LocalServerHandle {
  url: string;
  port: number;
  close: () => Promise<void>;
}

const DEFAULT_PUBLIC_ORIGIN = 'https://aideck.rxliuli.com';

export async function startLocalPreviewServer(opts: {
  report: WrappedReport;
  port?: number;
  shareEndpoint?: string;
}): Promise<LocalServerHandle> {
  const webDist = resolveWebDistDir();
  const shareApiBase =
    opts.shareEndpoint ||
    process.env.AIDECK_SHARE_URL ||
    DEFAULT_PUBLIC_ORIGIN;
  const animatedAssetsBaseUrl =
    process.env.AIDECK_MEDIA_BASE_URL ||
    `${shareApiBase.replace(/\/+$/, '')}/assets/live`;

  const server = http.createServer(async (req, res) => {
    const reqUrl = new URL(req.url || '/', 'http://127.0.0.1');
    const pathname = reqUrl.pathname;

    if (pathname === '/api/report' && req.method === 'GET') {
      res.writeHead(200, {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
      });
      res.end(
        JSON.stringify({
          mode: 'local',
          report: opts.report,
          shareApiBase,
          animatedAssetsBaseUrl,
        }),
      );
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
      res.end('Web bundle not built yet. Run `bun run build` first.');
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
        server.close(() => resolve());
      }),
  };
}
