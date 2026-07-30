"use client";

import { useMemo, useState, useRef, useEffect, Suspense, useCallback } from "react";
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
import { Panel, PanelGroup, PanelResizeHandle } from "react-resizable-panels";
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
  SlidersHorizontal,
  Download
} from "lucide-react";

// Dynamically import the Three.js scene so it only loads client-side
const FlightScene = dynamic(
  () => import("./scene3d/FlightScene").then((m) => m.FlightScene),
  {
    ssr: false,
    loading: () => (
      <div className="w-full h-full flex flex-col items-center justify-center text-amber-400 font-mono bg-slate-950">
        <div className="w-8 h-8 border-2 border-amber-400 border-t-transparent rounded-full animate-spin mb-4" />
        Loading 3D Engine...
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
  const togglePlay = usePlaybackStore((s) => s.togglePlay);
  const setCurrentTime = usePlaybackStore((s) => s.setCurrentTime);
  const currentTime = usePlaybackStore((s) => s.currentTime);

  const containerRef = useRef<HTMLDivElement>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [showVisSettings, setShowVisSettings] = useState(false);
  const [showMinimap, setShowMinimap] = useState(false);

  const toggleFullscreen = useCallback(() => {
    if (!containerRef.current) return;
    if (!document.fullscreenElement) {
      containerRef.current.requestFullscreen().then(() => setIsFullscreen(true)).catch(console.warn);
    } else {
      document.exitFullscreen().then(() => setIsFullscreen(false)).catch(console.warn);
    }
  }, []);

  // Listen to fullscreen changes (e.g. Esc key exit)
  useEffect(() => {
    const handleFsChange = () => {
      setIsFullscreen(!!document.fullscreenElement);
    };
    document.addEventListener("fullscreenchange", handleFsChange);
    return () => document.removeEventListener("fullscreenchange", handleFsChange);
  }, []);

  // Keyboard Shortcuts (Space=Play/Pause, Left/Right=Seek, 1-4=Camera, F=Fullscreen)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.code === "Space") {
        e.preventDefault();
        usePlaybackStore.getState().togglePlay();
      } else if (e.code === "ArrowLeft") {
        e.preventDefault();
        const cur = usePlaybackStore.getState().currentTime;
        usePlaybackStore.getState().setCurrentTime(Math.max(0, cur - 5));
      } else if (e.code === "ArrowRight") {
        e.preventDefault();
        const cur = usePlaybackStore.getState().currentTime;
        const dur = useFlightDataStore.getState().data?.duration ?? 0;
        usePlaybackStore.getState().setCurrentTime(Math.min(dur, cur + 5));
      } else if (e.key === "1") {
        setCameraMode("chase");
      } else if (e.key === "2") {
        setCameraMode("cockpit");
      } else if (e.key === "3") {
        setCameraMode("cinematic");
      } else if (e.key === "4") {
        setCameraMode("orbit");
      } else if (e.key === "f" || e.key === "F") {
        toggleFullscreen();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [setCameraMode, toggleFullscreen]);

  // Export 3D Viewport Screenshot PNG
  const exportSnapshot = useCallback(() => {
    if (!containerRef.current) return;
    const canvas = containerRef.current.querySelector("canvas");
    if (!canvas) return;
    const url = canvas.toDataURL("image/png");
    const a = document.createElement("a");
    a.href = url;
    a.download = `flight-replay-snapshot-${Math.round(currentTime)}s.png`;
    a.click();
  }, [currentTime]);

  // Build local frame once per flight
  const frame = useMemo(() => {
    if (!data) return null;
    return new LocalFrame(data.samples);
  }, [data]);

  if (!data || !frame) return null;

  return (
    <div className="flex flex-col h-screen w-screen bg-slate-950 text-slate-200 font-mono overflow-hidden">
      
      {/* --- TOP HEADER BAR --- */}
      <div className="flex items-center justify-between px-4 py-2 bg-slate-900 border-b border-slate-800 shadow-sm z-20">
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-2">
            <span className="text-amber-400 font-bold tracking-widest text-xs">
              FLIGHTREPLAY 3D
            </span>
          </div>
          
          <div className="h-4 w-[1px] bg-slate-700" />
          
          <div className="flex items-center gap-3 text-xs">
            <span className="text-slate-300 font-medium">{data.callsign ?? "UNKNOWN"}</span>
            <span className="text-slate-500">•</span>
            <span className="text-slate-400">{data.airport ?? "ROUTE"}</span>
            <span className="text-slate-500">•</span>
            <span className="text-slate-500">
              {data.samples.length} samples
            </span>
          </div>
        </div>

        {/* Panel Toggles & Export */}
        <div className="flex items-center gap-2">
          <Button
            variant="ghost"
            size="sm"
            onClick={exportSnapshot}
            title="Export 3D Snapshot (PNG)"
            className="h-6 px-2 text-[10px] text-slate-400 hover:text-amber-400 hover:bg-slate-800 font-mono"
          >
            <Download size={12} className="mr-1" /> Snapshot
          </Button>

          <PanelToggleBtn 
            active={showCockpit} 
            onClick={toggleCockpit} 
            icon={<Gauge size={14} />} 
            label="PFD" 
          />
          <PanelToggleBtn 
            active={showCharts} 
            onClick={toggleCharts} 
            icon={<LineChart size={14} />} 
            label="CHARTS" 
          />
          <PanelToggleBtn 
            active={showTranscriptPanel} 
            onClick={toggleTranscriptPanel} 
            icon={<MessageSquare size={14} />} 
            label="ATC / CVR" 
          />
        </div>
      </div>

      {/* --- MAIN CONTENT SPLIT --- */}
      <PanelGroup direction="horizontal" className="flex-1 w-full h-full">
        {/* Left: Cockpit / PFD */}
        {showCockpit && (
          <>
            <Panel defaultSize={25} minSize={15} maxSize={40} className="bg-slate-950 flex flex-col h-full z-10 border-r border-slate-800">
              <div className="flex-1 overflow-y-auto">
                <PFDPanel />
              </div>
            </Panel>
            <PanelResizeHandle className="w-1 bg-slate-800 hover:bg-amber-500/50 transition-colors cursor-col-resize z-20" />
          </>
        )}

        {/* Center: 3D Viewport & Charts */}
        <Panel className="flex flex-col min-w-0 bg-slate-950 relative">
          <PanelGroup direction="vertical">
            {/* Top: 3D Canvas */}
            <Panel className="relative">
              {/* FLOATING UI: Top Center Tabs */}
              <div className="absolute top-4 left-1/2 -translate-x-1/2 z-10 flex p-1 rounded-lg bg-black/50 backdrop-blur-md border border-white/10 shadow-lg">
                <TabButton active={centerTab === "3d"} onClick={() => setCenterTab("3d")} icon={<Box size={14} />} label="3D VIEW" />
                <TabButton active={centerTab === "map"} onClick={() => setCenterTab("map")} icon={<MapIcon size={14} />} label="MAP" />
                <TabButton active={centerTab === "config"} onClick={() => setCenterTab("config")} icon={<Settings size={14} />} label="CONFIG" />
              </div>

              {/* FLOATING UI: 3D View Controls */}
              {centerTab === "3d" && (
                <>
                  <div className="absolute bottom-6 left-1/2 -translate-x-1/2 z-10 flex p-1.5 rounded-xl bg-black/60 backdrop-blur-md border border-white/10 shadow-2xl">
                    <CamBtn active={cameraMode === "chase"} onClick={() => setCameraMode("chase")} label="Chase" icon={<Camera size={14} />} />
                    <CamBtn active={cameraMode === "cockpit"} onClick={() => setCameraMode("cockpit")} label="Cockpit" icon={<Eye size={14} />} />
                    <CamBtn active={cameraMode === "cinematic"} onClick={() => setCameraMode("cinematic")} label="Cinematic" icon={<Film size={14} />} />
                    <div className="w-[1px] h-6 bg-white/20 mx-1 self-center" />
                    <CamBtn active={cameraMode === "orbit"} onClick={() => setCameraMode("orbit")} label="Orbit" icon={<Box size={14} />} />
                    <CamBtn active={cameraMode === "free"} onClick={() => setCameraMode("free")} label="Free" icon={<Move size={14} />} />
                    <div className="w-[1px] h-6 bg-white/20 mx-1 self-center" />
                    <CamBtn active={cameraMode === "tower"} onClick={() => setCameraMode("tower")} label="Tower" icon={<MapIcon size={14} />} />
                  </div>

                  <div className="absolute top-4 right-4 z-10 flex flex-col items-end gap-2">
                    <div className="flex gap-2">
                      {isFullscreen && (
                        <button
                          onClick={() => setShowMinimap(!showMinimap)}
                          className={`flex items-center justify-center w-8 h-8 rounded-lg backdrop-blur-md border transition-all shadow-lg ${
                            showMinimap ? "bg-amber-500/20 border-amber-500/50 text-amber-400" : "bg-black/50 border-white/10 text-slate-300 hover:text-white"
                          }`}
                          title="Toggle Minimap PIP Overlay"
                        >
                          <MapIcon size={14} />
                        </button>
                      )}

                      <button
                        onClick={() => setShowVisSettings(!showVisSettings)}
                        className="flex items-center justify-center w-8 h-8 rounded-lg bg-black/50 backdrop-blur-md border border-white/10 text-slate-300 hover:text-white hover:bg-black/70 transition-all shadow-lg"
                        title="Visualization Settings"
                      >
                        <SlidersHorizontal size={14} />
                      </button>
                    </div>

                    {isFullscreen && showMinimap && (
                      <div className="w-[200px] h-[200px] rounded-xl bg-black/85 backdrop-blur-xl border border-amber-500/30 overflow-hidden shadow-2xl transition-all pointer-events-auto">
                        <TopDownMap samples={data.samples} phases={data.phases} frame={frame} />
                      </div>
                    )}

                    <div className={`transition-all duration-200 origin-top-right overflow-hidden ${
                      showVisSettings ? "opacity-100 scale-100" : "opacity-0 scale-95 pointer-events-none"
                    }`}>
                      <div className="flex flex-col gap-2 p-3 w-[200px] rounded-xl bg-black/70 backdrop-blur-xl border border-white/10 shadow-2xl">
                        <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1 px-1">
                          Environment
                        </div>
                        
                        <VisToggle
                          active={useRealTerrain}
                          onClick={() => setUseRealTerrain(!useRealTerrain)}
                          icon={<Mountain size={14} />}
                          label="Real Terrain"
                        />
                        <VisToggle
                          active={showEngineTrail}
                          onClick={() => setShowEngineTrail(!showEngineTrail)}
                          icon={<Sparkles size={14} />}
                          label="Engine Trails"
                        />
                        <VisToggle
                          active={isFullscreen}
                          onClick={toggleFullscreen}
                          icon={isFullscreen ? <Minimize size={14} /> : <Maximize size={14} />}
                          label={isFullscreen ? "Exit Fullscreen" : "Fullscreen"}
                        />

                        <div className="h-[1px] bg-white/10 my-1" />
                        
                        <div className="px-1 pt-1">
                          <div className="flex items-center justify-between text-xs text-slate-300 mb-2">
                            <div className="flex items-center gap-1.5"><Sun size={12} className="text-amber-400"/> Time</div>
                            <span className="font-bold text-amber-400">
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
                            className="w-full h-1.5 bg-slate-800 rounded-full appearance-none cursor-pointer accent-amber-400"
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                </>
              )}

              <div ref={containerRef} className="absolute inset-0 bg-slate-950 overflow-hidden">
                {centerTab === "3d" && (
                  <>
                    <Suspense fallback={null}>
                      <FlightScene samples={data.samples} frame={frame} useRealTerrain={useRealTerrain} timeOfDay={timeOfDay} />
                    </Suspense>
                    <HUDOverlay />
                    <CaptionOverlay />
                  </>
                )}
                {centerTab === "map" && <TopDownMap samples={data.samples} phases={data.phases} frame={frame} />}
                {centerTab === "config" && <ConfigView />}
              </div>
            </Panel>

            {/* Bottom: Charts Panel */}
            {showCharts && (
              <>
                <PanelResizeHandle className="h-1 bg-slate-800 hover:bg-amber-500/50 transition-colors cursor-row-resize z-20" />
                <Panel defaultSize={30} minSize={15} maxSize={50} className="bg-slate-950 border-t border-slate-800">
                  <ChartsPanel />
                </Panel>
              </>
            )}
          </PanelGroup>
        </Panel>

        {/* Right: Transcript Panel */}
        {showTranscriptPanel && (
          <>
            <PanelResizeHandle className="w-1 bg-slate-800 hover:bg-amber-500/50 transition-colors cursor-col-resize z-20" />
            <Panel defaultSize={20} minSize={15} maxSize={30} className="bg-slate-950 flex flex-col h-full z-10 border-l border-slate-800">
              <div className="flex items-center justify-between px-3 py-2 border-b border-slate-800 bg-slate-900/50">
                <span className="text-[10px] font-bold text-amber-400 tracking-wider">ATC / CVR TRANSCRIPT</span>
                <span className="text-[10px] text-slate-500">{transcript.length} items</span>
              </div>
              <div className="flex-1 overflow-hidden">
                <TranscriptPanel />
              </div>
            </Panel>
          </>
        )}
      </PanelGroup>

      {/* --- BOTTOM TRANSPORT CONTROLS --- */}
      <TransportControls />
    </div>
  );
}

/* --- REUSABLE UI COMPONENTS --- */

function PanelToggleBtn({ active, onClick, icon, label }: { active: boolean; onClick: () => void; icon: React.ReactNode; label: string }) {
  return (
    <button
      onClick={onClick}
      className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-[10px] font-bold tracking-wide transition-colors ${
        active 
          ? "bg-slate-800 text-amber-400 border border-slate-700 shadow-inner" 
          : "bg-transparent text-slate-500 hover:text-slate-300 hover:bg-slate-800/50"
      }`}
    >
      {icon} {label}
    </button>
  );
}

function TabButton({ active, onClick, icon, label }: { active: boolean; onClick: () => void; icon: React.ReactNode; label: string }) {
  return (
    <button
      onClick={onClick}
      className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-[10px] font-bold tracking-wide transition-all ${
        active 
          ? "bg-slate-700/80 text-white shadow-sm" 
          : "text-slate-400 hover:text-white hover:bg-slate-800/50"
      }`}
    >
      {icon} {label}
    </button>
  );
}

