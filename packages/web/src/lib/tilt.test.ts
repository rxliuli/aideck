import { describe, expect, test } from 'bun:test';
import { computeCardTilt, NEUTRAL_TILT } from './tilt';

describe('computeCardTilt', () => {
  const rect = { left: 100, top: 200, width: 400, height: 500 };

  test('returns zero tilt at card center', () => {
    const res = computeCardTilt({ clientX: 300, clientY: 450, rect, maxTiltDeg: 9 });
    expect(res.rotateX).toBeCloseTo(0, 5);
    expect(res.rotateY).toBeCloseTo(0, 5);
    expect(res.glareX).toBe(50);
    expect(res.glareY).toBe(50);
    expect(res.intensity).toBeGreaterThan(0);
  });

  test('tilts toward top-right corner within maxTiltDeg bounds', () => {
    const res = computeCardTilt({ clientX: 500, clientY: 200, rect, maxTiltDeg: 9 });
    expect(res.rotateX).toBe(9);
    expect(res.rotateY).toBe(9);
    expect(res.glareX).toBe(100);
    expect(res.glareY).toBe(0);
    expect(res.intensity).toBe(1);
  });

  test('clamps out-of-bounds coordinates safely', () => {
    const res = computeCardTilt({ clientX: -50, clientY: 999, rect, maxTiltDeg: 8 });
    expect(res.rotateX).toBe(-8);
    expect(res.rotateY).toBe(-8);
    expect(res.glareX).toBe(0);
    expect(res.glareY).toBe(100);
  });

  test('falls back to neutral when rect is empty', () => {
    expect(
      computeCardTilt({
        clientX: 10,
        clientY: 10,
        rect: { left: 0, top: 0, width: 0, height: 0 },
      }),
    ).toEqual(NEUTRAL_TILT);
  });
});
