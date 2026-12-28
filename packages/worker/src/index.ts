import { PERSONAS, type Lang } from '@aideck/shared';
import { renderOgSvg } from './og.js';
import {
  constantTimeEqual,
  extractBearerToken,
  generateEditToken,
  generateShareId,
  hashEditToken,
  parseShareUploadRequest,
  parseStoredShare,
  type StoredShareRecord,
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
    'Access-Control-Allow-Methods': 'GET, POST, PUT, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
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

function escapeAttr(val: string): string {
  return val
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

async function checkWriteRateLimit(
  request: Request,
  env: Env,
): Promise<boolean> {
  if (!env.SHARE_RATE_LIMITER) return true;
  const clientIp =
    request.headers.get('CF-Connecting-IP') ||
    request.headers.get('X-Forwarded-For')?.split(',')[0]?.trim() ||
    'unknown';
  const { success } = await env.SHARE_RATE_LIMITER.limit({
    key: `share-write:${clientIp}`,
  });
  return success;
}

export function buildSharePageMeta(
  record: StoredShareRecord,
  origin: string,
): {
  lang: Lang;
  htmlLang: string;
  title: string;
  desc: string;
  ogImage: string;
  hasCompositeOg: boolean;
} {
  const { report } = record;
  const lang: Lang = report.lang ?? 'en';
  const htmlLang = lang === 'zh' ? 'zh-CN' : lang === 'jp' ? 'ja' : 'en';
  const p = PERSONAS[report.primaryModel];
  const primarySummary = report.models.find((m) => m.family === report.primaryModel);
  const displayDays =
    primarySummary && primarySummary.activeDays > 0
      ? primarySummary.activeDays
      : report.activeDays;
  const displaySessions =
    primarySummary && primarySummary.sessions > 0
      ? primarySummary.sessions
      : report.totalSessions;
  const displayTurns =
    primarySummary && primarySummary.longestBattle?.turns > 0
      ? primarySummary.longestBattle.turns
      : report.longestBattle.turns;
  const handlePrefix = report.handle ? `@${report.handle} · ` : '';
  const title = `${handlePrefix}AI DECK ${report.year} — ${p.name} (${p.role[lang]} · SYNC ${report.syncPct}%)`;
  const desc =
    lang === 'zh'
      ? `并肩写码 ${displayDays} 天 · ${displaySessions} 次会话 · 最长拉扯 ${displayTurns} 轮 · 运行 npx -y aideck 抽你的卡！`
      : lang === 'jp'
        ? `一緒に書いた日数 ${displayDays}日 · ${displaySessions}回セッション · 最長 ${displayTurns}ターン · npx -y aideck で自分のカードを引こう！`
        : `${displayDays} active days · ${displaySessions} sessions · Longest battle ${displayTurns} turns · Run npx -y aideck to pull yours!`;
  const hasCompositeOg = Boolean(record.ogKey);
  const ogImage = hasCompositeOg
    ? `${origin}/${record.ogKey}?v=${record.updatedAt}`
    : `${origin}${p.portraitPath}`;
  return { lang, htmlLang, title, desc, ogImage, hasCompositeOg };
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
      // POST /api/share — create a new anonymized share (optional composite OG image in R2)
      if (url.pathname === '/api/share' && request.method === 'POST') {
        const allowed = await checkWriteRateLimit(request, env);
        if (!allowed) {
          return jsonResponse(
            { error: 'Too many requests. Please wait a minute and try again.' },
            429,
            { ...cors, 'Retry-After': '60' },
          );
        }

        const { report, ogImage } = await parseShareUploadRequest(request);
        const id = generateShareId(8);
        const editToken = generateEditToken();
        const editTokenHash = await hashEditToken(editToken);
        const updatedAt = Date.now();

        let ogKey: string | undefined;
        let ogContentType: string | undefined;
        if (ogImage && env.OG_IMAGES) {
          ogKey = `og/${id}.${ogImage.ext}`;
          ogContentType = ogImage.contentType;
          await env.OG_IMAGES.put(ogKey, ogImage.bytes, {
            httpMetadata: {
              contentType: ogImage.contentType,
              cacheControl: 'public, max-age=31536000, immutable',
            },
          });
        }

        const record: StoredShareRecord = {
          report,
          editTokenHash,
          ...(ogKey ? { ogKey, ogContentType } : {}),
          updatedAt,
        };

        await env.SHARES.put(`share:${id}`, JSON.stringify(record), {
          expirationTtl: SHARE_TTL_SECONDS,
        });

        return jsonResponse(
          {
            id,
            url: `${url.origin}/s/${id}`,
            editToken,
            updatedAt,
            ...(ogKey ? { ogImageUrl: `${url.origin}/${ogKey}?v=${updatedAt}` } : {}),
          },
          201,
          cors,
        );
      }

      // PUT /api/share/:id — overwrite an existing share in place using its editToken
      const sharePutMatch = url.pathname.match(/^\/api\/share\/([a-zA-Z0-9_-]{4,24})$/);
      if (sharePutMatch && request.method === 'PUT') {
        const allowed = await checkWriteRateLimit(request, env);
        if (!allowed) {
          return jsonResponse(
            { error: 'Too many requests. Please wait a minute and try again.' },
            429,
            { ...cors, 'Retry-After': '60' },
          );
        }

        const id = sharePutMatch[1]!;
        const storedRaw = await env.SHARES.get(`share:${id}`);
        if (!storedRaw) {
          return jsonResponse({ error: 'Share not found' }, 404, cors);
        }

        const existing = parseStoredShare(storedRaw);
        if (!existing || !existing.editTokenHash) {
          return jsonResponse({ error: 'Share cannot be overwritten' }, 403, cors);
        }

        const { report, ogImage, editTokenFromBody } =
          await parseShareUploadRequest(request);
        const token = extractBearerToken(request) ?? editTokenFromBody;
        if (!token) {
          return jsonResponse({ error: 'Missing edit token' }, 401, cors);
        }

        const providedHash = await hashEditToken(token);
        if (!constantTimeEqual(providedHash, existing.editTokenHash)) {
          return jsonResponse({ error: 'Invalid edit token' }, 403, cors);
        }

        const updatedAt = Date.now();
        let ogKey = existing.ogKey;
        let ogContentType = existing.ogContentType;

        if (ogImage && env.OG_IMAGES) {
          const nextOgKey = `og/${id}.${ogImage.ext}`;
          await env.OG_IMAGES.put(nextOgKey, ogImage.bytes, {
            httpMetadata: {
              contentType: ogImage.contentType,
              cacheControl: 'public, max-age=31536000, immutable',
            },
          });
          if (existing.ogKey && existing.ogKey !== nextOgKey) {
            await env.OG_IMAGES.delete(existing.ogKey);
          }
          ogKey = nextOgKey;
          ogContentType = ogImage.contentType;
        }

        const nextRecord: StoredShareRecord = {
          report,
          editTokenHash: existing.editTokenHash,
          ...(ogKey ? { ogKey, ogContentType } : {}),
          updatedAt,
        };

        await env.SHARES.put(`share:${id}`, JSON.stringify(nextRecord), {
          expirationTtl: SHARE_TTL_SECONDS,
        });

        return jsonResponse(
          {
            id,
            url: `${url.origin}/s/${id}`,
            updatedAt,
            updated: true,
            ...(ogKey ? { ogImageUrl: `${url.origin}/${ogKey}?v=${updatedAt}` } : {}),
          },
          200,
          cors,
        );
      }

      const isGetOrHead = request.method === 'GET' || request.method === 'HEAD';

      // GET/HEAD /api/share/:id — return anonymized report JSON (never exposes editTokenHash)
      const shareApiMatch = url.pathname.match(/^\/api\/share\/([a-zA-Z0-9_-]{4,24})$/);
      if (shareApiMatch && isGetOrHead) {
        const id = shareApiMatch[1]!;
        const stored = await env.SHARES.get(`share:${id}`);
        if (!stored) {
          return jsonResponse({ error: 'Share not found' }, 404, cors);
        }
        const record = parseStoredShare(stored);
        if (!record) {
          return jsonResponse({ error: 'Share not found' }, 404, cors);
        }
        return jsonResponse(record.report, 200, {
          'Cache-Control': 'public, max-age=60',
          ...cors,
        });
      }

      // GET/HEAD /og/:id.(png|jpg|webp) — serve composite OG image from R2
      const ogImgMatch = url.pathname.match(
        /^\/og\/([a-zA-Z0-9_-]{4,24})\.(png|jpg|webp)$/,
      );
      if (ogImgMatch && isGetOrHead && env.OG_IMAGES) {
        const [, id, ext] = ogImgMatch;
        const key = `og/${id}.${ext}`;
        const obj = await env.OG_IMAGES.get(key);
        if (!obj) {
          return new Response('Not found', { status: 404 });
        }
        const headers = new Headers();
        obj.writeHttpMetadata(headers);
        if (!headers.has('Content-Type')) {
          headers.set(
            'Content-Type',
            ext === 'png'
              ? 'image/png'
              : ext === 'webp'
                ? 'image/webp'
                : 'image/jpeg',
          );
        }
        headers.set('ETag', obj.httpEtag);
        headers.set('Cache-Control', 'public, max-age=31536000, immutable');
        return new Response(request.method === 'HEAD' ? null : obj.body, {
          status: 200,
          headers,
        });
      }

      // GET/HEAD /og/:id.svg — legacy dynamic SVG card
      const ogMatch = url.pathname.match(/^\/og\/([a-zA-Z0-9_-]{4,24})\.svg$/);
      if (ogMatch && isGetOrHead) {
        const id = ogMatch[1]!;
        const stored = await env.SHARES.get(`share:${id}`);
        if (!stored) {
          return new Response('Not found', { status: 404 });
        }
        const record = parseStoredShare(stored);
        if (!record) {
          return new Response('Not found', { status: 404 });
        }
        return new Response(renderOgSvg(record.report), {
          status: 200,
          headers: {
            'Content-Type': 'image/svg+xml; charset=utf-8',
            'Cache-Control': 'public, max-age=3600',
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

        const record = parseStoredShare(stored);
        if (!record) return baseRes;

        const { htmlLang, title, desc, ogImage, hasCompositeOg } = buildSharePageMeta(
          record,
          url.origin,
        );
        const ogImageDims = hasCompositeOg
          ? '<meta property="og:image:width" content="1200" /><meta property="og:image:height" content="630" />'
          : '';

        return new HTMLRewriter()
          .on('html', {
            element(el) {
              el.setAttribute('lang', htmlLang);
            },
          })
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
                `<meta property="og:image" content="${escapeAttr(ogImage)}" />` +
                  ogImageDims +
                  `<meta name="twitter:title" content="${escapeAttr(title)}" />` +
                  `<meta name="twitter:description" content="${escapeAttr(desc)}" />` +
                  `<meta name="twitter:image" content="${escapeAttr(ogImage)}" />`,
                { html: true },
              );
            },
          })
          .transform(baseRes);
      }

      return env.ASSETS.fetch(request);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Internal server error';
      const status =
        msg === 'Payload too large'
          ? 413
          : msg === 'Invalid WrappedReport payload' || msg === 'Invalid OG image format'
            ? 400
            : 500;
      return jsonResponse({ error: msg }, status, cors);
    }
  },
} satisfies ExportedHandler<Env>;
