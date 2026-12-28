import { describe, expect, test } from 'bun:test';
import {
  cycleOrderedItem,
  isNearViewportEdge,
  resolveHorizontalSwipe,
} from './swipe';

describe('swipe gesture helpers', () => {
  test('ignores touches near viewport left/right edges for system back gestures', () => {
    expect(isNearViewportEdge(12, 390)).toBe(true);
    expect(isNearViewportEdge(375, 390)).toBe(true);
    expect(isNearViewportEdge(28, 390)).toBe(false);
    expect(isNearViewportEdge(195, 390)).toBe(false);
    expect(isNearViewportEdge(362, 390)).toBe(false);
  });

  test('detects crisp horizontal swipes and rejects vertical scrolling or taps', () => {
    expect(resolveHorizontalSwipe(-68, 12)).toBe('next');
    expect(resolveHorizontalSwipe(72, -18)).toBe('prev');
    // Too short (tap / slight jitter)
    expect(resolveHorizontalSwipe(-30, 0)).toBeNull();
    // Predominantly vertical scroll
    expect(resolveHorizontalSwipe(-50, 48)).toBeNull();
    expect(resolveHorizontalSwipe(10, -90)).toBeNull();
  });

  test('cycles models with wrap-around in both directions', () => {
    const order = ['gemini', 'claude', 'deepseek', 'gpt', 'qwen', 'grok'] as const;
    expect(cycleOrderedItem(order, 'gemini', 'next')).toBe('claude');
    expect(cycleOrderedItem(order, 'grok', 'next')).toBe('gemini');
    expect(cycleOrderedItem(order, 'gemini', 'prev')).toBe('grok');
    expect(cycleOrderedItem(order, 'deepseek', 'prev')).toBe('claude');
  });
});
