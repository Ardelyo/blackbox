"use client";

import { useMemo, useRef, useCallback } from "react";
import { usePlaybackStore } from "@/store/playbackStore";
import { useFlightDataStore } from "@/store/flightDataStore";
import { PHASE_COLORS } from "@/lib/simulation/phaseDetection";
import type { EventSeverity } from "@/lib/types";

const SPEEDS = [0.25, 0.5, 1, 2, 4, 8, 16];

const SEVERITY_COLOR: Record<EventSeverity, string> = {
  info: "#3b82f6",
  warning: "#fbbf24",
  critical: "#ef4444",
};

/** Transport controls: play/pause, speed, scrubber, event markers, time display. */
export function TransportControls() {
  const data = useFlightDataStore((s) => s.data);
  const {
    currentTime,
    isPlaying,
    playbackSpeed,
    loop,
    togglePlay,
    setPlaybackSpeed,
    setLoop,
    setCurrentTime,
  } = usePlaybackStore();

  const scrubberRef = useRef<HTMLDivElement>(null);

  const duration = data?.duration ?? 0;
  const progress = duration > 0 ? currentTime / duration : 0;

  // Format times
  const elapsedStr = formatTime(currentTime);
  const totalStr = formatTime(duration);
  const utcStr = data?.startEpochMs
    ? new Date(data.startEpochMs + currentTime * 1000).toISOString().slice(11, 19)
    : null;

  // Click-to-seek on scrubber
  const handleScrub = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      if (!scrubberRef.current || duration === 0) return;
      const rect = scrubberRef.current.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const ratio = Math.max(0, Math.min(1, x / rect.width));
      setCurrentTime(ratio * duration);
    },
    [duration, setCurrentTime],
  );

  // Step forward/backward
  const step = (delta: number) => {
    if (!data) return;
    setCurrentTime(Math.max(0, Math.min(duration, currentTime + delta)));
  };

  // Jump to next/prev event
  const events = data?.events ?? [];
  const jumpEvent = (dir: 1 | -1) => {
    if (events.length === 0) return;
    const target = dir === 1
      ? events.find((ev) => ev.t > currentTime + 0.5)
      : [...events].reverse().find((ev) => ev.t < currentTime - 0.5);
    if (target) setCurrentTime(target.t);
  };

  // Active phase label
  const activePhase = useMemo(() => {
    if (!data) return null;
    return data.phases.find((p) => currentTime >= p.start && currentTime < p.end) ?? null;
  }, [data, currentTime]);

  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        gap: 8,
        padding: "6px 12px",
        background: "#0a0e14",
        borderTop: "1px solid #1f2937",
        fontFamily: "monospace",
        fontSize: 11,
        color: "#e5e7eb",
      }}
    >
      {/* Time display */}
      <div style={{ minWidth: 100, color: "#fbbf24", fontSize: 13, fontWeight: "bold" }}>
        {elapsedStr} <span style={{ color: "#6b7280", fontWeight: "normal" }}>/ {totalStr}</span>
      </div>
      {utcStr && (
        <div style={{ color: "#9ca3af", fontSize: 10 }}>
          UTC {utcStr}
        </div>
      )}

      {/* Transport buttons */}
      <button
        onClick={() => jumpEvent(-1)}
        disabled={events.length === 0}
        title="Previous event"
        style={btnStyle}
      >
        ⏮
      </button>
      <button onClick={() => step(-1)} title="Step back 1s" style={btnStyle}>
        ◀
      </button>
      <button
        onClick={togglePlay}
        disabled={!data}
        title={isPlaying ? "Pause" : "Play"}
        style={{ ...btnStyle, background: isPlaying ? "#fbbf24" : "#1f2937", color: isPlaying ? "#000" : "#fbbf24", borderColor: "#fbbf24", width: 36, height: 36, fontSize: 16 }}
      >
        {isPlaying ? "⏸" : "▶"}
      </button>
      <button onClick={() => step(1)} title="Step forward 1s" style={btnStyle}>
        ▶
      </button>
      <button
        onClick={() => jumpEvent(1)}
        disabled={events.length === 0}
        title="Next event"
        style={btnStyle}
      >
        ⏭
      </button>

      {/* Scrubber */}
      <div
        ref={scrubberRef}
        onClick={handleScrub}
        style={{
          flex: 1,
          position: "relative",
          height: 32,
          background: "#020617",
          border: "1px solid #1f2937",
          borderRadius: 4,
          cursor: "pointer",
          overflow: "hidden",
        }}
      >
        {/* Phase bands */}
        {data?.phases.map((p, i) => (
          <div
            key={`ph-${i}`}
            style={{
              position: "absolute",
              left: `${(p.start / duration) * 100}%`,
              width: `${((p.end - p.start) / duration) * 100}%`,
              top: 0,
              bottom: 0,
              background: PHASE_COLORS[p.kind] + "33",
              borderRight: `1px solid ${PHASE_COLORS[p.kind]}66`,
            }}
          />
        ))}

        {/* Progress fill */}
        <div
          style={{
            position: "absolute",
            left: 0,
            top: 0,
            bottom: 0,
            width: `${progress * 100}%`,
            background: "linear-gradient(90deg, rgba(251,191,36,0.2), rgba(251,191,36,0.4))",
          }}
        />

        {/* Event markers */}
        {data?.events.map((ev) => (
          <div
            key={ev.id}
            title={`${formatTime(ev.t)} — ${ev.label}`}
            onClick={(e) => {
              e.stopPropagation();
              setCurrentTime(ev.t);
            }}
            style={{
              position: "absolute",
              left: `${(ev.t / duration) * 100}%`,
              top: 2,
              bottom: 2,
              width: 2,
              background: SEVERITY_COLOR[ev.severity],
              cursor: "pointer",
            }}
          />
        ))}

        {/* Playhead */}
        <div
          style={{
            position: "absolute",
            left: `${progress * 100}%`,
            top: -2,
            bottom: -2,
            width: 2,
            background: "#fbbf24",
            boxShadow: "0 0 4px #fbbf24",
          }}
        >
          <div
            style={{
              position: "absolute",
              top: 0,
              left: -5,
              width: 12,
              height: 12,
              background: "#fbbf24",
              borderRadius: "50%",
            }}
          />
        </div>

        {/* Active phase label */}
        {activePhase && (
          <div
            style={{
              position: "absolute",
              top: 2,
              left: 4,
              fontSize: 9,
              color: PHASE_COLORS[activePhase.kind],
              textShadow: "0 0 4px rgba(0,0,0,0.9)",
              pointerEvents: "none",
            }}
          >
            {activePhase.label.toUpperCase()}
          </div>
        )}
      </div>

      {/* Speed selector */}
      <div style={{ display: "flex", gap: 2, alignItems: "center" }}>
        {SPEEDS.map((s) => (
          <button
            key={s}
            onClick={() => setPlaybackSpeed(s)}
            style={{
              padding: "4px 6px",
              fontSize: 10,
              background: playbackSpeed === s ? "#fbbf24" : "#1f2937",
              color: playbackSpeed === s ? "#000" : "#9ca3af",
              border: "1px solid #374151",
              borderRadius: 3,
              cursor: "pointer",
              fontFamily: "monospace",
            }}
          >
            {s}x
          </button>
        ))}
      </div>

      {/* Loop toggle */}
      <button
        onClick={() => setLoop(!loop)}
        title="Loop"
        style={{
          ...btnStyle,
          background: loop ? "#10b981" : "#1f2937",
          color: loop ? "#000" : "#9ca3af",
          borderColor: loop ? "#10b981" : "#374151",
        }}
      >
        ↻
      </button>
    </div>
  );
}

const btnStyle: React.CSSProperties = {
  padding: "4px 8px",
  background: "#1f2937",
  color: "#e5e7eb",
  border: "1px solid #374151",
  borderRadius: 3,
  cursor: "pointer",
  fontFamily: "monospace",
  fontSize: 12,
  minWidth: 28,
  height: 28,
};

function formatTime(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = Math.floor(seconds % 60);
  if (h > 0) return `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}
