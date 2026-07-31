"use client";

import { useMemo, useState, useRef, useEffect, Suspense, useCallback } from "react";
import dynamic from "next/dynamic";
import { useFlightDataStore } from "@/store/flightDataStore";
import { usePlaybackStore } from "@/store/playbackStore";
import { LocalFrame } from "@/lib/simulation/geodesy";
import { generatePdfReport } from "@/lib/export/pdfReport";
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
  Download,
  Share2,
  Compass,
  FileText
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
  const comparisonData = useFlightDataStore((s) => s.comparisonData);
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
  const layoutPreset = usePlaybackStore((s) => s.layoutPreset);
  const applyLayoutPreset = usePlaybackStore((s) => s.applyLayoutPreset);
  const leftPanelSize = usePlaybackStore((s) => s.leftPanelSize);
  const rightPanelSize = usePlaybackStore((s) => s.rightPanelSize);
  const bottomPanelSize = usePlaybackStore((s) => s.bottomPanelSize);
  const setPanelSizes = usePlaybackStore((s) => s.setPanelSizes);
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

  // Priority 20: Share Link Generation
  const [copiedShare, setCopiedShare] = useState(false);
  const copyShareLink = useCallback(() => {
    const url = new URL(window.location.href);
    url.hash = `t=${Math.round(currentTime)}&cam=${cameraMode}&preset=${layoutPreset}`;
    navigator.clipboard.writeText(url.toString()).then(() => {
      setCopiedShare(true);
      setTimeout(() => setCopiedShare(false), 2000);
    });
  }, [currentTime, cameraMode, layoutPreset]);

  // Priority 18: Guided Tour Mode
  const [isTourActive, setIsTourActive] = useState(false);
  useEffect(() => {
    if (!isTourActive || !data) return;
    
    // Auto-advance camera modes and events during guided tour
    const events = data.events;
    let eventIdx = 0;
    
    // Start playback
    usePlaybackStore.getState().play();
    
    const interval = setInterval(() => {
      if (eventIdx < events.length) {
        const ev = events[eventIdx];
        usePlaybackStore.getState().setCurrentTime(ev.t);
        // Switch camera mode based on index
        const modes: ("chase" | "cockpit" | "cinematic" | "tower")[] = ["chase", "cockpit", "cinematic", "tower"];
        setCameraMode(modes[eventIdx % modes.length]);
        eventIdx++;
      } else {
        setIsTourActive(false);
        clearInterval(interval);
      }
    }, 6000); // 6s per stop

    return () => clearInterval(interval);
  }, [isTourActive, data, setCameraMode]);

  // Build local frame once per flight
  const frame = useMemo(() => {
    if (!data) return null;
    return new LocalFrame(data.samples);
  }, [data]);

  if (!data || !frame) return null;

  return (
    <div className="flex flex-col h-screen w-screen bg-avionic-bg text-avionic-current font-mono overflow-hidden">
      
      {/* --- SLIM TOP HEADER BAR --- */}
      <div className="flex items-center justify-between px-3 py-1 bg-avionic-header border-b border-avionic-active z-20 text-[10px]">
        <div className="flex items-center gap-3">
          <span className="text-avionic-selected font-bold tracking-widest">FLIGHTREPLAY 3D</span>
          <div className="h-3 w-[1px] bg-avionic-active" />
          <span className="text-avionic-current font-medium">{data.callsign ?? "UNKNOWN"}</span>
          <span className="text-gray-500">•</span>
          <span className="text-avionic-current">{data.airport ?? "ROUTE"}</span>
        </div>

        {/* Layout Presets */}
        <div className="flex items-center gap-1 bg-avionic-panel border border-avionic-active rounded-md p-0.5">
          <PresetBtn active={layoutPreset === "INVESTIGATION"} onClick={() => applyLayoutPreset("INVESTIGATION")} label="INVESTIGATION" />
          <PresetBtn active={layoutPreset === "CINEMATIC"} onClick={() => applyLayoutPreset("CINEMATIC")} label="CINEMATIC" />
          <PresetBtn active={layoutPreset === "PRESENTATION"} onClick={() => applyLayoutPreset("PRESENTATION")} label="PRESENTATION" />
        </div>

        {/* Panel Toggles & Export */}
        <div className="flex items-center gap-1">
          <Button 
            variant="ghost" 
            size="sm" 
            onClick={() => setIsTourActive(!isTourActive)} 
            title="Start Guided Tour Mode" 
            className={`h-5 px-1.5 text-[9px] font-mono transition-all ${
              isTourActive ? "bg-avionic-selected text-black font-bold" : "text-gray-400 hover:text-avionic-selected hover:bg-avionic-active"
            }`}
          >
            <Compass size={10} className="mr-1" /> {isTourActive ? "EXIT TOUR" : "GUIDED TOUR"}
          </Button>

          <Button 
            variant="ghost" 
            size="sm" 
            onClick={copyShareLink} 
            title="Copy Shareable Link" 
            className="h-5 px-1.5 text-[9px] text-gray-400 hover:text-avionic-selected hover:bg-avionic-active font-mono"
          >
            <Share2 size={10} className="mr-1" /> {copiedShare ? "COPIED!" : "SHARE"}
          </Button>

          <div className="h-3 w-[1px] bg-avionic-active mx-1" />

          <PanelToggleBtn active={showCockpit} onClick={toggleCockpit} icon={<Gauge size={12} />} label="PFD" />
          <PanelToggleBtn active={showCharts} onClick={toggleCharts} icon={<LineChart size={12} />} label="CHARTS" />
          <PanelToggleBtn active={showTranscriptPanel} onClick={toggleTranscriptPanel} icon={<MessageSquare size={12} />} label="TRANSCRIPT" />
          
          <div className="h-3 w-[1px] bg-avionic-active mx-1" />
          
          <Button variant="ghost" size="sm" onClick={() => data && generatePdfReport(data, data.samples)} title="Export PDF Report" className="h-5 px-1.5 text-[9px] text-gray-400 hover:text-avionic-selected hover:bg-avionic-active font-mono">
            <FileText size={10} className="mr-1" /> PDF REPORT
          </Button>

          <Button variant="ghost" size="sm" onClick={exportSnapshot} title="Export PNG" className="h-5 px-1.5 text-[9px] text-gray-400 hover:text-avionic-selected hover:bg-avionic-active font-mono">
            <Download size={10} className="mr-1" /> SNAPSHOT
          </Button>
        </div>
      </div>

      {/* --- MAIN CONTENT SPLIT --- */}
      <PanelGroup key={`layout-${layoutPreset}`} direction="horizontal" className="flex-1 w-full h-full">
        {/* Left: Cockpit / PFD */}
        {showCockpit && (
          <>
            <Panel defaultSize={leftPanelSize} minSize={15} maxSize={40} className="bg-avionic-panel flex flex-col h-full z-10 border-r border-avionic-active">
              <div className="flex-1 overflow-y-auto">
                <PFDPanel />
              </div>
            </Panel>
            <PanelResizeHandle className="w-1 bg-avionic-active hover:bg-avionic-selected/50 transition-colors cursor-col-resize z-20" />
          </>
        )}

        {/* Center: 3D Viewport & Charts */}
        <Panel className="flex flex-col min-w-0 bg-avionic-bg relative">
          <PanelGroup direction="vertical">
            {/* Top: 3D Canvas */}
            <Panel defaultSize={100 - (showCharts ? bottomPanelSize : 0)} className="relative">
              {/* FLOATING UI: Top Center Tabs */}
              <div className="absolute top-2 left-1/2 -translate-x-1/2 z-10 flex p-1 rounded-md bg-avionic-header/80 backdrop-blur-md border border-avionic-active shadow-lg">
                <TabButton active={centerTab === "3d"} onClick={() => setCenterTab("3d")} icon={<Box size={12} />} label="3D" />
                <TabButton active={centerTab === "map"} onClick={() => setCenterTab("map")} icon={<MapIcon size={12} />} label="MAP" />
                <TabButton active={centerTab === "config"} onClick={() => setCenterTab("config")} icon={<Settings size={12} />} label="CFG" />
              </div>

              {/* FLOATING UI: 3D View Controls */}
              {centerTab === "3d" && (
                <>
                  <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-10 flex p-1 rounded-md bg-avionic-header/90 backdrop-blur-md border border-avionic-active shadow-xl">
                    <CamBtn active={cameraMode === "chase"} onClick={() => setCameraMode("chase")} label="Chase" icon={<Camera size={12} />} />
                    <CamBtn active={cameraMode === "cockpit"} onClick={() => setCameraMode("cockpit")} label="Cockpit" icon={<Eye size={12} />} />
                    <CamBtn active={cameraMode === "cinematic"} onClick={() => setCameraMode("cinematic")} label="Cine" icon={<Film size={12} />} />
                    <div className="w-[1px] h-4 bg-avionic-active mx-1 self-center" />
                    <CamBtn active={cameraMode === "orbit"} onClick={() => setCameraMode("orbit")} label="Orbit" icon={<Box size={12} />} />
                    <CamBtn active={cameraMode === "free"} onClick={() => setCameraMode("free")} label="Free" icon={<Move size={12} />} />
                    <div className="w-[1px] h-4 bg-avionic-active mx-1 self-center" />
                    <CamBtn active={cameraMode === "tower"} onClick={() => setCameraMode("tower")} label="Tower" icon={<MapIcon size={12} />} />
                  </div>

                  <div className="absolute top-2 right-2 z-10 flex flex-col items-end gap-1">
                    <div className="flex gap-1">
                      {isFullscreen && (
                        <button
                          onClick={() => setShowMinimap(!showMinimap)}
                          className={`flex items-center justify-center w-6 h-6 rounded-md backdrop-blur-md border transition-all shadow-lg ${
                            showMinimap ? "bg-avionic-selected/20 border-avionic-selected text-avionic-selected" : "bg-avionic-header/80 border-avionic-active text-gray-400"
                          }`}
                        >
                          <MapIcon size={12} />
                        </button>
                      )}

                      <button
                        onClick={() => setShowVisSettings(!showVisSettings)}
                        className="flex items-center justify-center w-6 h-6 rounded-md bg-avionic-header/80 backdrop-blur-md border border-avionic-active text-gray-400 hover:text-white transition-all shadow-lg"
                      >
                        <SlidersHorizontal size={12} />
                      </button>
                    </div>

                    {isFullscreen && showMinimap && (
                      <div className="w-[200px] h-[200px] rounded-lg bg-avionic-panel/90 backdrop-blur-xl border border-avionic-selected/50 overflow-hidden shadow-2xl transition-all pointer-events-auto">
                        <TopDownMap samples={data.samples} phases={data.phases} frame={frame} />
                      </div>
                    )}

                    <div className={`transition-all duration-200 origin-top-right overflow-hidden ${
                      showVisSettings ? "opacity-100 scale-100" : "opacity-0 scale-95 pointer-events-none"
                    }`}>
                      <div className="flex flex-col gap-1 p-2 w-[180px] rounded-lg bg-avionic-panel/90 backdrop-blur-xl border border-avionic-active shadow-2xl">
                        <div className="text-[9px] font-bold text-gray-500 uppercase tracking-wider mb-1">
                          Environment
                        </div>
                        
                        <VisToggle active={useRealTerrain} onClick={() => setUseRealTerrain(!useRealTerrain)} icon={<Mountain size={12} />} label="Real Terrain" />
                        <VisToggle active={showEngineTrail} onClick={() => setShowEngineTrail(!showEngineTrail)} icon={<Sparkles size={12} />} label="Engine Trails" />
                        <VisToggle active={isFullscreen} onClick={toggleFullscreen} icon={isFullscreen ? <Minimize size={12} /> : <Maximize size={12} />} label={isFullscreen ? "Exit Fullscreen" : "Fullscreen"} />

                        <div className="h-[1px] bg-avionic-active my-1" />
                        
                        <div className="px-1">
                          <div className="flex items-center justify-between text-[10px] text-gray-400 mb-1">
                            <div className="flex items-center gap-1"><Sun size={10} className="text-avionic-caution"/> Time</div>
                            <span className="font-bold text-avionic-current">
                              {String(Math.floor(timeOfDay)).padStart(2, "0")}:{String(Math.floor((timeOfDay % 1) * 60)).padStart(2, "0")}
                            </span>
                          </div>
                          <input type="range" min={0} max={24} step={0.25} value={timeOfDay} onChange={(e) => setTimeOfDay(parseFloat(e.target.value))} className="w-full h-1 bg-avionic-active rounded-full appearance-none cursor-pointer accent-avionic-selected" />
                        </div>
                      </div>
                    </div>
                  </div>
                </>
              )}

              <div ref={containerRef} className="absolute inset-0 bg-avionic-bg overflow-hidden">
                {centerTab === "3d" && (
                  <>
                    <Suspense fallback={null}>
                      <FlightScene 
                        samples={data.samples} 
                        comparisonSamples={comparisonData?.samples}
                        frame={frame} 
                        useRealTerrain={useRealTerrain} 
                        timeOfDay={timeOfDay} 
                        flightDate={data.startEpochMs ? new Date(data.startEpochMs) : new Date()}
                        airportIcao={data.airport}
                      />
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
                <PanelResizeHandle className="h-1 bg-avionic-active hover:bg-avionic-selected/50 transition-colors cursor-row-resize z-20" />
                <Panel defaultSize={bottomPanelSize} minSize={15} maxSize={50} className="bg-avionic-panel border-t border-avionic-active">
                  <ChartsPanel />
                </Panel>
              </>
            )}
          </PanelGroup>
        </Panel>

        {/* Right: Transcript Panel */}
        {showTranscriptPanel && (
          <>
            <PanelResizeHandle className="w-1 bg-avionic-active hover:bg-avionic-selected/50 transition-colors cursor-col-resize z-20" />
            <Panel defaultSize={rightPanelSize} minSize={15} maxSize={40} className="bg-avionic-panel flex flex-col h-full z-10 border-l border-avionic-active">
              <div className="flex items-center justify-between px-3 py-1.5 border-b border-avionic-active bg-avionic-header">
                <span className="text-[9px] font-bold text-avionic-selected tracking-wider">ATC / CVR TRANSCRIPT</span>
                <span className="text-[9px] text-gray-500">{transcript.length} items</span>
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

function PresetBtn({ active, onClick, label }: { active: boolean; onClick: () => void; label: string }) {
  return (
    <button
      onClick={onClick}
      className={`px-2 py-0.5 rounded-sm text-[9px] font-bold tracking-wide transition-colors ${
        active 
          ? "bg-avionic-selected/20 text-avionic-selected" 
          : "text-gray-500 hover:text-gray-300"
      }`}
    >
      {label}
    </button>
  );
}

function PanelToggleBtn({ active, onClick, icon, label }: { active: boolean; onClick: () => void; icon: React.ReactNode; label: string }) {
  return (
    <button
      onClick={onClick}
      className={`flex items-center gap-1 px-1.5 py-0.5 rounded text-[9px] font-bold tracking-wide transition-colors ${
        active 
          ? "text-avionic-current bg-avionic-active" 
          : "text-gray-500 hover:text-gray-300"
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
      className={`flex items-center gap-1 px-2 py-1 rounded text-[9px] font-bold tracking-wide transition-all ${
        active 
          ? "bg-avionic-active text-avionic-current shadow-sm" 
          : "text-gray-400 hover:text-white"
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
      className={`flex items-center gap-1 px-2 py-1 rounded text-[9px] font-bold tracking-wide transition-all ${
        active 
          ? "bg-avionic-selected/20 text-avionic-selected" 
          : "text-gray-400 hover:text-gray-200"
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
      className={`flex items-center justify-between w-full px-1.5 py-1 rounded text-[10px] transition-colors ${
        active 
          ? "bg-avionic-active text-avionic-current" 
          : "text-gray-400 hover:bg-avionic-active/50 hover:text-gray-300"
      }`}
    >
      <div className="flex items-center gap-1.5">
        {icon} <span>{label}</span>
      </div>
      <div className={`w-5 h-2.5 rounded-full relative transition-colors ${active ? "bg-avionic-selected" : "bg-gray-700"}`}>
        <div className={`absolute top-[1px] w-2 h-2 bg-white rounded-full transition-all ${active ? "left-[11px]" : "left-[1px]"}`} />
      </div>
    </button>
  );
}

function ConfigView() {
  const data = useFlightDataStore((s) => s.data);
  if (!data) return null;
  return (
    <div className="p-6 text-avionic-current text-xs overflow-y-auto h-full max-w-4xl mx-auto">
      <h3 className="text-avionic-selected font-bold tracking-widest mb-4 border-b border-avionic-active pb-2">FLIGHT METADATA</h3>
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
          <h3 className="text-avionic-selected font-bold tracking-widest mb-4 border-b border-avionic-active pb-2">COLUMN MAPPING</h3>
          <div className="grid grid-cols-[100px_1fr] gap-y-2 text-[10px] bg-avionic-header p-4 rounded-lg border border-avionic-active">
            {Object.entries(data.mapping).map(([k, v]) => (
              <div key={k} className="contents">
                <div className="text-gray-500 uppercase">{k}</div>
                <div className="text-avionic-selected truncate" title={v as string}>{v}</div>
              </div>
            ))}
          </div>
        </div>

        <div>
          <h3 className="text-avionic-selected font-bold tracking-widest mb-4 border-b border-avionic-active pb-2">FLIGHT PHASES</h3>
          <div className="flex flex-col gap-1.5">
            {data.phases.map((p, i) => (
              <div key={i} className="flex gap-4 text-[10px] p-2 bg-avionic-header rounded-md border border-avionic-active">
                <span className="text-gray-500 w-20">{formatTime(p.start)}–{formatTime(p.end)}</span>
                <span className="text-avionic-current font-bold">{p.label}</span>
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
    <div className="flex flex-col gap-1 p-3 bg-avionic-header rounded-lg border border-avionic-active">
      <div className="text-gray-500 text-[9px] uppercase font-bold tracking-wider">{label}</div>
      <div className="text-avionic-current font-medium text-sm">{value}</div>
    </div>
  );
}

function formatTime(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}
