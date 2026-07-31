"use client";

import { useMemo, useRef, useCallback } from "react";
import { usePlaybackStore } from "@/store/playbackStore";
import { useFlightDataStore } from "@/store/flightDataStore";
import { PHASE_COLORS } from "@/lib/simulation/phaseDetection";
import type { EventSeverity } from "@/lib/types";

import { Play, Pause, FastForward, Rewind, Repeat, SkipBack, StepBack, StepForward, SkipForward } from "lucide-react";

const SPEEDS = [0.25, 0.5, 1, 2, 4, 8, 16];

const SEVERITY_COLOR: Record<EventSeverity, string> = {
  info: "#06b6d4",     // cyan
  warning: "#fbbf24",  // amber
  critical: "#ef4444", // red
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

  const hoverTime = usePlaybackStore((s) => s.hoverTime);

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

  const handlePointerMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (!scrubberRef.current || duration === 0) return;
      const rect = scrubberRef.current.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const ratio = Math.max(0, Math.min(1, x / rect.width));
      usePlaybackStore.getState().setHoverTime(ratio * duration);
    },
    [duration]
  );
  
  const handlePointerLeave = useCallback(() => {
    usePlaybackStore.getState().setHoverTime(null);
  }, []);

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
      className="flex items-center gap-3 px-4 py-2 bg-avionic-header border-t border-avionic-active text-avionic-current font-mono text-xs z-20"
    >
      {/* Time display */}
      <div className="min-w-[120px] flex flex-col justify-center">
        <div className="text-avionic-current font-bold text-sm tracking-wider">
          {elapsedStr} <span className="text-gray-500 font-medium text-xs">/ {totalStr}</span>
        </div>
        {utcStr && (
          <div className="text-gray-400 text-[9px] tracking-widest mt-0.5">
            UTC {utcStr}
          </div>
        )}
      </div>

      {/* Transport buttons */}
      <div className="flex items-center gap-1.5 bg-avionic-panel p-1 rounded border border-avionic-active">
        <button onClick={() => jumpEvent(-1)} disabled={events.length === 0} title="Previous event" className="transport-btn">
          <SkipBack size={14} />
        </button>
        <button onClick={() => step(-1)} title="Step back 1s" className="transport-btn">
          <StepBack size={14} />
        </button>
        <button
          onClick={togglePlay}
          disabled={!data}
          title={isPlaying ? "Pause" : "Play"}
          className={`flex items-center justify-center w-10 h-7 rounded transition-all border ${
            isPlaying 
              ? "bg-avionic-normal/20 text-avionic-normal border-avionic-normal/50 shadow-inner" 
              : "bg-avionic-bg text-gray-400 border-avionic-active hover:bg-avionic-active"
          }`}
        >
          {isPlaying ? <Pause size={16} fill="currentColor" /> : <Play size={16} fill="currentColor" className="ml-0.5" />}
        </button>
        <button onClick={() => step(1)} title="Step forward 1s" className="transport-btn">
          <StepForward size={14} />
        </button>
        <button onClick={() => jumpEvent(1)} disabled={events.length === 0} title="Next event" className="transport-btn">
          <SkipForward size={14} />
        </button>
      </div>

      {/* Scrubber */}
      <div
        ref={scrubberRef}
        onClick={handleScrub}
        onPointerMove={handlePointerMove}
        onPointerLeave={handlePointerLeave}
        className="flex-1 relative h-7 bg-avionic-bg border border-avionic-active rounded cursor-pointer overflow-hidden shadow-inner group"
      >
        {/* Phase bands */}
        {data?.phases.map((p, i) => (
          <div
            key={`ph-${i}`}
            className="absolute top-0 bottom-0 opacity-20 border-r border-black/20"
            style={{
              left: `${(p.start / duration) * 100}%`,
              width: `${((p.end - p.start) / duration) * 100}%`,
              backgroundColor: PHASE_COLORS[p.kind],
            }}
          />
        ))}

        {/* Progress fill */}
        <div
          style={{ width: `${progress * 100}%` }}
          className="absolute left-0 top-0 bottom-0 bg-avionic-current/20 border-r border-avionic-current"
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
              left: `${(ev.t / duration) * 100}%`,
              backgroundColor: SEVERITY_COLOR[ev.severity],
            }}
            className="absolute top-1 bottom-1 w-[2px] cursor-pointer hover:w-1 hover:-ml-[1px] transition-all z-10"
          />
        ))}

        {/* Hover Marker */}
        {hoverTime !== null && (
          <div
            style={{ left: `${(hoverTime / duration) * 100}%` }}
            className="absolute top-0 bottom-0 w-[1px] bg-white/40 border-l border-white/20 z-10 pointer-events-none"
          />
        )}

        {/* Playhead */}
        <div
          style={{ left: `${progress * 100}%` }}
          className="absolute top-0 bottom-0 w-[1px] bg-avionic-current shadow-[0_0_8px_#ffffff] z-20 pointer-events-none"
        >
          <div className="absolute -top-1 -left-1 w-2.5 h-2.5 bg-avionic-current rounded-full shadow-[0_0_8px_#ffffff] group-hover:scale-110 transition-transform" />
        </div>

        {/* Active phase label */}
        {activePhase && (
          <div
            className="absolute top-1.5 left-2 text-[9px] font-bold tracking-widest drop-shadow-[0_1px_2px_rgba(0,0,0,1)] pointer-events-none z-30"
            style={{ color: PHASE_COLORS[activePhase.kind] }}
          >
            {activePhase.label.toUpperCase()}
          </div>
        )}
      </div>

      {/* Speed selector */}
      <div className="flex items-center bg-avionic-panel p-1 rounded border border-avionic-active">
        {SPEEDS.map((s) => (
          <button
            key={s}
            onClick={() => setPlaybackSpeed(s)}
            className={`px-2 py-0.5 rounded text-[10px] font-bold transition-all ${
              playbackSpeed === s 
                ? "bg-avionic-active text-avionic-current shadow-inner" 
                : "text-gray-500 hover:text-gray-300 hover:bg-avionic-active/50"
            }`}
          >
            {s}x
          </button>
        ))}
      </div>

      {/* Loop toggle */}
      <button
        onClick={() => setLoop(!loop)}
        title="Loop playback"
        className={`flex items-center justify-center w-7 h-7 rounded transition-all border ${
          loop
            ? "bg-avionic-normal/20 text-avionic-normal border-avionic-normal/30 shadow-inner"
            : "bg-avionic-panel text-gray-500 border-avionic-active hover:bg-avionic-active hover:text-gray-300"
        }`}
      >
        <Repeat size={12} />
      </button>

      {/* Internal CSS for simple transport buttons */}
      <style dangerouslySetInnerHTML={{__html: `
        .transport-btn {
          display: flex;
          align-items: center;
          justify-content: center;
          width: 24px;
          height: 24px;
          border-radius: 4px;
          color: #9ca3af;
          background: transparent;
          transition: all 0.15s;
        }
        .transport-btn:hover:not(:disabled) {
          color: #f3f4f6;
          background: #1F2937;
        }
        .transport-btn:disabled {
          opacity: 0.3;
          cursor: not-allowed;
        }
      `}} />
    </div>
  );
}

function formatTime(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = Math.floor(seconds % 60);
  if (h > 0) return `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}
