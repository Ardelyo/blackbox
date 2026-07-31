"use client";

interface TapeProps {
  value: number;
  /** Vertical range to display, ± around the value. */
  range: number;
  /** Tick spacing in display units. */
  tickSpacing: number;
  /** Major tick spacing (label shown). */
  majorTick: number;
  label: string;
  unit: string;
  color?: string;
  /** If true, draw on the right side of the strip (for altitude). */
  alignRight?: boolean;
  width?: number;
  height?: number;
  /** Optional min/max for red zone (e.g. Vne). */
  redZone?: { min: number; max: number };
  /** Optional max value for trend arrow. */
  trend?: number; // VS for altitude trend
}

/**
 * Vertical tape gauge (like a glass-cockpit airspeed/altitude tape).
 * The current value sits at the center; ticks scroll vertically.
 */
export function TapeGauge({
  value,
  range,
  tickSpacing,
  majorTick,
  label,
  unit,
  color = "#00ff88",
  alignRight = false,
  width = 80,
  height = 260,
  redZone,
  trend,
}: TapeProps) {
  const valid = !isNaN(value);
  const v = valid ? value : 0;
  const pxPerUnit = height / (range * 2);
  const centerY = height / 2;

  // Generate ticks visible in the [v-range, v+range] window
  const ticks: { y: number; val: number; major: boolean }[] = [];
  const startTick = Math.ceil((v - range) / tickSpacing) * tickSpacing;
  const endTick = Math.floor((v + range) / tickSpacing) * tickSpacing;
  for (let t = startTick; t <= endTick; t += tickSpacing) {
    const y = centerY - (t - v) * pxPerUnit;
    if (y < -10 || y > height + 10) continue;
    ticks.push({ y, val: t, major: t % majorTick === 0 });
  }

  // Trend arrow
  const trendArrow =
    trend !== undefined && !isNaN(trend) && Math.abs(trend) > 50 ? (
      <div
        style={{
          position: "absolute",
          left: alignRight ? -14 : width - 6,
          top: centerY + (trend > 0 ? -20 : 0),
          color: trend > 0 ? "#00ff88" : "#ff4444",
          fontSize: 14,
          fontFamily: "monospace",
          textShadow: "0 0 4px rgba(0,0,0,0.8)",
        }}
      >
        {trend > 0 ? "▲" : "▼"}
      </div>
    ) : null;

  return (
    <div
      style={{
        width,
        height,
        position: "relative",
        background: "#0D1117",
        border: "1px solid #1F2937",
        borderRadius: 4,
        overflow: "hidden",
        fontFamily: "monospace",
      }}
    >
      {/* Label */}
      <div
        style={{
          position: "absolute",
          top: 2,
          left: 0,
          right: 0,
          textAlign: "center",
          fontSize: 8,
          color: "#9ca3af",
          letterSpacing: 1,
        }}
      >
        {label}
      </div>

      {/* Red zone */}
      {redZone && (
        <div
          style={{
            position: "absolute",
            left: alignRight ? 0 : width - 8,
            right: alignRight ? width - 8 : 0,
            top: Math.max(0, centerY - (redZone.max - v) * pxPerUnit),
            height: Math.min(height, (redZone.max - redZone.min) * pxPerUnit),
            background: "rgba(239, 68, 68, 0.4)",
          }}
        />
      )}

      {/* Ticks */}
      <svg width={width} height={height} style={{ position: "absolute", inset: 0 }}>
        {ticks.map(({ y, val, major }) => {
          const tickLen = major ? 14 : 7;
          const x1 = alignRight ? width - tickLen : 0;
          const x2 = alignRight ? width : tickLen;
          return (
            <g key={`t-${val}`}>
              <line x1={x1} y1={y} x2={x2} y2={y} stroke={color} strokeWidth={major ? 1.5 : 1} />
              {major && (
                <text
                  x={alignRight ? width - tickLen - 3 : tickLen + 3}
                  y={y + 3}
                  fill={color}
                  fontSize="10"
                  textAnchor={alignRight ? "end" : "start"}
                >
                  {Math.round(val)}
                </text>
              )}
            </g>
          );
        })}
      </svg>

      {trendArrow}

      {/* Center readout box */}
      <div
        style={{
          position: "absolute",
          left: 4,
          right: 4,
          top: centerY - 11,
          height: 22,
          background: "#161B22",
          border: `1px solid ${color}`,
          borderRadius: 2,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          color: color,
          fontSize: 14,
          fontWeight: "bold",
          textShadow: "0 0 6px rgba(0,0,0,0.9)",
        }}
      >
        {valid ? Math.round(v) : "—"}
      </div>

      {/* Unit */}
      <div
        style={{
          position: "absolute",
          bottom: 2,
          left: 0,
          right: 0,
          textAlign: "center",
          fontSize: 8,
          color: "#6b7280",
        }}
      >
        {unit}
      </div>
    </div>
  );
}
