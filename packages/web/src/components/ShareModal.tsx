import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent as ReactKeyboardEvent,
} from 'react';
import {
  COPY,
  PERSONAS,
  type Lang,
  type MainModelFamily,
  type WrappedReport,
} from '@aideck/shared';
import {
  Check,
  Copy,
  Download,
  Image as ImageIcon,
  Link2,
  Loader2,
  Moon,
  RefreshCw,
  Share2,
  Sun,
  Terminal,
  X,
} from 'lucide-react';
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
import {
  PosterPreviewCache,
  buildPosterPreviewKey,
  getAlternatePosterFormat,
  getPosterDimensions,
  type PosterFormat,
} from '../lib/poster-cache';
import { useBottomSheet } from '../lib/useBottomSheet';
import { useCopyFeedback } from '../lib/useCopyFeedback';
import { resolveCardView } from '../lib/view-model';

export type ShareModalTab = 'poster' | 'link';

interface Props {
  open: boolean;
  onClose: () => void;
  report: WrappedReport;
  displayModel: MainModelFamily;
  lang: Lang;
  shareApiBase: string;
  isLocalMode: boolean;
  isDemo: boolean;
  initialTab?: ShareModalTab;
}

interface CachedPosterPreview {
  url: string;
  canvas: HTMLCanvasElement;
  blob: Blob;
  format: PosterFormat;
}

const LOADER_DELAY_MS = 150;

async function preDecodeImage(url: string): Promise<void> {
  if (typeof Image === 'undefined') return;
  const img = new Image();
  img.src = url;
  if (typeof img.decode === 'function') {
    try {
      await img.decode();
      return;
    } catch {
      // Fallback to load listener if decode() rejects
    }
  }
  if (img.complete) return;
  await new Promise<void>((resolve) => {
    img.onload = () => resolve();
    img.onerror = () => resolve();
  });
}

