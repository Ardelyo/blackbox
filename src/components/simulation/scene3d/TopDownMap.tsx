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
  const hoverTime = usePlaybackStore((s) => s.hoverTime);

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
    const padX = (maxX - minX) * 0.08 + 100;
    const padY = (maxY - minY) * 0.08 + 100;
    return { minX: minX - padX, maxX: maxX + padX, minY: minY - padY, maxY: maxY + padY };
  }, [projected]);

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;
    const dpr = window.devicePixelRatio || 1;
    const w = container.clientWidth;
    const h = container.clientHeight;
    if (w === 0 || h === 0) return;

    canvas.width = w * dpr;
    canvas.height = h * dpr;
    canvas.style.width = `${w}px`;
    canvas.style.height = `${h}px`;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.scale(dpr, dpr);

    // Background
    ctx.fillStyle = "#0D1117";
    ctx.fillRect(0, 0, w, h);

    // Correct screen projection (North = Top y=0, South = Bottom y=h)
    const project = (x: number, y: number) => {
      const px = ((x - bounds.minX) / (bounds.maxX - bounds.minX)) * w;
      const py = (1 - (y - bounds.minY) / (bounds.maxY - bounds.minY)) * h;
      return [px, py];
    };

    // Background Grid
    ctx.strokeStyle = "#1e293b";
    ctx.lineWidth = 1;
    for (let i = 0; i <= 8; i++) {
      const x = (i / 8) * w;
      const y = (i / 8) * h;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }

    // Runway / Airport Origin
    const [rx, ry] = project(0, 0);
    ctx.fillStyle = "#334155";
    ctx.fillRect(rx - 4, ry - 25, 8, 50);
    ctx.strokeStyle = "#fbbf24";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(rx, ry - 25);
    ctx.lineTo(rx, ry + 25);
    ctx.stroke();

    // Flight trajectory lines (colored by phase)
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

    // Current Aircraft Marker
    const curSample = interpolateSample(samples, currentTime);
    if (curSample && !isNaN(curSample.lat) && !isNaN(curSample.lon)) {
      const [lx, , lz] = frame.toLocal(curSample.lat, curSample.lon, curSample.alt);
      const [px, py] = project(lx, -lz);

      // Correct forward/side vector calculation on 2D screen (North = -Y)
      const hdg = !isNaN(curSample.heading) ? curSample.heading : 0;
      const rad = (hdg * Math.PI) / 180;
      const fwd = 12;
      const side = 7;
      const cosH = Math.cos(rad);
      const sinH = Math.sin(rad);

      // Forward vector on screen (Heading 0 = North = UP -Y)
      const fx = sinH * fwd;
      const fy = -cosH * fwd;
      const sx = cosH * side;
      const sy = sinH * side;

      // Aircraft Arrow Polygon (pointing forward along heading)
      ctx.fillStyle = "#fbbf24";
      ctx.strokeStyle = "#000000";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(px + fx, py + fy); // Nose tip
      ctx.lineTo(px - fx + sx, py - fy + sy); // Right wingtip
      ctx.lineTo(px - fx * 0.5, py - fy * 0.5); // Tail notch
      ctx.lineTo(px - fx - sx, py - fy - sy); // Left wingtip
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Pulsing radar ring around aircraft
      ctx.strokeStyle = "rgba(251, 191, 36, 0.6)";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(px, py, 14 + Math.sin(performance.now() * 0.005) * 4, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Hover Marker
    if (hoverTime !== null) {
      const hoverSample = interpolateSample(samples, hoverTime);
      if (hoverSample && !isNaN(hoverSample.lat) && !isNaN(hoverSample.lon)) {
        const [lx, , lz] = frame.toLocal(hoverSample.lat, hoverSample.lon, hoverSample.alt);
        const [hx, hy] = project(lx, -lz);
        
        ctx.fillStyle = "#ffffff";
        ctx.beginPath();
        ctx.arc(hx, hy, 4, 0, Math.PI * 2);
        ctx.fill();
        
        ctx.strokeStyle = "#ffffff";
        ctx.lineWidth = 1;
        ctx.setLineDash([2, 2]);
        ctx.beginPath();
        ctx.moveTo(hx, 0);
        ctx.lineTo(hx, h);
        ctx.moveTo(0, hy);
        ctx.lineTo(w, hy);
        ctx.stroke();
        ctx.setLineDash([]);
      }
    }

    // North Arrow Compass Badge (Top Right)
    ctx.fillStyle = "#fbbf24";
    ctx.font = "bold 11px monospace";
    ctx.textAlign = "center";
    ctx.fillText("N", w - 16, 16);
    ctx.strokeStyle = "#fbbf24";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(w - 16, 20);
    ctx.lineTo(w - 16, 32);
    ctx.moveTo(w - 19, 24);
    ctx.lineTo(w - 16, 20);
    ctx.lineTo(w - 13, 24);
    ctx.stroke();
  }, [projected, phases, bounds, samples, currentTime, hoverTime, frame]);

  useEffect(() => {
    draw();
    let raf: number;
    const loop = () => {
      draw();
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [draw]);

  // Handle Resize
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => draw());
    ro.observe(el);
    return () => ro.disconnect();
  }, [draw]);

  const handleClick = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      if (projected.length === 0) return;
      const rect = e.currentTarget.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;

      let best = projected[0];
      let bestD = Infinity;
      for (const p of projected) {
        const px = ((p.x - bounds.minX) / (bounds.maxX - bounds.minX)) * rect.width;
        const py = (1 - (p.y - bounds.minY) / (bounds.maxY - bounds.minY)) * rect.height;
        const d = Math.hypot(px - x, py - y);
        if (d < bestD) {
          bestD = d;
          best = p;
        }
      }
      setCurrentTime(best.t);
    },
    [projected, bounds, setCurrentTime],
  );

  const handlePointerMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (projected.length === 0) return;
      const rect = e.currentTarget.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;

      let best = projected[0];
      let bestD = Infinity;
      for (const p of projected) {
        const px = ((p.x - bounds.minX) / (bounds.maxX - bounds.minX)) * rect.width;
        const py = (1 - (p.y - bounds.minY) / (bounds.maxY - bounds.minY)) * rect.height;
        const d = Math.hypot(px - x, py - y);
        if (d < bestD) {
          bestD = d;
          best = p;
        }
      }
      if (bestD < 20) {
        usePlaybackStore.getState().setHoverTime(best.t);
      } else {
        usePlaybackStore.getState().setHoverTime(null);
      }
    },
    [projected, bounds]
  );
  
  const handlePointerLeave = useCallback(() => {
    usePlaybackStore.getState().setHoverTime(null);
  }, []);

  return (
    <div
      ref={containerRef}
      onClick={handleClick}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      style={{
        width: "100%",
        height: "100%",
        position: "relative",
        cursor: "crosshair",
        touchAction: "none"
      }}
    >
      <canvas ref={canvasRef} />
    </div>
  );
}
