import { useEffect, useId, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  COPY,
  PERSONAS,
  type Lang,
  type MainModelFamily,
  type WrappedReport,
} from '@aideck/shared';
import { Check, Copy, Download, Link2, Moon, RefreshCw, Share2, Sun, X } from 'lucide-react';
import {
  ShareRateLimitError,
  loadSavedShareState,
  publishSharedReport,
  saveShareState,
  type SavedShareState,
} from '../lib/api';
import {
  canvasToBlob,
  canvasToOgBlob,
  renderPosterCanvas,
  type PosterTheme,
} from '../lib/poster';
import { useBottomSheet } from '../lib/useBottomSheet';

interface Props {
  open: boolean;
  onClose: () => void;
  report: WrappedReport;
  displayModel: MainModelFamily;
  lang: Lang;
  shareApiBase: string;
  isLocalMode: boolean;
  onToast: (msg: string) => void;
}

function normalizeDisplayHandle(raw: string): string | undefined {
  const cleaned = raw
    .trim()
    .replace(/^@+/, '')
    .replace(/\s+/g, ' ')
    .slice(0, 32);
  return cleaned || undefined;
}

export function ShareModal({
  open,
  onClose,
  report,
  displayModel,
  lang,
  shareApiBase,
  isLocalMode,
  onToast,
}: Props) {
  const dlgRef = useRef<HTMLDialogElement>(null);
  const headRef = useRef<HTMLDivElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const handleInputId = useId();
  const handleHintId = useId();
  const t = COPY[lang];
  const p = PERSONAS[displayModel];

  const [format, setFormat] = useState<'card' | 'og'>('card');
  const [posterTheme, setPosterTheme] = useState<PosterTheme>('light');
  const [handleInput, setHandleInput] = useState('');
  const [previewHandle, setPreviewHandle] = useState('');
  const [previewUrl, setPreviewUrl] = useState<string>('');
  const [canvasRef, setCanvasRef] = useState<HTMLCanvasElement | null>(null);
  const [savedShare, setSavedShare] = useState<SavedShareState | null>(null);
  const [shareUrl, setShareUrl] = useState<string>('');
  const [publishing, setPublishing] = useState(false);

  const { requestClose } = useBottomSheet({
    open,
    onClose,
    dialogRef: dlgRef,
    headerRef: headRef,
    bodyRef,
  });

  // Load any previously saved share ID + editToken for this year so repeated shares overwrite in place
  useEffect(() => {
    if (!open) return;
    let alive = true;
    loadSavedShareState(report.year, isLocalMode)
      .then((saved) => {
        if (!alive) return;
        setSavedShare(saved);
        if (saved?.url) {
          setShareUrl(saved.url);
        }
        if (saved?.handle) {
          setHandleInput((cur) => (cur ? cur : saved.handle ?? ''));
          setPreviewHandle((cur) => (cur ? cur : saved.handle ?? ''));
        }
      })
      .catch(() => {
        // ignore storage errors
      });
    return () => {
      alive = false;
    };
  }, [open, report.year, isLocalMode]);

  // Debounce optional handle input into canvas preview so typing stays smooth
  useEffect(() => {
    const id = window.setTimeout(() => {
      setPreviewHandle(handleInput);
    }, 180);
    return () => window.clearTimeout(id);
  }, [handleInput]);

  const effectiveReport = useMemo<WrappedReport>(() => {
    const cleaned = normalizeDisplayHandle(previewHandle);
    return {
      ...report,
      handle: cleaned,
    };
  }, [report, previewHandle]);

  useEffect(() => {
    if (!open) return;
    let alive = true;
    renderPosterCanvas({
      report: effectiveReport,
      displayModel,
      lang,
      format,
      theme: posterTheme,
    })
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
  }, [open, effectiveReport, displayModel, lang, format, posterTheme]);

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

  const handlePublish = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (publishing) return;
    setPublishing(true);
    try {
      const cleanedHandle = normalizeDisplayHandle(handleInput);
      const reportToPublish: WrappedReport = {
        ...report,
        primaryModel: displayModel,
        handle: cleanedHandle,
      };

      // Always render a fresh 1200x630 OG composite image reflecting current character, theme, lang, and handle
      let ogImage: { blob: Blob; filename: string } | undefined;
      try {
        const ogCanvas = await renderPosterCanvas({
          report: reportToPublish,
          displayModel,
          lang,
          format: 'og',
          theme: posterTheme,
        });
        ogImage = await canvasToOgBlob(ogCanvas);
      } catch {
        ogImage = undefined;
      }

      const res = await publishSharedReport({
        report: reportToPublish,
        shareApiBase,
        ogImage,
        existing: savedShare ? { id: savedShare.id, editToken: savedShare.editToken } : null,
      });

      setShareUrl(res.url);
      if (res.editToken) {
        const nextSaved: SavedShareState = {
          id: res.id,
          editToken: res.editToken,
          url: res.url,
          handle: cleanedHandle,
          updatedAt: res.updatedAt,
        };
        setSavedShare(nextSaved);
        await saveShareState(report.year, nextSaved, isLocalMode);
      }
      onToast(res.updated ? t.shareLinkUpdated : t.shareLinkReady);
    } catch (err) {
      if (err instanceof ShareRateLimitError) {
        onToast(t.shareRateLimited);
      } else {
        onToast('Share API not connected yet — PNG download & copy work 100% offline!');
      }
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

        <form className="share-form" onSubmit={handlePublish} aria-labelledby="share-dialog-title">
          <div className="share-field">
            <label htmlFor={handleInputId} className="share-field-label">
              {t.shareHandleLabel}
            </label>
            <input
              id={handleInputId}
              name="handle"
              type="text"
              maxLength={32}
              autoComplete="nickname"
              autoCorrect="off"
              autoCapitalize="none"
              spellCheck={false}
              enterKeyHint="done"
              aria-describedby={handleHintId}
              className="share-handle-input"
              placeholder={t.shareHandlePlaceholder}
              value={handleInput}
              onChange={(e) => setHandleInput(e.target.value)}
            />
            <span id={handleHintId} className="share-field-hint">
              {t.shareHandleHint}
            </span>
          </div>

          <span className="share-desc">{t.shareDialogDesc}</span>

          {shareUrl && (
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
          )}

          <button className="cel-btn" type="submit" disabled={publishing}>
            {savedShare ? <RefreshCw size={15} aria-hidden="true" /> : <Link2 size={15} aria-hidden="true" />}
            {publishing ? '...' : savedShare ? t.shareUpdateLink : t.shareCreateLink}
          </button>

          <button className="cel-btn cel-btn--ink" type="button" onClick={handleTweet}>
            <Share2 size={15} />
            {t.shareOpenX}
          </button>
        </form>
      </div>
    </dialog>
  );
}
