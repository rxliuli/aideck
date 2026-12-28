import { useCallback, useEffect, useRef, type RefObject } from 'react';
import {
  canStartBodySheetDrag,
  clampSheetDragY,
  shouldDismissSheet,
} from './sheet';

let cachedDisplayTransitionSupport: boolean | undefined;

/**
 * Probes actual discrete `display` transition support (Firefox 129+ parses
 * `allow-discrete` without actually transitioning `display`).
 */
function canTransitionDisplay(): boolean {
  if (cachedDisplayTransitionSupport !== undefined) return cachedDisplayTransitionSupport;
  if (
    typeof window === 'undefined' ||
    typeof document === 'undefined' ||
    !document.body ||
    !window.CSS?.supports?.('transition-behavior', 'allow-discrete')
  ) {
    return false;
  }
  const probe = document.createElement('div');
  probe.style.cssText = 'transition: display 1s allow-discrete !important; display: block;';
  document.body.appendChild(probe);
  void getComputedStyle(probe).display;
  probe.style.display = 'none';
  cachedDisplayTransitionSupport = getComputedStyle(probe).display === 'block';
  probe.remove();
  return cachedDisplayTransitionSupport;
}

function supportsTopLayerExit(): boolean {
  return Boolean(window.CSS?.supports?.('overlay', 'auto') && canTransitionDisplay());
}

interface UseBottomSheetOptions {
  open: boolean;
  onClose: () => void;
  dialogRef: RefObject<HTMLDialogElement | null>;
  headerRef: RefObject<HTMLElement | null>;
  bodyRef: RefObject<HTMLElement | null>;
}

/**
 * Manages modal `<dialog>` open/close lifecycle with:
 * - Animated top-layer exit fallback (`data-closing`) for Safari & Firefox
 * - Declarative `closedby="any"` + click-outside fallback for Safari
 * - Mobile (`<= 760px`) interactive pull-down-to-dismiss gesture on header and top-of-scroll body
 */
