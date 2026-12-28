import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent,
  type TouchEvent,
} from 'react';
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
import { Pause, Play } from 'lucide-react';
import { resolveAnimatedPortraitUrls } from '../lib/media';
import {
  isNearViewportEdge,
  resolveHorizontalSwipe,
  type SwipeDirection,
} from '../lib/swipe';
import { computeCardTilt, NEUTRAL_TILT, type CardTiltMetrics } from '../lib/tilt';
import { getTopModel, resolveCardView } from '../lib/view-model';

export interface CardSwitchSignal {
  seq: number;
  dir: SwipeDirection;
}

interface Props {
  report: WrappedReport;
  displayModel?: MainModelFamily;
  lang: Lang;
  flipped: boolean;
  onToggleFlip: () => void;
  animatedAssetsBaseUrl?: string;
  switchSignal?: CardSwitchSignal;
  burstSignal?: number;
  onSwipeSwitch?: (direction: SwipeDirection) => void;
}

type MotionOverride = 'auto' | 'live' | 'static';
type SparkStyle = CSSProperties & Record<`--${string}`, string>;

const BURST_SPARKS: SparkStyle[] = [
  { '--tx': '-185px', '--ty': '-170px', '--bsz': '24px', '--bcol': 'var(--badge-gold-bg)', '--bdel': '0s' },
  { '--tx': '185px', '--ty': '-165px', '--bsz': '22px', '--bcol': 'var(--active-main)', '--bdel': '0.03s' },
  { '--tx': '-205px', '--ty': '-6px', '--bsz': '17px', '--bcol': 'var(--grok-main)', '--bdel': '0.06s' },
  { '--tx': '205px', '--ty': '10px', '--bsz': '19px', '--bcol': 'var(--badge-gold-bg)', '--bdel': '0.04s' },
  { '--tx': '-175px', '--ty': '175px', '--bsz': '21px', '--bcol': 'var(--active-main)', '--bdel': '0.05s' },
  { '--tx': '180px', '--ty': '170px', '--bsz': '24px', '--bcol': 'var(--badge-gold-bg)', '--bdel': '0.02s' },
  { '--tx': '0px', '--ty': '-230px', '--bsz': '20px', '--bcol': 'var(--gpt-main)', '--bdel': '0.05s' },
  { '--tx': '0px', '--ty': '225px', '--bsz': '18px', '--bcol': 'var(--qwen-main)', '--bdel': '0.07s' },
];

function writeTiltVars(el: HTMLElement | null, m: CardTiltMetrics) {
  if (!el) return;
  el.style.setProperty('--tilt-x', `${m.rotateX}deg`);
  el.style.setProperty('--tilt-y', `${m.rotateY}deg`);
  el.style.setProperty('--holo-x', `${m.glareX}%`);
  el.style.setProperty('--holo-y', `${m.glareY}%`);
  el.style.setProperty('--holo-angle', `${m.holoAngle}deg`);
  el.style.setProperty('--holo-opacity', String(m.intensity));
}

