"use client";

interface ConfigReadoutProps {
  flap: number;
  gear: number;
  radioAlt: number;
  airGround: "AIR" | "GND";
}

/**
 * Flap/Gear/Radio-altitude config readout panel — like the ATSB screenshot's
 * bottom-right block.
 */
export function ConfigReadout({ flap, gear, radioAlt, airGround }: ConfigReadoutProps) {
  const gearDown = !isNaN(gear) && gear > 0.5;
  const flapValid = !isNaN(flap);
  const raValid = !isNaN(radioAlt);

  return (
    <div
      style={{
        background: "#0D1117",
        border: "1px solid #1F2937",
        borderRadius: 4,
        padding: 8,
        fontFamily: "monospace",
        fontSize: 11,
        color: "#ffffff",
        display: "flex",
        flexDirection: "column",
        gap: 4,
      }}
    >
      <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
        <span style={{ color: "#9ca3af" }}>AIR/GND</span>
        <span style={{ color: airGround === "AIR" ? "#06b6d4" : "#fbbf24", fontWeight: "bold" }}>
          {airGround}
        </span>
      </div>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
        <span style={{ color: "#9ca3af" }}>GEAR</span>
        <span style={{ color: gearDown ? "#22c55e" : "#ffffff", fontWeight: "bold" }}>
          {!isNaN(gear) ? (gearDown ? "DOWN" : "UP") : "—"}
        </span>
      </div>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
        <span style={{ color: "#9ca3af" }}>FLAP</span>
        <span style={{ color: flapValid ? (flap > 0 ? "#22c55e" : "#ffffff") : "#6b7280", fontWeight: "bold" }}>
          {flapValid ? `${Math.round(flap)}°` : "—"}
        </span>
      </div>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
        <span style={{ color: "#9ca3af" }}>RADIO ALT</span>
        <span style={{ color: raValid ? (radioAlt < 200 ? "#ef4444" : radioAlt < 1000 ? "#fbbf24" : "#ffffff") : "#6b7280", fontWeight: "bold" }}>
          {raValid ? `${Math.round(radioAlt)} ft` : "—"}
        </span>
      </div>
    </div>
  );
}
