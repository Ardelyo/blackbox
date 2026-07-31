"use client";

import { useMemo, useRef, useEffect, useCallback, useState } from "react";
import type { FlightSample, FlightPhase } from "@/lib/types";
import { PHASE_COLORS } from "@/lib/simulation/phaseDetection";
import { downsample } from "@/lib/simulation/interpolation";
import { usePlaybackStore } from "@/store/playbackStore";
import { useFlightDataStore } from "@/store/flightDataStore";

interface SeriesConfig {
  key: keyof FlightSample;
  label: string;
  color: string;
  unit: string;
  /** Optional Y-axis range; auto if omitted. */
  yMin?: number;
  yMax?: number;
}

const SERIES: SeriesConfig[] = [
  { key: "alt", label: "Altitude", color: "#ffffff", unit: "ft", yMin: 0 },
  { key: "radioAlt", label: "Radio Alt", color: "#ffffff", unit: "ft" },
  { key: "ias", label: "Airspeed", color: "#ffffff", unit: "kt" },
  { key: "vs", label: "Vert Speed", color: "#ffffff", unit: "fpm" },
  { key: "n1_1", label: "N1 L", color: "#ffffff", unit: "%" },
  { key: "pitch", label: "Pitch", color: "#ffffff", unit: "°" },
  { key: "roll", label: "Roll", color: "#ffffff", unit: "°" },
];

interface StripChartProps {
  series: SeriesConfig;
  samples: FlightSample[];
  comparisonSamples?: FlightSample[];
  phases: FlightPhase[];
  duration: number;
  currentTime: number;
  hoverTime: number | null;
  zoomRange: [number, number] | null;
  height: number;
}

