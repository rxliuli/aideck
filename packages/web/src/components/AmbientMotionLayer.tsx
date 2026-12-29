import type { CSSProperties } from 'react';

interface AmbientMotionLayerProps {
  curtainSeq: number;
}

type GeoStyle = CSSProperties & Record<`--${string}`, string>;

export function AmbientMotionLayer({ curtainSeq }: AmbientMotionLayerProps) {
  return (
    <>
      <div className="op-ambient-layer" aria-hidden="true">
        {/* Visible on both desktop and mobile (5 lightweight perimeter shapes) */}
        <span
          className="op-geo op-geo-star"
          style={
            {
              top: '78px',
              left: '26px',
              '--sz': '24px',
              '--col': 'var(--active-main)',
              '--dur': '3.8s',
            } as GeoStyle
          }
        />
        <span
          className="op-geo op-geo-ring"
          style={
            {
              top: '132px',
              right: '24px',
              '--sz': '42px',
              '--col': 'var(--active-main)',
              '--dur': '6.4s',
              '--del': '-1.2s',
            } as GeoStyle
          }
        />
        <span
          className="op-geo op-geo-diamond op-geo--desktop-only"
          style={
            {
              top: '76%',
              left: '28px',
              '--sz': '18px',
              '--col': 'var(--badge-gold-bg)',
              '--dur': '5.2s',
              '--del': '-2s',
            } as GeoStyle
          }
        />
        <span
          className="op-geo op-geo-star"
          style={
            {
              top: '340px',
              right: '22px',
              '--sz': '20px',
              '--col': 'var(--badge-gold-bg)',
              '--dur': '4.4s',
              '--del': '-1.6s',
            } as GeoStyle
          }
        />
        <span
          className="op-geo op-geo-star op-geo--desktop-only"
          style={
            {
              top: '82%',
              right: '36px',
              '--sz': '16px',
              '--col': 'var(--grok-main)',
              '--dur': '4.7s',
              '--del': '-0.9s',
            } as GeoStyle
          }
        />

        {/* Extra perimeter accents for wide desktop viewports */}
        <span
          className="op-geo op-geo-pill op-geo--desktop-only"
          style={
            {
              top: '48%',
              left: '18px',
              '--dur': '7.1s',
              '--del': '-0.8s',
            } as GeoStyle
          }
        />
        <span
          className="op-geo op-geo-pill op-geo--desktop-only"
          style={
            {
              top: '94px',
              right: '88px',
              '--dur': '6.5s',
              '--del': '-2.1s',
            } as GeoStyle
          }
        />
        <span
          className="op-geo op-geo-ring op-geo--desktop-only"
          style={
            {
              bottom: '148px',
              left: '128px',
              '--sz': '48px',
              '--col': 'var(--active-main)',
              '--dur': '7.2s',
              '--del': '-3s',
            } as GeoStyle
          }
        />
        <span
          className="op-geo op-geo-diamond op-geo--desktop-only"
          style={
            {
              bottom: '92px',
              right: '176px',
              '--sz': '18px',
              '--col': 'var(--gpt-main)',
              '--dur': '5.6s',
              '--del': '-1.1s',
            } as GeoStyle
          }
        />
        <span
          className="op-geo op-geo-star op-geo--desktop-only"
          style={
            {
              top: '184px',
              left: '112px',
              '--sz': '26px',
              '--col': 'var(--qwen-main)',
              '--dur': '4.1s',
              '--del': '-0.5s',
            } as GeoStyle
          }
        />
      </div>

      {curtainSeq > 0 && (
        <div
          key={curtainSeq}
          className="op-curtain is-sweeping"
          aria-hidden="true"
        >
          <div className="op-band op-band--lead" />
          <div className="op-band op-band--main" />
          <div className="op-band op-band--trail" />
          <div className="op-band op-band--tail" />
        </div>
      )}
    </>
  );
}
