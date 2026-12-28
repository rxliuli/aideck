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
  onFinish: () => void;
}

export function PackRipReveal({ report, lang, onFinish }: RipProps) {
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

  useEffect(() => {
    setHitCount(0);
    setClear(false);
    let idx = 0;
    const interval = window.setInterval(() => {
      idx += 1;
      setHitCount(idx);
      if (idx >= agents.length) {
        window.clearInterval(interval);
        window.setTimeout(() => setClear(true), 220);
        window.setTimeout(() => onFinish(), 820);
      }
    }, Math.max(180, Math.min(300, Math.floor(1100 / Math.max(1, agents.length)))));

    return () => window.clearInterval(interval);
  }, [agents.length, onFinish]);

  const pct = Math.min(100, Math.round((hitCount / Math.max(1, agents.length)) * 100));
  const isOpen = hitCount >= Math.max(1, Math.ceil(agents.length / 2));

  return (
    <section className="rip-panel anim-pop" aria-label={t.scanningTitle}>
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '12px' }}>
        <div className={`pack-tear-cap ${isOpen ? 'is-open' : ''}`}>✂ UNPACKING SSR...</div>
        <div className="pack-body-open">
          <div className={`peeking-card ${isOpen ? 'is-rising' : ''} ${clear ? 'is-clear' : ''}`}>
            <img src={persona.portraitPath} alt={persona.name} />
          </div>
          <div
            style={{
              position: 'relative',
              zIndex: 2,
              background: '#fffdf7',
              border: '2px solid var(--ink)',
              borderRadius: '12px',
              padding: '7px 10px',
              textAlign: 'center',
              fontSize: '11.5px',
              fontWeight: 900,
            }}
          >
            ★ {report.rarity} · {persona.name}
          </div>
        </div>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '14px', minInlineSize: 0 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px' }}>
          <h1 style={{ margin: 0, fontFamily: 'var(--font-display)', fontSize: '26px' }}>
            {t.scanningTitle}
          </h1>
          <span
            style={{
              background: '#ffe066',
              border: '2px solid var(--ink)',
              borderRadius: '999px',
              padding: '4px 13px',
              fontFamily: 'var(--font-mono)',
              fontSize: '13.5px',
              fontWeight: 800,
            }}
          >
            {pct}%
          </span>
        </div>

        <div className="bar-track">
          <div className="bar-fill" style={{ inlineSize: `${pct}%` }} />
        </div>

        <div className="scan-agent-grid">
          {agents.map((ag, idx) => (
            <div key={ag.id} className={`scan-agent-row ${idx < hitCount ? 'is-hit' : ''}`}>
              <strong style={{ fontSize: '13px' }}>✦ {AGENT_LABELS[ag.id]}</strong>
              <span
                style={{
                  fontFamily: 'var(--font-mono)',
                  fontSize: '11px',
                  fontWeight: 800,
                  background: '#e3ecff',
                  border: '1.5px solid var(--ink)',
                  borderRadius: '999px',
                  padding: '2px 8px',
                }}
              >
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
