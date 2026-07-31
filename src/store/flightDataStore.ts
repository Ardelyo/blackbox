"use client";

import { create } from "zustand";
import type { FlightData, TranscriptEntry } from "@/lib/types";
import { detectPhases } from "@/lib/simulation/phaseDetection";
import { detectEvents } from "@/lib/simulation/eventDetection";

interface FlightDataState {
  data: FlightData | null;
  comparisonData: FlightData | null;
  transcript: TranscriptEntry[];
  isLoading: boolean;
  error: string | null;
  setData: (
    samples: FlightData["samples"],
    opts?: {
      rawColumns?: string[];
      mapping?: FlightData["mapping"];
      startEpochMs?: number;
      skippedRows?: number;
      airport?: string;
      callsign?: string;
    },
  ) => void;
  setComparisonData: (
    samples: FlightData["samples"],
    opts?: {
      rawColumns?: string[];
      mapping?: FlightData["mapping"];
      startEpochMs?: number;
      skippedRows?: number;
      airport?: string;
      callsign?: string;
    },
  ) => void;
  clearComparisonData: () => void;
  setTranscript: (entries: TranscriptEntry[]) => void;
  clear: () => void;
}

export const useFlightDataStore = create<FlightDataState>((set) => ({
  data: null,
  comparisonData: null,
  transcript: [],
  isLoading: false,
  error: null,
  setData: (samples, opts = {}) => {
    if (samples.length === 0) {
      set({ data: null, error: "No valid samples after parsing." });
      return;
    }
    const phases = detectPhases(samples);
    const events = detectEvents(samples);
    const duration = samples[samples.length - 1].t - samples[0].t;
    set({
      data: {
        samples,
        phases,
        events,
        rawColumns: opts.rawColumns ?? [],
        mapping: opts.mapping ?? {},
        duration,
        startEpochMs: opts.startEpochMs,
        skippedRows: opts.skippedRows ?? 0,
        airport: opts.airport,
        callsign: opts.callsign,
      },
      error: null,
      isLoading: false,
    });
  },
  setComparisonData: (samples, opts = {}) => {
    if (samples.length === 0) return;
    const phases = detectPhases(samples);
    const events = detectEvents(samples);
    const duration = samples[samples.length - 1].t - samples[0].t;
    set({
      comparisonData: {
        samples,
        phases,
        events,
        rawColumns: opts.rawColumns ?? [],
        mapping: opts.mapping ?? {},
        duration,
        startEpochMs: opts.startEpochMs,
        skippedRows: opts.skippedRows ?? 0,
        airport: opts.airport,
        callsign: opts.callsign ?? "GHOST_FLIGHT",
      },
    });
  },
  clearComparisonData: () => set({ comparisonData: null }),
  setTranscript: (entries) => set({ transcript: entries }),
  clear: () => set({ data: null, comparisonData: null, transcript: [], error: null, isLoading: false }),
}));