export function useBottomSheet({
  open,
  onClose,
  dialogRef,
  headerRef,
  bodyRef,
}: UseBottomSheetOptions) {
  const closingRef = useRef(false);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const finalizeNativeClose = useCallback(async (dlg: HTMLDialogElement) => {
    if (!dlg.open || closingRef.current) return;
    closingRef.current = true;

    dlg.removeAttribute('data-dragging');

    if (!supportsTopLayerExit()) {
      dlg.setAttribute('data-closing', '');
      const animations = typeof dlg.getAnimations === 'function'
        ? dlg.getAnimations({ subtree: false })
        : [];
      if (animations.length > 0) {
        await Promise.race([
          Promise.allSettled(animations.map((a) => a.finished)),
          new Promise((r) => window.setTimeout(r, 420)),
        ]);
      }
      if (!dlg.hasAttribute('data-closing')) {
        closingRef.current = false;
        return;
      }
      dlg.removeAttribute('data-closing');
    }

    dlg.style.removeProperty('--sheet-drag-y');
    if (dlg.open) dlg.close();
    closingRef.current = false;
  }, []);

  const requestClose = useCallback(() => {
    const dlg = dialogRef.current;
    if (!dlg || !dlg.open) {
      onCloseRef.current();
      return;
    }
    void finalizeNativeClose(dlg).then(() => {
      onCloseRef.current();
    });
  }, [dialogRef, finalizeNativeClose]);

  // Sync React `open` state with native `<dialog>` showModal() / animated close
  useEffect(() => {
    const dlg = dialogRef.current;
    if (!dlg) return;

    if (open) {
      closingRef.current = false;
      dlg.removeAttribute('data-closing');
      dlg.removeAttribute('data-dragging');
      dlg.style.removeProperty('--sheet-drag-y');
      if (!dlg.open) {
        dlg.showModal();
      }
    } else if (dlg.open) {
      void finalizeNativeClose(dlg);
    }
  }, [open, dialogRef, finalizeNativeClose]);

  // Intercept Esc / native closedby cancel so exit animates cleanly; sync native close event
  useEffect(() => {
    const dlg = dialogRef.current;
    if (!dlg) return;

    const handleCancel = (e: Event) => {
      e.preventDefault();
      requestClose();
    };

    const handleNativeClose = () => {
      if (!closingRef.current && open) {
        onCloseRef.current();
      }
    };

    // Fallback light-dismiss for browsers without `closedBy` (Safari)
    const handleBackdropClick = (e: MouseEvent) => {
      if ('closedBy' in HTMLDialogElement.prototype) return;
      if (e.target !== dlg) return;
      const rect = dlg.getBoundingClientRect();
      const inside =
        e.clientY >= rect.top &&
        e.clientY <= rect.bottom &&
        e.clientX >= rect.left &&
        e.clientX <= rect.right;
      if (!inside) {
        requestClose();
      }
    };

    dlg.addEventListener('cancel', handleCancel);
    dlg.addEventListener('close', handleNativeClose);
    dlg.addEventListener('click', handleBackdropClick);
    return () => {
      dlg.removeEventListener('cancel', handleCancel);
      dlg.removeEventListener('close', handleNativeClose);
      dlg.removeEventListener('click', handleBackdropClick);
    };
  }, [dialogRef, open, requestClose]);

  // Mobile pull-down-to-dismiss touch gesture (header drag + top-of-scroll body drag)
  useEffect(() => {
    const dlg = dialogRef.current;
    if (!dlg || !open) return;

    let tracking = false;
    let dragging = false;
    let fromHeader = false;
    let startX = 0;
    let startY = 0;
    let lastY = 0;
    let lastTime = 0;
    let velocityY = 0;
    let currentOffset = 0;

    const isMobileSheet = () =>
      typeof window !== 'undefined' && window.innerWidth <= 760;

    const onTouchStart = (e: TouchEvent) => {
      if (!isMobileSheet() || e.touches.length !== 1 || closingRef.current) return;
      const touch = e.touches[0];
      if (!touch) return;
      const target = e.target as Node | null;
      const header = headerRef.current;
      const body = bodyRef.current;

      fromHeader = Boolean(header && target && header.contains(target));
      const inBodyAtTop = Boolean(
        body && target && body.contains(target) && body.scrollTop <= 1,
      );

      if (!fromHeader && !inBodyAtTop) {
        tracking = false;
        return;
      }

      tracking = true;
      dragging = false;
      startX = touch.clientX;
      startY = touch.clientY;
      lastY = startY;
      lastTime = performance.now();
      velocityY = 0;
      currentOffset = 0;
    };

    const onTouchMove = (e: TouchEvent) => {
      if (!tracking || e.touches.length !== 1) return;
      const touch = e.touches[0];
      if (!touch) return;

      const dx = touch.clientX - startX;
      const dy = touch.clientY - startY;

      if (!dragging) {
        if (fromHeader) {
          if (dy > 4 && dy > Math.abs(dx)) {
            dragging = true;
            dlg.setAttribute('data-dragging', 'true');
          } else if (Math.abs(dx) > 12 || dy < -8) {
            tracking = false;
            return;
          }
        } else {
          const scrollTop = bodyRef.current?.scrollTop ?? 0;
          if (canStartBodySheetDrag(scrollTop, dx, dy)) {
            dragging = true;
            dlg.setAttribute('data-dragging', 'true');
          } else if (dy < -6 || Math.abs(dx) > 16) {
            tracking = false;
            return;
          }
        }
      }

      if (!dragging) return;
      // Prevent iOS Safari pull-to-refresh or rubber-band bounce while pulling sheet down
      if (e.cancelable) e.preventDefault();

      const now = performance.now();
      const dt = Math.max(1, now - lastTime);
      velocityY = (touch.clientY - lastY) / dt;
      lastY = touch.clientY;
      lastTime = now;

      currentOffset = clampSheetDragY(dy);
      dlg.style.setProperty('--sheet-drag-y', `${currentOffset}px`);
    };

    const finishDrag = () => {
      if (!tracking) return;
      const wasDragging = dragging;
      tracking = false;
      dragging = false;

      if (!wasDragging) return;
      dlg.removeAttribute('data-dragging');

      if (shouldDismissSheet(currentOffset, velocityY)) {
        requestClose();
      } else {
        // Spring cleanly back to open resting position
        dlg.style.setProperty('--sheet-drag-y', '0px');
      }
    };

    dlg.addEventListener('touchstart', onTouchStart, { passive: true });
    dlg.addEventListener('touchmove', onTouchMove, { passive: false });
    dlg.addEventListener('touchend', finishDrag, { passive: true });
    dlg.addEventListener('touchcancel', finishDrag, { passive: true });

    return () => {
      dlg.removeEventListener('touchstart', onTouchStart);
      dlg.removeEventListener('touchmove', onTouchMove);
      dlg.removeEventListener('touchend', finishDrag);
      dlg.removeEventListener('touchcancel', finishDrag);
    };
  }, [dialogRef, headerRef, bodyRef, open, requestClose]);

  return { requestClose };
}
