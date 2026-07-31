"use client";

import { useEffect, useMemo, useRef, useState, useCallback } from "react";
import { useFlightDataStore } from "@/store/flightDataStore";
import { usePlaybackStore } from "@/store/playbackStore";
import { Search, Volume2, VolumeX } from "lucide-react";

/** Scrollable transcript list with search, filter, active-line highlight, and speech audio synthesis. */
export function TranscriptPanel() {
  const transcript = useFlightDataStore((s) => s.transcript);
  const currentTime = usePlaybackStore((s) => s.currentTime);
  const isPlaying = usePlaybackStore((s) => s.isPlaying);
  const setCurrentTime = usePlaybackStore((s) => s.setCurrentTime);
  const listRef = useRef<HTMLDivElement>(null);

  const [searchQuery, setSearchQuery] = useState("");
  const [selectedSpeaker, setSelectedSpeaker] = useState<string>("ALL");
  const [audioEnabled, setAudioEnabled] = useState(false);

  const activeIdx = useMemo(() => {
    let idx = -1;
    for (let i = 0; i < transcript.length; i++) {
      if (transcript[i].startTime <= currentTime) idx = i;
      else break;
    }
    return idx;
  }, [transcript, currentTime]);

  // Speech Audio Synthesis for active line
  const lastSpokenIdxRef = useRef<number>(-1);
  useEffect(() => {
    if (!audioEnabled || !isPlaying || activeIdx < 0 || activeIdx === lastSpokenIdxRef.current) return;
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      const entry = transcript[activeIdx];
      if (entry && entry.text) {
        window.speechSynthesis.cancel();
        const utter = new SpeechSynthesisUtterance(entry.text);
        utter.rate = 1.1;
        window.speechSynthesis.speak(utter);
        lastSpokenIdxRef.current = activeIdx;
      }
    }
  }, [activeIdx, audioEnabled, isPlaying, transcript]);

  // Auto-scroll active entry into view
  useEffect(() => {
    if (activeIdx < 0 || !listRef.current) return;
    const el = listRef.current.querySelector<HTMLElement>(`[data-idx="${activeIdx}"]`);
    if (el) {
      el.scrollIntoView({ block: "nearest", behavior: "smooth" });
    }
  }, [activeIdx]);

  // Filter entries
  const filteredTranscript = useMemo(() => {
    return transcript.filter((e) => {
      const matchesSearch = !searchQuery || e.text.toLowerCase().includes(searchQuery.toLowerCase()) || (e.speaker && e.speaker.toLowerCase().includes(searchQuery.toLowerCase()));
      const matchesSpeaker = selectedSpeaker === "ALL" || (e.speaker && e.speaker.toUpperCase().startsWith(selectedSpeaker));
      return matchesSearch && matchesSpeaker;
    });
  }, [transcript, searchQuery, selectedSpeaker]);

  if (transcript.length === 0) {
    return (
      <div style={{ padding: 16, color: "#6b7280", fontFamily: "monospace", fontSize: 11 }}>
        No transcript loaded.
        <br /><br />
        Upload a CVR/ATC transcript file (.srt, .vtt, .csv, or .txt with timestamps) to see synchronized captions here.
      </div>
    );
  }

  return (
    <div style={{ height: "100%", display: "flex", flexDirection: "column", fontFamily: "monospace", fontSize: 11 }}>
      {/* Search & Filter Header */}
      <div style={{ padding: 6, background: "#161B22", borderBottom: "1px solid #1F2937", display: "flex", flexDirection: "column", gap: 6 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 6, background: "#0D1117", border: "1px solid #1F2937", borderRadius: 4, padding: "2px 6px" }}>
          <Search size={12} style={{ color: "#64748b" }} />
          <input
            type="text"
            placeholder="Search transcript..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            style={{ width: "100%", background: "transparent", border: "none", outline: "none", color: "#ffffff", fontSize: 11, fontFamily: "monospace" }}
          />
          <button
            onClick={() => setAudioEnabled(!audioEnabled)}
            title={audioEnabled ? "Disable ATC Speech Synthesis" : "Enable ATC Speech Synthesis"}
            style={{ background: "transparent", border: "none", cursor: "pointer", color: audioEnabled ? "#06b6d4" : "#64748b" }}
          >
            {audioEnabled ? <Volume2 size={14} /> : <VolumeX size={14} />}
          </button>
        </div>

        {/* Speaker pills */}
        <div style={{ display: "flex", gap: 3, flexWrap: "wrap" }}>
          {["ALL", "CAPT", "FO", "ATC", "GPWS"].map((spk) => (
            <button
              key={spk}
              onClick={() => setSelectedSpeaker(spk)}
              style={{
                fontSize: 9,
                fontWeight: "bold",
                padding: "2px 6px",
                borderRadius: 3,
                background: selectedSpeaker === spk ? "#1F2937" : "transparent",
                color: selectedSpeaker === spk ? "#ffffff" : "#9ca3af",
                border: selectedSpeaker === spk ? "1px solid #06b6d4" : "1px solid transparent",
                cursor: "pointer",
              }}
            >
              {spk}
            </button>
          ))}
        </div>
      </div>

      {/* Transcript List */}
      <div ref={listRef} style={{ flex: 1, overflowY: "auto", padding: 4 }}>
        {filteredTranscript.map((e, i) => {
          const originalIdx = transcript.indexOf(e);
          const isActive = originalIdx === activeIdx;
          return (
            <div
              key={`t-${i}`}
              data-idx={originalIdx}
              onClick={() => setCurrentTime(e.startTime)}
              style={{
                padding: "4px 6px",
                margin: "2px 0",
                borderRadius: 3,
                cursor: "pointer",
                background: isActive ? "rgba(6, 182, 212, 0.15)" : "transparent",
                borderLeft: isActive ? "3px solid #06b6d4" : "3px solid transparent",
                color: isActive ? "#ffffff" : "#d1d5db",
                transition: "background 0.15s",
              }}
            >
              <div style={{ display: "flex", gap: 6, alignItems: "baseline" }}>
                <span style={{ color: "#6b7280", fontSize: 10 }}>
                  {formatTime(e.startTime)}
                </span>
                {e.speaker && (
                  <span
                    style={{
                      color: speakerColor(e.speaker),
                      fontWeight: "bold",
                      fontSize: 10,
                    }}
                  >
                    {e.speaker}
                  </span>
                )}
              </div>
              <div style={{ marginTop: 1, color: isActive ? "#ffffff" : "#9ca3af", fontWeight: isActive ? "bold" : "normal" }}>
                {e.text}
              </div>
            </div>
          );
        })}
      </div>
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

function speakerColor(speaker: string): string {
  const s = speaker.toUpperCase();
  if (s.startsWith("CAPT") || s.startsWith("FO") || s.startsWith("F/O")) return "#ffffff"; // actual readings/normal comms
  if (s.startsWith("ATC")) return "#ffffff"; // actual readings/normal comms
  if (s.startsWith("WARN") || s.startsWith("TCAS") || s.startsWith("GPWS")) return "#ef4444"; // red/emergency
  if (s.startsWith("SYS")) return "#06b6d4"; // automated system readout
  return "#ffffff";
}

/** Floating caption overlay shown on top of the 3D view. */
export function CaptionOverlay() {
  const transcript = useFlightDataStore((s) => s.transcript);
  const currentTime = usePlaybackStore((s) => s.currentTime);

  const active = useMemo(() => {
    let entry: any = null;
    for (const e of transcript) {
      if (e.startTime <= currentTime) {
        if (e.endTime !== undefined) {
          if (currentTime <= e.endTime) entry = e;
        } else {
          // Add artificial duration if no end time (e.g. 5 seconds)
          if (currentTime <= e.startTime + 5) entry = e;
        }
      } else break;
    }
    return entry;
  }, [transcript, currentTime]);

  if (!active) return null;

  return (
    <div
      style={{
        position: "absolute",
        bottom: 16,
        left: "50%",
        transform: "translateX(-50%)",
        maxWidth: "80%",
        background: "rgba(13, 17, 23, 0.85)", // avionic-panel
        border: "1px solid #1F2937", // avionic-active
        borderRadius: 4,
        padding: "8px 14px",
        color: "#ffffff",
        fontFamily: "monospace",
        fontSize: 14,
        textAlign: "center",
        pointerEvents: "none",
        backdropFilter: "blur(4px)",
      }}
    >
      {active.speaker && (
        <span style={{ color: speakerColor(active.speaker), fontWeight: "bold", marginRight: 8, letterSpacing: 1 }}>
          {active.speaker}:
        </span>
      )}
      <span style={{ color: "#ffffff", fontWeight: "bold" }}>{active.text}</span>
    </div>
  );
}
