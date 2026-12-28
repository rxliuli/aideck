import { useMemo, useRef } from 'react';
import {
  COPY,
  PERSONAS,
  type Lang,
  type MainModelFamily,
  type WrappedReport,
} from '@aideck/shared';
import { X } from 'lucide-react';
import { useBottomSheet } from '../lib/useBottomSheet';
import { resolveSortedCardViews } from '../lib/view-model';

interface Props {
  open: boolean;
  onClose: () => void;
  report: WrappedReport;
  lang: Lang;
  activeModel: MainModelFamily;
  onSelectModel: (m: MainModelFamily) => void;
}

export function RosterModal({
  open,
  onClose,
  report,
  lang,
  activeModel,
  onSelectModel,
}: Props) {
  const dlgRef = useRef<HTMLDialogElement>(null);
  const headRef = useRef<HTMLDivElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const t = COPY[lang];

  const sortedViews = useMemo(() => resolveSortedCardViews(report), [report]);
  const { requestClose } = useBottomSheet({
    open,
    onClose,
    dialogRef: dlgRef,
    headerRef: headRef,
    bodyRef,
  });

  return (
    <dialog
      ref={dlgRef}
      className="cel-dialog cel-dialog--wide"
      aria-labelledby="roster-dialog-title"
      {...({ closedby: 'any' } as Record<string, string>)}
    >
      <div ref={headRef} className="dlg-head">
        <div className="sheet-grab-bar" aria-hidden="true">
          <span className="sheet-grab-pill" />
        </div>
        <div className="dlg-head-row">
          <h2 id="roster-dialog-title" className="dlg-title" tabIndex={-1} autoFocus>
            ★ {report.year} {t.rosterDialogTitle}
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
        <div className="roster-grid">
          {sortedViews.map((mv) => {
            const p = PERSONAS[mv.model];
            const selected = mv.model === activeModel;
            const locked = !mv.unlocked;
            const usageMeta = locked
              ? t.rosterLockedLabel
              : mv.sessions > 0
                ? lang === 'en'
                  ? `${mv.sessions.toLocaleString()} runs${mv.activeDays > 0 ? ` · ${mv.activeDays}d` : ''}`
                  : `${mv.sessions.toLocaleString()} ${t.sessionsUnit}${mv.activeDays > 0 ? ` · ${mv.activeDays} ${t.daysUnit}` : ''}`
                : `SYNC ${mv.shareLabel} · ${p.subModel}`;

            return (
              <button
                key={mv.model}
                type="button"
                className={`roster-item ${locked ? 'roster-item--locked' : ''}`}
                aria-pressed={selected}
                style={
                  selected
                    ? { background: locked ? 'var(--locked-pill-bg)' : `var(--${mv.model}-soft)` }
                    : undefined
                }
                onClick={() => {
                  onSelectModel(mv.model);
                  requestClose();
                }}
              >
                <div
                  className="roster-art"
                  style={{
                    background: locked ? 'var(--locked-pill-bg)' : `var(--${mv.model}-soft)`,
                  }}
                >
                  <img src={p.portraitPath} alt={p.name} />
                  <div className="roster-badges">
                    {locked ? (
                      <span className="roster-rank roster-rank--locked">
                        🔒 LOCKED
                      </span>
                    ) : (
                      <>
                        <span
                          className={`roster-rank ${mv.isPrimary ? 'roster-rank--top' : ''}`}
                        >
                          {mv.isPrimary ? '★ #1' : `#${mv.rank}`}
                        </span>
                        <span className="roster-share">{mv.shareLabel}</span>
                      </>
                    )}
                  </div>
                </div>
                <div className="roster-info">
                  <strong
                    className="roster-name"
                    style={{
                      color: locked ? 'var(--ink-muted)' : `var(--${mv.model}-deep)`,
                    }}
                  >
                    {p.name}
                  </strong>
                  <div className="roster-role">{p.role[lang]}</div>
                  <div className="roster-meta">{usageMeta}</div>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </dialog>
  );
}
