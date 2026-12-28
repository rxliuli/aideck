import { describe, expect, test } from 'bun:test';
import {
  canStartBodySheetDrag,
  clampSheetDragY,
  shouldDismissSheet,
} from './sheet';

describe('mobile bottom-sheet gesture helpers', () => {
  test('dismisses when dragged past distance threshold or flicked downward quickly', () => {
    expect(shouldDismissSheet(110, 0.1)).toBe(true);
    expect(shouldDismissSheet(42, 0.7)).toBe(true);
    expect(shouldDismissSheet(48, 0.2)).toBe(false);
    expect(shouldDismissSheet(18, 0.9)).toBe(false);
    expect(shouldDismissSheet(-20, 0.8)).toBe(false);
  });

  test('clamps upward drags cleanly to zero', () => {
    expect(clampSheetDragY(-35)).toBe(0);
    expect(clampSheetDragY(0)).toBe(0);
    expect(clampSheetDragY(64.4)).toBe(64);
  });

  test('only engages body pull-to-dismiss when scrolled to top and dragging downward', () => {
    expect(canStartBodySheetDrag(0, 4, 16)).toBe(true);
    expect(canStartBodySheetDrag(24, 4, 40)).toBe(false);
    expect(canStartBodySheetDrag(0, 30, 12)).toBe(false);
    expect(canStartBodySheetDrag(0, 0, -20)).toBe(false);
  });
});
