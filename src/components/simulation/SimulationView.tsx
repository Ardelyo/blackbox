"use client";

import { useMemo, useState, useRef, Suspense } from "react";
import dynamic from "next/dynamic";
import { useFlightDataStore } from "@/store/flightDataStore";
import { usePlaybackStore } from "@/store/playbackStore";
import { LocalFrame } from "@/lib/simulation/geodesy";
import { PFDPanel } from "@/components/simulation/cockpit/PFDPanel";
import { ChartsPanel } from "@/components/simulation/charts/ChartsPanel";
import { TranscriptPanel, CaptionOverlay } from "@/components/simulation/transcript/TranscriptPanel";
import { TransportControls } from "@/components/simulation/timeline/TransportControls";
import { TopDownMap } from "./scene3d/TopDownMap";
import { HUDOverlay } from "./scene3d/HUDOverlay";
import { Button } from "@/components/ui/button";
import {
  Eye,
  Map as MapIcon,
  Box,
  Settings,
  Gauge,
  LineChart,
  MessageSquare,
  Camera,
  Mountain,
  Sun,
  Sparkles,
  Film,
  Move,
  Maximize,
  Minimize,
} from "lucide-react";

// Dynamically import the Three.js scene so it only loads client-side
const FlightScene = dynamic(
  () => import("./scene3d/FlightScene").then((m) => m.FlightScene),
  {
    ssr: false,
    loading: () => (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          color: "#fbbf24",
          fontFamily: "monospace",
          background: "#020617",
        }}
      >
        Loading 3D engine...
      </div>
    ),
  },
);

