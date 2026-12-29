import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import {
  AGENT_LABELS,
  COPY,
  MAIN_MODELS,
  MODEL_COLORS,
  PERSONAS,
  type Lang,
  type MainModelFamily,
  type WrappedReport,
} from '@aideck/shared';
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  Flame,
  Layers,
  Monitor,
  Moon,
  RefreshCw,
  RotateCcw,
  Share2,
  ShieldCheck,
  Sparkles,
  Sun,
  Swords,
  Terminal,
} from 'lucide-react';
import { AmbientMotionLayer } from './components/AmbientMotionLayer';
import { PackRipReveal, type LiveScanState } from './components/BoosterPack';
import { LanguageMenu } from './components/LanguageMenu';
import { RosterModal } from './components/RosterModal';
import { ShareModal, type ShareModalTab } from './components/ShareModal';
import { SsrCard, type CardSwitchSignal } from './components/SsrCard';
import { DEMO_REPORT, fetchLocalReport, fetchSharedReport } from './lib/api';
import {
  LANG_STORAGE_KEY,
  applyHtmlLang,
  parseStoredLang,
  persistLang,
  readExplicitStoredLang,
  readStoredLang,
} from './lib/lang';
import { cycleOrderedItem, type SwipeDirection } from './lib/swipe';
import {
  THEME_STORAGE_KEY,
  applyThemePreference,
  parseThemePreference,
  persistThemePreference,
  readStoredThemePreference,
  type ThemePreference,
} from './lib/theme';
import { useCopyFeedback } from './lib/useCopyFeedback';
import { getTopModel, resolveCardView, resolveSortedCardViews } from './lib/view-model';

type Screen = 'loading' | 'home' | 'ripping' | 'result' | 'visitor';

const GITHUB_REPO_URL = 'https://github.com/rxliuli/aideck';

function GitHubIcon({ size = 15 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
    >
      <path d="M12 .5C5.65.5.5 5.65.5 12c0 5.08 3.29 9.39 7.86 10.91.58.11.79-.25.79-.56 0-.28-.01-1.02-.02-2-3.2.7-3.88-1.54-3.88-1.54-.52-1.33-1.28-1.68-1.28-1.68-1.04-.71.08-.7.08-.7 1.15.08 1.76 1.18 1.76 1.18 1.02 1.75 2.69 1.24 3.35.95.1-.74.4-1.24.73-1.53-2.55-.29-5.24-1.28-5.24-5.68 0-1.25.45-2.28 1.18-3.08-.12-.29-.51-1.46.11-3.04 0 0 .97-.31 3.16 1.18a10.9 10.9 0 0 1 5.76 0c2.19-1.49 3.16-1.18 3.16-1.18.62 1.58.23 2.75.11 3.04.74.8 1.18 1.83 1.18 3.08 0 4.41-2.69 5.39-5.26 5.67.41.36.78 1.06.78 2.13 0 1.54-.01 2.78-.01 3.16 0 .31.21.68.8.56A11.51 11.51 0 0 0 23.5 12C23.5 5.65 18.35.5 12 .5Z" />
    </svg>
  );
}

const SUPPORTED_AGENTS = [
  'Claude Code',
  'Codex CLI',
  'Cursor',
  'Antigravity',
  'VS Code Copilot',
  'Gemini CLI',
  'OpenCode',
  'Pi',
  'Hermes',
  'Grok Bot',
];

