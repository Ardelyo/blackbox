"use client";

interface HeadingCompassProps {
  heading: number;
  size?: number;
}

/**
 * Horizontal heading compass arc — like the bottom strip of a PFD.
 * Shows a rotating compass card with the current heading at the top center.
 */
export function HeadingCompass({ heading, size = 220 }: HeadingCompassProps) {
  const valid = !isNaN(heading);
  const h = valid ? heading : 0;
  const width = size;
  const height = 60;

  // The compass shows ~90 degrees of arc centered on current heading.
  const visibleRange = 90; // degrees visible
  const pxPerDeg = width / visibleRange;

  // Tick marks every 10°, labels every 30°
  const ticks: { x: number; deg: number; major: boolean; label?: string }[] = [];
  const startDeg = Math.floor((h - visibleRange / 2) / 10) * 10;
  const endDeg = Math.ceil((h + visibleRange / 2) / 10) * 10;
  for (let d = startDeg; d <= endDeg; d += 10) {
    const normDeg = ((d % 360) + 360) % 360;
    const x = (d - h) * pxPerDeg + width / 2;
    if (x < -10 || x > width + 10) continue;
    let label: string | undefined;
    if (normDeg % 30 === 0) {
      label = normDeg === 0 ? "N" : normDeg === 90 ? "E" : normDeg === 180 ? "S" : normDeg === 270 ? "W" : String(normDeg).padStart(3, "0");
    }
    ticks.push({ x, deg: normDeg, major: normDeg % 30 === 0, label });
  }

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
      <svg width={width} height={height} style={{ position: "absolute", inset: 0 }}>
        {/* Background */}
        <rect x={0} y={0} width={width} height={height} fill="#0D1117" />

        {/* Ticks */}
        {ticks.map((t, i) => (
          <g key={`h-${i}`}>
            <line
              x1={t.x}
              y1={t.major ? 8 : 16}
              x2={t.x}
              y2={t.major ? 32 : 26}
              stroke="#9ca3af"
              strokeWidth={t.major ? 1.5 : 1}
            />
            {t.label && (
              <text
                x={t.x}
                y={t.major ? (t.label.length === 1 ? 50 : 46) : 44}
                fill={t.label.length === 1 ? "#fbbf24" : "#ffffff"}
                fontSize={t.label.length === 1 ? 14 : 10}
                fontWeight={t.label.length === 1 ? "bold" : "normal"}
                textAnchor="middle"
              >
                {t.label}
              </text>
            )}
          </g>
        ))}

        {/* Center pointer triangle */}
        <polygon
          points={`${width / 2},4 ${width / 2 - 6},0 ${width / 2 + 6},0`}
          fill="#ffffff"
        />
        <line x1={width / 2} y1={4} x2={width / 2} y2={height - 6} stroke="#ffffff" strokeWidth={1} strokeDasharray="2,2" opacity={0.5} />
      </svg>

      {/* Current heading readout */}
      <div
        style={{
          position: "absolute",
          top: 32,
          left: "50%",
          transform: "translateX(-50%)",
          background: "#161B22",
          border: "1px solid #ffffff",
          color: "#ffffff",
          fontSize: 13,
          fontWeight: "bold",
          padding: "0 8px",
          borderRadius: 2,
          minWidth: 48,
          textAlign: "center",
        }}
      >
        {valid ? String(Math.round(h)).padStart(3, "0") : "—"}
      </div>
    </div>
  );
}
