import type { FlightSample, TranscriptEntry } from "../types";

/**
 * Generate a realistic synthetic flight from KLAX -> KSFO (approx).
 *
 * Profile:
 *  - 0:00–0:30   Taxi to runway
 *  - 0:30–0:55   Takeoff roll + rotation + liftoff
 *  - 0:55–3:00   Initial climb through 1000 ft AGL, gear up, flaps retracted
 *  - 3:00–20:00  Climb to cruise FL350
 *  - 20:00–45:00 Cruise at FL350
 *  - 45:00–58:00 Descent
 *  - 58:00–60:00 Approach + landing
 *
 * Produces samples at 1 Hz (3600 samples total).
 */

const KLAS_LAT = 33.9425;
const KLAS_LON = -118.4081;
const KSFO_LAT = 37.6213;
const KSFO_LON = -122.3790;

// Great-circle distance helper
function gcDistanceKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

function gcBearing(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const y = Math.sin(dLon) * Math.cos((lat2 * Math.PI) / 180);
  const x =
    Math.cos((lat1 * Math.PI) / 180) * Math.sin((lat2 * Math.PI) / 180) -
    Math.sin((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.cos(dLon);
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
}

function interpolateGreatCircle(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number,
  f: number,
): { lat: number; lon: number } {
  const R = 6371;
  const d =
    2 *
    R *
    Math.asin(
      Math.sqrt(
        Math.sin((((lat2 - lat1) * Math.PI) / 180) / 2) ** 2 +
          Math.cos((lat1 * Math.PI) / 180) *
            Math.cos((lat2 * Math.PI) / 180) *
            Math.sin((((lon2 - lon1) * Math.PI) / 180) / 2) ** 2,
      ),
    );
  if (d < 0.001) return { lat: lat1, lon: lon1 };
  const f1 = (lat1 * Math.PI) / 180;
  const f2 = (lat2 * Math.PI) / 180;
  const l1 = (lon1 * Math.PI) / 180;
  const l2 = (lon2 * Math.PI) / 180;
  const A = Math.sin((1 - f) * d / R) / Math.sin(d / R);
  const B = Math.sin((f * d) / R) / Math.sin(d / R);
  const x = A * Math.cos(f1) * Math.cos(l1) + B * Math.cos(f2) * Math.cos(l2);
  const y = A * Math.cos(f1) * Math.sin(l1) + B * Math.cos(f2) * Math.sin(l2);
  const z = A * Math.sin(f1) + B * Math.sin(f2);
  const lat = (Math.atan2(z, Math.sqrt(x * x + y * y)) * 180) / Math.PI;
  const lon = (Math.atan2(y, x) * 180) / Math.PI;
  return { lat, lon };
}

// Smoothstep for natural transitions
function smooth(t: number): number {
  return t * t * (3 - 2 * t);
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

const TOTAL_SECONDS = 60 * 60; // 60 min flight (compressed for demo)

export function generateDemoFlight(): FlightSample[] {
  const samples: FlightSample[] = [];
  const distKm = gcDistanceKm(KLAS_LAT, KLAS_LON, KSFO_LAT, KSFO_LON);
  const cruiseBearing = gcBearing(KLAS_LAT, KLAS_LON, KSFO_LAT, KSFO_LON);

  for (let i = 0; i <= TOTAL_SECONDS; i++) {
    const t = i;
    let alt = 0;
    let radioAlt = 0;
    let gs = 0;
    let ias = 0;
    let vs = 0;
    let pitch = 0;
    let roll = 0;
    let flap = 0;
    let gear = 1; // down on ground
    let n1_1 = 0;
    let n1_2 = 0;
    let lat = KLAS_LAT;
    let lon = KLAS_LON;
    let heading = cruiseBearing;

    // Phase logic
    if (t < 30) {
      // Taxi
      alt = 0;
      radioAlt = 0;
      gs = 5 + Math.sin(t * 0.3) * 3;
      ias = gs;
      gear = 1;
      flap = 0;
      n1_1 = 25 + Math.sin(t * 0.4) * 2;
      n1_2 = 25 + Math.cos(t * 0.4) * 2;
      // Taxi along a curved path
      const f = t / 30;
      lat = KLAS_LAT + f * 0.005;
      lon = KLAS_LON + f * 0.005;
      heading = (cruiseBearing + 10) % 360;
    } else if (t < 50) {
      // Takeoff roll
      const f = (t - 30) / 20;
      alt = 0;
      radioAlt = 0;
      gs = 5 + f * 145; // 5 -> 150
      ias = gs;
      vs = 0;
      pitch = f > 0.7 ? 8 : 0;
      flap = 10;
      gear = 1;
      n1_1 = 90 + Math.sin(t) * 1;
      n1_2 = 90 + Math.cos(t) * 1;
      lat = KLAS_LAT + 0.005 + f * 0.002;
      lon = KLAS_LON + 0.005 + f * 0.002;
      heading = cruiseBearing;
    } else if (t < 180) {
      // Initial climb
      const f = (t - 50) / 130;
      alt = smooth(f) * 1500;
      radioAlt = alt - 200; // airport elevation
      if (radioAlt < 0) radioAlt = 0;
      gs = 150 + f * 80;
      ias = gs - 5;
      vs = 1800 + Math.sin(t * 0.1) * 100;
      pitch = 12 - f * 4;
      roll = Math.sin(t * 0.2) * 3;
      flap = f < 0.3 ? 10 : f < 0.6 ? 5 : 0;
      gear = f < 0.15 ? 1 : 0;
      n1_1 = 88;
      n1_2 = 88;
      const gc = interpolateGreatCircle(
        KLAS_LAT + 0.007,
        KLAS_LON + 0.007,
        KLAS_LAT + 0.05,
        KLAS_LON + 0.05,
        f,
      );
      lat = gc.lat;
      lon = gc.lon;
      heading = cruiseBearing;
    } else if (t < 1200) {
      // Climb to cruise
      const f = (t - 180) / (1200 - 180);
      alt = 1500 + smooth(f) * 33500; // -> 35000
      radioAlt = alt;
      gs = 230 + f * 100; // -> 330
      ias = 250 - f * 30;
      vs = 1500 - f * 1300;
      pitch = 8 - f * 5;
      roll = Math.sin(t * 0.15) * 4;
      flap = 0;
      gear = 0;
      n1_1 = 85 - f * 10;
      n1_2 = 85 - f * 10;
      // Some lateral deviation for realism
      const offset = Math.sin(t * 0.005) * 0.05;
      const cruiseF = (t - 50) / (TOTAL_SECONDS - 50);
      const gc = interpolateGreatCircle(
        KLAS_LAT,
        KLAS_LON,
        KSFO_LAT,
        KSFO_LON,
        clamp(cruiseF, 0, 1),
      );
      lat = gc.lat + offset * Math.cos((cruiseBearing * Math.PI) / 180);
      lon = gc.lon - offset * Math.sin((cruiseBearing * Math.PI) / 180);
      heading = cruiseBearing + (Math.sin(t * 0.01) * 5);
    } else if (t < 2700) {
      // Cruise
      const f = (t - 1200) / 1500;
      alt = 35000 + Math.sin(t * 0.05) * 50;
      radioAlt = alt;
      gs = 460 + Math.sin(t * 0.1) * 10;
      ias = 280;
      vs = 0;
      pitch = 2;
      roll = Math.sin(t * 0.2) * 2;
      flap = 0;
      gear = 0;
      n1_1 = 82;
      n1_2 = 82;
      const offset = Math.sin(t * 0.003) * 0.08;
      const cruiseF = (t - 50) / (TOTAL_SECONDS - 50);
      const gc = interpolateGreatCircle(
        KLAS_LAT,
        KLAS_LON,
        KSFO_LAT,
        KSFO_LON,
        clamp(cruiseF, 0, 1),
      );
      lat = gc.lat + offset * Math.cos((cruiseBearing * Math.PI) / 180);
      lon = gc.lon - offset * Math.sin((cruiseBearing * Math.PI) / 180);
      heading = cruiseBearing + (Math.sin(t * 0.02) * 3);
    } else if (t < 3480) {
      // Descent
      const f = (t - 2700) / (3480 - 2700);
      alt = 35000 - smooth(f) * 30000; // -> 5000
      radioAlt = alt;
      gs = 460 - f * 200; // -> 260
      ias = 280 - f * 80;
      vs = -1500 - Math.sin(t * 0.1) * 200;
      pitch = -3 + Math.sin(t * 0.2) * 1;
      roll = Math.sin(t * 0.15) * 5;
      flap = f > 0.7 ? 5 : 0;
      gear = 0;
      n1_1 = 60 - f * 20;
      n1_2 = 60 - f * 20;
      const cruiseF = (t - 50) / (TOTAL_SECONDS - 50);
      const gc = interpolateGreatCircle(
        KLAS_LAT,
        KLAS_LON,
        KSFO_LAT,
        KSFO_LON,
        clamp(cruiseF, 0, 1),
      );
      lat = gc.lat;
      lon = gc.lon;
      heading = gcBearing(lat, lon, KSFO_LAT, KSFO_LON);
    } else if (t < 3570) {
      // Approach
      const f = (t - 3480) / 90;
      alt = 5000 - smooth(f) * 4800; // -> 200
      radioAlt = alt - 13; // SFO field elev ~13 ft
      if (radioAlt < 0) radioAlt = 0;
      gs = 260 - f * 110; // -> 150
      ias = 200 - f * 50; // -> 150
      vs = -700 - f * 200;
      pitch = 0 + f * 3;
      roll = Math.sin(t * 0.4) * 3;
      flap = f < 0.3 ? 5 : f < 0.6 ? 15 : 30;
      gear = f > 0.5 ? 1 : 0;
      n1_1 = 40 + f * 30;
      n1_2 = 40 + f * 30;
      const gc = interpolateGreatCircle(
        KLAS_LAT,
        KLAS_LON,
        KSFO_LAT,
        KSFO_LON,
        clamp((t - 50) / (TOTAL_SECONDS - 50), 0, 1),
      );
      lat = gc.lat;
      lon = gc.lon;
      heading = gcBearing(lat, lon, KSFO_LAT, KSFO_LON);
    } else if (t < 3600) {
      // Landing + rollout
      const f = (t - 3570) / 30;
      alt = Math.max(0, 200 - smooth(f) * 200);
      radioAlt = Math.max(0, alt - 13);
      gs = 150 - f * 130; // -> 20
      ias = gs;
      vs = f < 0.7 ? -400 : 0;
      pitch = 3 - f * 5;
      roll = 0;
      flap = 30;
      gear = 1;
      n1_1 = 30 - f * 25;
      n1_2 = 30 - f * 25;
      lat = KSFO_LAT;
      lon = KSFO_LON;
      heading = cruiseBearing;
    }

    samples.push({
      t,
      lat,
      lon,
      alt,
      radioAlt,
      heading,
      pitch,
      roll,
      ias,
      gs,
      vs,
      flap,
      gear,
      n1_1,
      n1_2,
      windDir: (cruiseBearing + 180 + Math.sin(t * 0.05) * 30) % 360,
      windSpd: 10 + Math.abs(Math.sin(t * 0.02)) * 25,
    });
  }

  return samples;
}

export function generateDemoTranscript(): TranscriptEntry[] {
  return [
    { startTime: 5, speaker: "ATC", text: "Cactus 1549, taxi to runway 4 left via Alpha." },
    { startTime: 20, speaker: "CAPT", text: "Roger, taxiway Alpha, runway 4 left, Cactus 1549." },
    { startTime: 32, speaker: "FO", text: "Before takeoff checklist complete." },
    { startTime: 35, speaker: "CAPT", text: "Cleared for takeoff, here we go." },
    { startTime: 38, speaker: "FO", text: "V1... rotate." },
    { startTime: 40, speaker: "FO", text: "Positive rate, gear up." },
    { startTime: 42, speaker: "CAPT", text: "Gear up, flaps 5." },
    { startTime: 60, speaker: "ATC", text: "Cactus 1549, contact departure, good day." },
    { startTime: 62, speaker: "CAPT", text: "Contact departure, 1549." },
    { startTime: 120, speaker: "FO", text: "Flaps up, climbing to FL350." },
    { startTime: 200, speaker: "FO", text: "Through ten thousand." },
    { startTime: 600, speaker: "ATC", text: "Cactus 1549, climb and maintain flight level three five zero." },
    { startTime: 602, speaker: "CAPT", text: "Climb and maintain three five zero, Cactus 1549." },
    { startTime: 1200, speaker: "FO", text: "Top of climb. Cruise power set." },
    { startTime: 1210, speaker: "ATC", text: "Cactus 1549, contact Oakland center on 127.2." },
    { startTime: 1212, speaker: "CAPT", text: "127.2, good day." },
    { startTime: 1800, speaker: "FO", text: "Crossing FL310, mild chop reported ahead." },
    { startTime: 2400, speaker: "ATC", text: "Cactus 1549, descend at pilot's discretion, maintain one zero thousand." },
    { startTime: 2402, speaker: "CAPT", text: "Descend at discretion, one zero thousand, Cactus 1549." },
    { startTime: 2700, speaker: "FO", text: "Out of cruise altitude, beginning descent." },
    { startTime: 3300, speaker: "ATC", text: "Cactus 1549, descend and maintain two thousand, expect ILS runway 28 left." },
    { startTime: 3302, speaker: "CAPT", text: "Down to two thousand, ILS 28 left, Cactus 1549." },
    { startTime: 3450, speaker: "FO", text: "Gear down, flaps 15, before landing checklist." },
    { startTime: 3460, speaker: "FO", text: "Localizer alive." },
    { startTime: 3470, speaker: "FO", text: "Glideslope captured." },
    { startTime: 3490, speaker: "FO", text: "1000 feet, stabilized." },
    { startTime: 3520, speaker: "FO", text: "500... 400... 300." },
    { startTime: 3540, speaker: "FO", text: "100... 50... 40... 30... 20... 10." },
    { startTime: 3570, speaker: "CAPT", text: "Touchdown. Spoilers up, reverse thrust." },
    { startTime: 3575, speaker: "FO", text: "Reverse green, max braking." },
    { startTime: 3590, speaker: "CAPT", text: "Taxispeed, exit left on taxiway Papa." },
    { startTime: 3598, speaker: "ATC", text: "Cactus 1549, turn right on Papa, contact ground 121.9." },
    { startTime: 3599, speaker: "CAPT", text: "Right Papa, 121.9, good day." },
  ];
}
