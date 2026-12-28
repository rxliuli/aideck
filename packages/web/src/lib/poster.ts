import {
  AGENT_LABELS,
  ARCHETYPES,
  COPY,
  MODEL_COLORS,
  PERSONAS,
  type Lang,
  type MainModelFamily,
  type WrappedReport,
} from '@aideck/shared';
import { resolveCardView } from './view-model';

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

export async function renderPosterCanvas(opts: {
  report: WrappedReport;
  displayModel?: MainModelFamily;
  lang: Lang;
  format: 'card' | 'og';
}): Promise<HTMLCanvasElement> {
  const { report, lang, format } = opts;
  const modelId = opts.displayModel ?? report.primaryModel;
  const p = PERSONAS[modelId];
  const t = COPY[lang];
  const view = resolveCardView(report, modelId);
  const arch = view.isPrimary
    ? ARCHETYPES[report.archetypeId][lang]
    : `${view.activeDays} ${t.daysUnit} · ${view.sessions} ${t.sessionsUnit}`;

  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d')!;
  const portrait = await loadImage(p.portraitPath);

  if (format === 'card') {
    const W = 900;
    const H = 1200;
    canvas.width = W;
    canvas.height = H;

    const bgGrad = ctx.createLinearGradient(0, 0, W, H);
    bgGrad.addColorStop(0, '#fffdf7');
    bgGrad.addColorStop(0.5, p.accentSoft);
    bgGrad.addColorStop(1, '#fff3d6');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, W, H);

    ctx.lineWidth = 10;
    ctx.strokeStyle = '#1e192b';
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
    ctx.strokeStyle = '#1e192b';
    ctx.beginPath();
    ctx.roundRect(pad, pad, fw, fh, 30);
    ctx.stroke();

    // Top-left rarity badge
    ctx.fillStyle = '#ffe066';
    ctx.strokeStyle = '#1e192b';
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
    ctx.fillStyle = '#fffdf7';
    ctx.beginPath();
    ctx.roundRect(W - 266, 58, 208, 52, 26);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#1e192b';
    ctx.font = '700 22px "JetBrains Mono", monospace';
    ctx.fillText(`SYNC ${view.shareLabel}`, W - 162, 91);

    // Bottom crisp white nameplate
    const npX = 58;
    const npY = 842;
    const npW = W - 116;
    const npH = 298;

    ctx.fillStyle = '#1e192b';
    ctx.beginPath();
    ctx.roundRect(npX + 8, npY + 8, npW, npH, 28);
    ctx.fill();

    ctx.fillStyle = 'rgba(255,253,247,0.97)';
    ctx.strokeStyle = '#1e192b';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.roundRect(npX, npY, npW, npH, 28);
    ctx.fill();
    ctx.stroke();

    ctx.textAlign = 'left';
    ctx.fillStyle = '#1e192b';
    ctx.font = '900 54px Fredoka, sans-serif';
    ctx.fillText(p.name, npX + 28, npY + 68);

    ctx.textAlign = 'right';
    ctx.fillStyle = p.accentDeep;
    ctx.font = '800 23px "Noto Sans SC", sans-serif';
    ctx.fillText(p.role[lang], npX + npW - 28, npY + 62);

    ctx.textAlign = 'left';
    ctx.fillStyle = '#5b536e';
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
      ctx.fillStyle = p.accentSoft;
      ctx.strokeStyle = '#1e192b';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.roundRect(cx, npY + 130, tw, 38, 12);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#1e192b';
      ctx.fillText(chip, cx + 12, npY + 155);
      cx += tw + 10;
    }

    // 12-month loyalty color bar
    const barW = npW - 56;
    const segW = barW / 12;
    report.monthlyDominant.forEach((m, idx) => {
      ctx.fillStyle = m ? MODEL_COLORS[m] : '#e2e8f0';
      ctx.fillRect(npX + 28 + idx * segW, npY + 188, segW - 5, 24);
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = '#1e192b';
      ctx.strokeRect(npX + 28 + idx * segW, npY + 188, segW - 5, 24);
    });

    const agentsLine =
      view.agents
        .slice(0, 4)
        .map((a) => AGENT_LABELS[a.id])
        .join(' · ') || 'Local Coding Agents';
    ctx.fillStyle = '#5b536e';
    ctx.font = '700 17px "JetBrains Mono", monospace';
    ctx.fillText(`AGENTS: ${agentsLine}`, npX + 28, npY + 246);
    ctx.fillStyle = p.accentDeep;
    ctx.fillText(`npx aideck   ·   #AIDeck${report.year}`, npX + 28, npY + 276);
  } else {
    // 16:9 Wide OG Card (1200x630)
    const W = 1200;
    const H = 630;
    canvas.width = W;
    canvas.height = H;

    const bgGrad = ctx.createLinearGradient(0, 0, W, H);
    bgGrad.addColorStop(0, '#dff0ff');
    bgGrad.addColorStop(0.55, p.accentSoft);
    bgGrad.addColorStop(1, '#fff6e8');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, W, H);

    ctx.lineWidth = 8;
    ctx.strokeStyle = '#1e192b';
    ctx.beginPath();
    ctx.roundRect(14, 14, W - 28, H - 28, 30);
    ctx.stroke();

    // Left 3:4 portrait card
    const px = 46;
    const py = 46;
    const pw = 404;
    const ph = 538;

    ctx.fillStyle = '#1e192b';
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
    ctx.strokeStyle = '#1e192b';
    ctx.beginPath();
    ctx.roundRect(px, py, pw, ph, 24);
    ctx.stroke();

    // Right column content
    const rx = 496;
    ctx.fillStyle = '#ffe066';
    ctx.strokeStyle = '#1e192b';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.roundRect(rx, 52, 260, 44, 22);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#1e192b';
    ctx.font = '800 20px Fredoka, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`★ ${report.rarity} · AI DECK ${report.year}`, rx + 130, 81);

    ctx.textAlign = 'left';
    ctx.fillStyle = '#1e192b';
    ctx.font = '900 72px Fredoka, sans-serif';
    ctx.fillText(p.name, rx, 178);

    ctx.fillStyle = p.accentDeep;
    ctx.font = '800 26px "Noto Sans SC", sans-serif';
    ctx.fillText(`${p.role[lang]}  ·  SYNC ${view.shareLabel}`, rx, 224);

    ctx.fillStyle = '#5b536e';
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
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#1e192b';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.roundRect(bx, by, 306, 82, 16);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#5b536e';
      ctx.font = '800 16px "Noto Sans SC", sans-serif';
      ctx.fillText(label!, bx + 18, by + 30);

      ctx.fillStyle = '#1e192b';
      ctx.font = '800 30px Fredoka, sans-serif';
      ctx.fillText(val!, bx + 18, by + 66);
    });

    // 12-month bar
    const segW = 630 / 12;
    report.monthlyDominant.forEach((m, idx) => {
      ctx.fillStyle = m ? MODEL_COLORS[m] : '#e2e8f0';
      ctx.fillRect(rx + idx * segW, 512, segW - 5, 22);
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#1e192b';
      ctx.strokeRect(rx + idx * segW, 512, segW - 5, 22);
    });

    ctx.fillStyle = '#5b536e';
    ctx.font = '700 18px "JetBrains Mono", monospace';
    ctx.fillText(`$ npx aideck   ·   #AIDeck${report.year}`, rx, 574);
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
