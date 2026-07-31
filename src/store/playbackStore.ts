"use client";

import { useFlightDataStore } from "./flightDataStore";

import { create } from "zustand";
import type { CameraMode, CenterTab } from "@/lib/types";

export type LayoutPreset = "INVESTIGATION" | "CINEMATIC" | "PRESENTATION";

interface PlaybackState {
  /** Current simulation time in seconds (relative to flight start). */
  currentTime: number;
  isPlaying: boolean;
  /** Playback speed multiplier (0.25x to 16x). */
  playbackSpeed: number;
  loop: boolean;
  /** Internally tracked last wall-clock time (ms) for delta computation. */
  _lastWallMs: number;
  cameraMode: CameraMode;
  centerTab: CenterTab;
  layoutPreset: LayoutPreset;
  showTranscriptPanel: boolean;
  showCockpit: boolean;
  showCharts: boolean;
  leftPanelSize: number;
  rightPanelSize: number;
  bottomPanelSize: number;
  selectedEventId: string | null;
  hoverTime: number | null;
  /** Range to zoom the charts to: [startSeconds, endSeconds], null means full flight */
  zoomRange: [number, number] | null;
  /** Whether to use real-world terrain tiles instead of synthetic ground plane. */
  useRealTerrain: boolean;
  /** Whether to show engine exhaust glow / particle trail. */
  showEngineTrail: boolean;
  /** Time of day for sun position (0-24 hours). */
  timeOfDay: number;
  setCurrentTime: (t: number) => void;
  advance: (deltaWallMs: number) => void;
  play: () => void;
  pause: () => void;
  togglePlay: () => void;
  setPlaybackSpeed: (s: number) => void;
  setLoop: (b: boolean) => void;
  setCameraMode: (m: CameraMode) => void;
  setCenterTab: (t: CenterTab) => void;
  applyLayoutPreset: (preset: LayoutPreset) => void;
  setPanelSizes: (left: number, right: number, bottom: number) => void;
  toggleTranscriptPanel: () => void;
  toggleCockpit: () => void;
  toggleCharts: () => void;
  setSelectedEventId: (id: string | null) => void;
  setHoverTime: (t: number | null) => void;
  setZoomRange: (range: [number, number] | null) => void;
  setUseRealTerrain: (b: boolean) => void;
  setShowEngineTrail: (b: boolean) => void;
  setTimeOfDay: (t: number) => void;
  reset: () => void;
}

export const usePlaybackStore = create<PlaybackState>((set, get) => ({
  currentTime: 0,
  isPlaying: false,
  playbackSpeed: 1,
  loop: false,
  _lastWallMs: 0,
  cameraMode: "chase",
  centerTab: "3d",
  layoutPreset: "INVESTIGATION",
  showTranscriptPanel: true,
  showCockpit: true,
  showCharts: true,
  leftPanelSize: 20,
  rightPanelSize: 20,
  bottomPanelSize: 30,
  selectedEventId: null,
  hoverTime: null,
  zoomRange: null,
  useRealTerrain: false,
  showEngineTrail: true,
  timeOfDay: 12, // noon by default
  setCurrentTime: (t) => set({ currentTime: t, _lastWallMs: performance.now() }),
  advance: (deltaWallMs) => {
    const s = get();
    if (!s.isPlaying) return;
    const dt = (deltaWallMs / 1000) * s.playbackSpeed;
    let next = s.currentTime + dt;
    // Loop / clamp is enforced in the hook that has access to duration
    set({ currentTime: next, _lastWallMs: performance.now() });
  },
  play: () =>
    set((s) => {
      const data = useFlightDataStore.getState().data;
      const duration = data?.duration ?? 0;
      const atEnd = duration > 0 && s.currentTime >= duration - 0.1;
      return {
        isPlaying: true,
        currentTime: atEnd ? 0 : s.currentTime,
        _lastWallMs: performance.now(),
      };
    }),
  pause: () => set({ isPlaying: false }),
  togglePlay: () =>
    set((s) => {
      const data = useFlightDataStore.getState().data;
      const duration = data?.duration ?? 0;
      const atEnd = duration > 0 && s.currentTime >= duration - 0.1;
      const willPlay = !s.isPlaying;
      return {
        isPlaying: willPlay,
        currentTime: willPlay && atEnd ? 0 : s.currentTime,
        _lastWallMs: performance.now(),
      };
    }),
  setPlaybackSpeed: (s) => set({ playbackSpeed: s }),
  setLoop: (b) => set({ loop: b }),
  setCameraMode: (m) => set({ cameraMode: m }),
  setCenterTab: (t) => set({ centerTab: t }),
  applyLayoutPreset: (preset) => {
    if (preset === "INVESTIGATION") {
      set({ layoutPreset: preset, showCockpit: true, showTranscriptPanel: true, showCharts: true, leftPanelSize: 20, rightPanelSize: 20, bottomPanelSize: 30 });
    } else if (preset === "CINEMATIC") {
      set({ layoutPreset: preset, showCockpit: false, showTranscriptPanel: false, showCharts: false, leftPanelSize: 0, rightPanelSize: 0, bottomPanelSize: 0 });
    } else if (preset === "PRESENTATION") {
      set({ layoutPreset: preset, showCockpit: false, showTranscriptPanel: true, showCharts: false, leftPanelSize: 0, rightPanelSize: 25, bottomPanelSize: 0 });
    }
  },
  setPanelSizes: (left, right, bottom) => set({ leftPanelSize: left, rightPanelSize: right, bottomPanelSize: bottom }),
  toggleTranscriptPanel: () =>
    set((s) => ({ showTranscriptPanel: !s.showTranscriptPanel, layoutPreset: "INVESTIGATION" })),
  toggleCockpit: () => set((s) => ({ showCockpit: !s.showCockpit, layoutPreset: "INVESTIGATION" })),
  toggleCharts: () => set((s) => ({ showCharts: !s.showCharts, layoutPreset: "INVESTIGATION" })),
  setSelectedEventId: (id) => set({ selectedEventId: id }),
  setHoverTime: (t) => set({ hoverTime: t }),
  setZoomRange: (range) => set({ zoomRange: range }),
  setUseRealTerrain: (b) => set({ useRealTerrain: b }),
  setShowEngineTrail: (b) => set({ showEngineTrail: b }),
  setTimeOfDay: (t) => set({ timeOfDay: t }),
  reset: () =>
    set({
      currentTime: 0,
      isPlaying: false,
      selectedEventId: null,
      hoverTime: null,
      zoomRange: null,
      _lastWallMs: 0,
    }),
}));
