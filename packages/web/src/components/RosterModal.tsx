import { useEffect, useRef } from 'react';
import {
  MAIN_MODELS,
  PERSONAS,
  type Lang,
  type MainModelFamily,
} from '@aideck/shared';
import { X } from 'lucide-react';

interface Props {
  open: boolean;
  onClose: () => void;
  lang: Lang;
  activeModel: MainModelFamily;
  onSelectModel: (m: MainModelFamily) => void;
}

export function RosterModal({ open, onClose, lang, activeModel, onSelectModel }: Props) {
  const dlgRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dlg = dlgRef.current;
    if (!dlg) return;
    if (open && !dlg.open) dlg.showModal();
    else if (!open && dlg.open) dlg.close();
  }, [open]);

  return (
    <dialog
      ref={dlgRef}
      className="cel-dialog cel-dialog--wide"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === dlgRef.current) onClose();
      }}
    >
      <div className="dlg-head">
        <strong style={{ fontSize: '15.5px' }}>
          ★ 2026 模型拟人图鉴 · 6 大模型家族 (SSR 主角)
        </strong>
        <button className="cel-btn cel-btn--sm" type="button" onClick={onClose} aria-label="Close">
          <X size={14} />
        </button>
      </div>
      <div className="dlg-body">
        <div className="roster-grid">
          {MAIN_MODELS.map((id) => {
            const p = PERSONAS[id];
            const selected = id === activeModel;
            return (
              <button
                key={id}
                type="button"
                className="roster-item"
                style={{
                  background: selected ? `var(--${id}-soft)` : 'var(--surface-raised)',
                }}
                onClick={() => {
                  onSelectModel(id);
                  onClose();
                }}
              >
                <img src={p.portraitPath} alt={p.name} />
                <div style={{ paddingInline: '2px' }}>
                  <strong
                    style={{
                      fontFamily: 'var(--font-display)',
                      fontSize: '18px',
                      color: `var(--${id}-deep)`,
                    }}
                  >
                    {p.name}
                  </strong>
                  <div style={{ fontSize: '12px', fontWeight: 800 }}>{p.role[lang]}</div>
                  <div style={{ fontFamily: 'var(--font-mono)', fontSize: '10px', color: 'var(--ink-soft)' }}>
                    {p.subModel}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </dialog>
  );
}
