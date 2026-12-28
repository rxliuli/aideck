import { PERSONAS, type WrappedReport } from '@aideck/shared';
import { renderOgSvg } from './og.js';
import {
  generateShareId,
  MAX_SHARE_PAYLOAD_BYTES,
  readBoundedJson,
  sanitizeWrappedReport,
} from './validate.js';

const SHARE_TTL_SECONDS = 60 * 60 * 24 * 365; // 1 year

function corsHeaders(origin: string | null): Record<string, string> {
  const allow =
    origin &&
    (/^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(origin) ||
      origin === 'https://aideck.rxliuli.com' ||
      origin.endsWith('.rxliuli.com') ||
      origin.endsWith('.workers.dev'))
      ? origin
      : '*';
  return {
    'Access-Control-Allow-Origin': allow,
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
  };
}

function jsonResponse(
  body: unknown,
  status = 200,
  extraHeaders: Record<string, string> = {},
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      ...extraHeaders,
    },
  });
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const origin = request.headers.get('Origin');
    const cors = corsHeaders(origin);

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: cors });
    }

    try {
      // POST /api/share — save anonymized report summary and return short ID
      if (url.pathname === '/api/share' && request.method === 'POST') {
        const raw = await readBoundedJson(request, MAX_SHARE_PAYLOAD_BYTES);
        const clean = sanitizeWrappedReport(raw);
        if (!clean) {
          return jsonResponse({ error: 'Invalid WrappedReport payload' }, 400, cors);
        }

        const id = generateShareId(8);
        await env.SHARES.put(`share:${id}`, JSON.stringify(clean), {
          expirationTtl: SHARE_TTL_SECONDS,
        });

        return jsonResponse(
          {
            id,
            url: `${url.origin}/s/${id}`,
          },
          201,
          cors,
        );
      }

      const isGetOrHead = request.method === 'GET' || request.method === 'HEAD';

      // GET/HEAD /api/share/:id — return anonymized report JSON
      const shareApiMatch = url.pathname.match(/^\/api\/share\/([a-zA-Z0-9_-]{4,24})$/);
      if (shareApiMatch && isGetOrHead) {
        const id = shareApiMatch[1]!;
        const stored = await env.SHARES.get(`share:${id}`);
        if (!stored) {
          return jsonResponse({ error: 'Share not found' }, 404, cors);
        }
        return new Response(stored, {
          status: 200,
          headers: {
            'Content-Type': 'application/json; charset=utf-8',
            'Cache-Control': 'public, max-age=3600',
            ...cors,
          },
        });
      }

      // GET/HEAD /og/:id.svg — dynamic OG preview card
      const ogMatch = url.pathname.match(/^\/og\/([a-zA-Z0-9_-]{4,24})\.svg$/);
      if (ogMatch && isGetOrHead) {
        const id = ogMatch[1]!;
        const stored = await env.SHARES.get(`share:${id}`);
        if (!stored) {
          return new Response('Not found', { status: 404 });
        }
        const report = JSON.parse(stored) as WrappedReport;
        return new Response(renderOgSvg(report), {
          status: 200,
          headers: {
            'Content-Type': 'image/svg+xml; charset=utf-8',
            'Cache-Control': 'public, max-age=86400',
          },
        });
      }

      // GET/HEAD /s/:id — serve SPA index.html with injected dynamic Twitter / OG meta tags
      const sharePageMatch = url.pathname.match(/^\/s\/([a-zA-Z0-9_-]{4,24})$/);
      if (sharePageMatch && isGetOrHead) {
        const id = sharePageMatch[1]!;
        const stored = await env.SHARES.get(`share:${id}`);
        const baseRes = await env.ASSETS.fetch(new Request(new URL('/index.html', url.origin)));

        if (!stored) return baseRes;

        const report = JSON.parse(stored) as WrappedReport;
        const p = PERSONAS[report.primaryModel];
        const title = `AI DECK ${report.year} — ${p.name} (${p.role.zh} · SYNC ${report.syncPct}%)`;
        const desc = `${report.activeDays} active days · ${report.totalSessions} sessions · Longest battle ${report.longestBattle.turns} turns · Run npx aideck to pull yours!`;
        const ogImage = `${url.origin}${p.portraitPath}`;

        return new HTMLRewriter()
          .on('title', {
            element(el) {
              el.setInnerContent(title);
            },
          })
          .on('meta[property="og:title"]', {
            element(el) {
              el.setAttribute('content', title);
            },
          })
          .on('meta[property="og:description"]', {
            element(el) {
              el.setAttribute('content', desc);
            },
          })
          .on('head', {
            element(el) {
              el.append(
                `<meta property="og:image" content="${ogImage}" />` +
                  `<meta name="twitter:title" content="${title.replace(/"/g, '&quot;')}" />` +
                  `<meta name="twitter:description" content="${desc.replace(/"/g, '&quot;')}" />` +
                  `<meta name="twitter:image" content="${ogImage}" />`,
                { html: true },
              );
            },
          })
          .transform(baseRes);
      }

      return env.ASSETS.fetch(request);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Internal server error';
      const status = msg === 'Payload too large' ? 413 : 500;
      return jsonResponse({ error: msg }, status, cors);
    }
  },
} satisfies ExportedHandler<Env>;
