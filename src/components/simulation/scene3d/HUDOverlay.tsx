"use client";

import { useMemo } from "react";
import { usePlaybackStore } from "@/store/playbackStore";
import { useFlightDataStore } from "@/store/flightDataStore";
import { interpolateSample } from "@/lib/simulation/interpolation";

/**
 * HUD overlay drawn on top of the 3D view.
 * Mirrors the ATSB screenshot's text overlays: UTC, countdown to next event,
 * altitude AGL, roll/pitch, etc.
 */
export function HUDOverlay() {
  const currentTime = usePlaybackStore((s) => s.currentTime);
  const data = useFlightDataStore((s) => s.data);

  const sample = useMemo(() => {
    if (!data) return null;
    return interpolateSample(data.samples, currentTime);
  }, [data, currentTime]);

  if (!sample || !data) return null;

  // Find next event for countdown
  const nextEvent = data.events.find((e) => e.t > currentTime + 0.5);
  const countdown = nextEvent ? nextEvent.t - currentTime : null;

  const utcTime = data.startEpochMs
    ? new Date(data.startEpochMs + currentTime * 1000).toISOString().slice(11, 19)
    : formatTime(currentTime);

  return (
    <>
      {/* Top-left: title + UTC + countdown */}
      <div
        style={{
          position: "absolute",
          top: 12,
          left: 12,
          background: "rgba(0, 0, 0, 0.7)",
          border: "1px solid rgba(251, 191, 36, 0.4)",
          borderRadius: 4,
          padding: "8px 12px",
          color: "#fbbf24",
          fontFamily: "monospace",
          fontSize: 11,
          lineHeight: 1.6,
          pointerEvents: "none",
          backdropFilter: "blur(4px)",
          minWidth: 220,
        }}
      >
        {data.callsign && (
          <div style={{ fontWeight: "bold", color: "#fbbf24", fontSize: 13 }}>
            {data.callsign}
          </div>
        )}
        {data.airport && (
          <div style={{ color: "#9ca3af", fontSize: 10 }}>
            Route: {data.airport}
          </div>
        )}
        <div style={{ marginTop: 4, color: "#e5e7eb" }}>
          UTC: <span style={{ color: "#fbbf24" }}>{utcTime}</span>
        </div>
        {countdown !== null && (
          <div style={{ color: "#e5e7eb" }}>
            T-{formatTime(countdown)} →{" "}
            <span style={{ color: "#34d399" }}>{nextEvent?.label}</span>
          </div>
        )}
      </div>

      {/* Top-right: telemetry readout */}
      <div
        style={{
          position: "absolute",
          top: 12,
          right: 12,
          background: "rgba(0, 0, 0, 0.7)",
          border: "1px solid rgba(251, 191, 36, 0.4)",
          borderRadius: 4,
          padding: "8px 12px",
          color: "#e5e7eb",
          fontFamily: "monospace",
          fontSize: 11,
          lineHeight: 1.6,
          pointerEvents: "none",
          backdropFilter: "blur(4px)",
          textAlign: "right",
        }}
      >
        <div>
          ALT <span style={{ color: "#fbbf24" }}>{!isNaN(sample.alt) ? Math.round(sample.alt) : "—"} ft</span>
        </div>
        <div>
          AGL <span style={{ color: !isNaN(sample.radioAlt) && sample.radioAlt < 200 ? "#ef4444" : "#fbbf24" }}>
            {!isNaN(sample.radioAlt) ? Math.round(sample.radioAlt) : "—"} ft
          </span>
        </div>
        <div>
          IAS <span style={{ color: "#fbbf24" }}>{!isNaN(sample.ias) ? Math.round(sample.ias) : "—"} kt</span>
        </div>
        <div>
          HDG <span style={{ color: "#fbbf24" }}>{!isNaN(sample.heading) ? Math.round(sample.heading) : "—"}°</span>
        </div>
        <div>
          PITCH <span style={{ color: "#fbbf24" }}>{!isNaN(sample.pitch) ? sample.pitch.toFixed(1) : "—"}°</span>
        </div>
        <div>
          ROLL <span style={{ color: sample.roll > 30 || sample.roll < -30 ? "#ef4444" : "#fbbf24" }}>
            {!isNaN(sample.roll) ? sample.roll.toFixed(1) : "—"}°
          </span>
        </div>
      </div>

      {/* Bottom-left: lat/lon */}
      <div
        style={{
          position: "absolute",
          bottom: 12,
          left: 12,
          background: "rgba(0, 0, 0, 0.6)",
          borderRadius: 4,
          padding: "4px 8px",
          color: "#9ca3af",
          fontFamily: "monospace",
          fontSize: 10,
          pointerEvents: "none",
          backdropFilter: "blur(4px)",
        }}
      >
        {!isNaN(sample.lat) && !isNaN(sample.lon) && (
          <>
            LAT {sample.lat.toFixed(5)} LON {sample.lon.toFixed(5)}
          </>
        )}
      </div>
    </>
  );
}

function formatTime(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}