function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState<boolean>(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = (event: MediaQueryListEvent) => setReduced(event.matches);
    setReduced(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  return reduced;
}

export function SsrCard({
  report,
  displayModel,
  lang,
  flipped,
  onToggleFlip,
  animatedAssetsBaseUrl,
  switchSignal,
  burstSignal = 0,
  onSwipeSwitch,
}: Props) {
  const modelId = displayModel ?? getTopModel(report);
  const p = PERSONAS[modelId];
  const t = COPY[lang];
  const view = resolveCardView(report, modelId);
  const arch = ARCHETYPES[report.archetypeId][lang];

  const sceneRef = useRef<HTMLDivElement>(null);
  const tiltRef = useRef<HTMLDivElement>(null);
  const rafRef = useRef<number | null>(null);
  const pendingRef = useRef<{ x: number; y: number } | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);
  const suppressClickUntilRef = useRef<number>(0);

  const prefersReducedMotion = usePrefersReducedMotion();
  const [motionOverride, setMotionOverride] = useState<MotionOverride>('auto');
  const [readyKey, setReadyKey] = useState<string | null>(null);
  const [erroredKeys, setErroredKeys] = useState<Record<string, true>>({});
  const [erroredPosters, setErroredPosters] = useState<Record<string, true>>({});
  const [localBurstSeq, setLocalBurstSeq] = useState(0);
  const [activeSwitchDir, setActiveSwitchDir] = useState<SwipeDirection | null>(null);

  const animatedSources = useMemo(
    () => resolveAnimatedPortraitUrls(p, animatedAssetsBaseUrl),
    [p, animatedAssetsBaseUrl],
  );
  const videoKey = animatedSources ? `${modelId}|${animatedSources.mp4}` : null;
  const videoErrored = videoKey ? Boolean(erroredKeys[videoKey]) : false;
  const hasLiveCandidate = Boolean(animatedSources && view.unlocked && !videoErrored);

  // Trigger directional wipe + hop animation on model switch
  useEffect(() => {
    if (!switchSignal || switchSignal.seq <= 0 || prefersReducedMotion) return;
    setActiveSwitchDir(null);
    const rafId = window.requestAnimationFrame(() => {
      setActiveSwitchDir(switchSignal.dir);
    });
    const clearId = window.setTimeout(() => setActiveSwitchDir(null), 480);
    return () => {
      window.cancelAnimationFrame(rafId);
      window.clearTimeout(clearId);
    };
  }, [switchSignal?.seq, switchSignal?.dir, prefersReducedMotion]);

  const resetTilt = useCallback(() => {
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    pendingRef.current = null;
    const tiltEl = tiltRef.current;
    if (tiltEl) {
      tiltEl.classList.remove('is-tilting');
      writeTiltVars(tiltEl, NEUTRAL_TILT);
    }
  }, []);

  // Immediately honor runtime switches to prefers-reduced-motion: reduce
  useEffect(() => {
    if (prefersReducedMotion) {
      resetTilt();
      setMotionOverride('auto');
      setActiveSwitchDir(null);
    }
  }, [prefersReducedMotion, resetTilt]);

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
      }
    };
  }, []);

  const isLiveActive =
    hasLiveCandidate &&
    (motionOverride === 'live' || (motionOverride === 'auto' && !prefersReducedMotion));

  const isVideoReady = Boolean(videoKey && readyKey === videoKey);

  // Pause hidden video when card is flipped to backside to save GPU/battery
  useEffect(() => {
    const video = videoRef.current;
    if (!video || !isLiveActive) return;
    if (flipped) {
      video.pause();
    } else {
      const playPromise = video.play();
      if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch(() => {
          // Autoplay blocked by browser policy; keep static JPG visible cleanly
        });
      }
    }
  }, [flipped, isLiveActive, videoKey]);

  const flushTilt = useCallback(() => {
    rafRef.current = null;
    if (prefersReducedMotion) return;
    const coords = pendingRef.current;
    const sceneEl = sceneRef.current;
    const tiltEl = tiltRef.current;
    if (!coords || !sceneEl || !tiltEl) return;

    const metrics = computeCardTilt({
      clientX: coords.x,
      clientY: coords.y,
      rect: sceneEl.getBoundingClientRect(),
    });
    tiltEl.classList.add('is-tilting');
    writeTiltVars(tiltEl, metrics);
  }, [prefersReducedMotion]);

  const handlePointerMove = useCallback(
    (e: PointerEvent<HTMLDivElement>) => {
      // Skip touch gestures so mobile scrolling and tap-to-flip stay completely native
      if (e.pointerType === 'touch' || prefersReducedMotion) return;
      pendingRef.current = { x: e.clientX, y: e.clientY };
      if (rafRef.current === null) {
        rafRef.current = window.requestAnimationFrame(flushTilt);
      }
    },
    [flushTilt, prefersReducedMotion],
  );

  const handleTouchStart = useCallback(
    (e: TouchEvent<HTMLDivElement>) => {
      if (!onSwipeSwitch || e.touches.length !== 1) return;
      const touch = e.touches[0];
      if (!touch) return;
      if (isNearViewportEdge(touch.clientX, window.innerWidth)) {
        touchStartRef.current = null;
        return;
      }
      touchStartRef.current = { x: touch.clientX, y: touch.clientY };
    },
    [onSwipeSwitch],
  );

  const handleTouchEnd = useCallback(
    (e: TouchEvent<HTMLDivElement>) => {
      const start = touchStartRef.current;
      touchStartRef.current = null;
      if (!start || !onSwipeSwitch) return;
      const touch = e.changedTouches[0];
      if (!touch) return;
      const dx = touch.clientX - start.x;
      const dy = touch.clientY - start.y;
      const dir = resolveHorizontalSwipe(dx, dy);
      if (dir) {
        suppressClickUntilRef.current = Date.now() + 420;
        onSwipeSwitch(dir);
      }
    },
    [onSwipeSwitch],
  );

  const handleTouchCancel = useCallback(() => {
    touchStartRef.current = null;
  }, []);

  const triggerFlipWithBurst = useCallback(() => {
    if (Date.now() < suppressClickUntilRef.current) return;
    if (!prefersReducedMotion) {
      setLocalBurstSeq((n) => n + 1);
    }
    onToggleFlip();
  }, [onToggleFlip, prefersReducedMotion]);

  const markVideoError = () => {
    if (!videoKey) return;
    setErroredKeys((prev) => (prev[videoKey] ? prev : { ...prev, [videoKey]: true }));
  };

  const livePosterUrl =
    isLiveActive && animatedSources && !erroredPosters[animatedSources.poster]
      ? animatedSources.poster
      : p.portraitPath;

  const showLiveToggle = hasLiveCandidate;
  const totalBurstSeq = burstSignal + localBurstSeq;

  const unlockedLabel =
    lang === 'zh'
      ? `${report.year} 年尚未与 ${p.name} 缔结契约`
      : lang === 'jp'
        ? `${report.year}年はまだ ${p.name} との記録がありません`
        : `No ${report.year} local sessions with ${p.name} yet`;

  const cardThemeStyle = {
    '--card-soft': `var(--${modelId}-soft)`,
    '--card-deep': `var(--${modelId}-deep)`,
  } as CSSProperties;

  const switchClass =
    activeSwitchDir === 'next'
      ? 'is-switching-next'
      : activeSwitchDir === 'prev'
        ? 'is-switching-prev'
        : '';

  return (
    <div className="ssr-wrap">
      <div className="ssr-stage-anchor">
        {totalBurstSeq > 0 && !prefersReducedMotion && (
          <div key={totalBurstSeq} className="op-star-burst is-bursting" aria-hidden="true">
            {BURST_SPARKS.map((sparkStyle, idx) => (
              <span key={idx} className="op-burst-spark" style={sparkStyle} />
            ))}
          </div>
        )}

        <div
          ref={sceneRef}
          className={`ssr-scene ${flipped ? 'is-flipped' : ''} ${view.unlocked ? '' : 'is-locked'} ${view.isPrimary ? 'is-primary' : ''} ${onSwipeSwitch ? 'is-swipeable' : ''} ${switchClass}`}
          style={cardThemeStyle}
          role="button"
          tabIndex={0}
          aria-pressed={flipped}
          aria-label={onSwipeSwitch ? t.tapOrSwipeToFlip : t.tapToFlip}
          onPointerEnter={handlePointerMove}
          onPointerMove={handlePointerMove}
          onPointerLeave={resetTilt}
          onPointerCancel={resetTilt}
          onTouchStart={handleTouchStart}
          onTouchEnd={handleTouchEnd}
          onTouchCancel={handleTouchCancel}
          onClick={triggerFlipWithBurst}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              triggerFlipWithBurst();
            }
          }}
        >
          <div ref={tiltRef} className="ssr-tilt">
            <div className="ssr-inner">
              {/* Front Face */}
              <div className="ssr-face ssr-front">
                <div className="ssr-art">
                  <img
                    src={livePosterUrl}
                    alt={`${p.name} — ${p.role[lang]}`}
                    onError={() => {
                      if (animatedSources && livePosterUrl === animatedSources.poster) {
                        setErroredPosters((prev) => ({ ...prev, [animatedSources.poster]: true }));
                      }
                    }}
                    style={
                      view.unlocked
                        ? undefined
                        : { filter: 'grayscale(0.85) opacity(0.62)' }
                    }
                  />
                  {isLiveActive && animatedSources && videoKey && (
                    <video
                      key={videoKey}
                      ref={videoRef}
                      className={`ssr-video ${isVideoReady ? 'is-ready' : ''}`}
                      autoPlay
                      loop
                      muted
                      playsInline
                      preload="auto"
                      poster={livePosterUrl}
                      width={540}
                      height={810}
                      aria-hidden="true"
                      tabIndex={-1}
                      disablePictureInPicture
                      onLoadedData={() => setReadyKey(videoKey)}
                      onCanPlay={() => setReadyKey(videoKey)}
                      onError={markVideoError}
                    >
                      {animatedSources.webm && (
                        <source src={animatedSources.webm} type="video/webm" />
                      )}
                      <source
                        src={animatedSources.mp4}
                        type="video/mp4"
                        onError={markVideoError}
                      />
                    </video>
                  )}
                  <div className="ssr-holo-foil" aria-hidden="true" />
                  <div className="ssr-holo-glare" aria-hidden="true" />
                  <div className="ssr-holo-sparkles" aria-hidden="true" />
                  <div className="ssr-sheen-sweep" aria-hidden="true" />
                  <div className="ssr-switch-wipe" aria-hidden="true" />

                  <div className="ssr-top-pills">
                    <span className={`pill-ssr ${view.unlocked ? '' : 'is-locked'}`}>
                      {view.unlocked
                        ? `${view.isPrimary ? '★ ' : '✦ '}${view.rarity} · ${view.isPrimary ? '#1' : `#${view.rank}`}`
                        : '🔒 LOCKED'}
                    </span>
                    <span className="pill-sync">SYNC {view.shareLabel}</span>
                  </div>

                  <div className="ssr-plate">
                    <div className="ssr-plate-head">
                      <strong>{p.name}</strong>
                      <span style={{ color: 'var(--card-deep)' }}>{p.role[lang]}</span>
                    </div>
                    <div className="ssr-plate-sub">
                      {view.unlocked
                        ? view.isPrimary
                          ? arch
                          : `${view.activeDays} ${t.daysUnit} · ${view.sessions} ${t.sessionsUnit}`
                        : unlockedLabel}
                    </div>
                    <div className="ssr-ribbon" aria-label={t.monthRibbonLabel}>
                      {report.monthlyDominant.map((m, idx) => {
                        const active = m === modelId;
                        return (
                          <i
                            key={idx}
                            style={{
                              background: m ? MODEL_COLORS[m] : 'var(--ribbon-empty)',
                              opacity: view.unlocked && m && !active && !view.isPrimary ? 0.35 : 1,
                            }}
                            title={`${idx + 1}M: ${m ?? '—'}`}
                          />
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>

              {/* Back Face */}
              <div className="ssr-face ssr-back">
                <div className="ssr-back-glare" aria-hidden="true" />
                <div>
                  <div
                    style={{
                      fontFamily: 'var(--font-mono)',
                      fontSize: '11px',
                      fontWeight: 700,
                      color: 'var(--ink-soft)',
                    }}
                  >
                    {p.subModel} · SYNC {view.shareLabel}
                  </div>
                  <h2 style={{ margin: '5px 0 0', fontFamily: 'var(--font-display)', fontSize: '25px' }}>
                    {p.name} · {t.backTitleSuffix}
                  </h2>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '9px' }}>
                  <div className="back-row">
                    <span>{t.backQuote}</span>
                    <span style={{ fontSize: '11px', textAlign: 'right', maxInlineSize: '210px' }}>
                      {p.quote[lang]}
                    </span>
                  </div>
                  <div className="back-row">
                    <span>{t.backDays}</span>
                    <span>
                      {view.activeDays} {t.daysUnit} · {view.sessions} {t.sessionsUnit}
                    </span>
                  </div>
                  <div className="back-row">
                    <span>{t.backBattle}</span>
                    <span>
                      {view.longestBattle
                        ? `${view.longestBattle.turns} ${t.turnsUnit} (${view.longestBattle.date})`
                        : '—'}
                    </span>
                  </div>
                  <div className="back-row">
                    <span>{t.backTools}</span>
                    <span>{view.toolCalls.toLocaleString()}</span>
                  </div>
                  <div className="back-row">
                    <span>{t.backAgents}</span>
                    <span style={{ fontSize: '11px' }}>
                      {view.agents
                        .slice(0, 3)
                        .map((a) => AGENT_LABELS[a.id])
                        .join(' / ') || '—'}
                    </span>
                  </div>
                </div>

                <div
                  style={{
                    fontFamily: 'var(--font-mono)',
                    fontSize: '11px',
                    color: 'var(--ink-soft)',
                    textAlign: 'center',
                  }}
                >
                  {t.backFoot}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="ssr-footer-row">
        <span style={{ fontSize: '12px', fontWeight: 800, color: 'var(--ink-muted)' }}>
          {onSwipeSwitch ? (
            <>
              <span className="tap-hint-desktop">{t.tapToFlip}</span>
              <span className="tap-hint-mobile">{t.tapOrSwipeToFlip}</span>
            </>
          ) : (
            t.tapToFlip
          )}
        </span>
        {showLiveToggle && (
          <button
            type="button"
            className={`live-toggle-btn ${isLiveActive ? 'is-live' : ''}`}
            aria-label={isLiveActive ? t.portraitToggleToStatic : t.portraitToggleToLive}
            onClick={() => setMotionOverride(isLiveActive ? 'static' : 'live')}
          >
            {isLiveActive ? (
              <Pause size={11} aria-hidden="true" />
            ) : (
              <Play size={11} aria-hidden="true" />
            )}
            <span>{isLiveActive ? t.portraitLiveBadge : t.portraitStaticBadge}</span>
          </button>
        )}
      </div>
    </div>
  );
}
