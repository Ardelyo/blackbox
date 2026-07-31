"use client";

interface ArcGaugeProps {
  value: number;
  min: number;
  max: number;
  label: string;
  unit?: string;
  /** Optional redline threshold. */
  redline?: number;
  size?: number;
  color?: string;
}

/**
 * Semi-circular arc gauge — used for engine N1, EGT, etc.
 * Needle sweeps from -90° (min) to +90° (max).
 */
export function ArcGauge({
  value,
  min,
  max,
  label,
  unit = "%",
  redline,
  size = 100,
  color = "#00ff88",
}: ArcGaugeProps) {
  const valid = !isNaN(value);
  const v = valid ? Math.max(min, Math.min(max, value)) : min;
  const range = max - min;
  const ratio = (v - min) / range;
  const angle = -90 + ratio * 180; // -90..90

  const cx = size / 2;
  const cy = size * 0.7;
  const r = size * 0.4;

  // Arc path
  const arcStart = polarToCartesian(cx, cy, r, -90);
  const arcEnd = polarToCartesian(cx, cy, r, 90);
  const arcPath = `M ${arcStart.x} ${arcStart.y} A ${r} ${r} 0 0 1 ${arcEnd.x} ${arcEnd.y}`;

  // Redline arc segment
  let redlinePath: string | null = null;
  if (redline !== undefined && redline > min && redline < max) {
    const redRatio = (redline - min) / range;
    const redAngleStart = -90 + redRatio * 180;
    const redStart = polarToCartesian(cx, cy, r, redAngleStart);
    redlinePath = `M ${redStart.x} ${redStart.y} A ${r} ${r} 0 0 1 ${arcEnd.x} ${arcEnd.y}`;
  }

  // Needle endpoint
  const needleEnd = polarToCartesian(cx, cy, r - 4, angle);

  // Tick marks
  const ticks: React.ReactNode[] = [];
  for (let i = 0; i <= 10; i++) {
    const tickAngle = -90 + (i / 10) * 180;
    const tickRatio = i / 10;
    const tickVal = min + tickRatio * range;
    const major = i % 2 === 0;
    const outer = polarToCartesian(cx, cy, r, tickAngle);
    const inner = polarToCartesian(cx, cy, r - (major ? 8 : 4), tickAngle);
    ticks.push(
      <line
        key={`t-${i}`}
        x1={outer.x}
        y1={outer.y}
        x2={inner.x}
        y2={inner.y}
        stroke="#9ca3af"
        strokeWidth={major ? 1.5 : 0.8}
      />,
    );
    if (major) {
      const labelP = polarToCartesian(cx, cy, r - 16, tickAngle);
      ticks.push(
        <text
          key={`tl-${i}`}
          x={labelP.x}
          y={labelP.y + 3}
          fill="#9ca3af"
          fontSize="7"
          textAnchor="middle"
        >
          {Math.round(tickVal)}
        </text>,
      );
    }
  }

  return (
    <div
      style={{
        width: size,
        height: size * 0.85,
        position: "relative",
        background: "#0D1117",
        border: "1px solid #1F2937",
        borderRadius: 4,
        fontFamily: "monospace",
      }}
    >
      <svg width={size} height={size * 0.85}>
        {/* Label */}
        <text
          x={cx}
          y={12}
          fill="#9ca3af"
          fontSize="9"
          textAnchor="middle"
          letterSpacing={1}
        >
          {label}
        </text>
        {/* Background arc */}
        <path d={arcPath} stroke="#1f2937" strokeWidth={3} fill="none" strokeLinecap="round" />
        {/* Redline arc */}
        {redlinePath && (
          <path d={redlinePath} stroke="#ef4444" strokeWidth={3} fill="none" strokeLinecap="round" />
        )}
        {/* Value arc (filled up to current value) */}
        {valid && (() => {
          const valEnd = polarToCartesian(cx, cy, r, angle);
          const valPath = `M ${arcStart.x} ${arcStart.y} A ${r} ${r} 0 0 1 ${valEnd.x} ${valEnd.y}`;
          return (
            <path
              d={valPath}
              stroke={color}
              strokeWidth={3}
              fill="none"
              strokeLinecap="round"
            />
          );
        })()}
        {/* Ticks */}
        {ticks}
        {/* Needle */}
        {valid && (
          <line
            x1={cx}
            y1={cy}
            x2={needleEnd.x}
            y2={needleEnd.y}
            stroke={color}
            strokeWidth={2}
          />
        )}
        <circle cx={cx} cy={cy} r={3} fill={color} />
        {/* Value text */}
        <text
          x={cx}
          y={cy + 18}
          fill={color}
          fontSize="13"
          fontWeight="bold"
          textAnchor="middle"
        >
          {valid ? Math.round(v) : "—"}
        </text>
        {unit && (
          <text
            x={cx}
            y={cy + 27}
            fill="#6b7280"
            fontSize="7"
            textAnchor="middle"
          >
            {unit}
          </text>
        )}
      </svg>
    </div>
  );
}

function polarToCartesian(cx: number, cy: number, r: number, angleDeg: number) {
  const rad = (angleDeg - 90) * Math.PI / 180;
  return {
    x: cx + r * Math.cos(rad),
    y: cy + r * Math.sin(rad),
  };
}