function scheduleBackgroundTask(fn: () => void): () => void {
  const win = window as Window & {
    requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
    cancelIdleCallback?: (id: number) => void;
  };
  if (typeof win.requestIdleCallback === 'function') {
    const id = win.requestIdleCallback(fn, { timeout: 400 });
    return () => win.cancelIdleCallback?.(id);
  }
  const id = window.setTimeout(fn, 120);
  return () => window.clearTimeout(id);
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
  isDemo,
  initialTab = 'poster',
}: Props) {
  const dlgRef = useRef<HTMLDialogElement>(null);
  const headRef = useRef<HTMLDivElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const posterTabRef = useRef<HTMLButtonElement>(null);
  const linkTabRef = useRef<HTMLButtonElement>(null);
  const posterTabId = useId();
  const linkTabId = useId();
  const handleInputId = useId();
  const handleHintId = useId();
  const t = COPY[lang];
  const p = PERSONAS[displayModel];

  const [activeTab, setActiveTab] = useState<ShareModalTab>(initialTab);
  const [format, setFormat] = useState<PosterFormat>('card');
  const [posterTheme, setPosterTheme] = useState<PosterTheme>('light');
  const [handleInput, setHandleInput] = useState('');
  const [previewHandle, setPreviewHandle] = useState('');
  const previewCacheRef = useRef<PosterPreviewCache<CachedPosterPreview> | null>(null);
  if (!previewCacheRef.current) {
    previewCacheRef.current = new PosterPreviewCache<CachedPosterPreview>();
  }
  const [cacheSnapshot, setCacheSnapshot] = useState<{
    report: WrappedReport;
    entries: ReadonlyMap<string, CachedPosterPreview>;
  }>(() => ({ report, entries: new Map() }));
  const [freshPreviewKey, setFreshPreviewKey] = useState<string>('');
  const [showLoader, setShowLoader] = useState(false);
  const [savedShare, setSavedShare] = useState<SavedShareState | null>(null);
  const [shareUrl, setShareUrl] = useState<string>('');
  const [publishedSig, setPublishedSig] = useState<string>('');
  const [publishing, setPublishing] = useState(false);
  const [tweeting, setTweeting] = useState(false);
  const [inlineStatus, setInlineStatus] = useState<{
    text: string;
    tone: 'info' | 'error';
  } | null>(null);

  const cliCopy = useCopyFeedback();
  const linkCopy = useCopyFeedback();
  const pngCopy = useCopyFeedback();

  const { requestClose } = useBottomSheet({
    open,
    onClose,
    dialogRef: dlgRef,
    headerRef: headRef,
    bodyRef,
  });

  useEffect(() => {
    if (open) {
      setActiveTab(initialTab);
      setInlineStatus(null);
    }
  }, [open, initialTab]);

  // Load previously saved share ID + editToken for real (non-demo) reports
  useEffect(() => {
    if (!open || isDemo) return;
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
  }, [open, isDemo, report.year, isLocalMode]);

  // Debounce optional handle input into canvas preview so typing stays smooth
  useEffect(() => {
    const id = window.setTimeout(() => {
      setPreviewHandle(handleInput);
    }, 180);
    return () => window.clearTimeout(id);
  }, [handleInput]);

  const effectiveReport = useMemo<WrappedReport>(() => {
    const cleaned = isDemo ? undefined : normalizeDisplayHandle(previewHandle);
    return {
      ...report,
      handle: cleaned,
    };
  }, [report, previewHandle, isDemo]);

  const cardView = useMemo(
    () => resolveCardView(report, displayModel),
    [report, displayModel],
  );

  const currentSig = `${displayModel}|${lang}|${posterTheme}|${normalizeDisplayHandle(handleInput) ?? ''}`;

  // In Link tab, always preview the exact 16:9 OG card uploaded for X/Telegram/Discord
  const previewFormat: PosterFormat = activeTab === 'link' ? 'og' : format;
  const previewKey = buildPosterPreviewKey({
    displayModel,
    lang,
    format: previewFormat,
    theme: posterTheme,
    handle: effectiveReport.handle,
  });

  const activePreview =
    cacheSnapshot.report === report ? cacheSnapshot.entries.get(previewKey) : undefined;
  const isPreviewReady = Boolean(activePreview);
  const isLoaderVisible = !isPreviewReady && showLoader;
  const previewDims = getPosterDimensions(previewFormat);

  // Clear cached object URLs whenever the underlying report changes or modal unmounts
  useEffect(() => {
    const cache = previewCacheRef.current!;
    return () => {
      cache.clear();
      setCacheSnapshot({ report, entries: new Map() });
      setFreshPreviewKey('');
    };
  }, [report]);

  // Delay spinner so fast renders (< 150ms) and cache hits never flash <Loader2>
  useEffect(() => {
    if (!open || (activeTab === 'link' && isDemo) || isPreviewReady) {
      setShowLoader(false);
      return;
    }
    setShowLoader(false);
    const id = window.setTimeout(() => {
      setShowLoader(true);
    }, LOADER_DELAY_MS);
    return () => window.clearTimeout(id);
  }, [open, activeTab, isDemo, isPreviewReady, previewKey]);

  const ensurePreview = useCallback(
    (targetFormat: PosterFormat, targetKey: string) => {
      const cache = previewCacheRef.current!;
      return cache.getOrRender(
        targetKey,
        async () => {
          const canvas = await renderPosterCanvas({
            report: effectiveReport,
            displayModel,
            lang,
            format: targetFormat,
            theme: posterTheme,
          });
          const blob = await canvasToBlob(canvas);
          const url = URL.createObjectURL(blob);
          await preDecodeImage(url);
          return { url, canvas, blob, format: targetFormat };
        },
        (entries) => {
          setCacheSnapshot({ report, entries });
        },
      );
    },
    [report, effectiveReport, displayModel, lang, posterTheme],
  );

  useEffect(() => {
    if (!open) return;
    if (activeTab === 'link' && isDemo) return;
    let alive = true;
    let cancelIdle: (() => void) | null = null;
    let rafId: number | null = null;

    const cache = previewCacheRef.current!;
    const altFormat = getAlternatePosterFormat(previewFormat);
    const altKey = buildPosterPreviewKey({
      displayModel,
      lang,
      format: altFormat,
      theme: posterTheme,
      handle: effectiveReport.handle,
    });

    const scheduleAlternatePreload = () => {
      if (!alive || cache.has(altKey)) return;
      cancelIdle = scheduleBackgroundTask(() => {
        if (!alive || cache.has(altKey)) return;
        void ensurePreview(altFormat, altKey).catch(() => {
          // Best-effort background preload; ignore errors until user selects it
        });
      });
    };

    if (cache.get(previewKey)) {
      // Cache hit: already rendered synchronously during render, just ensure alternate format is warm
      scheduleAlternatePreload();
    } else {
      // Defer heavy canvas work by one frame so modal/bottom-sheet entrance starts cleanly
      rafId = window.requestAnimationFrame(() => {
        void ensurePreview(previewFormat, previewKey)
          .then((result) => {
            if (!alive || !result) return;
            if (!result.fromCache) {
              setFreshPreviewKey(previewKey);
            }
            scheduleAlternatePreload();
          })
          .catch(() => {
            // Leave slot empty on failure; user can retry by toggling
          });
      });
    }

    return () => {
      alive = false;
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      cancelIdle?.();
      setFreshPreviewKey((cur) => (cur === previewKey ? '' : cur));
    };
  }, [
    open,
    activeTab,
    isDemo,
    effectiveReport.handle,
    displayModel,
    lang,
    previewFormat,
    posterTheme,
    previewKey,
    ensurePreview,
  ]);

  const handleTabKeyDown = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    if (typeof HTMLElement !== 'undefined' && 'focusGroup' in HTMLElement.prototype) return;
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight' && e.key !== 'Home' && e.key !== 'End') {
      return;
    }
    e.preventDefault();
    const next: ShareModalTab =
      e.key === 'Home'
        ? 'poster'
        : e.key === 'End'
          ? 'link'
          : activeTab === 'poster'
            ? 'link'
            : 'poster';
    setActiveTab(next);
    (next === 'poster' ? posterTabRef : linkTabRef).current?.focus();
  };

  const handleDownload = () => {
    if (!activePreview) return;
    const themeSuffix = posterTheme === 'night' ? '-night' : '';
    const filename = `aideck-${report.year}-${displayModel}-${format}${themeSuffix}.png`;
    const a = document.createElement('a');
    a.href = activePreview.url;
    a.download = filename;
    a.click();
  };

  const handleCopyPng = async () => {
    if (!activePreview) return;
    try {
      if (navigator.clipboard && 'ClipboardItem' in window) {
        await navigator.clipboard.write([
          new ClipboardItem({ 'image/png': activePreview.blob }),
        ]);
        pngCopy.triggerCopied();
      } else {
        handleDownload();
      }
    } catch {
      handleDownload();
    }
  };

  const handleCopyCli = async () => {
    try {
      await navigator.clipboard?.writeText(t.cliCmd);
    } catch {
      // ignore restricted clipboard errors
    }
    cliCopy.triggerCopied();
  };

  const handleCopyLink = async () => {
    if (!shareUrl) return;
    try {
      await navigator.clipboard?.writeText(shareUrl);
    } catch {
      // ignore restricted clipboard errors
    }
    linkCopy.triggerCopied();
  };

  const publishCurrentCard = async (): Promise<string | null> => {
    if (isDemo) return null;
    setPublishing(true);
    setInlineStatus(null);
    try {
      const cleanedHandle = normalizeDisplayHandle(handleInput);
      const reportToPublish: WrappedReport = {
        ...report,
        primaryModel: displayModel,
        handle: cleanedHandle,
        lang,
      };

      // Always render a fresh 1200x630 OG composite image matching the Link tab preview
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
      setPublishedSig(currentSig);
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
      setInlineStatus({
        text: res.updated ? t.shareLinkUpdated : t.shareLinkReady,
        tone: 'info',
      });
      return res.url;
    } catch (err) {
      if (err instanceof ShareRateLimitError) {
        setInlineStatus({ text: t.shareRateLimited, tone: 'error' });
      } else {
        setInlineStatus({
          text: 'Share API unavailable — PNG download & copy still work 100% offline.',
          tone: 'error',
        });
      }
      return null;
    } finally {
      setPublishing(false);
    }
  };

  const handlePublish = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (publishing || tweeting || isDemo) return;
    await publishCurrentCard();
  };

  const buildTweetIntentUrl = (urlToShare: string): string => {
    const turns = cardView.longestBattle?.turns ?? 0;
    const text =
      lang === 'zh'
        ? [
            `我的 ${report.year} Coding AI 本命是 ${p.name}（${p.role.zh} · SYNC ${cardView.shareLabel}）✨`,
            `并肩写码 ${cardView.activeDays} 天 · 最长拉扯 ${turns} 轮`,
            `运行 npx -y aideck 抽你的卡 #AIDeck${report.year}\n`,
          ].join('\n')
        : lang === 'jp'
          ? [
              `私の ${report.year}年 推し Coding AI は ${p.name}（${p.role.jp} · SYNC ${cardView.shareLabel}）✨`,
              `一緒に書いた日数 ${cardView.activeDays}日 · 最長 ${turns}ターン`,
              `npx -y aideck で自分のカードを引こう #AIDeck${report.year}\n`,
            ].join('\n')
          : [
              `My ${report.year} Coding AI is ${p.name} (${p.role.en} · SYNC ${cardView.shareLabel}) ✨`,
              `${cardView.activeDays} active days · ${turns}-turn longest battle`,
              `Run npx -y aideck to pull yours #AIDeck${report.year}\n`,
            ].join('\n');

    const intent = new URL('https://x.com/intent/tweet');
    intent.searchParams.set('text', text);
    if (urlToShare) intent.searchParams.set('url', urlToShare);
    return intent.toString();
  };

  const handleTweet = async () => {
    if (publishing || tweeting || isDemo) return;

    // Fast path: share link already generated and matches current model/lang/theme/handle
    if (shareUrl && publishedSig === currentSig) {
      window.open(buildTweetIntentUrl(shareUrl), '_blank', 'noopener,noreferrer');
      return;
    }

    // One-click path: open placeholder window synchronously so iOS Safari does not block it after await
    const popup = window.open('about:blank', '_blank');
    if (popup) {
      try {
        popup.opener = null;
      } catch {
        // ignore cross-origin restrictions
      }
    }

    setTweeting(true);
    try {
      const freshUrl = await publishCurrentCard();
      if (!freshUrl) {
        popup?.close();
        return;
      }
      const intentUrl = buildTweetIntentUrl(freshUrl);
      if (popup && !popup.closed) {
        popup.location.replace(intentUrl);
      } else {
        window.location.assign(intentUrl);
      }
    } finally {
      setTweeting(false);
    }
  };

  const themeSwitcher = (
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
  );

  const busy = publishing || tweeting;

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
        <div
          className="share-tabs"
          role="tablist"
          aria-label={t.shareTabsLabel}
          onKeyDown={handleTabKeyDown}
          {...({ focusgroup: 'tablist nomemory' } as Record<string, string>)}
        >
          <button
            ref={posterTabRef}
            id={posterTabId}
            type="button"
            role="tab"
            className="share-tab"
            aria-selected={activeTab === 'poster'}
            tabIndex={activeTab === 'poster' ? 0 : -1}
            onClick={() => setActiveTab('poster')}
            {...(activeTab === 'poster' ? ({ focusgroupstart: '' } as Record<string, string>) : {})}
          >
            <ImageIcon size={14} aria-hidden="true" />
            <span>{t.shareTabPoster}</span>
          </button>
          <button
            ref={linkTabRef}
            id={linkTabId}
            type="button"
            role="tab"
            className="share-tab"
            aria-selected={activeTab === 'link'}
            tabIndex={activeTab === 'link' ? 0 : -1}
            onClick={() => setActiveTab('link')}
            {...(activeTab === 'link' ? ({ focusgroupstart: '' } as Record<string, string>) : {})}
          >
            <Link2 size={14} aria-hidden="true" />
            <span>{t.shareTabLink}</span>
          </button>
        </div>

        <div role="tabpanel" aria-labelledby={posterTabId} hidden={activeTab !== 'poster'}>
          <div className="share-tabpanel-body">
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

            {themeSwitcher}

            <div
              className={`share-preview-frame ${format === 'card' ? 'share-preview-frame--card' : 'share-preview-frame--og'}`}
              aria-busy={!isPreviewReady}
            >
              {isLoaderVisible && (
                <span className="share-preview-loader" aria-hidden="true">
                  <Loader2 size={20} className="icon-spin" />
                </span>
              )}
              {activePreview && activeTab === 'poster' && (
                <img
                  key={previewKey}
                  className={`share-poster-preview ${freshPreviewKey === previewKey ? 'is-fresh' : ''}`}
                  src={activePreview.url}
                  width={previewDims.width}
                  height={previewDims.height}
                  decoding="sync"
                  alt="Rendered cel anime poster preview"
                />
              )}
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '9px' }}>
              <button className="cel-btn cel-btn--sky" type="button" onClick={handleDownload}>
                <Download size={15} aria-hidden="true" />
                {t.shareSavePng}
              </button>
              <button
                className={`cel-btn ${pngCopy.copied ? 'is-copied' : ''}`}
                type="button"
                onClick={handleCopyPng}
              >
                {pngCopy.copied ? (
                  <Check size={15} aria-hidden="true" />
                ) : (
                  <Copy size={15} aria-hidden="true" />
                )}
                {t.shareCopyPng}
              </button>
            </div>
          </div>
        </div>

        <div role="tabpanel" aria-labelledby={linkTabId} hidden={activeTab !== 'link'}>
          <div className="share-tabpanel-body">
            {isDemo ? (
              <div className="share-demo-callout">
                <div className="share-demo-callout-title">
                  <Terminal size={15} aria-hidden="true" />
                  <span>{t.shareDemoBlockedTitle}</span>
                </div>
                <p className="share-demo-callout-body">{t.shareDemoBlockedBody}</p>
                <div className="cli-strip">
                  <code>
                    <span style={{ color: '#8ce99a', marginInlineEnd: '6px' }}>$</span>
                    {t.cliCmd}
                  </code>
                  <button
                    type="button"
                    className={`cel-btn cel-btn--sky cel-btn--sm ${cliCopy.copied ? 'is-copied' : ''}`}
                    onClick={handleCopyCli}
                  >
                    {cliCopy.copied ? (
                      <Check size={13} aria-hidden="true" />
                    ) : (
                      <Copy size={13} aria-hidden="true" />
                    )}
                    {t.copyCmd}
                  </button>
                </div>
              </div>
            ) : (
              <>
                {themeSwitcher}

                <div
                  className="share-preview-frame share-preview-frame--og"
                  aria-busy={!isPreviewReady}
                >
                  {isLoaderVisible && (
                    <span className="share-preview-loader" aria-hidden="true">
                      <Loader2 size={20} className="icon-spin" />
                    </span>
                  )}
                  {activePreview && activeTab === 'link' && (
                    <img
                      key={previewKey}
                      className={`share-poster-preview ${freshPreviewKey === previewKey ? 'is-fresh' : ''}`}
                      src={activePreview.url}
                      width={previewDims.width}
                      height={previewDims.height}
                      decoding="sync"
                      alt="16:9 link preview card"
                    />
                  )}
                </div>

                <span className="share-og-note">{t.shareOgPreviewNote}</span>

                <form
                  className="share-form"
                  onSubmit={handlePublish}
                  aria-labelledby={linkTabId}
                >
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
                        className={`cel-btn cel-btn--sm ${linkCopy.copied ? 'is-copied' : ''}`}
                        type="button"
                        onClick={handleCopyLink}
                      >
                        {linkCopy.copied ? (
                          <Check size={14} aria-hidden="true" />
                        ) : (
                          <Copy size={14} aria-hidden="true" />
                        )}
                        {t.shareCopyLink}
                      </button>
                    </div>
                  )}

                  {inlineStatus && (
                    <div
                      className={`share-status-note ${inlineStatus.tone === 'error' ? 'is-error' : ''}`}
                      role="status"
                      aria-live="polite"
                    >
                      {inlineStatus.text}
                    </div>
                  )}

                  <button className="cel-btn cel-btn--sky" type="submit" disabled={busy}>
                    {publishing && !tweeting ? (
                      <Loader2 size={15} className="icon-spin" aria-hidden="true" />
                    ) : savedShare ? (
                      <RefreshCw size={15} aria-hidden="true" />
                    ) : (
                      <Link2 size={15} aria-hidden="true" />
                    )}
                    {publishing && !tweeting
                      ? savedShare
                        ? t.shareUpdating
                        : t.shareCreating
                      : savedShare
                        ? t.shareUpdateLink
                        : t.shareCreateLink}
                  </button>

                  <button
                    className="cel-btn cel-btn--ink"
                    type="button"
                    disabled={busy}
                    onClick={handleTweet}
                  >
                    {tweeting ? (
                      <Loader2 size={15} className="icon-spin" aria-hidden="true" />
                    ) : (
                      <Share2 size={15} aria-hidden="true" />
                    )}
                    {tweeting ? t.shareOpeningX : t.shareOpenX}
                  </button>
                </form>
              </>
            )}
          </div>
        </div>
      </div>
    </dialog>
  );
}
