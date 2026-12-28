export interface SheetDismissOptions {
  distanceThreshold?: number;
  velocityThreshold?: number;
}

/**
 * Decides whether a released pull-down gesture should dismiss a mobile bottom sheet
 * based on total downward travel (px) or release flick velocity (px/ms).
 */
export function shouldDismissSheet(
  offsetY: number,
  velocityY: number,
  opts: SheetDismissOptions = {},
): boolean {
  const distanceThreshold = opts.distanceThreshold ?? 92;
  const velocityThreshold = opts.velocityThreshold ?? 0.55;
  if (offsetY <= 0) return false;
  if (offsetY >= distanceThreshold) return true;
  return offsetY >= 32 && velocityY >= velocityThreshold;
}

/**
 * Computes the clamped downward drag offset (px) for a bottom sheet.
 * Upward movement never detaches the bottom edge of the sheet.
 */
export function clampSheetDragY(deltaY: number): number {
  if (!Number.isFinite(deltaY) || deltaY <= 0) return 0;
  return Math.round(deltaY);
}

/**
 * Determines whether a vertical drag started on a scrollable body should engage
 * bottom-sheet dismissal rather than scrolling content.
 */
export function canStartBodySheetDrag(
  scrollTop: number,
  dx: number,
  dy: number,
): boolean {
  if (scrollTop > 1) return false;
  return dy > 6 && dy > Math.abs(dx) * 1.2;
}