export function SimulationView() {
  const data = useFlightDataStore((s) => s.data);
  const transcript = useFlightDataStore((s) => s.transcript);
  const cameraMode = usePlaybackStore((s) => s.cameraMode);
  const setCameraMode = usePlaybackStore((s) => s.setCameraMode);
  const centerTab = usePlaybackStore((s) => s.centerTab);
  const setCenterTab = usePlaybackStore((s) => s.setCenterTab);
  const showTranscriptPanel = usePlaybackStore((s) => s.showTranscriptPanel);
  const toggleTranscriptPanel = usePlaybackStore((s) => s.toggleTranscriptPanel);
  const showCockpit = usePlaybackStore((s) => s.showCockpit);
  const toggleCockpit = usePlaybackStore((s) => s.toggleCockpit);
  const showCharts = usePlaybackStore((s) => s.showCharts);
  const toggleCharts = usePlaybackStore((s) => s.toggleCharts);
  const useRealTerrain = usePlaybackStore((s) => s.useRealTerrain);
  const setUseRealTerrain = usePlaybackStore((s) => s.setUseRealTerrain);
  const showEngineTrail = usePlaybackStore((s) => s.showEngineTrail);
  const setShowEngineTrail = usePlaybackStore((s) => s.setShowEngineTrail);
  const timeOfDay = usePlaybackStore((s) => s.timeOfDay);
  const setTimeOfDay = usePlaybackStore((s) => s.setTimeOfDay);

  const containerRef = useRef<HTMLDivElement>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const toggleFullscreen = () => {
    if (!containerRef.current) return;
    if (!document.fullscreenElement) {
      containerRef.current.requestFullscreen().then(() => setIsFullscreen(true)).catch(console.warn);
    } else {
      document.exitFullscreen().then(() => setIsFullscreen(false)).catch(console.warn);
    }
  };

  // Build local frame once per flight
  const frame = useMemo(() => {
    if (!data) return null;
    return new LocalFrame(data.samples);
  }, [data]);

  if (!data || !frame) {
    return (
      <div
        style={{
          minHeight: "100vh",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          color: "#6b7280",
          fontFamily: "monospace",
          background: "#020617",
        }}
      >
        No flight data loaded.
      </div>
    );
  }

  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        height: "100vh",
        width: "100vw",
        background: "#020617",
        color: "#e5e7eb",
        fontFamily: "monospace",
        overflow: "hidden",
      }}
    >
      {/* Top bar */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          padding: "6px 12px",
          background: "#0a0e14",
          borderBottom: "1px solid #1f2937",
          fontSize: 11,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <span style={{ color: "#fbbf24", fontWeight: "bold", letterSpacing: 2 }}>
            FLIGHTREPLAY 3D
          </span>
          <span style={{ color: "#6b7280" }}>|</span>
          <span style={{ color: "#9ca3af" }}>{data.callsign ?? "—"}</span>
          <span style={{ color: "#6b7280" }}>|</span>
          <span style={{ color: "#9ca3af" }}>{data.airport ?? "—"}</span>
          <span style={{ color: "#6b7280" }}>|</span>
          <span style={{ color: "#9ca3af" }}>
            {data.samples.length} samples · {data.events.length} events
          </span>
        </div>
        <div style={{ display: "flex", gap: 4 }}>
          <Button
            variant="ghost"
            size="sm"
            onClick={toggleCockpit}
            style={{
              color: showCockpit ? "#fbbf24" : "#6b7280",
              fontSize: 10,
              height: 24,
            }}
          >
            <Gauge size={12} /> PFD
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={toggleCharts}
            style={{
              color: showCharts ? "#fbbf24" : "#6b7280",
              fontSize: 10,
              height: 24,
            }}
          >
            <LineChart size={12} /> Charts
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={toggleTranscriptPanel}
            style={{
              color: showTranscriptPanel ? "#fbbf24" : "#6b7280",
              fontSize: 10,
              height: 24,
            }}
          >
            <MessageSquare size={12} /> Transcript
          </Button>
        </div>
      </div>

      {/* Main content area */}
      <div style={{ display: "flex", flex: 1, overflow: "hidden" }}>
        {/* Left: PFD */}
        {showCockpit && (
          <div
            style={{
              width: 360,
              minWidth: 360,
              borderRight: "1px solid #1f2937",
              overflowY: "auto",
              background: "#020617",
            }}
          >
            <PFDPanel />
          </div>
        )}

        {/* Center: 3D view + charts */}
        <div
          style={{
            flex: 1,
            display: "flex",
            flexDirection: "column",
            overflow: "hidden",
          }}
        >
          {/* 3D view / Map / Config tab container */}
          <div ref={containerRef} style={{ flex: 1, position: "relative", overflow: "hidden", background: "#020617" }}>
            {/* Tab buttons */}
            <div
              style={{
                position: "absolute",
                top: 8,
                left: "50%",
                transform: "translateX(-50%)",
                zIndex: 10,
                display: "flex",
                gap: 2,
                background: "rgba(0,0,0,0.7)",
                borderRadius: 4,
                padding: 2,
                border: "1px solid #1f2937",
              }}
            >
              <TabButton
                active={centerTab === "3d"}
                onClick={() => setCenterTab("3d")}
                icon={<Box size={12} />}
                label="3D View"
              />
              <TabButton
                active={centerTab === "map"}
                onClick={() => setCenterTab("map")}
                icon={<MapIcon size={12} />}
                label="Top-Down"
              />
              <TabButton
                active={centerTab === "config"}
                onClick={() => setCenterTab("config")}
                icon={<Settings size={12} />}
                label="Config"
              />
            </div>

            {/* Camera mode buttons + visualization controls (only for 3D view) */}
            {centerTab === "3d" && (
              <>
              <div
                style={{
                  position: "absolute",
                  top: 50,
                  left: 12,
                  zIndex: 10,
                  display: "flex",
                  flexDirection: "column",
                  gap: 2,
                  background: "rgba(0,0,0,0.7)",
                  borderRadius: 4,
                  padding: 4,
                  border: "1px solid #1f2937",
                }}
              >
                <CamBtn active={cameraMode === "chase"} onClick={() => setCameraMode("chase")} label="Chase" icon={<Camera size={12} />} />
                <CamBtn active={cameraMode === "cockpit"} onClick={() => setCameraMode("cockpit")} label="Cockpit" icon={<Eye size={12} />} />
                <CamBtn active={cameraMode === "cinematic"} onClick={() => setCameraMode("cinematic")} label="Cinematic" icon={<Film size={12} />} />
                <CamBtn active={cameraMode === "orbit"} onClick={() => setCameraMode("orbit")} label="Orbit (Drag)" icon={<Box size={12} />} />
                <CamBtn active={cameraMode === "free"} onClick={() => setCameraMode("free")} label="Free Drag" icon={<Move size={12} />} />
                <CamBtn active={cameraMode === "tower"} onClick={() => setCameraMode("tower")} label="Tower" icon={<MapIcon size={12} />} />
              </div>

              {/* Visualization controls (right side) */}
              <div
                style={{
                  position: "absolute",
                  top: 50,
                  right: 12,
                  zIndex: 10,
                  display: "flex",
                  flexDirection: "column",
                  gap: 6,
                  background: "rgba(0,0,0,0.75)",
                  borderRadius: 4,
                  padding: 8,
                  border: "1px solid #1f2937",
                  fontFamily: "monospace",
                  fontSize: 10,
                  color: "#9ca3af",
                  minWidth: 160,
                  backdropFilter: "blur(4px)",
                }}
              >
                <div style={{ color: "#fbbf24", fontWeight: "bold", fontSize: 10, marginBottom: 2 }}>
                  Visualization
                </div>

                {/* Fullscreen toggle */}
                <button
                  onClick={toggleFullscreen}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 6,
                    padding: "4px 6px",
                    background: isFullscreen ? "rgba(251, 191, 36, 0.2)" : "transparent",
                    color: isFullscreen ? "#fbbf24" : "#9ca3af",
                    border: `1px solid ${isFullscreen ? "#fbbf24" : "#374151"}`,
                    borderRadius: 3,
                    cursor: "pointer",
                    fontFamily: "monospace",
                    fontSize: 10,
                    textAlign: "left",
                    width: "100%",
                  }}
                >
                  {isFullscreen ? <Minimize size={12} /> : <Maximize size={12} />}
                  {isFullscreen ? "Exit Fullscreen" : "Fullscreen 3D"}
                </button>

                {/* Real terrain toggle */}
                <button
                  onClick={() => setUseRealTerrain(!useRealTerrain)}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 6,
                    padding: "4px 6px",
                    background: useRealTerrain ? "rgba(52, 211, 153, 0.15)" : "transparent",
                    color: useRealTerrain ? "#34d399" : "#9ca3af",
                    border: `1px solid ${useRealTerrain ? "#34d399" : "#374151"}`,
                    borderRadius: 3,
                    cursor: "pointer",
                    fontFamily: "monospace",
                    fontSize: 10,
                    textAlign: "left",
                    width: "100%",
                  }}
                >
                  <Mountain size={12} />
                  Real Terrain
                  <span style={{ marginLeft: "auto", fontSize: 9 }}>
                    {useRealTerrain ? "ON" : "OFF"}
                  </span>
                </button>

                {/* Engine trail toggle */}
                <button
                  onClick={() => setShowEngineTrail(!showEngineTrail)}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 6,
                    padding: "4px 6px",
                    background: showEngineTrail ? "rgba(251, 191, 36, 0.15)" : "transparent",
                    color: showEngineTrail ? "#fbbf24" : "#9ca3af",
                    border: `1px solid ${showEngineTrail ? "#fbbf24" : "#374151"}`,
                    borderRadius: 3,
                    cursor: "pointer",
                    fontFamily: "monospace",
                    fontSize: 10,
                    textAlign: "left",
                    width: "100%",
                  }}
                >
                  <Sparkles size={12} />
                  Engine Trail
                  <span style={{ marginLeft: "auto", fontSize: 9 }}>
                    {showEngineTrail ? "ON" : "OFF"}
                  </span>
                </button>

                {/* Time of day slider */}
                <div style={{ marginTop: 4 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 4, marginBottom: 2 }}>
                    <Sun size={12} style={{ color: "#fbbf24" }} />
                    <span style={{ color: "#9ca3af" }}>Time of day</span>
                    <span style={{ marginLeft: "auto", color: "#fbbf24", fontWeight: "bold" }}>
                      {String(Math.floor(timeOfDay)).padStart(2, "0")}:{String(Math.floor((timeOfDay % 1) * 60)).padStart(2, "0")}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={24}
                    step={0.25}
                    value={timeOfDay}
                    onChange={(e) => setTimeOfDay(parseFloat(e.target.value))}
                    style={{
                      width: "100%",
                      height: 4,
                      appearance: "none",
                      background: "#1f2937",
                      borderRadius: 2,
                      outline: "none",
                      cursor: "pointer",
                    }}
                  />
                  <div style={{ display: "flex", justifyContent: "space-between", fontSize: 8, color: "#6b7280", marginTop: 2 }}>
                    <span>00:00</span>
                    <span>06:00</span>
                    <span>12:00</span>
                    <span>18:00</span>
                    <span>24:00</span>
                  </div>
                </div>
              </div>
              </>
            )}

            {/* Tab content */}
            {centerTab === "3d" && (
              <>
                <Suspense fallback={<div style={{ padding: 16, color: "#fbbf24" }}>Loading 3D engine...</div>}>
                  <FlightScene
                    samples={data.samples}
                    frame={frame}
                    useRealTerrain={useRealTerrain}
                    timeOfDay={timeOfDay}
                  />
                </Suspense>
                <HUDOverlay />
                <CaptionOverlay />
              </>
            )}
            {centerTab === "map" && (
              <TopDownMap samples={data.samples} phases={data.phases} frame={frame} />
            )}
            {centerTab === "config" && (
              <ConfigView />
            )}
          </div>

          {/* Bottom: charts */}
          {showCharts && (
            <div
              style={{
                height: 280,
                borderTop: "1px solid #1f2937",
                background: "#020617",
              }}
            >
              <ChartsPanel />
            </div>
          )}
        </div>

        {/* Right: Transcript panel */}
        {showTranscriptPanel && (
          <div
            style={{
              width: 280,
              minWidth: 280,
              borderLeft: "1px solid #1f2937",
              background: "#020617",
              display: "flex",
              flexDirection: "column",
            }}
          >
            <div
              style={{
                padding: "6px 10px",
                borderBottom: "1px solid #1f2937",
                fontSize: 11,
                color: "#fbbf24",
                fontWeight: "bold",
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
              }}
            >
              <span>TRANSCRIPT</span>
              <span style={{ color: "#6b7280", fontWeight: "normal" }}>
                {transcript.length} entries
              </span>
            </div>
            <div style={{ flex: 1, overflow: "hidden" }}>
              <TranscriptPanel />
            </div>
          </div>
        )}
      </div>

      {/* Bottom: transport */}
      <TransportControls />
    </div>
  );
}

