import type { FlightPhase, FlightSample, FlightPhaseKind } from "../types";

const GROUND_SPEED_KT = 30; // below this -> on ground
const LOW_ALT_FT = 50; // AGL threshold for "ground" if radioAlt available
const CLIMB_RATE_FPM = 300;
const CRUISE_ALT_FT = 10000;

/**
 * Heuristically detect flight phases from the sample stream.
 * Produces a contiguous list of { kind, start, end } covering the full flight.
 *
 * Phases:
 *   TAXI          — on ground, slow
 *   TAKEOFF       — on ground, accelerating, GS > 30 kt
 *   INITIAL_CLIMB — first 1000 ft AGL after wheels-up
 *   CLIMB         — climbing above 1000 ft AGL, below cruise
 *   CRUISE        — level flight near max altitude
 *   DESCENT       — descending
 *   APPROACH      — descending below 3000 ft AGL toward landing
 *   LANDING       — below 50 ft AGL on final
 */
export function detectPhases(samples: FlightSample[]): FlightPhase[] {
  if (samples.length === 0) return [];
  const phases: FlightPhase[] = [];
  let currentKind: FlightPhaseKind = "TAXI";
  let currentStart = samples[0].t;
  let maxAltSeen = 0;
  let wasAirborne = false;

  const pushCurrent = (end: number) => {
    if (end > currentStart) {
      phases.push({
        kind: currentKind,
        label: PHASE_LABELS[currentKind],
        start: currentStart,
        end,
      });
    }
  };

  const transition = (kind: FlightPhaseKind, t: number) => {
    if (kind === currentKind) return;
    pushCurrent(t);
    currentKind = kind;
    currentStart = t;
  };

  for (let i = 1; i < samples.length; i++) {
    const s = samples[i];
    const prev = samples[i - 1];
    const agl = !isNaN(s.radioAlt) ? s.radioAlt : s.alt;
    const gs = !isNaN(s.gs) ? s.gs : s.ias;
    const prevAgl = !isNaN(prev.radioAlt) ? prev.radioAlt : prev.alt;

    if (!isNaN(s.alt) && s.alt > maxAltSeen) maxAltSeen = s.alt;

    const onGround = agl < LOW_ALT_FT && (!isFinite(gs) || gs < GROUND_SPEED_KT);
    const airborne = agl >= LOW_ALT_FT || (isFinite(gs) && gs > 80);

    if (onGround && !wasAirborne) {
      // Still taxiing or starting takeoff roll
      if (isFinite(gs) && gs > 30 && currentKind === "TAXI") {
        transition("TAKEOFF", s.t);
      }
    } else if (airborne) {
      wasAirborne = true;
      const climbing = s.alt > prev.alt + 5;
      const descending = s.alt < prev.alt - 5;
      const vs = !isNaN(s.vs) ? s.vs : (s.alt - prev.alt) * 60 / Math.max(0.1, s.t - prev.t);

      if (agl < 1000) {
        transition("INITIAL_CLIMB", s.t);
      } else if (climbing || vs > CLIMB_RATE_FPM) {
        if (s.alt < maxAltSeen - 5000 || s.alt < CRUISE_ALT_FT) {
          transition("CLIMB", s.t);
        } else {
          transition("CRUISE", s.t);
        }
      } else if (descending || vs < -CLIMB_RATE_FPM) {
        if (agl < 3000) {
          transition("APPROACH", s.t);
        } else {
          transition("DESCENT", s.t);
        }
      } else {
        // Level flight
        if (s.alt > maxAltSeen * 0.7 && s.alt > CRUISE_ALT_FT) {
          transition("CRUISE", s.t);
        }
      }

      // Landing detection
      if (agl < 50 && (descending || vs < -200)) {
        transition("LANDING", s.t);
      }
    } else if (wasAirborne && onGround) {
      // Just touched down
      transition("LANDING", s.t);
      // After slow, back to taxi
      if (isFinite(gs) && gs < GROUND_SPEED_KT) {
        transition("TAXI", s.t);
      }
    }
  }

  pushCurrent(samples[samples.length - 1].t);

  // Merge consecutive same-kind phases that may have been created by transition churn
  const merged: FlightPhase[] = [];
  for (const p of phases) {
    const last = merged[merged.length - 1];
    if (last && last.kind === p.kind && last.end >= p.start - 0.5) {
      last.end = p.end;
    } else {
      merged.push({ ...p });
    }
  }

  return merged;
}

export const PHASE_LABELS: Record<FlightPhaseKind, string> = {
  TAXI: "Taxi",
  TAKEOFF: "Takeoff",
  INITIAL_CLIMB: "Initial Climb",
  CLIMB: "Climb",
  CRUISE: "Cruise",
  DESCENT: "Descent",
  APPROACH: "Approach",
  LANDING: "Landing",
  OTHER: "Other",
};

export const PHASE_COLORS: Record<FlightPhaseKind, string> = {
  TAXI: "#6b7280",
  TAKEOFF: "#f59e0b",
  INITIAL_CLIMB: "#fbbf24",
  CLIMB: "#10b981",
  CRUISE: "#3b82f6",
  DESCENT: "#06b6d4",
  APPROACH: "#a855f7",
  LANDING: "#ef4444",
  OTHER: "#9ca3af",
};
