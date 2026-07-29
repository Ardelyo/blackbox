"use client";

import { useMemo } from "react";
import { AttitudeIndicator } from "./AttitudeIndicator";
import { TapeGauge } from "./TapeGauge";
import { HeadingCompass } from "./HeadingCompass";
import { ArcGauge } from "./ArcGauge";
import { ConfigReadout } from "./ConfigReadout";
import { usePlaybackStore } from "@/store/playbackStore";
import { useFlightDataStore } from "@/store/flightDataStore";
import { interpolateSample } from "@/lib/simulation/interpolation";

/**
 * Primary Flight Display (PFD) panel.
 *
 * Subscribes to playback currentTime and re-evaluates the interpolated sample
 * on every render. All instruments share the same sample — no drift.
 */
export function PFDPanel() {
  const currentTime = usePlaybackStore((s) => s.currentTime);
  const data = useFlightDataStore((s) => s.data);

  const sample = useMemo(() => {
    if (!data) return null;
    return interpolateSample(data.samples, currentTime);
  }, [data, currentTime]);

  if (!sample) {
    return (
      <div style={{ padding: 16, color: "#6b7280", fontFamily: "monospace" }}>
        No flight data loaded.
      </div>
    );
  }

  const airGround = !isNaN(sample.radioAlt)
    ? sample.radioAlt > 5
      ? "AIR"
      : "GND"
    : !isNaN(sample.alt) && sample.alt > 50
    ? "AIR"
    : "GND";

  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        gap: 8,
        padding: 8,
        background: "#0a0e14",
        borderRadius: 6,
      }}
    >
      {/* Top row: airspeed | ADI | altitude */}
      <div style={{ display: "flex", alignItems: "center", gap: 8, justifyContent: "center" }}>
        <TapeGauge
          value={sample.ias}
          range={80}
          tickSpacing={10}
          majorTick={20}
          label="IAS"
          unit="KT"
          color="#00ff88"
          alignRight={false}
          redZone={{ min: 360, max: 460 }}
        />
        <AttitudeIndicator pitch={sample.pitch} roll={sample.roll} size={220} />
        <TapeGauge
          value={sample.alt}
          range={500}
          tickSpacing={100}
          majorTick={500}
          label="ALT"
          unit="FT"
          color="#00ff88"
          alignRight={true}
          trend={sample.vs}
        />
      </div>

      {/* Heading compass */}
      <HeadingCompass heading={sample.heading} size={300} />

      {/* Engine N1 gauges */}
      <div style={{ display: "flex", gap: 8, justifyContent: "center" }}>
        <ArcGauge
          value={sample.n1_1}
          min={0}
          max={110}
          label="N1 L"
          unit="%"
          redline={100}
          color="#00ff88"
          size={120}
        />
        <ArcGauge
          value={sample.n1_2}
          min={0}
          max={110}
          label="N1 R"
          unit="%"
          redline={100}
          color="#00ff88"
          size={120}
        />
      </div>

      {/* Config readout */}
      <ConfigReadout
        flap={sample.flap}
        gear={sample.gear}
        radioAlt={sample.radioAlt}
        airGround={airGround as "AIR" | "GND"}
      />

      {/* Live telemetry numeric block */}
      <div
        style={{
          background: "#020617",
          border: "1px solid #1f2937",
          borderRadius: 4,
          padding: 6,
          fontFamily: "monospace",
          fontSize: 10,
          color: "#9ca3af",
          display: "grid",
          gridTemplateColumns: "1fr 1fr",
          gap: 4,
        }}
      >
        <div>VS: <span style={{ color: sample.vs > 0 ? "#00ff88" : sample.vs < 0 ? "#ef4444" : "#e5e7eb" }}>{!isNaN(sample.vs) ? `${Math.round(sample.vs)} fpm` : "—"}</span></div>
        <div>GS: <span style={{ color: "#e5e7eb" }}>{!isNaN(sample.gs) ? `${Math.round(sample.gs)} kt` : "—"}</span></div>
        <div>PITCH: <span style={{ color: "#e5e7eb" }}>{!isNaN(sample.pitch) ? `${sample.pitch.toFixed(1)}°` : "—"}</span></div>
        <div>ROLL: <span style={{ color: "#e5e7eb" }}>{!isNaN(sample.roll) ? `${sample.roll.toFixed(1)}°` : "—"}</span></div>
        <div>WIND: <span style={{ color: "#e5e7eb" }}>{!isNaN(sample.windSpd) ? `${Math.round(sample.windSpd)}/${Math.round(sample.windDir)}°` : "—"}</span></div>
        <div>T: <span style={{ color: "#fbbf24" }}>{formatTime(currentTime)}</span></div>
      </div>
    </div>
  );
}

function formatTime(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}
