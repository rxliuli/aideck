import {
  AGENT_LABELS,
  ARCHETYPES,
  COPY,
  MODEL_COLORS,
  PERSONAS,
  normalizeRarity,
  type Lang,
  type MainModelFamily,
  type WrappedReport,
} from '@aideck/shared';
import { getTopModel, resolveCardView } from './view-model';

export type PosterTheme = 'light' | 'night';

const NIGHT_MODEL_ACCENTS: Record<MainModelFamily, string> = {
  claude: '#ffaa7d',
  gemini: '#97bcff',
  gpt: '#63ecc0',
  grok: '#ff8cb8',
  deepseek: '#8ab4ff',
  qwen: '#cbb0ff',
};

const NIGHT_MODEL_TINTS: Record<MainModelFamily, string> = {
  claude: '#3d2424',
  gemini: '#24305a',
  gpt: '#163738',
  grok: '#3f1f37',
  deepseek: '#1d2c54',
  qwen: '#312354',
};

const loadedImageCache = new Map<string, Promise<HTMLImageElement>>();

function loadImage(src: string): Promise<HTMLImageElement> {
  const cached = loadedImageCache.get(src);
  if (cached) return cached;

  const promise = new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = (err) => {
      loadedImageCache.delete(src);
      reject(err);
    };
    img.src = src;
  });

  loadedImageCache.set(src, promise);
  return promise;
}

