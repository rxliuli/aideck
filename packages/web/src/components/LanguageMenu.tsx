import { useEffect, useId, useRef, useState, type CSSProperties } from 'react';
import type { Lang } from '@aideck/shared';
import { ChevronDown, Globe } from 'lucide-react';
import { LANGUAGE_OPTIONS, getLanguageOption } from '../lib/lang';

interface LanguageMenuProps {
  lang: Lang;
  onChange: (next: Lang) => void;
}

function supportsInvokerCommands(): boolean {
  return (
    typeof HTMLButtonElement !== 'undefined' &&
    'commandForElement' in HTMLButtonElement.prototype
  );
}

function supportsNativePositionArea(): boolean {
  return (
    typeof window !== 'undefined' &&
    Boolean(window.CSS?.supports?.('position-area', 'block-end'))
  );
}

export function LanguageMenu({ lang, onChange }: LanguageMenuProps) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const triggerId = `lang-trigger-${uid}`;
  const menuId = `lang-menu-${uid}`;
  const anchorName = `--lang-anchor-${uid}`;

  const triggerRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const focusgroupRef = useRef<HTMLDivElement>(null);
  const enterOnOpenRef = useRef(false);
  const pointerPressedRef = useRef(false);
  const closeTimerRef = useRef<number | null>(null);

  const [open, setOpen] = useState(false);
  const useCommands = supportsInvokerCommands();
  const current = getLanguageOption(lang);

  // Position fallback when CSS `position-area` is unsupported
  const positionMenuFallback = () => {
    const trigger = triggerRef.current;
    const popover = popoverRef.current;
    if (!trigger || !popover || supportsNativePositionArea()) return;
    const rect = trigger.getBoundingClientRect();
    const menuWidth = Math.max(156, popover.offsetWidth || 168);
    const margin = 12;
    const desiredLeft = rect.right - menuWidth;
    const clampedLeft = Math.max(
      margin,
      Math.min(window.innerWidth - menuWidth - margin, desiredLeft),
    );
    const top = Math.min(window.innerHeight - 180, rect.bottom + 8);
    popover.style.left = `${Math.round(clampedLeft)}px`;
    popover.style.top = `${Math.round(top)}px`;
  };

  // Sync open state, keyboard entry focus, and fallback positioning on native `toggle`
  useEffect(() => {
    const popover = popoverRef.current;
    const trigger = triggerRef.current;
    const fg = focusgroupRef.current;
    if (!popover || !trigger || !fg) return;

    const onToggle = (e: Event) => {
      const te = e as ToggleEvent;
      const isNowOpen = te.newState === 'open';
      setOpen(isNowOpen);

      if (isNowOpen) {
        positionMenuFallback();
        if (enterOnOpenRef.current) {
          enterOnOpenRef.current = false;
          const active =
            fg.querySelector<HTMLButtonElement>('button[aria-checked="true"]') ??
            fg.querySelector<HTMLButtonElement>('button');
          active?.focus({ preventScroll: true });
        }
      } else {
        enterOnOpenRef.current = false;
      }
    };

    popover.addEventListener('toggle', onToggle);
    return () => popover.removeEventListener('toggle', onToggle);
  }, []);

  // Fallback keyboard navigation & ARIA role only when native `focusgroup` is unsupported
  useEffect(() => {
    const fg = focusgroupRef.current;
    const popover = popoverRef.current;
    const trigger = triggerRef.current;
    if (!fg || !popover || !trigger) return;

    const nativeFocusGroup = 'focusGroup' in HTMLElement.prototype;
    if (!nativeFocusGroup) {
      fg.setAttribute('role', 'menu');
    }

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        if (popover.matches(':popover-open')) {
          popover.hidePopover();
        }
        trigger.focus({ preventScroll: true });
        return;
      }

      if (e.key === 'Tab') {
        if (popover.matches(':popover-open')) {
          popover.hidePopover();
        }
        return;
      }

      if (nativeFocusGroup) return;
      if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) return;

      const items = Array.from(fg.querySelectorAll<HTMLButtonElement>('button'));
      if (items.length === 0) return;
      const idx = items.indexOf(document.activeElement as HTMLButtonElement);
      let nextIdx = 0;
      if (e.key === 'Home') nextIdx = 0;
      else if (e.key === 'End') nextIdx = items.length - 1;
      else if (idx < 0) nextIdx = 0;
      else nextIdx = (idx + (e.key === 'ArrowUp' ? -1 : 1) + items.length) % items.length;

      e.preventDefault();
      items[nextIdx]?.focus({ preventScroll: true });
    };

    fg.addEventListener('keydown', onKeyDown);
    return () => fg.removeEventListener('keydown', onKeyDown);
  }, []);

  // Close when focus leaves menu system completely
  useEffect(() => {
    if (!open) return;
    const onFocusIn = (e: FocusEvent) => {
      const target = e.target instanceof Node ? e.target : null;
      if (!target) return;
      if (
        triggerRef.current?.contains(target) ||
        popoverRef.current?.contains(target)
      ) {
        return;
      }
      if (popoverRef.current?.matches(':popover-open')) {
        popoverRef.current.hidePopover();
      }
    };
    document.addEventListener('focusin', onFocusIn);
    return () => document.removeEventListener('focusin', onFocusIn);
  }, [open]);

  useEffect(() => {
    return () => {
      if (closeTimerRef.current !== null) window.clearTimeout(closeTimerRef.current);
    };
  }, []);

  const handleSelect = (code: Lang) => {
    onChange(code);
    if (closeTimerRef.current !== null) window.clearTimeout(closeTimerRef.current);
    // Brief visual confirmation so the updated checkmark is visible before closing
    closeTimerRef.current = window.setTimeout(() => {
      if (popoverRef.current?.matches(':popover-open')) {
        popoverRef.current.hidePopover();
      }
      closeTimerRef.current = null;
    }, 110);
  };

  const triggerInvokerAttrs = useCommands
    ? ({ commandfor: menuId, command: 'toggle-popover' } as Record<string, string>)
    : ({ popoverTarget: menuId } as Record<string, string>);

  const triggerStyle = {
    anchorName,
  } as CSSProperties;

  const popoverStyle = {
    positionAnchor: anchorName,
  } as CSSProperties;

  return (
    <>
      <button
        ref={triggerRef}
        id={triggerId}
        type="button"
        className="lang-menu-trigger"
        style={triggerStyle}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`Language: ${current.nativeLabel}`}
        title={current.nativeLabel}
        onPointerDown={() => {
          pointerPressedRef.current = true;
        }}
        onClick={() => {
          if (pointerPressedRef.current) {
            enterOnOpenRef.current = false;
            pointerPressedRef.current = false;
          } else {
            enterOnOpenRef.current = true;
          }
        }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') {
            e.preventDefault();
            enterOnOpenRef.current = true;
            if (!open) {
              triggerRef.current?.click();
            } else {
              const first = focusgroupRef.current?.querySelector<HTMLButtonElement>('button');
              first?.focus({ preventScroll: true });
            }
          }
        }}
        {...triggerInvokerAttrs}
      >
        <Globe size={13} aria-hidden="true" />
        <span className="lang-menu-code">{current.shortLabel}</span>
        <ChevronDown size={11} aria-hidden="true" className="lang-menu-chevron" />
      </button>

      {/* Placed directly after trigger so browsers add no implicit aria-details */}
      <div
        ref={popoverRef}
        id={menuId}
        popover="auto"
        className="lang-menu-popover"
        style={popoverStyle}
      >
        {/* Nested inside popover so Chromium preserves focusgroup keyboard navigation */}
        <div
          ref={focusgroupRef}
          className="lang-menu-list"
          aria-labelledby={triggerId}
          {...({ focusgroup: 'menu nomemory' } as Record<string, string>)}
        >
          <div role="group" aria-label="Language options">
            {LANGUAGE_OPTIONS.map((opt) => {
              const selected = opt.code === lang;
              return (
                <button
                  key={opt.code}
                  type="button"
                  role="menuitemradio"
                  aria-checked={selected}
                  className="lang-menu-item"
                  onClick={() => handleSelect(opt.code)}
                >
                  <span className="lang-menu-native">{opt.nativeLabel}</span>
                  <span className="lang-menu-hint" aria-hidden="true">
                    {opt.code.toUpperCase()}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </>
  );
}