export function App() {
  const [lang, setLang] = useState<Lang>(() => readStoredLang());
  const [themePref, setThemePref] = useState<ThemePreference>(() => readStoredThemePreference());
  const [systemDark, setSystemDark] = useState<boolean>(() =>
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(prefers-color-scheme: dark)').matches
      : false,
  );
  const [screen, setScreen] = useState<Screen>('loading');
  const [liveScan, setLiveScan] = useState<LiveScanState | null>(null);
  const [report, setReport] = useState<WrappedReport>(DEMO_REPORT);
  const [isDemo, setIsDemo] = useState(false);
  const [isLocalMode, setIsLocalMode] = useState(false);
  const [shareApiBase, setShareApiBase] = useState('');
  const [animatedAssetsBaseUrl, setAnimatedAssetsBaseUrl] = useState('');
  const [displayModel, setDisplayModel] = useState<MainModelFamily>(() =>
    getTopModel(DEMO_REPORT),
  );
  const [flipped, setFlipped] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [shareInitialTab, setShareInitialTab] = useState<ShareModalTab>('poster');
  const [rosterOpen, setRosterOpen] = useState(false);
  const [curtainSeq, setCurtainSeq] = useState(0);
  const cliCopy = useCopyFeedback();
  const [burstSignal, setBurstSignal] = useState(0);
  const [switchSignal, setSwitchSignal] = useState<CardSwitchSignal>({ seq: 0, dir: 'next' });
  const [pillRect, setPillRect] = useState<{
    left: number;
    width: number;
    locked: boolean;
    animated: boolean;
  } | null>(null);
  const modelBarRef = useRef<HTMLDivElement>(null);
  const modelTrackRef = useRef<HTMLDivElement>(null);
  const curtainTimerRef = useRef<number | null>(null);
  const burstTimerRef = useRef<number | null>(null);

  const t = COPY[lang];

  useEffect(() => {
    applyThemePreference(themePref);
  }, [themePref]);

  useEffect(() => {
    applyHtmlLang(lang);
  }, [lang]);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    setSystemDark(mq.matches);
    const onChange = (e: MediaQueryListEvent) => setSystemDark(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onStorage = (e: StorageEvent) => {
      if (e.key === THEME_STORAGE_KEY || e.key === null) {
        setThemePref(parseThemePreference(e.newValue));
      }
      if (e.key === LANG_STORAGE_KEY || e.key === null) {
        const parsed = parseStoredLang(e.newValue);
        setLang(parsed ?? readStoredLang());
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const handleLangChange = useCallback((next: Lang) => {
    setLang(next);
    persistLang(next);
    applyHtmlLang(next);
  }, []);

  const handleThemeChange = useCallback((next: ThemePreference) => {
    setThemePref(next);
    persistThemePreference(next);
    applyThemePreference(next);
  }, []);

  useEffect(() => {
    let alive = true;
    const pathMatch = window.location.pathname.match(/^\/s\/([a-zA-Z0-9_-]+)$/);
    const hashMatch = window.location.hash.match(/^#\/s\/([a-zA-Z0-9_-]+)$/);
    const shareId = pathMatch?.[1] ?? hashMatch?.[1];

    async function boot() {
      if (shareId) {
        const shared = await fetchSharedReport(shareId);
        if (!alive) return;
        const target = shared ?? DEMO_REPORT;
        setReport(target);
        setDisplayModel(getTopModel(target));
        setIsDemo(!shared);
        if (shared?.lang && !readExplicitStoredLang()) {
          setLang(shared.lang);
          applyHtmlLang(shared.lang);
        }
        setScreen('visitor');
        return;
      }

      const local = await fetchLocalReport();
      if (!alive) return;
      if (local) {
        setIsLocalMode(true);
        setShareApiBase(local.shareApiBase);
        setAnimatedAssetsBaseUrl(local.animatedAssetsBaseUrl ?? '');
        if (local.status === 'scanning' || !local.report) {
          setLiveScan({
            totalAgents: local.totalAgents ?? 10,
            initialCompleted: local.completedAgents ?? [],
          });
          setScreen('ripping');
        } else {
          const hasRealData = local.report.totalSessions > 0;
          const target = hasRealData ? local.report : DEMO_REPORT;
          setReport(target);
          setDisplayModel(getTopModel(target));
          setIsDemo(!hasRealData);
          setLiveScan(null);
          setScreen('ripping');
        }
      } else {
        setReport(DEMO_REPORT);
        setDisplayModel(getTopModel(DEMO_REPORT));
        setIsDemo(true);
        setLiveScan(null);
        setScreen('home');
      }
    }

    void boot();
    return () => {
      alive = false;
    };
  }, []);

  const copyCli = async () => {
    try {
      await navigator.clipboard?.writeText(t.cliCmd);
    } catch {
      // ignore clipboard errors in restricted contexts
    }
    cliCopy.triggerCopied();
  };

  const sortedViews = useMemo(() => resolveSortedCardViews(report), [report]);
  const orderedModels = useMemo(() => sortedViews.map((v) => v.model), [sortedViews]);
  const unlockedViews = useMemo(
    () => sortedViews.filter((v) => v.unlocked),
    [sortedViews],
  );
  const lockedViews = useMemo(
    () => sortedViews.filter((v) => !v.unlocked),
    [sortedViews],
  );

  const selectModel = useCallback(
    (nextModel: MainModelFamily, explicitDir?: SwipeDirection) => {
      if (nextModel === displayModel) return;
      let dir: SwipeDirection = explicitDir ?? 'next';
      if (!explicitDir) {
        const curIdx = orderedModels.indexOf(displayModel);
        const nextIdx = orderedModels.indexOf(nextModel);
        if (curIdx >= 0 && nextIdx >= 0) {
          dir = nextIdx > curIdx ? 'next' : 'prev';
        }
      }
      setDisplayModel(nextModel);
      setFlipped(false);
      setSwitchSignal((prev) => ({ seq: prev.seq + 1, dir }));
    },
    [displayModel, orderedModels],
  );

  const handleSwipeSwitch = useCallback(
    (dir: SwipeDirection) => {
      const nextModel = cycleOrderedItem(orderedModels, displayModel, dir);
      selectModel(nextModel, dir);
    },
    [orderedModels, displayModel, selectModel],
  );

  // Measure active model button inside .model-bar-track for universal smooth sliding pill (works on iOS Safari, Chrome & Firefox)
  useLayoutEffect(() => {
    if (screen !== 'result') {
      setPillRect(null);
      return;
    }
    const track = modelTrackRef.current;
    if (!track) return;

    const syncPill = (animate: boolean) => {
      const activeBtn = track.querySelector<HTMLButtonElement>(`button[data-model="${displayModel}"]`);
      if (!activeBtn) return;
      const trackRect = track.getBoundingClientRect();
      const btnRect = activeBtn.getBoundingClientRect();
      const left = btnRect.left - trackRect.left;
      const width = btnRect.width;
      const locked = activeBtn.classList.contains('model-btn--locked');
      setPillRect((prev) => ({
        left,
        width,
        locked,
        animated: animate && prev !== null,
      }));
    };

    syncPill(true);

    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => syncPill(false));
    ro.observe(track);
    return () => ro.disconnect();
  }, [displayModel, screen, lang, sortedViews]);

  // Scroll ONLY the .model-bar container horizontally to center the active pill (never scrolls the viewport!)
  useEffect(() => {
    if (screen !== 'result') return;
    const bar = modelBarRef.current;
    if (!bar) return;
    const activeBtn = bar.querySelector<HTMLButtonElement>(`button[data-model="${displayModel}"]`);
    if (!activeBtn) return;

    const barRect = bar.getBoundingClientRect();
    const btnRect = activeBtn.getBoundingClientRect();
    const rawTarget =
      bar.scrollLeft + (btnRect.left - barRect.left) - (bar.clientWidth - activeBtn.offsetWidth) / 2;
    const maxScroll = Math.max(0, bar.scrollWidth - bar.clientWidth);
    const targetLeft = Math.max(0, Math.min(maxScroll, rawTarget));

    const prefersReduced =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (typeof bar.scrollTo === 'function') {
      bar.scrollTo({
        left: targetLeft,
        behavior: prefersReduced ? 'auto' : 'smooth',
      });
    } else {
      bar.scrollLeft = targetLeft;
    }
  }, [displayModel, screen]);

  // Desktop ArrowLeft / ArrowRight quick character switch on result stage
  useEffect(() => {
    if (screen !== 'result' || shareOpen || rosterOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target instanceof Node ? e.target : null;
      const el = target instanceof HTMLElement ? target : null;
      if (
        el &&
        (el.tagName === 'INPUT' ||
          el.tagName === 'TEXTAREA' ||
          el.tagName === 'SELECT' ||
          el.isContentEditable)
      ) {
        return;
      }
      if (target && modelBarRef.current?.contains(target)) {
        return;
      }
      e.preventDefault();
      handleSwipeSwitch(e.key === 'ArrowRight' ? 'next' : 'prev');
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [screen, shareOpen, rosterOpen, handleSwipeSwitch]);

  useEffect(() => {
    return () => {
      if (curtainTimerRef.current !== null) window.clearTimeout(curtainTimerRef.current);
      if (burstTimerRef.current !== null) window.clearTimeout(burstTimerRef.current);
    };
  }, []);

  const triggerRevealCurtain = useCallback(() => {
    if (curtainTimerRef.current !== null) window.clearTimeout(curtainTimerRef.current);
    setCurtainSeq((n) => n + 1);
    curtainTimerRef.current = window.setTimeout(() => {
      setCurtainSeq(0);
      curtainTimerRef.current = null;
    }, 980);
  }, []);

  const handleLiveReportReady = useCallback((rawReport: WrappedReport) => {
    const hasRealData = rawReport.totalSessions > 0;
    const target = hasRealData ? rawReport : DEMO_REPORT;
    setReport(target);
    setDisplayModel(getTopModel(target));
    setIsDemo(!hasRealData);
  }, []);

  const finishUnpackToResult = useCallback(() => {
    setLiveScan(null);
    setScreen('result');
    if (burstTimerRef.current !== null) window.clearTimeout(burstTimerRef.current);
    burstTimerRef.current = window.setTimeout(() => {
      setBurstSignal((n) => n + 1);
      burstTimerRef.current = null;
    }, 120);
  }, []);

  const secondaryModels = useMemo(() => {
    return sortedViews
      .filter((v) => v.model !== displayModel && v.unlocked)
      .slice(0, 3);
  }, [sortedViews, displayModel]);

  const cardView = useMemo(
    () => sortedViews.find((v) => v.model === displayModel) ?? resolveCardView(report, displayModel),
    [sortedViews, report, displayModel],
  );

  // Roving tabindex & arrow-key fallback for the model toolbar only when native focusgroup is unsupported.
  useEffect(() => {
    if (screen !== 'result') return;
    if ('focusGroup' in HTMLElement.prototype) return;
    const bar = modelBarRef.current;
    if (!bar) return;

    const getItems = () =>
      Array.from(bar.querySelectorAll<HTMLButtonElement>('button.model-btn'));

    const items = getItems();
    const activeIdx = Math.max(
      0,
      items.findIndex((b) => b.getAttribute('aria-pressed') === 'true'),
    );
    items.forEach((b, i) => {
      b.tabIndex = i === activeIdx ? 0 : -1;
    });

    const onFocusIn = (e: FocusEvent) => {
      const current = getItems();
      const target = e.target as HTMLButtonElement | null;
      if (target && current.includes(target)) {
        current.forEach((b) => {
          b.tabIndex = b === target ? 0 : -1;
        });
      }
    };

    const onKeyDown = (e: KeyboardEvent) => {
      const current = getItems();
      if (current.length === 0) return;
      const idx = current.indexOf(document.activeElement as HTMLButtonElement);
      if (idx < 0) return;

      const rtl = getComputedStyle(bar).direction === 'rtl';
      let nextIdx: number | null = null;
      if (e.key === 'ArrowRight') nextIdx = (idx + (rtl ? -1 : 1) + current.length) % current.length;
      else if (e.key === 'ArrowLeft') nextIdx = (idx + (rtl ? 1 : -1) + current.length) % current.length;
      else if (e.key === 'Home') nextIdx = 0;
      else if (e.key === 'End') nextIdx = current.length - 1;

      if (nextIdx !== null) {
        e.preventDefault();
        current.forEach((b, i) => {
          b.tabIndex = i === nextIdx ? 0 : -1;
        });
        current[nextIdx]?.focus();
      }
    };

    bar.addEventListener('focusin', onFocusIn);
    bar.addEventListener('keydown', onKeyDown);
    return () => {
      bar.removeEventListener('focusin', onFocusIn);
      bar.removeEventListener('keydown', onKeyDown);
    };
  }, [screen, sortedViews]);

  const persona = PERSONAS[displayModel];
  const activeAccentModel: MainModelFamily =
    screen === 'home' || screen === 'loading' ? getTopModel(report) : displayModel;
  const shellThemeStyle = {
    '--active-main': `var(--${activeAccentModel}-main)`,
    '--active-soft': `var(--${activeAccentModel}-soft)`,
    '--active-deep': `var(--${activeAccentModel}-deep)`,
  } as CSSProperties;

  return (
    <div
      className={`app-shell ${screen === 'result' ? 'app-shell--has-dock' : ''}`}
      style={shellThemeStyle}
    >
      <AmbientMotionLayer curtainSeq={curtainSeq} />
      <header className="topbar">
        <button
          type="button"
          className="brand"
          onClick={() => {
            setFlipped(false);
            setLiveScan(null);
            setScreen('home');
          }}
        >
          <span className="brand-dot">✦</span>
          <span>
            AI DECK <span style={{ color: 'var(--active-main)' }}>{report.year}</span>
          </span>
        </button>

        <div className="topbar-right">
          {screen === 'home' && (
            <button
              type="button"
              className="cel-btn cel-btn--sm topbar-sample-btn"
              aria-label={t.sampleShareBtn}
              title={t.sampleShareBtn}
              onClick={() => {
                setFlipped(false);
                setLiveScan(null);
                setScreen('ripping');
              }}
            >
              <Sparkles size={13} aria-hidden="true" />
              <span className="topbar-sample-label">{t.sampleShareBtn}</span>
            </button>
          )}
          {(screen === 'result' || screen === 'visitor') && (
            <button
              type="button"
              className="cel-btn cel-btn--sm topbar-roster-btn"
              aria-label={t.rosterBtn}
              title={t.rosterBtn}
              onClick={() => setRosterOpen(true)}
            >
              <Layers size={13} aria-hidden="true" />
              <span className="topbar-roster-label">{t.rosterBtn}</span>
            </button>
          )}
          <a
            href={GITHUB_REPO_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="topbar-github-btn"
            aria-label={t.githubLabel}
            title={t.githubLabel}
          >
            <GitHubIcon size={15} />
          </a>
          <button
            type="button"
            className="theme-cycle-btn"
            aria-label={`${t.themeSwitchLabel}: ${themePref === 'auto' ? `${t.themeAuto} (${systemDark ? t.themeDark : t.themeLight})` : themePref === 'light' ? t.themeLight : t.themeDark}`}
            title={`${t.themeSwitchLabel}: ${themePref === 'auto' ? `${t.themeAuto} (${systemDark ? t.themeDark : t.themeLight})` : themePref === 'light' ? t.themeLight : t.themeDark}`}
            onClick={() => {
              const order: ThemePreference[] = ['auto', 'light', 'dark'];
              const next = order[(order.indexOf(themePref) + 1) % order.length]!;
              handleThemeChange(next);
            }}
          >
            {themePref === 'auto' ? (
              <Monitor size={14} aria-hidden="true" />
            ) : themePref === 'light' ? (
              <Sun size={14} aria-hidden="true" />
            ) : (
              <Moon size={14} aria-hidden="true" />
            )}
          </button>
          <LanguageMenu lang={lang} onChange={handleLangChange} />
        </div>
      </header>

      <main className="main-area">
        {screen === 'loading' && (
          <div className="op-loader" role="status" aria-live="polite">
            <div className="op-loader-row" aria-hidden="true">
              {MAIN_MODELS.map((m, idx) => (
                <div
                  key={m}
                  className="op-loader-unit"
                  style={
                    {
                      '--idx': String(idx),
                      '--c': `var(--${m}-main)`,
                    } as CSSProperties
                  }
                >
                  <div className="op-loader-star" />
                  <div className="op-loader-shadow" />
                </div>
              ))}
            </div>
            <div className="op-loader-label">✦ {t.loadingLabel}</div>
          </div>
        )}

        {screen === 'home' && (
          <section className="home-grid anim-pop">
            <div className="pack-stage">
              <div className="pack-glow" />
              <span
                className="pack-sparkle"
                aria-hidden="true"
                style={{ top: '12px', left: '16px', '--sz': '24px', '--col': 'var(--badge-gold-bg)', '--dur': '3.4s' } as CSSProperties}
              />
              <span
                className="pack-sparkle"
                aria-hidden="true"
                style={{ top: '46px', right: '14px', '--sz': '20px', '--col': 'var(--active-main)', '--dur': '4s', '--del': '-1.1s' } as CSSProperties}
              />
              <span
                className="pack-sparkle"
                aria-hidden="true"
                style={{ bottom: '42px', left: '8px', '--sz': '18px', '--col': 'var(--grok-main)', '--dur': '3.8s', '--del': '-2s' } as CSSProperties}
              />
              <span
                className="pack-sparkle"
                aria-hidden="true"
                style={{ bottom: '18px', right: '20px', '--sz': '22px', '--col': 'var(--badge-gold-bg)', '--dur': '4.3s', '--del': '-0.6s' } as CSSProperties}
              />
              <div
                className="booster-pack anim-float"
                role="button"
                tabIndex={0}
                onClick={() => {
                  setLiveScan(null);
                  setScreen('ripping');
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setLiveScan(null);
                    setScreen('ripping');
                  }
                }}
              >
                <div className="pack-crimp" />
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    fontFamily: 'var(--font-mono)',
                    fontSize: '10.5px',
                    fontWeight: 700,
                  }}
                >
                  <span>VOL.{report.year}</span>
                  <span>6 MODELS</span>
                </div>
                <div className="pack-emblem">
                  <span className="pack-emblem-badge">★ LIMITED SSR PACK</span>
                  <h2>
                    CODING AI
                    <br />
                    WRAPPED
                  </h2>
                  <p
                    style={{
                      margin: '8px 0 0',
                      fontSize: '12px',
                      color: 'var(--ink-muted)',
                      fontWeight: 700,
                      lineHeight: 1.45,
                    }}
                  >
                    Claude · Gemini · GPT
                    <br />
                    Grok · DeepSeek · Qwen
                  </p>
                </div>
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    fontFamily: 'var(--font-mono)',
                    fontSize: '10.5px',
                    fontWeight: 700,
                  }}
                >
                  <span>LOCAL READ-ONLY</span>
                  <span>ZERO UPLOAD</span>
                </div>
                <div className="pack-crimp" />
              </div>
            </div>

            <div className="home-copy">
              <span className="eyebrow">{t.eyebrow}</span>
              <h1>
                {t.heroTitleLead}
                <br />
                <span style={{ color: 'var(--gemini-main)' }}>{t.heroTitleAccent}</span>
              </h1>
              <p>{t.heroSub}</p>

              <div className="cli-strip">
                <code>
                  <span style={{ color: '#8ce99a', marginInlineEnd: '6px' }}>$</span>
                  {t.cliCmd}
                </code>
                <button
                  type="button"
                  className={`cel-btn cel-btn--sky cel-btn--sm ${cliCopy.copied ? 'is-copied' : ''}`}
                  onClick={copyCli}
                >
                  {cliCopy.copied ? (
                    <Check size={13} aria-hidden="true" />
                  ) : (
                    <Copy size={13} aria-hidden="true" />
                  )}
                  {t.copyCmd}
                </button>
              </div>

              <div className="mobile-tip">
                <strong style={{ color: 'var(--ink)', display: 'block', marginBlockEnd: '3px' }}>
                  {t.mobileDesktopTipTitle}
                </strong>
                {t.mobileDesktopTipBody}
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                <span style={{ fontSize: '11.5px', fontWeight: 800, color: 'var(--ink-soft)' }}>
                  {t.supportedLabel}
                </span>
                <div className="badge-row">
                  {SUPPORTED_AGENTS.map((name) => (
                    <span key={name} className="agent-badge">
                      ✦ {name}
                    </span>
                  ))}
                </div>
              </div>

              <div className="privacy-row">
                <span className="privacy-text">
                  <ShieldCheck size={15} aria-hidden="true" />
                  <span>{t.privacyNote}</span>
                </span>
                <a
                  href={GITHUB_REPO_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="privacy-github-link"
                >
                  <GitHubIcon size={13} />
                  <span>{t.githubOpenSourceLink}</span>
                  <ExternalLink size={11} aria-hidden="true" />
                </a>
              </div>
            </div>
          </section>
        )}

        {screen === 'ripping' && (
          <PackRipReveal
            report={report}
            lang={lang}
            liveScan={liveScan}
            onLiveReportReady={handleLiveReportReady}
            onRevealCurtain={triggerRevealCurtain}
            onFinish={finishUnpackToResult}
          />
        )}

        {screen === 'result' && (
          <section className="result-layout anim-pop">
            <div className="side-col">
              <div className="sticker-card">
                <h3>
                  <Flame size={14} />
                  {t.statDays}
                </h3>
                <div className="big">
                  {cardView.activeDays} {t.daysUnit}
                </div>
                <div className="sub">
                  {cardView.sessions} {t.statSessionsSuffix} · SYNC {cardView.shareLabel}
                </div>
              </div>

              <div className="sticker-card">
                <h3>
                  <Moon size={14} />
                  {t.statNight}
                </h3>
                <div className="big">{cardView.peakHourLabel}</div>
                <div className="sub">
                  {cardView.unlocked
                    ? `${t.statNightSub} ${cardView.lateNightPct}%`
                    : '—'}
                </div>
              </div>

              <div className="sticker-card">
                <h3>
                  <Sparkles size={14} />
                  {t.secondaryModels}
                </h3>
                <div className="badge-row" style={{ marginBlockStart: '6px' }}>
                  {secondaryModels.length > 0 ? (
                    secondaryModels.map((mv) => (
                      <button
                        key={mv.model}
                        type="button"
                        className="agent-badge"
                        style={{ cursor: 'pointer' }}
                        onClick={() => selectModel(mv.model)}
                      >
                        <span
                          className="model-dot"
                          style={{ background: MODEL_COLORS[mv.model] }}
                        />
                        {PERSONAS[mv.model].name} {mv.shareLabel}
                      </button>
                    ))
                  ) : (
                    <span className="agent-badge">100% {persona.name}</span>
                  )}
                </div>
              </div>
            </div>

            <SsrCard
              report={report}
              displayModel={displayModel}
              lang={lang}
              flipped={flipped}
              onToggleFlip={() => setFlipped((f) => !f)}
              animatedAssetsBaseUrl={animatedAssetsBaseUrl}
              switchSignal={switchSignal}
              burstSignal={burstSignal}
              onSwipeSwitch={handleSwipeSwitch}
            />

            <div className="side-col">
              <div className="sticker-card">
                <h3>
                  <Swords size={14} />
                  {t.statBattle}
                </h3>
                <div className="big">
                  {cardView.longestBattle
                    ? `${cardView.longestBattle.turns} ${t.turnsUnit}`
                    : '—'}
                </div>
                <div className="sub">
                  {cardView.longestBattle
                    ? `${cardView.longestBattle.date} · ${AGENT_LABELS[cardView.longestBattle.agent]}`
                    : '—'}
                </div>
              </div>

              <div className="sticker-card">
                <h3>
                  <Terminal size={14} />
                  {t.statTools}
                </h3>
                <div className="big">{cardView.toolCalls.toLocaleString()}</div>
                <div className="sub">{t.statToolsSub}</div>
              </div>

              <div className="sticker-card">
                <h3>✦ {t.agentsLabel}</h3>
                <div className="badge-row" style={{ marginBlockStart: '6px' }}>
                  {cardView.agents.length > 0 ? (
                    cardView.agents.map((ag) => (
                      <span key={ag.id} className="agent-badge">
                        ✦ {AGENT_LABELS[ag.id]} ({ag.sessions})
                      </span>
                    ))
                  ) : (
                    <span className="agent-badge" style={{ opacity: 0.6 }}>
                      {lang === 'zh' ? '暂无调用记录' : 'No local sessions'}
                    </span>
                  )}
                </div>
              </div>
            </div>
          </section>
        )}

        {screen === 'visitor' && (
          <section className="visitor-layout anim-pop">
            <SsrCard
              report={report}
              displayModel={displayModel}
              lang={lang}
              flipped={flipped}
              onToggleFlip={() => setFlipped((f) => !f)}
              animatedAssetsBaseUrl={animatedAssetsBaseUrl}
              switchSignal={switchSignal}
              burstSignal={burstSignal}
              onSwipeSwitch={handleSwipeSwitch}
            />

            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <span className="eyebrow">★ {t.visitorBanner}</span>
              <h1 style={{ margin: 0, fontFamily: 'var(--font-display)', fontSize: '34px', lineHeight: 1.12 }}>
                {report.handle ? `@${report.handle}` : 'Developer'}
                {t.visitorHeadlinePrefix}{' '}
                <span style={{ color: `var(--${displayModel}-main)` }}>{persona.name}</span>
              </h1>

              <div
                className="visitor-stats-grid"
                style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '10px' }}
              >
                <div className="sticker-card">
                  <h3><Flame size={14} />{t.statDays}</h3>
                  <div className="big">{report.activeDays} {t.daysUnit}</div>
                  <div className="sub">{report.totalSessions} {t.statSessionsSuffix}</div>
                </div>
                <div className="sticker-card">
                  <h3><Moon size={14} />{t.statNight}</h3>
                  <div className="big">{report.peakHourLabel}</div>
                  <div className="sub">{t.statNightSub} {report.lateNightPct}%</div>
                </div>
                <div className="sticker-card">
                  <h3><Swords size={14} />{t.statBattle}</h3>
                  <div className="big">{report.longestBattle.turns} {t.turnsUnit}</div>
                  <div className="sub">{report.longestBattle.date}</div>
                </div>
                <div className="sticker-card">
                  <h3><Terminal size={14} />{t.statTools}</h3>
                  <div className="big">{report.totalToolCalls.toLocaleString()}</div>
                  <div className="sub">{report.agents.length} Coding Agents</div>
                </div>
              </div>

              <div className="cta-pack-card">
                <div className="mini-pack anim-float">
                  <span>
                    ★ {report.year}
                    <br />
                    YOUR
                    <br />
                    PACK
                  </span>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', minInlineSize: 0 }}>
                  <div>
                    <strong style={{ fontSize: '17px', display: 'block' }}>{t.visitorCtaTitle}</strong>
                    <span style={{ fontSize: '12.5px', color: 'var(--ink-muted)', fontWeight: 700 }}>
                      {t.visitorCtaSub}
                    </span>
                  </div>
                  <div className="cli-strip">
                    <code>$ {t.cliCmd}</code>
                    <button
                      type="button"
                      className={`cel-btn cel-btn--warm cel-btn--sm ${cliCopy.copied ? 'is-copied' : ''}`}
                      onClick={copyCli}
                    >
                      {cliCopy.copied ? (
                        <Check size={13} aria-hidden="true" />
                      ) : (
                        <Copy size={13} aria-hidden="true" />
                      )}
                      {t.visitorCtaBtn}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </section>
        )}
      </main>

      {screen === 'result' && (
        <footer className="bottom-dock">
          <div
            ref={modelBarRef}
            className="model-bar"
            role="toolbar"
            aria-label="Model preview switcher"
            {...({ focusgroup: 'toolbar wrap' } as Record<string, string>)}
          >
            <div ref={modelTrackRef} className="model-bar-track">
              <span
                className={`model-bar-pill ${pillRect ? 'is-visible' : ''} ${pillRect?.animated ? 'is-animated' : ''} ${pillRect?.locked ? 'is-locked' : ''}`}
                style={
                  pillRect
                    ? {
                        width: `${pillRect.width}px`,
                        transform: `translate3d(${pillRect.left}px, 0, 0)`,
                      }
                    : undefined
                }
                aria-hidden="true"
              />
              {unlockedViews.length > 0 && (
                <div className="model-bar-group" role="group" aria-label="Unlocked models">
                  {unlockedViews.map((mv) => (
                    <button
                      key={mv.model}
                      type="button"
                      data-model={mv.model}
                      className="model-btn"
                      aria-pressed={displayModel === mv.model}
                      onClick={() => selectModel(mv.model)}
                    >
                      <span
                        className="model-dot"
                        style={{ background: MODEL_COLORS[mv.model] }}
                      />
                      {mv.isPrimary ? '★ ' : ''}
                      {PERSONAS[mv.model].name}
                      <span className="model-share">{mv.shareLabel}</span>
                    </button>
                  ))}
                </div>
              )}

              {unlockedViews.length > 0 && lockedViews.length > 0 && (
                <span
                  className="model-bar-divider"
                  role="separator"
                  aria-orientation="vertical"
                />
              )}

              {lockedViews.length > 0 && (
                <div className="model-bar-group" role="group" aria-label="Locked models">
                  {lockedViews.map((mv) => (
                    <button
                      key={mv.model}
                      type="button"
                      data-model={mv.model}
                      className="model-btn model-btn--locked"
                      aria-pressed={displayModel === mv.model}
                      onClick={() => selectModel(mv.model)}
                    >
                      <span
                        className="model-dot model-dot--locked"
                        style={{ background: MODEL_COLORS[mv.model] }}
                      />
                      {PERSONAS[mv.model].name}
                      <span className="model-share" aria-label="Locked">
                        🔒
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="dock-actions">
            {isDemo && <span className="agent-badge agent-badge--gold dock-demo-badge">{t.demoBadge}</span>}
            <button
              type="button"
              className="cel-btn cel-btn--sm dock-action-icon-btn"
              aria-label={t.flipBtn}
              title={t.flipBtn}
              onClick={() => {
                setFlipped((f) => !f);
                setBurstSignal((n) => n + 1);
              }}
            >
              <RefreshCw size={14} aria-hidden="true" />
              <span className="dock-action-icon-label">{t.flipBtn}</span>
            </button>
            <button
              type="button"
              className="cel-btn cel-btn--sm dock-action-icon-btn"
              aria-label={t.replayScan}
              title={t.replayScan}
              onClick={() => {
                setFlipped(false);
                setLiveScan(null);
                setScreen('ripping');
              }}
            >
              <RotateCcw size={14} aria-hidden="true" />
              <span className="dock-action-icon-label">{t.replayScan}</span>
            </button>
            <button
              type="button"
              className="cel-btn cel-btn--sky dock-primary-share-btn"
              onClick={() => {
                setShareInitialTab('poster');
                setShareOpen(true);
              }}
            >
              <Download size={15} aria-hidden="true" />
              <span className="dock-primary-label-desktop">{t.downloadPng}</span>
              <span className="dock-primary-label-mobile">{t.shareOrSaveMobile}</span>
            </button>
            <button
              type="button"
              className="cel-btn cel-btn--ink dock-btn-desktop-only"
              onClick={() => {
                setShareInitialTab('link');
                setShareOpen(true);
              }}
            >
              <Share2 size={15} aria-hidden="true" />
              {t.shareX}
            </button>
          </div>
        </footer>
      )}

      <ShareModal
        open={shareOpen}
        onClose={() => setShareOpen(false)}
        report={report}
        displayModel={displayModel}
        lang={lang}
        shareApiBase={shareApiBase}
        isLocalMode={isLocalMode}
        isDemo={isDemo}
        initialTab={shareInitialTab}
      />

      <RosterModal
        open={rosterOpen}
        onClose={() => setRosterOpen(false)}
        report={report}
        lang={lang}
        activeModel={displayModel}
        onSelectModel={(m) => selectModel(m)}
      />
    </div>
  );
}