function TabButton({
  active,
  onClick,
  icon,
  label,
}: {
  active: boolean;
  onClick: () => void;
  icon: React.ReactNode;
  label: string;
}) {
  return (
    <button
      onClick={onClick}
      style={{
        display: "flex",
        alignItems: "center",
        gap: 4,
        padding: "4px 10px",
        background: active ? "#fbbf24" : "transparent",
        color: active ? "#000" : "#9ca3af",
        border: "none",
        borderRadius: 3,
        cursor: "pointer",
        fontFamily: "monospace",
        fontSize: 10,
        fontWeight: active ? "bold" : "normal",
        transition: "all 0.15s",
      }}
    >
      {icon}
      {label}
    </button>
  );
}

function CamBtn({
  active,
  onClick,
  label,
  icon,
}: {
  active: boolean;
  onClick: () => void;
  label: string;
  icon: React.ReactNode;
}) {
  return (
    <button
      onClick={onClick}
      title={label}
      style={{
        display: "flex",
        alignItems: "center",
        gap: 4,
        padding: "3px 6px",
        background: active ? "#fbbf24" : "transparent",
        color: active ? "#000" : "#9ca3af",
        border: "none",
        borderRadius: 3,
        cursor: "pointer",
        fontFamily: "monospace",
        fontSize: 10,
        fontWeight: active ? "bold" : "normal",
        minWidth: 70,
      }}
    >
      {icon}
      {label}
    </button>
  );
}

