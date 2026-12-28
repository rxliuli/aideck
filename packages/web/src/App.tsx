import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AGENT_LABELS,
  COPY,
  detectBrowserLang,
  MODEL_COLORS,
  PERSONAS,
  type Lang,
  type MainModelFamily,
  type WrappedReport,
} from '@aideck/shared';
import {
  Copy,
  Download,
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
import { PackRipReveal } from './components/BoosterPack';
import { RosterModal } from './components/RosterModal';
import { ShareModal } from './components/ShareModal';
import { SsrCard } from './components/SsrCard';
import { DEMO_REPORT, fetchLocalReport, fetchSharedReport } from './lib/api';
import {
  THEME_STORAGE_KEY,
  applyThemePreference,
  parseThemePreference,
  persistThemePreference,
  readStoredThemePreference,
  type ThemePreference,
} from './lib/theme';
import { getTopModel, resolveCardView, resolveSortedCardViews } from './lib/view-model';

type Screen = 'loading' | 'home' | 'ripping' | 'result' | 'visitor';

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
  const [lang, setLang] = useState<Lang>(() => detectBrowserLang());
  const [themePref, setThemePref] = useState<ThemePreference>(() => readStoredThemePreference());
  const [systemDark, setSystemDark] = useState<boolean>(() =>
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(prefers-color-scheme: dark)').matches
      : false,
  );
  const [screen, setScreen] = useState<Screen>('loading');
  const [report, setReport] = useState<WrappedReport>(DEMO_REPORT);
  const [isDemo, setIsDemo] = useState(false);
  const [shareApiBase, setShareApiBase] = useState('');
  const [animatedAssetsBaseUrl, setAnimatedAssetsBaseUrl] = useState('');
  const [displayModel, setDisplayModel] = useState<MainModelFamily>(() =>
    getTopModel(DEMO_REPORT),
  );
  const [flipped, setFlipped] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [rosterOpen, setRosterOpen] = useState(false);
  const [toast, setToast] = useState('');
  const modelBarRef = useRef<HTMLDivElement>(null);

  const t = COPY[lang];

  const showToast = useCallback((msg: string) => {
    setToast(msg);
  }, []);

  useEffect(() => {
    applyThemePreference(themePref);
  }, [themePref]);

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
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const handleThemeChange = useCallback((next: ThemePreference) => {
    setThemePref(next);
    persistThemePreference(next);
    applyThemePreference(next);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(''), 2400);
    return () => window.clearTimeout(id);
  }, [toast]);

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
        setScreen('visitor');
        return;
      }

      const local = await fetchLocalReport();
      if (!alive) return;
      if (local) {
        const hasRealData = local.report.totalSessions > 0;
        const target = hasRealData ? local.report : DEMO_REPORT;
        setReport(target);
        setDisplayModel(getTopModel(target));
        setShareApiBase(local.shareApiBase);
        setAnimatedAssetsBaseUrl(local.animatedAssetsBaseUrl ?? '');
        setIsDemo(!hasRealData);
        setScreen('ripping');
      } else {
        setReport(DEMO_REPORT);
        setDisplayModel(getTopModel(DEMO_REPORT));
        setIsDemo(true);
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
    showToast(t.copiedCmd);
  };

  const sortedViews = useMemo(() => resolveSortedCardViews(report), [report]);
  const unlockedViews = useMemo(
    () => sortedViews.filter((v) => v.unlocked),
    [sortedViews],
  );
  const lockedViews = useMemo(
    () => sortedViews.filter((v) => !v.unlocked),
    [sortedViews],
  );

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

  return (
    <div className="app-shell">
      <header className="topbar">
        <button
          type="button"
          className="brand"
          onClick={() => {
            setFlipped(false);
            setScreen('home');
          }}
        >
          <span className="brand-dot">✦</span>
          <span>
            AI DECK <span style={{ color: 'var(--gemini-main)' }}>{report.year}</span>
          </span>
        </button>

        <div className="topbar-right">
          {screen === 'home' && (
            <button
              type="button"
              className="cel-btn cel-btn--sm"
              onClick={() => {
                setFlipped(false);
                setScreen('ripping');
              }}
            >
              <Sparkles size={13} />
              {t.sampleShareBtn}
            </button>
          )}
          {(screen === 'result' || screen === 'visitor') && (
            <button
              type="button"
              className="cel-btn cel-btn--sm"
              onClick={() => setRosterOpen(true)}
            >
              <Layers size={13} />
              {t.rosterBtn}
            </button>
          )}
          <div className="theme-switch" role="group" aria-label={t.themeSwitchLabel}>
            {(
              [
                {
                  id: 'auto' as const,
                  label: t.themeAuto,
                  title: `${t.themeAuto} (${systemDark ? t.themeDark : t.themeLight})`,
                  icon: <Monitor size={12} aria-hidden="true" />,
                },
                {
                  id: 'light' as const,
                  label: t.themeLight,
                  title: t.themeLight,
                  icon: <Sun size={12} aria-hidden="true" />,
                },
                {
                  id: 'dark' as const,
                  label: t.themeDark,
                  title: t.themeDark,
                  icon: <Moon size={12} aria-hidden="true" />,
                },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                aria-pressed={themePref === opt.id}
                aria-label={opt.title}
                title={opt.title}
                onClick={() => handleThemeChange(opt.id)}
              >
                {opt.icon}
                <span className="theme-switch-label">{opt.label}</span>
              </button>
            ))}
          </div>
          <div className="lang-switch" role="group" aria-label="Language">
            {(['zh', 'en', 'jp'] as Lang[]).map((code) => (
              <button
                key={code}
                type="button"
                aria-pressed={lang === code}
                onClick={() => setLang(code)}
              >
                {code === 'zh' ? '中' : code === 'en' ? 'EN' : '日'}
              </button>
            ))}
          </div>
        </div>
      </header>

      <main className="main-area">
        {screen === 'loading' && (
          <div style={{ fontWeight: 800, color: 'var(--ink-muted)' }}>✦ Loading AI DECK...</div>
        )}

        {screen === 'home' && (
          <section className="home-grid anim-pop">
            <div className="pack-stage">
              <div className="pack-glow" />
              <div
                className="booster-pack anim-float"
                role="button"
                tabIndex={0}
                onClick={() => setScreen('ripping')}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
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
                  className="cel-btn cel-btn--sky cel-btn--sm"
                  onClick={copyCli}
                >
                  <Copy size={13} />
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

              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                  fontSize: '12px',
                  fontWeight: 700,
                  color: 'var(--ink-soft)',
                }}
              >
                <ShieldCheck size={15} />
                <span>{t.privacyNote}</span>
              </div>
            </div>
          </section>
        )}

        {screen === 'ripping' && (
          <PackRipReveal
            report={report}
            lang={lang}
            onFinish={() => setScreen('result')}
          />
        )}

        {screen === 'result' && (
          <section className="result-layout anim-pop">
            <div className="side-col">
              <div className="sticker-card">
                <h3>
                  <Flame size={14} />
                  {t.statDays}（{persona.name}）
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
                        onClick={() => {
                          setDisplayModel(mv.model);
                          setFlipped(false);
                        }}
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
            />

            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <span className="eyebrow">★ {t.visitorBanner}</span>
              <h1 style={{ margin: 0, fontFamily: 'var(--font-display)', fontSize: '34px', lineHeight: 1.12 }}>
                {report.handle ? `@${report.handle}` : 'Developer'}
                {t.visitorHeadlinePrefix}{' '}
                <span style={{ color: `var(--${displayModel}-main)` }}>{persona.name}</span>
              </h1>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '10px' }}>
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
                      className="cel-btn cel-btn--warm cel-btn--sm"
                      onClick={copyCli}
                    >
                      <Copy size={13} />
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
            {unlockedViews.length > 0 && (
              <div className="model-bar-group" role="group" aria-label="Unlocked models">
                {unlockedViews.map((mv) => (
                  <button
                    key={mv.model}
                    type="button"
                    className="model-btn"
                    aria-pressed={displayModel === mv.model}
                    onClick={() => {
                      setDisplayModel(mv.model);
                      setFlipped(false);
                    }}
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
                    className="model-btn model-btn--locked"
                    aria-pressed={displayModel === mv.model}
                    onClick={() => {
                      setDisplayModel(mv.model);
                      setFlipped(false);
                    }}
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

          <div className="dock-actions">
            {isDemo && <span className="agent-badge agent-badge--gold">{t.demoBadge}</span>}
            <button
              type="button"
              className="cel-btn cel-btn--sm"
              onClick={() => setFlipped((f) => !f)}
            >
              <RefreshCw size={14} />
              {t.flipBtn}
            </button>
            <button
              type="button"
              className="cel-btn cel-btn--sm"
              onClick={() => {
                setFlipped(false);
                setScreen('ripping');
              }}
            >
              <RotateCcw size={14} />
              {t.replayScan}
            </button>
            <button
              type="button"
              className="cel-btn cel-btn--sky"
              onClick={() => setShareOpen(true)}
            >
              <Download size={15} />
              {t.downloadPng}
            </button>
            <button
              type="button"
              className="cel-btn cel-btn--ink"
              onClick={() => setShareOpen(true)}
            >
              <Share2 size={15} />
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
        onToast={showToast}
      />

      <RosterModal
        open={rosterOpen}
        onClose={() => setRosterOpen(false)}
        report={report}
        lang={lang}
        activeModel={displayModel}
        onSelectModel={(m) => {
          setDisplayModel(m);
          setFlipped(false);
        }}
      />

      {toast && (
        <div className="cel-toast" role="status" aria-live="polite">
          {toast}
        </div>
      )}
    </div>
  );
}