function CamBtn({ active, onClick, label, icon }: { active: boolean; onClick: () => void; label: string; icon: React.ReactNode; }) {
  return (
    <button
      onClick={onClick}
      title={label}
      className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[10px] font-bold tracking-wide transition-all ${
        active 
          ? "bg-cyan-500/20 text-cyan-400 border border-cyan-500/30 shadow-sm" 
          : "text-slate-400 border border-transparent hover:text-slate-200 hover:bg-slate-800/50"
      }`}
    >
      {icon} <span className="hidden sm:inline">{label}</span>
    </button>
  );
}

function VisToggle({ active, onClick, icon, label }: { active: boolean; onClick: () => void; icon: React.ReactNode; label: string }) {
  return (
    <button
      onClick={onClick}
      className={`flex items-center justify-between w-full px-2 py-1.5 rounded-md text-xs transition-colors ${
        active 
          ? "bg-amber-500/10 text-amber-400" 
          : "text-slate-400 hover:bg-slate-800 hover:text-slate-200"
      }`}
    >
      <div className="flex items-center gap-2">
        {icon} <span>{label}</span>
      </div>
      <div className={`w-6 h-3.5 rounded-full relative transition-colors ${active ? "bg-amber-500" : "bg-slate-700"}`}>
        <div className={`absolute top-[2px] w-2.5 h-2.5 bg-white rounded-full transition-all ${active ? "left-[12px]" : "left-[2px]"}`} />
      </div>
    </button>
  );
}

function ConfigView() {
  const data = useFlightDataStore((s) => s.data);
  if (!data) return null;
  return (
    <div className="p-6 text-slate-200 text-xs overflow-y-auto h-full max-w-4xl mx-auto">
      <h3 className="text-amber-400 font-bold tracking-widest mb-4 border-b border-slate-800 pb-2">FLIGHT METADATA</h3>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-8">
        <InfoRow label="CALLSIGN" value={data.callsign ?? "—"} />
        <InfoRow label="ROUTE" value={data.airport ?? "—"} />
        <InfoRow label="DURATION" value={`${Math.floor(data.duration / 60)}m ${Math.floor(data.duration % 60)}s`} />
        <InfoRow label="SAMPLES" value={String(data.samples.length)} />
        <InfoRow label="EVENTS" value={String(data.events.length)} />
        <InfoRow label="PHASES" value={String(data.phases.length)} />
        <InfoRow label="SKIPPED" value={String(data.skippedRows)} />
        <InfoRow label="EPOCH" value={data.startEpochMs ? new Date(data.startEpochMs).toISOString().split('T')[1].replace('Z','') : "REL"} />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
        <div>
          <h3 className="text-amber-400 font-bold tracking-widest mb-4 border-b border-slate-800 pb-2">COLUMN MAPPING</h3>
          <div className="grid grid-cols-[100px_1fr] gap-y-2 text-[10px] bg-slate-900/50 p-4 rounded-lg border border-slate-800">
            {Object.entries(data.mapping).map(([k, v]) => (
              <div key={k} className="contents">
                <div className="text-slate-500 uppercase">{k}</div>
                <div className="text-cyan-400 truncate" title={v as string}>{v}</div>
              </div>
            ))}
          </div>
        </div>

        <div>
          <h3 className="text-amber-400 font-bold tracking-widest mb-4 border-b border-slate-800 pb-2">FLIGHT PHASES</h3>
          <div className="flex flex-col gap-1.5">
            {data.phases.map((p, i) => (
              <div key={i} className="flex gap-4 text-[10px] p-2 bg-slate-900/50 rounded-md border border-slate-800">
                <span className="text-slate-500 w-20">{formatTime(p.start)}–{formatTime(p.end)}</span>
                <span className="text-amber-400 font-bold">{p.label}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

function InfoRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col gap-1 p-3 bg-slate-900/50 rounded-lg border border-slate-800">
      <div className="text-slate-500 text-[9px] uppercase font-bold tracking-wider">{label}</div>
      <div className="text-slate-200 font-medium text-sm">{value}</div>
    </div>
  );
}

function formatTime(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}
