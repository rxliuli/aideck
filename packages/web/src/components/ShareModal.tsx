import {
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
  const [format, setFormat] = useState<'card' | 'og'>('card');
  const [posterTheme, setPosterTheme] = useState<PosterTheme>('light');
  const [handleInput, setHandleInput] = useState('');
  const [previewHandle, setPreviewHandle] = useState('');
  const [previewUrl, setPreviewUrl] = useState<string>('');
  const [previewReadyFor, setPreviewReadyFor] = useState<string>('');
  const [loadedPreviewUrl, setLoadedPreviewUrl] = useState<string>('');
  const [canvasRef, setCanvasRef] = useState<HTMLCanvasElement | null>(null);
  const previewObjectUrlRef = useRef<string | null>(null);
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
  const previewFormat: 'card' | 'og' = activeTab === 'link' ? 'og' : format;
  const previewKey = `${displayModel}|${lang}|${previewFormat}|${posterTheme}|${effectiveReport.handle ?? ''}`;

  useEffect(() => {
    return () => {
      if (previewObjectUrlRef.current) {
        URL.revokeObjectURL(previewObjectUrlRef.current);
        previewObjectUrlRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    if (activeTab === 'link' && isDemo) return;
    let alive = true;
    // Defer heavy canvas work by one frame so the modal/bottom-sheet entrance starts cleanly
    const rafId = window.requestAnimationFrame(() => {
      renderPosterCanvas({
        report: effectiveReport,
        displayModel,
        lang,
        format: previewFormat,
        theme: posterTheme,
      })
        .then(async (canvas) => {
          if (!alive) return;
          setCanvasRef(canvas);
          const blob = await canvasToBlob(canvas);
          if (!alive) return;
          const nextUrl = URL.createObjectURL(blob);
          const prevUrl = previewObjectUrlRef.current;
          previewObjectUrlRef.current = nextUrl;
          setPreviewUrl(nextUrl);
          setPreviewReadyFor(previewKey);
          if (prevUrl) {
            window.setTimeout(() => URL.revokeObjectURL(prevUrl), 500);
          }
        })
        .catch(() => {
          if (alive) {
            setPreviewUrl('');
            setPreviewReadyFor('');
          }
        });
    });
    return () => {
      alive = false;
      window.cancelAnimationFrame(rafId);
    };
  }, [open, activeTab, isDemo, effectiveReport, displayModel, lang, previewFormat, posterTheme, previewKey]);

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
    if (!previewUrl) return;
    const themeSuffix = posterTheme === 'night' ? '-night' : '';
    const filename = `aideck-${report.year}-${displayModel}-${format}${themeSuffix}.png`;
    const a = document.createElement('a');
    a.href = previewUrl;
    a.download = filename;
    a.click();
  };

  const handleCopyPng = async () => {
    if (!canvasRef) return;
    try {
      const blob = await canvasToBlob(canvasRef);
      if (navigator.clipboard && 'ClipboardItem' in window) {
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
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

  const isPreviewReady =
    Boolean(previewUrl) &&
    previewReadyFor === previewKey &&
    loadedPreviewUrl === previewUrl;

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
              {!isPreviewReady && (
                <span className="share-preview-loader" aria-hidden="true">
                  <Loader2 size={20} className="icon-spin" />
                </span>
              )}
              {previewUrl && activeTab === 'poster' && (
                <img
                  className={`share-poster-preview ${isPreviewReady ? 'is-ready' : ''}`}
                  src={previewUrl}
                  alt="Rendered cel anime poster preview"
                  onLoad={() => setLoadedPreviewUrl(previewUrl)}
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
                  {!isPreviewReady && (
                    <span className="share-preview-loader" aria-hidden="true">
                      <Loader2 size={20} className="icon-spin" />
                    </span>
                  )}
                  {previewUrl && activeTab === 'link' && (
                    <img
                      className={`share-poster-preview ${isPreviewReady ? 'is-ready' : ''}`}
                      src={previewUrl}
                      alt="16:9 link preview card"
                      onLoad={() => setLoadedPreviewUrl(previewUrl)}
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
