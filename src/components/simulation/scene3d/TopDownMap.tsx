"use client";

import { useMemo, useRef, useEffect, useCallback } from "react";
import type { FlightSample, FlightPhase } from "@/lib/types";
import { PHASE_COLORS } from "@/lib/simulation/phaseDetection";
import { usePlaybackStore } from "@/store/playbackStore";
import { useFlightDataStore } from "@/store/flightDataStore";
import { interpolateSample } from "@/lib/simulation/interpolation";
import { LocalFrame } from "@/lib/simulation/geodesy";

interface TopDownMapProps {
  samples: FlightSample[];
  phases: FlightPhase[];
  frame: LocalFrame;
}

/**
 * Top-down / minimap view of the flight path.
 * Renders on a canvas — click to seek.
 */
export function TopDownMap({ samples, phases, frame }: TopDownMapProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const currentTime = usePlaybackStore((s) => s.currentTime);
  const setCurrentTime = usePlaybackStore((s) => s.setCurrentTime);
  const duration = useFlightDataStore((s) => s.data?.duration ?? 0);

  // Project all samples to local XY (x = east, y = north)
  const projected = useMemo(() => {
    return samples
      .filter((s) => !isNaN(s.lat) && !isNaN(s.lon))
      .map((s) => {
        const [x, , z] = frame.toLocal(s.lat, s.lon, s.alt);
        return { x, y: -z, t: s.t, s };
      });
  }, [samples, frame]);

  const bounds = useMemo(() => {
    if (projected.length === 0) return { minX: 0, maxX: 1, minY: 0, maxY: 1 };
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (const p of projected) {
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.y > maxY) maxY = p.y;
    }
    const padX = (maxX - minX) * 0.05 + 100;
    const padY = (maxY - minY) * 0.05 + 100;
    return { minX: minX - padX, maxX: maxX + padX, minY: minY - padY, maxY: maxY + padY };
  }, [projected]);

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;
    const dpr = window.devicePixelRatio || 1;
    const w = container.clientWidth;
    const h = container.clientHeight;
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    canvas.style.width = `${w}px`;
    canvas.style.height = `${h}px`;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.scale(dpr, dpr);

    // Background
    ctx.fillStyle = "#020617";
    ctx.fillRect(0, 0, w, h);

    const project = (x: number, y: number) => {
      const px = ((x - bounds.minX) / (bounds.maxX - bounds.minX)) * w;
      const py = ((y - bounds.minY) / (bounds.maxY - bounds.minY)) * h;
      return [px, py];
    };

    // Grid
    ctx.strokeStyle = "#1f2937";
    ctx.lineWidth = 1;
    for (let i = 0; i <= 10; i++) {
      const x = (i / 10) * w;
      const y = (i / 10) * h;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }

    // Runway (at origin)
    const [rx, ry] = project(0, 0);
    ctx.fillStyle = "#1f2937";
    ctx.fillRect(rx - 3, ry - 30, 6, 60);
    ctx.strokeStyle = "#fbbf24";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(rx, ry - 30);
    ctx.lineTo(rx, ry + 30);
    ctx.stroke();

    // Phase-colored flight path
    if (projected.length > 1) {
      for (let i = 1; i < projected.length; i++) {
        const p0 = projected[i - 1];
        const p1 = projected[i];
        const phase = phases.find((ph) => p0.t >= ph.start && p0.t < ph.end);
        const color = phase ? PHASE_COLORS[phase.kind] : "#9ca3af";
        const [x0, y0] = project(p0.x, p0.y);
        const [x1, y1] = project(p1.x, p1.y);
        ctx.strokeStyle = color;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(x0, y0);
        ctx.lineTo(x1, y1);
        ctx.stroke();
      }
    }

    // Current aircraft position marker
    const curSample = interpolateSample(samples, currentTime);
    if (curSample && !isNaN(curSample.lat) && !isNaN(curSample.lon)) {
      const [lx, , lz] = frame.toLocal(curSample.lat, curSample.lon, curSample.alt);
      const [px, py] = project(lx, -lz);
      // Triangle pointing in heading direction
      const hdg = !isNaN(curSample.heading) ? curSample.heading : 0;
      const rad = (hdg * Math.PI) / 180;
      const fwd = 10;
      const side = 6;
      const cosH = Math.cos(rad);
      const sinH = Math.sin(rad);
      // North = up = -y. Heading 0 = north. So forward vector = (-sin(hdg), -cos(hdg)) in screen space.
      const fx = -sinH * fwd;
      const fy = -cosH * fwd;
      const sx = cosH * side;
      const sy = -sinH * side;
      ctx.fillStyle = "#fbbf24";
      ctx.strokeStyle = "#000";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(px + fx, py + fy);
      ctx.lineTo(px - fx + sx, py - fy + sy);
      ctx.lineTo(px - fx - sx, py - fy - sy);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Pulsing circle around aircraft
      ctx.strokeStyle = "rgba(251, 191, 36, 0.5)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(px, py, 16 + Math.sin(performance.now() * 0.005) * 4, 0, Math.PI * 2);
      ctx.stroke();
    }

    // North indicator
    ctx.fillStyle = "#fbbf24";
    ctx.font = "bold 12px monospace";
    ctx.textAlign = "center";
    ctx.fillText("N", w - 16, 16);
    ctx.strokeStyle = "#fbbf24";
    ctx.beginPath();
    ctx.moveTo(w - 16, 22);
    ctx.lineTo(w - 16, 36);
    ctx.stroke();
  }, [projected, phases, bounds, samples, currentTime, frame]);

  useEffect(() => {
    draw();
    // Animate the pulsing marker
    let raf: number;
    const loop = () => {
      draw();
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [draw]);

  const handleClick = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      if (projected.length === 0) return;
      const rect = e.currentTarget.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      // Find closest sample by projected distance
      let best = projected[0];
      let bestD = Infinity;
      for (const p of projected) {
        const [px, py] = ((p.x - bounds.minX) / (bounds.maxX - bounds.minX)) * rect.width;
        const projY = ((p.y - bounds.minY) / (bounds.maxY - bounds.minY)) * rect.height;
        const d = Math.hypot(px - x, projY - y);
        if (d < bestD) {
          bestD = d;
          best = p;
        }
      }
      setCurrentTime(best.t);
    },
    [projected, bounds, setCurrentTime],
  );

  return (
    <div
      ref={containerRef}
      onClick={handleClick}
      style={{
        width: "100%",
        height: "100%",
        position: "relative",
        cursor: "crosshair",
      }}
    >
      <canvas ref={canvasRef} />
    </div>
  );
}