/** A single strip chart drawn on a canvas. */
function StripChart({ series, samples, comparisonSamples, phases, duration, currentTime, hoverTime, zoomRange, height }: StripChartProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  
  const [brushStart, setBrushStart] = useState<number | null>(null);

  // Downsample for performance
  const visibleSamples = useMemo(() => {
    if (!zoomRange) return samples;
    return samples.filter(s => s.t >= zoomRange[0] && s.t <= zoomRange[1]);
  }, [samples, zoomRange]);
  
  const dsSamples = useMemo(() => downsample(visibleSamples, 1500), [visibleSamples]);

  // Compute time bounds
  const viewStart = zoomRange ? zoomRange[0] : 0;
  const viewEnd = zoomRange ? zoomRange[1] : duration;
  const viewDuration = viewEnd - viewStart;

  // Compute Y range
  const { yMin, yMax } = useMemo(() => {
    if (series.yMin !== undefined && series.yMax !== undefined) {
      return { yMin: series.yMin, yMax: series.yMax };
    }
    let lo = Infinity;
    let hi = -Infinity;
    for (const s of dsSamples) {
      const v = s[series.key] as number;
      if (!isNaN(v)) {
        if (v < lo) lo = v;
        if (v > hi) hi = v;
      }
    }
    if (!isFinite(lo)) return { yMin: 0, yMax: 1 };
    const pad = (hi - lo) * 0.1 || 1;
    return {
      yMin: series.yMin !== undefined ? series.yMin : lo - pad,
      yMax: series.yMax !== undefined ? series.yMax : hi + pad,
    };
  }, [dsSamples, series]);

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;
    const dpr = window.devicePixelRatio || 1;
    const w = container.clientWidth;
    const h = height;
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    canvas.style.width = `${w}px`;
    canvas.style.height = `${h}px`;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, w, h);

    const padL = 44;
    const padR = 8;
    const padT = 14;
    const padB = 16;
    const plotW = w - padL - padR;
    const plotH = h - padT - padB;

    // Background
    ctx.fillStyle = "#0D1117";
    ctx.fillRect(0, 0, w, h);

    // Phase bands
    for (const p of phases) {
      if (p.end <= viewStart || p.start >= viewEnd) continue;
      const pStart = Math.max(viewStart, p.start);
      const pEnd = Math.min(viewEnd, p.end);
      const x1 = padL + ((pStart - viewStart) / viewDuration) * plotW;
      const x2 = padL + ((pEnd - viewStart) / viewDuration) * plotW;
      ctx.fillStyle = PHASE_COLORS[p.kind] + "22"; // alpha
      ctx.fillRect(x1, padT, x2 - x1, plotH);
    }

    // Grid + Y axis labels
    ctx.strokeStyle = "#1F2937";
    ctx.fillStyle = "#6b7280";
    ctx.font = "9px monospace";
    ctx.lineWidth = 1;
    const yTicks = 4;
    for (let i = 0; i <= yTicks; i++) {
      const y = padT + (i / yTicks) * plotH;
      ctx.beginPath();
      ctx.moveTo(padL, y);
      ctx.lineTo(padL + plotW, y);
      ctx.stroke();
      const val = yMax - (i / yTicks) * (yMax - yMin);
      ctx.textAlign = "right";
      ctx.fillText(formatNum(val), padL - 4, y + 3);
    }

    // X axis labels (a few time ticks)
    const xTicks = 6;
    ctx.textAlign = "center";
    for (let i = 0; i <= xTicks; i++) {
      const x = padL + (i / xTicks) * plotW;
      const t = viewStart + (i / xTicks) * viewDuration;
      ctx.fillText(formatTime(t), x, h - 4);
    }

    // Series line
    ctx.strokeStyle = series.color;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    let started = false;
    for (const s of dsSamples) {
      const v = s[series.key] as number;
      if (isNaN(v)) {
        started = false;
        continue;
      }
      const x = padL + ((s.t - viewStart) / viewDuration) * plotW;
      const y = padT + (1 - (v - yMin) / (yMax - yMin)) * plotH;
      if (!started) {
        ctx.moveTo(x, y);
        started = true;
      } else {
        ctx.lineTo(x, y);
      }
    }
    ctx.stroke();

    // Comparison series line (magenta dashed)
    if (comparisonSamples && comparisonSamples.length > 0) {
      ctx.strokeStyle = "#d946ef"; // avionic-fms (magenta)
      ctx.lineWidth = 1.2;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      let compStarted = false;
      for (const s of comparisonSamples) {
        if (s.t < viewStart || s.t > viewEnd) continue;
        const v = s[series.key] as number;
        if (isNaN(v)) {
          compStarted = false;
          continue;
        }
        const x = padL + ((s.t - viewStart) / viewDuration) * plotW;
        const y = padT + (1 - (v - yMin) / (yMax - yMin)) * plotH;
        if (!compStarted) {
          ctx.moveTo(x, y);
          compStarted = true;
        } else {
          ctx.lineTo(x, y);
        }
      }
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Fill below the line (subtle gradient)
    ctx.lineTo(padL + plotW, padT + plotH);
    ctx.lineTo(padL, padT + plotH);
    ctx.closePath();
    ctx.fillStyle = series.color + "11";
    ctx.fill();

    // Current time cursor
    if (currentTime >= viewStart && currentTime <= viewEnd) {
      const cursorX = padL + ((currentTime - viewStart) / viewDuration) * plotW;
      ctx.strokeStyle = "#ef4444";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(cursorX, padT);
      ctx.lineTo(cursorX, padT + plotH);
      ctx.stroke();

      // Current value dot + label
      const curSample = dsSamples.length > 0
        ? dsSamples.reduce((best, s) => {
            const v = s[series.key] as number;
            if (isNaN(v)) return best;
            if (Math.abs(s.t - currentTime) < Math.abs(best.t - currentTime)) return s;
            return best;
          }, dsSamples[0])
        : null;
      if (curSample && Math.abs(curSample.t - currentTime) < viewDuration * 0.1) {
        const v = curSample[series.key] as number;
        if (!isNaN(v)) {
          const x = padL + ((curSample.t - viewStart) / viewDuration) * plotW;
          const y = padT + (1 - (v - yMin) / (yMax - yMin)) * plotH;
          ctx.fillStyle = series.color;
          ctx.beginPath();
          ctx.arc(x, y, 3, 0, Math.PI * 2);
          ctx.fill();
          // Value label box
          const txt = formatNum(v);
          ctx.font = "bold 10px monospace";
          const tw = ctx.measureText(txt).width;
          ctx.fillStyle = "#000";
          ctx.fillRect(cursorX + 4, y - 8, tw + 8, 14);
          ctx.fillStyle = series.color;
          ctx.fillText(txt, cursorX + 8, y + 2);
        }
      }
    }

    // Label (top-left)
    ctx.fillStyle = series.color;
    ctx.font = "bold 10px monospace";
    ctx.textAlign = "left";
    ctx.fillText(`${series.label} (${series.unit})`, 4, 10);
  
    // Hover crosshair
    if (hoverTime !== null && hoverTime >= viewStart && hoverTime <= viewEnd) {
      const hx = padL + ((hoverTime - viewStart) / viewDuration) * plotW;
      ctx.strokeStyle = "#ffffff44";
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(hx, padT);
      ctx.lineTo(hx, padT + plotH);
      ctx.stroke();
      ctx.setLineDash([]);
      
      const hoverSample = dsSamples.length > 0
        ? dsSamples.reduce((best, s) => {
            const v = s[series.key] as number;
            if (isNaN(v)) return best;
            if (Math.abs(s.t - hoverTime) < Math.abs(best.t - hoverTime)) return s;
            return best;
          }, dsSamples[0])
        : null;
      if (hoverSample && Math.abs(hoverSample.t - hoverTime) < viewDuration * 0.1) {
        const v = hoverSample[series.key] as number;
        if (!isNaN(v)) {
          const hy = padT + (1 - (v - yMin) / (yMax - yMin)) * plotH;
          ctx.fillStyle = "#ffffff";
          ctx.beginPath();
          ctx.arc(hx, hy, 2.5, 0, Math.PI * 2);
          ctx.fill();
          
          // Hover label
          const txt = formatNum(v);
          ctx.font = "10px monospace";
          ctx.fillStyle = "#ffffff";
          ctx.textAlign = "right";
          ctx.fillText(txt, hx - 4, hy - 4);
        }
      }
    }
    
    // Brush Selection
    if (brushStart !== null && hoverTime !== null) {
      const bx1 = padL + ((Math.min(brushStart, hoverTime) - viewStart) / viewDuration) * plotW;
      const bx2 = padL + ((Math.max(brushStart, hoverTime) - viewStart) / viewDuration) * plotW;
      ctx.fillStyle = "rgba(6, 182, 212, 0.2)"; // avionic-selected
      ctx.fillRect(bx1, padT, bx2 - bx1, plotH);
    }
  }, [dsSamples, phases, duration, currentTime, hoverTime, series, yMin, yMax, height, viewStart, viewEnd, viewDuration, brushStart]);

  useEffect(() => {
    draw();
  }, [draw]);

  // Click-to-seek
  
  const handlePointerMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      const rect = e.currentTarget.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const padL = 44;
      const padR = 8;
      const plotW = rect.width - padL - padR;
      if (x >= padL && x <= rect.width - padR) {
        const t = viewStart + ((x - padL) / plotW) * viewDuration;
        usePlaybackStore.getState().setHoverTime(Math.max(viewStart, Math.min(viewEnd, t)));
      } else {
        usePlaybackStore.getState().setHoverTime(null);
      }
    },
    [viewStart, viewEnd, viewDuration]
  );
  
  const handlePointerLeave = useCallback(() => {
    usePlaybackStore.getState().setHoverTime(null);
    setBrushStart(null);
  }, []);

  const handlePointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      const rect = e.currentTarget.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const padL = 44;
      const padR = 8;
      const plotW = rect.width - padL - padR;
      if (x >= padL && x <= rect.width - padR) {
        const t = viewStart + ((x - padL) / plotW) * viewDuration;
        setBrushStart(Math.max(viewStart, Math.min(viewEnd, t)));
        e.currentTarget.setPointerCapture(e.pointerId);
      }
    },
    [viewStart, viewEnd, viewDuration]
  );

  const handlePointerUp = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      e.currentTarget.releasePointerCapture(e.pointerId);
      if (brushStart !== null && hoverTime !== null) {
        const start = Math.min(brushStart, hoverTime);
        const end = Math.max(brushStart, hoverTime);
        // If selection is greater than 2 seconds, zoom in
        if (end - start > 2) {
          usePlaybackStore.getState().setZoomRange([start, end]);
        } else {
          // It was just a click
          usePlaybackStore.getState().setCurrentTime(start);
        }
      }
      setBrushStart(null);
    },
    [brushStart, hoverTime]
  );

  return (
    <div
      ref={containerRef}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerLeave={handlePointerLeave}
      style={{ position: "relative", width: "100%", height, cursor: "crosshair", touchAction: "none" }}
    >
      <canvas ref={canvasRef} />
    </div>
  );
}

