export interface TiltRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface CardTiltMetrics {
  /** Tilt rotation around X axis in degrees (top tilts toward viewer). */
  rotateX: number;
  /** Tilt rotation around Y axis in degrees (right tilts toward viewer). */
  rotateY: number;
  /** Horizontal pointer position percentage (0..100). */
  glareX: number;
  /** Vertical pointer position percentage (0..100). */
  glareY: number;
  /** Dynamic prismatic foil angle in degrees. */
  holoAngle: number;
  /** Foil intensity in [0, 1] scaled by distance from card center. */
  intensity: number;
}

export const NEUTRAL_TILT: CardTiltMetrics = {
  rotateX: 0,
  rotateY: 0,
  glareX: 50,
  glareY: 50,
  holoAngle: 120,
  intensity: 0,
};

function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0.5;
  return Math.max(0, Math.min(1, value));
}

export function computeCardTilt(opts: {
  clientX: number;
  clientY: number;
  rect: TiltRect;
  maxTiltDeg?: number;
}): CardTiltMetrics {
  const { clientX, clientY, rect, maxTiltDeg = 9 } = opts;
  if (rect.width <= 0 || rect.height <= 0) {
    return NEUTRAL_TILT;
  }

  const nx = clamp01((clientX - rect.left) / rect.width);
  const ny = clamp01((clientY - rect.top) / rect.height);

  // Normalized [-1, 1] offsets from center
  const dx = (nx - 0.5) * 2;
  const dy = (ny - 0.5) * 2;

  const rotateY = Number((dx * maxTiltDeg).toFixed(2));
  const rotateX = Number((-dy * maxTiltDeg).toFixed(2));

  const glareX = Number((nx * 100).toFixed(2));
  const glareY = Number((ny * 100).toFixed(2));

  const angleRad = Math.atan2(dy, dx);
  const holoAngle = Number(((angleRad * 180) / Math.PI + 135).toFixed(1));

  // Keep a gentle baseline foil presence even near center while hovering, peaking toward edges
  const dist = Math.min(1, Math.hypot(dx, dy));
  const intensity = Number((0.45 + dist * 0.55).toFixed(3));

  return {
    rotateX,
    rotateY,
    glareX,
    glareY,
    holoAngle,
    intensity,
  };
}
