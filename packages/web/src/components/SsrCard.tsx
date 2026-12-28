import { useCallback, useEffect, useRef, type CSSProperties, type PointerEvent } from 'react';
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
import { computeCardTilt, NEUTRAL_TILT, type CardTiltMetrics } from '../lib/tilt';
import { resolveCardView } from '../lib/view-model';

interface Props {
  report: WrappedReport;
  displayModel?: MainModelFamily;
  lang: Lang;
  flipped: boolean;
  onToggleFlip: () => void;
}

function writeTiltVars(el: HTMLElement | null, m: CardTiltMetrics) {
  if (!el) return;
  el.style.setProperty('--tilt-x', `${m.rotateX}deg`);
  el.style.setProperty('--tilt-y', `${m.rotateY}deg`);
  el.style.setProperty('--holo-x', `${m.glareX}%`);
  el.style.setProperty('--holo-y', `${m.glareY}%`);
  el.style.setProperty('--holo-angle', `${m.holoAngle}deg`);
  el.style.setProperty('--holo-opacity', String(m.intensity));
}

export function SsrCard({ report, displayModel, lang, flipped, onToggleFlip }: Props) {
  const modelId = displayModel ?? report.primaryModel;
  const p = PERSONAS[modelId];
  const t = COPY[lang];
  const view = resolveCardView(report, modelId);
  const arch = ARCHETYPES[report.archetypeId][lang];

  const sceneRef = useRef<HTMLDivElement>(null);
  const tiltRef = useRef<HTMLDivElement>(null);
  const rafRef = useRef<number | null>(null);
  const pendingRef = useRef<{ x: number; y: number } | null>(null);
  const reducedMotionRef = useRef<boolean>(false);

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

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    reducedMotionRef.current = mq.matches;
    if (mq.matches) resetTilt();
    const onChange = (e: MediaQueryListEvent) => {
      reducedMotionRef.current = e.matches;
      if (e.matches) resetTilt();
    };
    mq.addEventListener('change', onChange);
    return () => {
      mq.removeEventListener('change', onChange);
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
      }
    };
  }, [resetTilt]);

  const flushTilt = useCallback(() => {
    rafRef.current = null;
    if (reducedMotionRef.current) return;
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
  }, []);

  const handlePointerMove = useCallback(
    (e: PointerEvent<HTMLDivElement>) => {
      // Skip touch gestures so mobile scrolling and tap-to-flip stay completely native
      if (e.pointerType === 'touch' || reducedMotionRef.current) return;
      pendingRef.current = { x: e.clientX, y: e.clientY };
      if (rafRef.current === null) {
        rafRef.current = window.requestAnimationFrame(flushTilt);
      }
    },
    [flushTilt],
  );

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

  return (
    <div className="ssr-wrap">
      <div
        ref={sceneRef}
        className={`ssr-scene ${flipped ? 'is-flipped' : ''} ${view.unlocked ? '' : 'is-locked'}`}
        style={cardThemeStyle}
        role="button"
        tabIndex={0}
        aria-pressed={flipped}
        aria-label={t.tapToFlip}
        onPointerEnter={handlePointerMove}
        onPointerMove={handlePointerMove}
        onPointerLeave={resetTilt}
        onPointerCancel={resetTilt}
        onClick={onToggleFlip}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onToggleFlip();
          }
        }}
      >
        <div ref={tiltRef} className="ssr-tilt">
          <div className="ssr-inner">
            {/* Front Face */}
            <div className="ssr-face ssr-front">
              <div className="ssr-art">
                <img
                  src={p.portraitPath}
                  alt={`${p.name} — ${p.role[lang]}`}
                  style={
                    view.unlocked
                      ? undefined
                      : { filter: 'grayscale(0.85) opacity(0.62)' }
                  }
                />
                <div className="ssr-holo-foil" aria-hidden="true" />
                <div className="ssr-holo-glare" aria-hidden="true" />
                <div className="ssr-holo-sparkles" aria-hidden="true" />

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
      <span style={{ fontSize: '12px', fontWeight: 800, color: 'var(--ink-muted)' }}>
        {t.tapToFlip}
      </span>
    </div>
  );
}
