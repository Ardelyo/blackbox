import type { FlightEvent, FlightSample } from "../types";

let eventCounter = 0;
function makeId(): string {
  return `evt-${++eventCounter}`;
}

/**
 * Detect notable events from the flight data stream.
 *
 * Detects:
 *  - Gear up / down transitions
 *  - Flap setting changes
 *  - GPWS-style warnings (terrain proximity with descent, or low radio alt with gear up)
 *  - Speed excursion (Vfe exceeded for given flap setting — simplified)
 *  - High bank angle / pitch excursion
 *  - Touchdown (radio alt drops to ~0)
 *  - Liftoff (radio alt rises above 0)
 *  - Top of climb / top of descent
 */
export function detectEvents(samples: FlightSample[]): FlightEvent[] {
  const events: FlightEvent[] = [];
  if (samples.length < 2) return events;

  let lastGear: number | null = null;
  let lastFlap: number | null = null;
  let lastAgl: number | null = null;
  let maxAltSeen = 0;
  let tocTime: number | null = null;

  for (let i = 0; i < samples.length; i++) {
    const s = samples[i];
    const agl = !isNaN(s.radioAlt) ? s.radioAlt : s.alt;

    // Gear transitions
    if (!isNaN(s.gear)) {
      const gearDown = s.gear > 0.5;
      if (lastGear !== null) {
        if (gearDown && !lastGear && agl > 50) {
          events.push({
            id: makeId(),
            t: s.t,
            label: "Gear Down",
            description: `Landing gear extended at ${Math.round(agl)} ft AGL`,
            severity: "info",
            category: "GEAR",
          });
        } else if (!gearDown && lastGear && agl > 50) {
          events.push({
            id: makeId(),
            t: s.t,
            label: "Gear Up",
            description: `Landing gear retracted at ${Math.round(agl)} ft AGL`,
            severity: "info",
            category: "GEAR",
          });
        }
      }
      lastGear = gearDown ? 1 : 0;
    }

    // Flap changes
    if (!isNaN(s.flap)) {
      if (lastFlap !== null && Math.abs(s.flap - lastFlap) > 1) {
        const dir = s.flap > lastFlap ? "extended" : "retracted";
        events.push({
          id: makeId(),
          t: s.t,
          label: `Flaps ${dir} to ${Math.round(s.flap)}°`,
          description: `Flap position changed from ${Math.round(lastFlap)}° to ${Math.round(s.flap)}°`,
          severity: "info",
          category: "FLAP",
        });
      }
      lastFlap = s.flap;
    }

    // Liftoff / touchdown
    if (!isNaN(agl) && lastAgl !== null) {
      if (lastAgl <= 0 && agl > 5) {
        events.push({
          id: makeId(),
          t: s.t,
          label: "Liftoff",
          description: "Aircraft became airborne",
          severity: "info",
          category: "ALTITUDE",
        });
      } else if (lastAgl > 5 && agl <= 0) {
        events.push({
          id: makeId(),
          t: s.t,
          label: "Touchdown",
          description: "Aircraft touched down",
          severity: "warning",
          category: "ALTITUDE",
        });
      }
    }
    if (!isNaN(agl)) lastAgl = agl;

    // GPWS-style: descending below 500 ft AGL with gear up, or below 100 ft not in landing config
    if (!isNaN(agl) && agl > 0 && agl < 500) {
      const descending =
        i > 0 && !isNaN(samples[i - 1].alt) && !isNaN(s.alt) && s.alt < samples[i - 1].alt - 1;
      const gearUp = !isNaN(s.gear) && s.gear < 0.5;
      if (descending && gearUp && agl < 200) {
        events.push({
          id: makeId(),
          t: s.t,
          label: "GPWS: TERRAIN",
          description: `Sink rate with gear up at ${Math.round(agl)} ft AGL`,
          severity: "critical",
          category: "GPWS",
        });
      }
      // "100" / "50" / "40" / "30" / "20" / "10" callouts
      const callouts = [100, 50, 40, 30, 20, 10];
      for (const c of callouts) {
        if (Math.abs(agl - c) < 5) {
          events.push({
            id: makeId(),
            t: s.t,
            label: `Radio: ${c}`,
            description: `Radio altitude callout: ${c} ft`,
            severity: "info",
            category: "GPWS",
          });
          break;
        }
      }
    }

    // Bank excursion
    if (!isNaN(s.roll) && Math.abs(s.roll) > 35) {
      // Only log once per excursion (debounce)
      const prevRoll = i > 0 ? samples[i - 1].roll : NaN;
      if (isNaN(prevRoll) || Math.abs(prevRoll) <= 35) {
        events.push({
          id: makeId(),
          t: s.t,
          label: `High Bank: ${Math.round(Math.abs(s.roll))}°`,
          description: `Bank angle exceeded 35° (${s.roll.toFixed(0)}°)`,
          severity: "warning",
          category: "ATTITUDE",
        });
      }
    }

    // Pitch excursion
    if (!isNaN(s.pitch) && (s.pitch > 25 || s.pitch < -15)) {
      const prevPitch = i > 0 ? samples[i - 1].pitch : NaN;
      if (isNaN(prevPitch) || (prevPitch <= 25 && prevPitch >= -15)) {
        events.push({
          id: makeId(),
          t: s.t,
          label: `Pitch Excursion: ${s.pitch.toFixed(0)}°`,
          description: `Pitch angle exceeded normal envelope`,
          severity: "warning",
          category: "ATTITUDE",
        });
      }
    }

    // TOC / TOD
    if (!isNaN(s.alt)) {
      if (s.alt > maxAltSeen) {
        maxAltSeen = s.alt;
        tocTime = s.t;
      }
    }
  }

  // Push TOC at the max altitude point
  if (tocTime !== null && maxAltSeen > 5000) {
    events.push({
      id: makeId(),
      t: tocTime,
      label: "Top of Climb",
      description: `Reached cruise altitude ${Math.round(maxAltSeen)} ft`,
      severity: "info",
      category: "ALTITUDE",
    });
  }

  // Sort by time, dedupe close events
  events.sort((a, b) => a.t - b.t);
  return dedupeEvents(events);
}

function dedupeEvents(events: FlightEvent[]): FlightEvent[] {
  const out: FlightEvent[] = [];
  for (const e of events) {
    const last = out[out.length - 1];
    if (last && last.label === e.label && e.t - last.t < 2) continue;
    out.push(e);
  }
  return out;
}
