export type SwipeDirection = 'next' | 'prev';

export interface SwipeOptions {
  minDistance?: number;
  horizontalRatio?: number;
}

/**
 * Returns true when a touch starts too close to the left or right viewport edge,
 * preventing interference with iOS/Android system back-navigation gestures.
 */
export function isNearViewportEdge(
  clientX: number,
  viewportWidth: number,
  edgeMargin = 28,
): boolean {
  if (viewportWidth <= 0) return false;
  return clientX < edgeMargin || clientX > viewportWidth - edgeMargin;
}

/**
 * Classifies a completed touch gesture into a horizontal card-switch direction,
 * or null if the movement was too short or predominantly vertical (page scroll).
 */
export function resolveHorizontalSwipe(
  dx: number,
  dy: number,
  opts: SwipeOptions = {},
): SwipeDirection | null {
  const minDistance = opts.minDistance ?? 44;
  const horizontalRatio = opts.horizontalRatio ?? 1.4;
  const absX = Math.abs(dx);
  const absY = Math.abs(dy);

  if (absX < minDistance) return null;
  if (absX <= absY * horizontalRatio) return null;

  // Swiping left (negative dx) advances to the next card; swiping right goes to previous.
  return dx < 0 ? 'next' : 'prev';
}

/**
 * Cycles through an ordered list with wrap-around.
 */
export function cycleOrderedItem<T>(
  list: readonly T[],
  current: T,
  direction: SwipeDirection,
): T {
  if (list.length === 0) return current;
  const idx = list.indexOf(current);
  if (idx < 0) return list[0]!;
  const delta = direction === 'next' ? 1 : -1;
  return list[(idx + delta + list.length) % list.length]!;
}