function formatNum(v: number): string {
  if (Math.abs(v) >= 1000) return (v / 1000).toFixed(1) + "k";
  if (Math.abs(v) >= 100) return Math.round(v).toString();
  if (Math.abs(v) >= 10) return v.toFixed(0);
  return v.toFixed(1);
}

function formatTime(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${String(s).padStart(2, "0")}`;
}

export function ChartsPanel() {
  const data = useFlightDataStore((s) => s.data);
  const comparisonData = useFlightDataStore((s) => s.comparisonData);
  const currentTime = usePlaybackStore((s) => s.currentTime);
  const hoverTime = usePlaybackStore((s) => s.hoverTime);
  const zoomRange = usePlaybackStore((s) => s.zoomRange);
  const setZoomRange = usePlaybackStore((s) => s.setZoomRange);

  if (!data) {
    return (
      <div style={{ padding: 16, color: "#6b7280", fontFamily: "monospace" }}>
        No flight data loaded.
      </div>
    );
  }

  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        gap: 4,
        padding: 8,
        background: "transparent",
        height: "100%",
        overflowY: "auto",
      }}
    >
      {/* Phase legend and controls */}
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          marginBottom: 2,
        }}
      >
        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            gap: 8,
            fontSize: 9,
            fontFamily: "monospace",
            color: "#9ca3af",
          }}
        >
          {Object.entries(PHASE_COLORS).map(([kind, color]) => (
            <div key={kind} style={{ display: "flex", alignItems: "center", gap: 3 }}>
              <span style={{ display: "inline-block", width: 10, height: 10, background: color, opacity: 0.5 }} />
              <span>{kind}</span>
            </div>
          ))}
        </div>
        
        {zoomRange && (
          <button
            onClick={() => setZoomRange(null)}
            style={{
              fontSize: 9,
              fontFamily: "monospace",
              padding: "2px 8px",
              background: "#1F2937",
              color: "#ffffff",
              border: "1px solid #374151",
              borderRadius: 4,
              cursor: "pointer",
            }}
          >
            RESET ZOOM
          </button>
        )}
      </div>

      {SERIES.map((s) => (
        <StripChart
          key={s.key}
          series={s}
          samples={data.samples}
          comparisonSamples={comparisonData?.samples}
          phases={data.phases}
          duration={data.duration}
          currentTime={currentTime}
          hoverTime={hoverTime}
          zoomRange={zoomRange}
          height={90}
        />
      ))}
    </div>
  );
}
