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
import { resolveCardView } from '../lib/view-model';

interface Props {
  report: WrappedReport;
  displayModel?: MainModelFamily;
  lang: Lang;
  flipped: boolean;
  onToggleFlip: () => void;
}

export function SsrCard({ report, displayModel, lang, flipped, onToggleFlip }: Props) {
  const modelId = displayModel ?? report.primaryModel;
  const p = PERSONAS[modelId];
  const t = COPY[lang];
  const view = resolveCardView(report, modelId);
  const arch = ARCHETYPES[report.archetypeId][lang];

  const unlockedLabel =
    lang === 'zh'
      ? `${report.year} 年尚未与 ${p.name} 缔结契约`
      : lang === 'jp'
        ? `${report.year}年はまだ ${p.name} との記録がありません`
        : `No ${report.year} local sessions with ${p.name} yet`;

  return (
    <div className="ssr-wrap">
      <div
        className={`ssr-scene ${flipped ? 'is-flipped' : ''}`}
        role="button"
        tabIndex={0}
        aria-label={t.tapToFlip}
        onClick={onToggleFlip}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onToggleFlip();
          }
        }}
      >
        <div className="ssr-inner">
          {/* Front Face */}
          <div
            className="ssr-face ssr-front"
            style={{
              background: view.unlocked
                ? `linear-gradient(135deg, #fffdf7 0%, ${p.accentSoft} 50%, #ffebd6 100%)`
                : 'linear-gradient(135deg, #f1f5f9 0%, #e2e8f0 100%)',
            }}
          >
            <div className="ssr-art" style={{ background: p.accentSoft }}>
              <img
                src={p.portraitPath}
                alt={`${p.name} — ${p.role[lang]}`}
                style={
                  view.unlocked
                    ? undefined
                    : { filter: 'grayscale(0.85) opacity(0.62)' }
                }
              />
              <div className="ssr-top-pills">
                <span
                  className="pill-ssr"
                  style={
                    view.unlocked
                      ? undefined
                      : { background: '#e2e8f0', color: '#475569' }
                  }
                >
                  {view.unlocked
                    ? `${view.isPrimary ? '★ ' : '✦ '}${view.rarity} · ${view.isPrimary ? `#1` : `#${view.rank}`}`
                    : '🔒 LOCKED'}
                </span>
                <span className="pill-sync">SYNC {view.shareLabel}</span>
              </div>

              <div className="ssr-plate">
                <div className="ssr-plate-head">
                  <strong>{p.name}</strong>
                  <span style={{ color: p.accentDeep }}>{p.role[lang]}</span>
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
                          background: m ? MODEL_COLORS[m] : '#e2e8f0',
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
      <span style={{ fontSize: '12px', fontWeight: 800, color: 'var(--ink-muted)' }}>
        {t.tapToFlip}
      </span>
    </div>
  );
}
