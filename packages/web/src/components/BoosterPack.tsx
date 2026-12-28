import { useEffect, useState } from 'react';
import {
  AGENT_LABELS,
  COPY,
  PERSONAS,
  type Lang,
  type WrappedReport,
} from '@aideck/shared';

interface RipProps {
  report: WrappedReport;
  lang: Lang;
  onRevealCurtain?: () => void;
  onFinish: () => void;
}

export function PackRipReveal({ report, lang, onRevealCurtain, onFinish }: RipProps) {
  const t = COPY[lang];
  const persona = PERSONAS[report.primaryModel];
  const agents =
    report.agents.length > 0
      ? report.agents
      : [
          {
            id: 'antigravity' as const,
            name: 'Antigravity',
            sessions: 0,
            turns: 0,
            toolCalls: 0,
            topModel: report.primaryModel,
          },
        ];

  const [hitCount, setHitCount] = useState(0);
  const [clear, setClear] = useState(false);
  const [bursting, setBursting] = useState(false);

  useEffect(() => {
    setHitCount(0);
    setClear(false);
    setBursting(false);

    const timers: number[] = [];
    const prefersReduced =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const isNarrow =
      typeof window !== 'undefined' && window.innerWidth <= 980;

    let idx = 0;
    const interval = window.setInterval(() => {
      idx += 1;
      setHitCount(idx);
      if (idx >= agents.length) {
        window.clearInterval(interval);
        timers.push(window.setTimeout(() => setClear(true), 180));
        if (prefersReduced) {
          timers.push(window.setTimeout(() => onFinish(), 560));
        } else {
          timers.push(window.setTimeout(() => setBursting(true), 240));
          timers.push(window.setTimeout(() => onRevealCurtain?.(), 540));
          // Swap cleanly behind the peak-velocity main ribbon (~320ms mobile / ~380ms desktop)
          timers.push(
            window.setTimeout(() => onFinish(), 540 + (isNarrow ? 290 : 370)),
          );
        }
      }
    }, Math.max(170, Math.min(280, Math.floor(1020 / Math.max(1, agents.length)))));

    return () => {
      window.clearInterval(interval);
      timers.forEach((id) => window.clearTimeout(id));
    };
  }, [agents.length, onFinish, onRevealCurtain]);

  const pct = Math.min(100, Math.round((hitCount / Math.max(1, agents.length)) * 100));
  const isOpen = hitCount >= Math.max(1, Math.ceil(agents.length / 2));

  return (
    <section className="rip-panel anim-pop" aria-label={t.scanningTitle}>
      <div
        className={`rip-pack-col ${!isOpen ? 'is-wiggling' : 'is-open'} ${bursting ? 'is-bursting' : ''}`}
      >
        <div className="rip-rays" aria-hidden="true" />
        <div className="rip-pack-stack">
          <div className={`pack-tear-cap ${isOpen ? 'is-open' : ''}`}>✂ UNPACKING SSR...</div>
          <div className="pack-body-open">
            <div className={`peeking-card ${isOpen ? 'is-rising' : ''} ${clear ? 'is-clear' : ''}`}>
              <img src={persona.portraitPath} alt={persona.name} />
            </div>
            <div className="pack-rarity-tag">
              ★ {report.rarity} · {persona.name}
            </div>
          </div>
        </div>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '14px', minInlineSize: 0 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px' }}>
          <h1 style={{ margin: 0, fontFamily: 'var(--font-display)', fontSize: '26px' }}>
            {t.scanningTitle}
          </h1>
          <span className="rip-pct-badge">{pct}%</span>
        </div>

        <div className="bar-track">
          <div className="bar-fill" style={{ inlineSize: `${pct}%` }} />
        </div>

        <div className="scan-agent-grid">
          {agents.map((ag, idx) => (
            <div key={ag.id} className={`scan-agent-row ${idx < hitCount ? 'is-hit' : ''}`}>
              <strong style={{ fontSize: '13px' }}>✦ {AGENT_LABELS[ag.id]}</strong>
              <span className="scan-agent-pill">
                {ag.sessions} {t.sessionsUnit}
              </span>
            </div>
          ))}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px', flexWrap: 'wrap' }}>
          <span style={{ fontSize: '12px', fontWeight: 700, color: 'var(--ink-soft)' }}>
            {t.scanningSub}
          </span>
          <button className="cel-btn cel-btn--sky cel-btn--sm" type="button" onClick={onFinish}>
            Skip →
          </button>
        </div>
      </div>
    </section>
  );
}
