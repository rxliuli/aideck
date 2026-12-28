import { useEffect, useRef, useState } from 'react';
import {
  COPY,
  PERSONAS,
  type Lang,
  type MainModelFamily,
  type WrappedReport,
} from '@aideck/shared';
import { Check, Copy, Download, Link2, Moon, Share2, Sun, X } from 'lucide-react';
import { publishSharedReport } from '../lib/api';
import { canvasToBlob, renderPosterCanvas, type PosterTheme } from '../lib/poster';
import { useBottomSheet } from '../lib/useBottomSheet';

interface Props {
  open: boolean;
  onClose: () => void;
  report: WrappedReport;
  displayModel: MainModelFamily;
  lang: Lang;
  shareApiBase: string;
  onToast: (msg: string) => void;
}

export function ShareModal({
  open,
  onClose,
  report,
  displayModel,
  lang,
  shareApiBase,
  onToast,
}: Props) {
  const dlgRef = useRef<HTMLDialogElement>(null);
  const headRef = useRef<HTMLDivElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const t = COPY[lang];
  const p = PERSONAS[displayModel];

  const [format, setFormat] = useState<'card' | 'og'>('card');
  const [posterTheme, setPosterTheme] = useState<PosterTheme>('light');
  const [previewUrl, setPreviewUrl] = useState<string>('');
  const [canvasRef, setCanvasRef] = useState<HTMLCanvasElement | null>(null);
  const [shareUrl, setShareUrl] = useState<string>('');
  const [publishing, setPublishing] = useState(false);

  const { requestClose } = useBottomSheet({
    open,
    onClose,
    dialogRef: dlgRef,
    headerRef: headRef,
    bodyRef,
  });

  useEffect(() => {
    if (!open) return;
    let alive = true;
    renderPosterCanvas({ report, displayModel, lang, format, theme: posterTheme })
      .then((canvas) => {
        if (!alive) return;
        setCanvasRef(canvas);
        setPreviewUrl(canvas.toDataURL('image/png'));
      })
      .catch(() => {
        if (alive) setPreviewUrl('');
      });
    return () => {
      alive = false;
    };
  }, [open, report, displayModel, lang, format, posterTheme]);

  const handleDownload = () => {
    if (!previewUrl) return;
    const themeSuffix = posterTheme === 'night' ? '-night' : '';
    const filename = `aideck-${report.year}-${displayModel}-${format}${themeSuffix}.png`;
    const a = document.createElement('a');
    a.href = previewUrl;
    a.download = filename;
    a.click();
    onToast(`PNG saved: ${filename}`);
  };

  const handleCopyPng = async () => {
    if (!canvasRef) return;
    try {
      const blob = await canvasToBlob(canvasRef);
      if (navigator.clipboard && 'ClipboardItem' in window) {
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
        onToast('PNG copied to clipboard!');
      } else {
        handleDownload();
      }
    } catch {
      handleDownload();
    }
  };

  const handlePublish = async () => {
    setPublishing(true);
    try {
      const res = await publishSharedReport(
        { ...report, primaryModel: displayModel },
        shareApiBase,
      );
      setShareUrl(res.url);
      onToast(t.shareLinkReady);
    } catch {
      onToast('Share API not connected yet — PNG download & copy work 100% offline!');
    } finally {
      setPublishing(false);
    }
  };

  const handleTweet = () => {
    const text =
      lang === 'zh'
        ? `我的 ${report.year} 年度 Coding AI 本命是 ${p.name}（${p.role.zh} · SYNC ${report.syncPct}%）！共并肩写码 ${report.activeDays} 天，最长拉扯 ${report.longestBattle.turns} 轮 ✨ 运行 npx aideck 抽你的卡 #AIDeck${report.year}`
        : lang === 'jp'
          ? `私の ${report.year}年 推し Coding AI は ${p.name}（${p.role.jp} · SYNC ${report.syncPct}%）！一緒に書いた日数 ${report.activeDays}日 ✨ npx aideck で自分のカードを引こう #AIDeck${report.year}`
          : `My ${report.year} Coding AI is ${p.name} (${p.role.en} · SYNC ${report.syncPct}%)! ${report.activeDays} active days, ${report.longestBattle.turns}-turn longest battle ✨ Run npx aideck to pull yours #AIDeck${report.year}`;

    const intent = new URL('https://x.com/intent/tweet');
    intent.searchParams.set('text', text);
    if (shareUrl) intent.searchParams.set('url', shareUrl);
    window.open(intent.toString(), '_blank', 'noopener,noreferrer');
  };

  return (
    <dialog
      ref={dlgRef}
      className="cel-dialog"
      aria-labelledby="share-dialog-title"
      {...({ closedby: 'any' } as Record<string, string>)}
    >
      <div ref={headRef} className="dlg-head">
        <div className="sheet-grab-bar" aria-hidden="true">
          <span className="sheet-grab-pill" />
        </div>
        <div className="dlg-head-row">
          <h2 id="share-dialog-title" className="dlg-title" tabIndex={-1} autoFocus>
            {t.shareDialogTitle}
          </h2>
          <button
            className="cel-btn cel-btn--sm"
            type="button"
            onClick={requestClose}
            aria-label="Close"
          >
            <X size={14} aria-hidden="true" />
          </button>
        </div>
      </div>

      <div ref={bodyRef} className="dlg-body">
        <div className="ratio-row" role="group" aria-label="Poster format">
          <button
            type="button"
            className="ratio-btn"
            aria-pressed={format === 'card'}
            onClick={() => setFormat('card')}
          >
            <div>{t.ratioCardTitle}</div>
            <div className="ratio-btn-sub">{t.ratioCardSub}</div>
          </button>
          <button
            type="button"
            className="ratio-btn"
            aria-pressed={format === 'og'}
            onClick={() => setFormat('og')}
          >
            <div>{t.ratioOgTitle}</div>
            <div className="ratio-btn-sub">{t.ratioOgSub}</div>
          </button>
        </div>

        <div className="poster-theme-bar">
          <span className="poster-theme-label">{t.posterThemeLabel}</span>
          <div className="poster-theme-switch" role="group" aria-label={t.posterThemeLabel}>
            <button
              type="button"
              aria-pressed={posterTheme === 'light'}
              onClick={() => setPosterTheme('light')}
            >
              <Sun size={12} aria-hidden="true" />
              {t.posterThemeLight}
            </button>
            <button
              type="button"
              aria-pressed={posterTheme === 'night'}
              onClick={() => setPosterTheme('night')}
            >
              <Moon size={12} aria-hidden="true" />
              {t.posterThemeNight}
            </button>
          </div>
        </div>

        {previewUrl && (
          <img
            key={`${format}-${posterTheme}`}
            className="share-poster-preview"
            src={previewUrl}
            alt="Rendered cel anime poster preview"
            style={{
              inlineSize: format === 'card' ? '264px' : '100%',
              marginInline: 'auto',
              border: '2.5px solid var(--ink)',
              borderRadius: '16px',
              boxShadow: 'var(--cel-shadow-md)',
            }}
          />
        )}

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '9px' }}>
          <button className="cel-btn cel-btn--sky" type="button" onClick={handleDownload}>
            <Download size={15} />
            {t.shareSavePng}
          </button>
          <button className="cel-btn" type="button" onClick={handleCopyPng}>
            <Copy size={15} />
            {t.shareCopyPng}
          </button>
        </div>

        <div
          style={{
            borderTop: '2px dashed var(--divider-color)',
            paddingTop: '12px',
            display: 'flex',
            flexDirection: 'column',
            gap: '9px',
          }}
        >
          <span style={{ fontSize: '12px', fontWeight: 700, color: 'var(--ink-muted)' }}>
            {t.shareDialogDesc}
          </span>

          {shareUrl ? (
            <div style={{ display: 'flex', gap: '8px' }}>
              <input
                readOnly
                value={shareUrl}
                aria-label="Share URL"
                className="share-url-input"
              />
              <button
                className="cel-btn cel-btn--sm"
                type="button"
                onClick={async () => {
                  await navigator.clipboard?.writeText(shareUrl);
                  onToast(shareUrl);
                }}
              >
                <Check size={14} />
                {t.shareCopyLink}
              </button>
            </div>
          ) : (
            <button
              className="cel-btn"
              type="button"
              disabled={publishing}
              onClick={handlePublish}
            >
              <Link2 size={15} />
              {publishing ? '...' : t.shareCreateLink}
            </button>
          )}

          <button className="cel-btn cel-btn--ink" type="button" onClick={handleTweet}>
            <Share2 size={15} />
            {t.shareOpenX}
          </button>
        </div>
      </div>
    </dialog>
  );
}