function drawNightStars(ctx: CanvasRenderingContext2D, W: number, H: number) {
  const stars = [
    [0.08, 0.14, 2.2, 0.55],
    [0.19, 0.08, 1.6, 0.4],
    [0.86, 0.11, 2.4, 0.6],
    [0.92, 0.28, 1.8, 0.45],
    [0.74, 0.06, 1.5, 0.45],
    [0.52, 0.09, 2.0, 0.4],
    [0.94, 0.78, 2.1, 0.5],
    [0.06, 0.84, 1.8, 0.45],
  ] as const;
  ctx.save();
  for (const [rx, ry, r, alpha] of stars) {
    ctx.fillStyle = `rgba(233, 228, 255, ${alpha})`;
    ctx.beginPath();
    ctx.arc(W * rx, H * ry, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

export async function renderPosterCanvas(opts: {
  report: WrappedReport;
  displayModel?: MainModelFamily;
  lang: Lang;
  format: 'card' | 'og';
  theme?: PosterTheme;
}): Promise<HTMLCanvasElement> {
  const { report, lang, format, theme = 'light' } = opts;
  const isNight = theme === 'night';
  const modelId = opts.displayModel ?? getTopModel(report);
  const p = PERSONAS[modelId];
  const t = COPY[lang];
  const view = resolveCardView(report, modelId);
  const arch = view.isPrimary
    ? ARCHETYPES[report.archetypeId][lang]
    : `${view.activeDays} ${t.daysUnit} · ${view.sessions} ${t.sessionsUnit}`;

  const ink = isNight ? '#e9e4ff' : '#1e192b';
  const inkMuted = isNight ? '#b8b0d8' : '#5b536e';
  const shadow = isNight ? '#0a0816' : '#1e192b';
  const accentText = isNight ? NIGHT_MODEL_ACCENTS[modelId] : p.accentDeep;
  const chipFill = isNight ? NIGHT_MODEL_TINTS[modelId] : p.accentSoft;
  const emptyMonth = isNight ? '#353059' : '#e2e8f0';

  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d')!;
  const portrait = await loadImage(p.portraitPath);

  if (format === 'card') {
    const W = 900;
    const H = 1200;
    canvas.width = W;
    canvas.height = H;

    const bgGrad = ctx.createLinearGradient(0, 0, W, H);
    if (isNight) {
      bgGrad.addColorStop(0, '#151326');
      bgGrad.addColorStop(0.5, NIGHT_MODEL_TINTS[modelId]);
      bgGrad.addColorStop(1, '#1e1b38');
    } else {
      bgGrad.addColorStop(0, '#fffdf7');
      bgGrad.addColorStop(0.5, p.accentSoft);
      bgGrad.addColorStop(1, '#fff3d6');
    }
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, W, H);

    if (isNight) drawNightStars(ctx, W, H);

    ctx.lineWidth = 10;
    ctx.strokeStyle = ink;
    ctx.beginPath();
    ctx.roundRect(14, 14, W - 28, H - 28, 42);
    ctx.stroke();

    const pad = 34;
    const fw = W - pad * 2;
    const fh = H - pad * 2;

    ctx.save();
    ctx.beginPath();
    ctx.roundRect(pad, pad, fw, fh, 30);
    ctx.clip();
    const scale = Math.max(fw / portrait.width, fh / portrait.height) * 1.03;
    const dw = portrait.width * scale;
    const dh = portrait.height * scale;
    ctx.drawImage(portrait, pad + (fw - dw) / 2, pad + (fh - dh) / 2, dw, dh);
    ctx.restore();

    ctx.lineWidth = 6;
    ctx.strokeStyle = ink;
    ctx.beginPath();
    ctx.roundRect(pad, pad, fw, fh, 30);
    ctx.stroke();

    // Top-left rarity badge
    ctx.fillStyle = '#ffe066';
    ctx.strokeStyle = ink;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.roundRect(58, 58, 232, 52, 26);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#1e192b';
    ctx.font = '800 24px Fredoka, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`★ ${view.rarity} · ${report.year}`, 174, 92);

    // Top-right SYNC badge
    ctx.fillStyle = isNight ? '#23203d' : '#fffdf7';
    ctx.beginPath();
    ctx.roundRect(W - 266, 58, 208, 52, 26);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = ink;
    ctx.font = '700 22px "JetBrains Mono", monospace';
    ctx.fillText(`SYNC ${view.shareLabel}`, W - 162, 91);

    // Bottom cel-shaded nameplate
    const npX = 58;
    const npY = 842;
    const npW = W - 116;
    const npH = 298;

    ctx.fillStyle = shadow;
    ctx.beginPath();
    ctx.roundRect(npX + 8, npY + 8, npW, npH, 28);
    ctx.fill();

    ctx.fillStyle = isNight ? 'rgba(35,32,61,0.96)' : 'rgba(255,253,247,0.97)';
    ctx.strokeStyle = ink;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.roundRect(npX, npY, npW, npH, 28);
    ctx.fill();
    ctx.stroke();

    ctx.textAlign = 'left';
    ctx.fillStyle = ink;
    ctx.font = '900 54px Fredoka, sans-serif';
    ctx.fillText(p.name, npX + 28, npY + 68);

    ctx.textAlign = 'right';
    ctx.fillStyle = accentText;
    ctx.font = '800 23px "Noto Sans SC", sans-serif';
    ctx.fillText(p.role[lang], npX + npW - 28, npY + 62);

    ctx.textAlign = 'left';
    ctx.fillStyle = inkMuted;
    ctx.font = '800 25px "Noto Sans SC", sans-serif';
    ctx.fillText(arch, npX + 28, npY + 110);

    const chips = [
      `${view.activeDays} ${t.daysUnit}`,
      `${view.sessions} ${t.sessionsUnit}`,
      `${view.longestBattle?.turns ?? 0} ${t.turnsUnit} MAX`,
      `${view.peakHourLabel}`,
    ];
    let cx = npX + 28;
    ctx.font = '700 18px "JetBrains Mono", monospace';
    for (const chip of chips) {
      const tw = ctx.measureText(chip).width + 24;
      if (cx + tw > npX + npW - 20) break;
      ctx.fillStyle = chipFill;
      ctx.strokeStyle = ink;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.roundRect(cx, npY + 130, tw, 38, 12);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = ink;
      ctx.fillText(chip, cx + 12, npY + 155);
      cx += tw + 10;
    }

    // 12-month loyalty color bar
    const barW = npW - 56;
    const segW = barW / 12;
    report.monthlyDominant.forEach((m, idx) => {
      ctx.fillStyle = m ? MODEL_COLORS[m] : emptyMonth;
      ctx.fillRect(npX + 28 + idx * segW, npY + 188, segW - 5, 24);
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = ink;
      ctx.strokeRect(npX + 28 + idx * segW, npY + 188, segW - 5, 24);
    });

    const agentsLine =
      view.agents
        .slice(0, 4)
        .map((a) => AGENT_LABELS[a.id])
        .join(' · ') || 'Local Coding Agents';
    ctx.fillStyle = inkMuted;
    ctx.font = '700 17px "JetBrains Mono", monospace';
    ctx.fillText(`AGENTS: ${agentsLine}`, npX + 28, npY + 246);
    ctx.fillStyle = accentText;
    ctx.fillText(`npx -y aideck   ·   #AIDeck${report.year}`, npX + 28, npY + 276);
    if (report.handle) {
      ctx.textAlign = 'right';
      ctx.fillStyle = ink;
      ctx.font = '800 18px "JetBrains Mono", "Noto Sans SC", sans-serif';
      ctx.fillText(`@${report.handle}`, npX + npW - 28, npY + 276);
      ctx.textAlign = 'left';
    }
  } else {
    // 16:9 Wide OG Card (1200x630)
    const W = 1200;
    const H = 630;
    canvas.width = W;
    canvas.height = H;

    const bgGrad = ctx.createLinearGradient(0, 0, W, H);
    if (isNight) {
      bgGrad.addColorStop(0, '#151326');
      bgGrad.addColorStop(0.55, '#1e1b38');
      bgGrad.addColorStop(1, NIGHT_MODEL_TINTS[modelId]);
    } else {
      bgGrad.addColorStop(0, '#dff0ff');
      bgGrad.addColorStop(0.55, p.accentSoft);
      bgGrad.addColorStop(1, '#fff6e8');
    }
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, W, H);

    if (isNight) drawNightStars(ctx, W, H);

    ctx.lineWidth = 8;
    ctx.strokeStyle = ink;
    ctx.beginPath();
    ctx.roundRect(14, 14, W - 28, H - 28, 30);
    ctx.stroke();

    // Left 3:4 portrait card
    const px = 46;
    const py = 46;
    const pw = 404;
    const ph = 538;

    ctx.fillStyle = shadow;
    ctx.beginPath();
    ctx.roundRect(px + 8, py + 8, pw, ph, 24);
    ctx.fill();

    ctx.save();
    ctx.beginPath();
    ctx.roundRect(px, py, pw, ph, 24);
    ctx.clip();
    const scale = Math.max(pw / portrait.width, ph / portrait.height) * 1.03;
    const dw = portrait.width * scale;
    const dh = portrait.height * scale;
    ctx.drawImage(portrait, px + (pw - dw) / 2, py + (ph - dh) / 2, dw, dh);
    ctx.restore();

    ctx.lineWidth = 5;
    ctx.strokeStyle = ink;
    ctx.beginPath();
    ctx.roundRect(px, py, pw, ph, 24);
    ctx.stroke();

    // Right column content
    const rx = 496;
    ctx.fillStyle = '#ffe066';
    ctx.strokeStyle = ink;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.roundRect(rx, 52, 260, 44, 22);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#1e192b';
    ctx.font = '800 20px Fredoka, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`★ ${normalizeRarity(report.rarity)} · AI DECK ${report.year}`, rx + 130, 81);

    if (report.handle) {
      const handleLabel = `@${report.handle}`;
      ctx.font = '800 18px "JetBrains Mono", "Noto Sans SC", sans-serif';
      const pillW = Math.min(340, Math.ceil(ctx.measureText(handleLabel).width) + 34);
      const pillX = rx + 630 - pillW;
      ctx.fillStyle = isNight ? '#23203d' : '#fffdf7';
      ctx.strokeStyle = ink;
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.roundRect(pillX, 52, pillW, 44, 22);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = ink;
      ctx.textAlign = 'center';
      ctx.fillText(handleLabel, pillX + pillW / 2, 80, pillW - 24);
    }

    ctx.textAlign = 'left';
    ctx.fillStyle = ink;
    ctx.font = '900 72px Fredoka, sans-serif';
    ctx.fillText(p.name, rx, 178);

    ctx.fillStyle = accentText;
    ctx.font = '800 26px "Noto Sans SC", sans-serif';
    ctx.fillText(`${p.role[lang]}  ·  SYNC ${view.shareLabel}`, rx, 224);

    ctx.fillStyle = inkMuted;
    ctx.font = '800 24px "Noto Sans SC", sans-serif';
    ctx.fillText(arch, rx, 268);

    // 4 stat boxes (2x2)
    const boxes = [
      [t.statDays, `${view.activeDays} ${t.daysUnit}`],
      [t.statNight, view.peakHourLabel],
      [t.statBattle, `${view.longestBattle?.turns ?? 0} ${t.turnsUnit}`],
      [t.statTools, view.toolCalls.toLocaleString()],
    ];
    boxes.forEach(([label, val], idx) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const bx = rx + col * 324;
      const by = 298 + row * 98;

      if (isNight) {
        ctx.fillStyle = shadow;
        ctx.beginPath();
        ctx.roundRect(bx + 4, by + 4, 306, 82, 16);
        ctx.fill();
      }

      ctx.fillStyle = isNight ? '#23203d' : '#ffffff';
      ctx.strokeStyle = ink;
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.roundRect(bx, by, 306, 82, 16);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = inkMuted;
      ctx.font = '800 16px "Noto Sans SC", sans-serif';
      ctx.fillText(label!, bx + 18, by + 30);

      ctx.fillStyle = ink;
      ctx.font = '800 30px Fredoka, sans-serif';
      ctx.fillText(val!, bx + 18, by + 66);
    });

    // 12-month bar
    const segW = 630 / 12;
    report.monthlyDominant.forEach((m, idx) => {
      ctx.fillStyle = m ? MODEL_COLORS[m] : emptyMonth;
      ctx.fillRect(rx + idx * segW, 512, segW - 5, 22);
      ctx.lineWidth = 2;
      ctx.strokeStyle = ink;
      ctx.strokeRect(rx + idx * segW, 512, segW - 5, 22);
    });

    ctx.fillStyle = inkMuted;
    ctx.font = '700 18px "JetBrains Mono", monospace';
    ctx.fillText(`$ npx -y aideck   ·   #AIDeck${report.year}`, rx, 574);
  }

  return canvas;
}

export async function canvasToBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('Failed to encode PNG'));
    }, 'image/png');
  });
}

function encodeCanvasBlob(
  canvas: HTMLCanvasElement,
  mimeType: string,
  quality?: number,
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error(`Failed to encode ${mimeType}`));
      },
      mimeType,
      quality,
    );
  });
}

/**
 * Encodes a 1200x630 OG preview poster as universally supported JPEG (<= 480 KB)
 * for fast, crisp previews on Telegram, X, Discord, Slack, and iMessage.
 */
export async function canvasToOgBlob(
  canvas: HTMLCanvasElement,
  maxBytes = 480 * 1024,
): Promise<{ blob: Blob; filename: string }> {
  let blob = await encodeCanvasBlob(canvas, 'image/jpeg', 0.92);
  if (blob.size > maxBytes) {
    blob = await encodeCanvasBlob(canvas, 'image/jpeg', 0.82);
  }
  if (blob.size > maxBytes) {
    blob = await encodeCanvasBlob(canvas, 'image/jpeg', 0.72);
  }
  return { blob, filename: 'og.jpg' };
}
