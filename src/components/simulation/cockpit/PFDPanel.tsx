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
 * Primary Flight Display (PFD) panel with Flight Mode Annunciator (FMA) & VSI.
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

  const vsValue = !isNaN(sample.vs) ? sample.vs : 0;
  // VSI scale position (-6000 to +6000 fpm mapped to -80px to +80px)
  const vsiOffset = Math.max(-80, Math.min(80, (vsValue / 6000) * 80));

  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        gap: 8,
        padding: 8,
        background: "transparent",
        borderRadius: 6,
      }}
    >
      {/* Flight Mode Annunciator (FMA) Banner */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "1fr 1fr 1fr 1fr 1fr",
          gap: 2,
          background: "#161B22",
          border: "1px solid #1F2937",
          borderRadius: 4,
          padding: "4px 2px",
          fontFamily: "monospace",
          fontSize: 9,
          fontWeight: "bold",
          textAlign: "center",
        }}
      >
        <div style={{ color: "#22c55e" }}>AP1</div>
        <div style={{ color: "#22c55e" }}>FD1</div>
        <div style={{ color: "#22c55e" }}>A/THR</div>
        <div style={{ color: "#06b6d4" }}>NAV</div>
        <div style={{ color: sample.alt > 25000 ? "#d946ef" : "#22c55e" }}>
          {sample.alt > 25000 ? "ALT CRZ" : sample.vs > 200 ? "CLB" : sample.vs < -200 ? "DES" : "ALT"}
        </div>
      </div>

      {/* Top row: airspeed | ADI | altitude | VSI */}
      <div style={{ display: "flex", alignItems: "center", gap: 6, justifyContent: "center" }}>
        <TapeGauge
          value={sample.ias}
          range={80}
          tickSpacing={10}
          majorTick={20}
          label="IAS"
          unit="KT"
          color="#ffffff"
          alignRight={false}
          redZone={{ min: 360, max: 460 }}
        />
        <AttitudeIndicator pitch={sample.pitch} roll={sample.roll} size={190} />
        <TapeGauge
          value={sample.alt}
          range={500}
          tickSpacing={100}
          majorTick={500}
          label="ALT"
          unit="FT"
          color="#ffffff"
          alignRight={true}
          trend={sample.vs}
        />

        {/* VSI (Vertical Speed Indicator Tape) */}
        <div
          style={{
            width: 24,
            height: 260,
            background: "#0D1117",
            border: "1px solid #1F2937",
            borderRadius: 4,
            position: "relative",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            fontSize: 8,
            color: "#6b7280",
          }}
        >
          <div style={{ position: "absolute", top: 2, fontSize: 8, color: "#9ca3af" }}>VSI</div>
          <div style={{ position: "absolute", top: 20 }}>+6</div>
          <div style={{ position: "absolute", top: 60 }}>+2</div>
          <div style={{ position: "absolute", top: 125, color: "#ffffff", fontWeight: "bold" }}>0</div>
          <div style={{ position: "absolute", bottom: 60 }}>-2</div>
          <div style={{ position: "absolute", bottom: 20 }}>-6</div>

          {/* VSI Pointer */}
          <div
            style={{
              position: "absolute",
              top: 130 - vsiOffset - 6,
              left: 2,
              width: 0,
              height: 0,
              borderTop: "6px solid transparent",
              borderBottom: "6px solid transparent",
              borderRight: "12px solid #22c55e",
              transition: "top 0.1s",
            }}
          />
        </div>
      </div>

      {/* Heading compass */}
      <HeadingCompass heading={sample.heading} size={280} />

      {/* Engine N1 gauges */}
      <div style={{ display: "flex", gap: 8, justifyContent: "center" }}>
        <ArcGauge
          value={sample.n1_1}
          min={0}
          max={110}
          label="N1 L"
          unit="%"
          redline={100}
          color="#ffffff"
          size={110}
        />
        <ArcGauge
          value={sample.n1_2}
          min={0}
          max={110}
          label="N1 R"
          unit="%"
          redline={100}
          color="#ffffff"
          size={110}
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
          background: "#0D1117",
          border: "1px solid #1F2937",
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
        <div>VS: <span style={{ color: sample.vs > 0 ? "#22c55e" : sample.vs < 0 ? "#ef4444" : "#ffffff" }}>{!isNaN(sample.vs) ? `${Math.round(sample.vs)} fpm` : "—"}</span></div>
        <div>GS: <span style={{ color: "#ffffff" }}>{!isNaN(sample.gs) ? `${Math.round(sample.gs)} kt` : "—"}</span></div>
        <div>PITCH: <span style={{ color: "#ffffff" }}>{!isNaN(sample.pitch) ? `${sample.pitch.toFixed(1)}°` : "—"}</span></div>
        <div>ROLL: <span style={{ color: "#ffffff" }}>{!isNaN(sample.roll) ? `${sample.roll.toFixed(1)}°` : "—"}</span></div>
        <div>WIND: <span style={{ color: "#ffffff" }}>{!isNaN(sample.windSpd) ? `${Math.round(sample.windSpd)}/${Math.round(sample.windDir)}°` : "—"}</span></div>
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
