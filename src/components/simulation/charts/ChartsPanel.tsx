"use client";

import { useMemo, useRef, useEffect, useCallback } from "react";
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
  { key: "alt", label: "Altitude", color: "#fbbf24", unit: "ft", yMin: 0 },
  { key: "radioAlt", label: "Radio Alt", color: "#f87171", unit: "ft" },
  { key: "ias", label: "Airspeed", color: "#34d399", unit: "kt" },
  { key: "vs", label: "Vert Speed", color: "#60a5fa", unit: "fpm" },
  { key: "n1_1", label: "N1 L", color: "#a78bfa", unit: "%" },
  { key: "pitch", label: "Pitch", color: "#fb923c", unit: "°" },
  { key: "roll", label: "Roll", color: "#22d3ee", unit: "°" },
];

interface StripChartProps {
  series: SeriesConfig;
  samples: FlightSample[];
  phases: FlightPhase[];
  duration: number;
  currentTime: number;
  hoverTime: number | null;
  height: number;
}

/** A single strip chart drawn on a canvas. */
function StripChart({ series, samples, phases, duration, currentTime, hoverTime, height }: StripChartProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  // Downsample for performance
  const dsSamples = useMemo(() => downsample(samples, 1500), [samples]);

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
    ctx.fillStyle = "#020617";
    ctx.fillRect(0, 0, w, h);

    // Phase bands
    for (const p of phases) {
      const x1 = padL + (p.start / duration) * plotW;
      const x2 = padL + (p.end / duration) * plotW;
      ctx.fillStyle = PHASE_COLORS[p.kind] + "22"; // alpha
      ctx.fillRect(x1, padT, x2 - x1, plotH);
    }

    // Grid + Y axis labels
    ctx.strokeStyle = "#1f2937";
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
      const t = (i / xTicks) * duration;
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
      const x = padL + (s.t / duration) * plotW;
      const y = padT + (1 - (v - yMin) / (yMax - yMin)) * plotH;
      if (!started) {
        ctx.moveTo(x, y);
        started = true;
      } else {
        ctx.lineTo(x, y);
      }
    }
    ctx.stroke();

    // Fill below the line (subtle gradient)
    ctx.lineTo(padL + plotW, padT + plotH);
    ctx.lineTo(padL, padT + plotH);
    ctx.closePath();
    ctx.fillStyle = series.color + "11";
    ctx.fill();

    // Current time cursor
    const cursorX = padL + (currentTime / duration) * plotW;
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
    if (curSample) {
      const v = curSample[series.key] as number;
      if (!isNaN(v)) {
        const x = padL + (curSample.t / duration) * plotW;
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

    // Label (top-left)
    ctx.fillStyle = series.color;
    ctx.font = "bold 10px monospace";
    ctx.textAlign = "left";
    ctx.fillText(`${series.label} (${series.unit})`, 4, 10);
  
    // Hover crosshair
    if (hoverTime !== null) {
      const hx = padL + (hoverTime / duration) * plotW;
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
      if (hoverSample) {
        const v = hoverSample[series.key] as number;
        if (!isNaN(v)) {
          const hy = padT + (1 - (v - yMin) / (yMax - yMin)) * plotH;
          ctx.fillStyle = "#ffffff";
          ctx.beginPath();
          ctx.arc(hx, hy, 2.5, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
  }, [dsSamples, phases, duration, currentTime, hoverTime, series, yMin, yMax, height]);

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
        const t = ((x - padL) / plotW) * duration;
        usePlaybackStore.getState().setHoverTime(Math.max(0, Math.min(duration, t)));
      } else {
        usePlaybackStore.getState().setHoverTime(null);
      }
    },
    [duration]
  );
  
  const handlePointerLeave = useCallback(() => {
    usePlaybackStore.getState().setHoverTime(null);
  }, []);

  const handleClick = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      const rect = e.currentTarget.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const padL = 44;
      const padR = 8;
      const plotW = rect.width - padL - padR;
      const t = ((x - padL) / plotW) * duration;
      usePlaybackStore.getState().setCurrentTime(Math.max(0, Math.min(duration, t)));
    },
    [duration],
  );

  return (
    <div
      ref={containerRef}
      onClick={handleClick}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      style={{ position: "relative", width: "100%", height, cursor: "crosshair" }}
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
  const currentTime = usePlaybackStore((s) => s.currentTime);
  const hoverTime = usePlaybackStore((s) => s.hoverTime);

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
        background: "#0a0e14",
        height: "100%",
        overflowY: "auto",
      }}
    >
      {/* Phase legend */}
      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          gap: 8,
          fontSize: 9,
          fontFamily: "monospace",
          color: "#9ca3af",
          marginBottom: 2,
        }}
      >
        {Object.entries(PHASE_COLORS).map(([kind, color]) => (
          <div key={kind} style={{ display: "flex", alignItems: "center", gap: 3 }}>
            <span style={{ display: "inline-block", width: 10, height: 10, background: color, opacity: 0.5 }} />
            <span>{kind}</span>
          </div>
        ))}
      </div>

      {SERIES.map((s) => (
        <StripChart
          key={s.key}
          series={s}
          samples={data.samples}
          phases={data.phases}
          duration={data.duration}
          currentTime={currentTime}
          hoverTime={hoverTime}
          height={90}
        />
      ))}
    </div>
  );
}