function ConfigView() {
  const data = useFlightDataStore((s) => s.data);
  if (!data) return null;
  return (
    <div
      style={{
        padding: 24,
        color: "#e5e7eb",
        fontSize: 12,
        overflowY: "auto",
        height: "100%",
      }}
    >
      <h3 style={{ color: "#fbbf24", marginBottom: 12 }}>Flight Information</h3>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginBottom: 24 }}>
        <InfoRow label="Callsign" value={data.callsign ?? "—"} />
        <InfoRow label="Route" value={data.airport ?? "—"} />
        <InfoRow label="Duration" value={`${Math.floor(data.duration / 60)}m ${Math.floor(data.duration % 60)}s`} />
        <InfoRow label="Samples" value={String(data.samples.length)} />
        <InfoRow label="Skipped rows" value={String(data.skippedRows)} />
        <InfoRow label="Events detected" value={String(data.events.length)} />
        <InfoRow label="Phases detected" value={String(data.phases.length)} />
        <InfoRow label="Start epoch" value={data.startEpochMs ? new Date(data.startEpochMs).toISOString() : "relative"} />
      </div>

      <h3 style={{ color: "#fbbf24", marginBottom: 12 }}>Column Mapping</h3>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 2fr", gap: 4, fontSize: 11 }}>
        {Object.entries(data.mapping).map(([k, v]) => (
          <div key={k} style={{ display: "contents" }}>
            <div style={{ color: "#9ca3af" }}>{k}</div>
            <div style={{ color: "#fbbf24" }}>{v}</div>
          </div>
        ))}
      </div>

      <h3 style={{ color: "#fbbf24", marginTop: 24, marginBottom: 12 }}>Detected Phases</h3>
      <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
        {data.phases.map((p, i) => (
          <div key={i} style={{ display: "flex", gap: 12, fontSize: 11, padding: "4px 8px", background: "#0a0e14", borderRadius: 3 }}>
            <span style={{ color: "#9ca3af", minWidth: 60 }}>{formatTime(p.start)}–{formatTime(p.end)}</span>
            <span style={{ color: "#fbbf24" }}>{p.label}</span>
          </div>
        ))}
      </div>

      <h3 style={{ color: "#fbbf24", marginTop: 24, marginBottom: 12 }}>Detected Events</h3>
      <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
        {data.events.map((e) => (
          <div key={e.id} style={{ display: "flex", gap: 12, fontSize: 11, padding: "4px 8px", background: "#0a0e14", borderRadius: 3 }}>
            <span style={{ color: "#9ca3af", minWidth: 60 }}>{formatTime(e.t)}</span>
            <span style={{ color: e.severity === "critical" ? "#ef4444" : e.severity === "warning" ? "#fbbf24" : "#3b82f6" }}>
              [{e.severity.toUpperCase()}]
            </span>
            <span style={{ color: "#e5e7eb" }}>{e.label}</span>
            {e.description && (
              <span style={{ color: "#6b7280" }}>— {e.description}</span>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

function InfoRow({ label, value }: { label: string; value: string }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 2, padding: "6px 8px", background: "#0a0e14", borderRadius: 3 }}>
      <div style={{ color: "#9ca3af", fontSize: 10 }}>{label}</div>
      <div style={{ color: "#fbbf24" }}>{value}</div>
    </div>
  );
}

function formatTime(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}
