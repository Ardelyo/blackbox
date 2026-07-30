"use client";

import { useMemo } from "react";

interface AttitudeIndicatorProps {
  /** Pitch in degrees (-90..90). */
  pitch: number;
  /** Roll in degrees (-180..180). */
  roll: number;
  /** Size in pixels (square). */
  size?: number;
}

/**
 * Attitude Indicator (artificial horizon / ADI) — pure SVG.
 *
 * Shows sky/ground split by a horizon line that rotates with bank and
 * translates vertically with pitch. Includes pitch ladder, roll arc, and
 * a fixed aircraft reference (wings + dot).
 */
export function AttitudeIndicator({ pitch, roll, size = 220 }: AttitudeIndicatorProps) {
  const valid = !isNaN(pitch) && !isNaN(roll);
  const p = valid ? pitch : 0;
  const r = valid ? roll : 0;

  // SVG center
  const cx = size / 2;
  const cy = size / 2;
  // Pitch scaling: 1 deg = ~1.6 px at this size (gives ~±60 deg visible)
  const pitchScale = size * 0.0072;
  const pitchOffset = p * pitchScale;

  // Sky/ground clip via rotated+translated rectangle pattern
  const horizonY = cy + pitchOffset;
  const skyHeight = horizonY;
  const groundHeight = size - horizonY;

  const skyGrad = useMemo(
    () => ({ from: "#4a90d9", to: "#1e3a5f" }),
    [],
  );
  const groundGrad = useMemo(
    () => ({ from: "#8b5a2b", to: "#4a2d12" }),
    [],
  );

  // Build pitch ladder lines
  const ladderLines: { y: number; deg: number }[] = [];
  for (let deg = -60; deg <= 60; deg += 10) {
    if (deg === 0) continue;
    const y = cy + deg * pitchScale;
    if (y < 0 || y > size) continue;
    ladderLines.push({ y, deg });
  }

  // Roll tick marks (degrees from -60 to 60, every 10)
  const rollTicks: { angle: number; major: boolean }[] = [];
  for (let a = -60; a <= 60; a += 10) {
    rollTicks.push({ angle: a, major: a === 0 || a % 30 === 0 });
  }

  return (
    <div
      style={{
        width: size,
        height: size,
        position: "relative",
        borderRadius: "50%",
        overflow: "hidden",
        background: "#0a0e14",
        boxShadow: "inset 0 0 12px rgba(0,0,0,0.7)",
        border: "2px solid #1f2937",
      }}
    >
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        <defs>
          <linearGradient id="adi-sky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={skyGrad.from} />
            <stop offset="100%" stopColor={skyGrad.to} />
          </linearGradient>
          <linearGradient id="adi-ground" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={groundGrad.from} />
            <stop offset="100%" stopColor={groundGrad.to} />
          </linearGradient>
          <clipPath id="adi-clip">
            <circle cx={cx} cy={cy} r={size / 2 - 4} />
          </clipPath>
        </defs>

        {/* Rotating horizon group */}
        <g clipPath="url(#adi-clip)">
          <g transform={`rotate(${-r} ${cx} ${cy})`}>
            <g transform={`translate(0 ${pitchOffset})`}>
              {/* Sky */}
              <rect x={-size} y={-size * 2} width={size * 3} height={size * 3} fill="url(#adi-sky)" />
              {/* Ground */}
              <rect x={-size} y={cy} width={size * 3} height={size * 3} fill="url(#adi-ground)" />
              {/* Horizon line */}
              <line x1={-size} y1={cy} x2={size * 2} y2={cy} stroke="#ffffff" strokeWidth={2} />

              {/* Pitch ladder */}
              {ladderLines.map(({ y, deg }) => {
                const len = Math.abs(deg) % 30 === 0 ? 30 : 18;
                return (
                  <g key={`pl-${deg}`}>
                    <line
                      x1={cx - len}
                      y1={y}
                      x2={cx + len}
                      y2={y}
                      stroke="#ffffff"
                      strokeWidth={1.5}
                    />
                    <text
                      x={cx - len - 4}
                      y={y + 3}
                      fill="#ffffff"
                      fontSize="9"
                      fontFamily="monospace"
                      textAnchor="end"
                    >
                      {Math.abs(deg)}
                    </text>
                    <text
                      x={cx + len + 4}
                      y={y + 3}
                      fill="#ffffff"
                      fontSize="9"
                      fontFamily="monospace"
                      textAnchor="start"
                    >
                      {Math.abs(deg)}
                    </text>
                  </g>
                );
              })}
            </g>
          </g>
        </g>

        {/* Roll arc (fixed, top half) */}
        <g>
          {rollTicks.map(({ angle, major }) => {
            const rad = ((angle - 90) * Math.PI) / 180;
            const r1 = size / 2 - 4;
            const r2 = r1 - (major ? 10 : 6);
            const x1 = cx + Math.cos(rad) * r1;
            const y1 = cy + Math.sin(rad) * r1;
            const x2 = cx + Math.cos(rad) * r2;
            const y2 = cy + Math.sin(rad) * r2;
            return (
              <line
                key={`rt-${angle}`}
                x1={x1}
                y1={y1}
                x2={x2}
                y2={y2}
                stroke="#ffffff"
                strokeWidth={major ? 2 : 1}
              />
            );
          })}
          {/* Roll pointer (triangle) */}
          <polygon
            points={`${cx},${4} ${cx - 6},${14} ${cx + 6},${14}`}
            fill="#fbbf24"
          />
        </g>

        {/* Fixed aircraft reference */}
        <g>
          <line x1={cx - 50} y1={cy} x2={cx - 16} y2={cy} stroke="#fbbf24" strokeWidth={3} />
          <line x1={cx + 16} y1={cy} x2={cx + 50} y2={cy} stroke="#fbbf24" strokeWidth={3} />
          <line x1={cx - 16} y1={cy} x2={cx - 16} y2={cy + 6} stroke="#fbbf24" strokeWidth={3} />
          <line x1={cx + 16} y1={cy} x2={cx + 16} y2={cy + 6} stroke="#fbbf24" strokeWidth={3} />
          <circle cx={cx} cy={cy} r={3} fill="#fbbf24" />
        </g>

        {/* Flight Director (FD) Magenta Bars */}
        <g opacity={0.85}>
          <line x1={cx - 35} y1={cy - 2} x2={cx + 35} y2={cy - 2} stroke="#ec4899" strokeWidth={2.5} />
          <line x1={cx} y1={cy - 35} x2={cx} y2={cy + 35} stroke="#ec4899" strokeWidth={2.5} />
        </g>

        {/* Bezel circle */}
        <circle
          cx={cx}
          cy={cy}
          r={size / 2 - 2}
          fill="none"
          stroke="#1f2937"
          strokeWidth={4}
        />
      </svg>

      {!valid && (
        <div
          style={{
            position: "absolute",
            inset: 0,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            color: "#ef4444",
            fontFamily: "monospace",
            fontSize: 10,
            background: "rgba(0,0,0,0.4)",
          }}
        >
          NO DATA
        </div>
      )}
    </div>
  );
}
