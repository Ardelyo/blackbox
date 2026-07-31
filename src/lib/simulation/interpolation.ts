import type { FlightSample } from "../types";

/**
 * Find the index of the last sample with t <= target.
 * Uses binary search for O(log n) performance.
 */
export function findBracketIndex(samples: FlightSample[], target: number): number {
  if (samples.length === 0) return -1;
  if (target <= samples[0].t) return 0;
  if (target >= samples[samples.length - 1].t) return samples.length - 1;

  let lo = 0;
  let hi = samples.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (samples[mid].t <= target) lo = mid;
    else hi = mid;
  }
  return lo;
}

/** Linear interpolation between two numbers. NaN-aware. */
export function lerp(a: number, b: number, t: number): number {
  if (isNaN(a) && isNaN(b)) return NaN;
  if (isNaN(a)) return b;
  if (isNaN(b)) return a;
  return a + (b - a) * t;
}

/** Cubic Hermite interpolation for smooth C1-continuous motion without velocity jumps. */
export function cubicHermite(p0: number, p1: number, p2: number, p3: number, t: number): number {
  if (isNaN(p1)) return p2;
  if (isNaN(p2)) return p1;
  const v0 = isNaN(p0) ? p1 : p0;
  const v3 = isNaN(p3) ? p2 : p3;

  // Tangents
  const m1 = 0.5 * (p2 - v0);
  const m2 = 0.5 * (v3 - p1);

  const t2 = t * t;
  const t3 = t2 * t;

  const h00 = 2 * t3 - 3 * t2 + 1;
  const h10 = t3 - 2 * t2 + t;
  const h01 = -2 * t3 + 3 * t2;
  const h11 = t3 - t2;

  return h00 * p1 + h10 * m1 + h01 * p2 + h11 * m2;
}

/** Linear interpolation for angles in degrees, taking shortest path around the circle. */
export function lerpAngle(a: number, b: number, t: number): number {
  if (isNaN(a) && isNaN(b)) return NaN;
  if (isNaN(a)) return b;
  if (isNaN(b)) return a;
  let diff = ((b - a + 540) % 360) - 180;
  return a + diff * t;
}

/**
 * Interpolated sample at a target time.
 * Uses cubic Hermite spline interpolation for smooth C1-continuous physics (position, airspeed, attitude).
 */
export function interpolateSample(
  samples: FlightSample[],
  target: number,
): FlightSample | null {
  if (samples.length === 0) return null;
  const idx = findBracketIndex(samples, target);
  if (idx <= 0) return { ...samples[0], t: target };
  if (idx >= samples.length - 1) return { ...samples[samples.length - 1], t: target };

  const p0 = samples[Math.max(0, idx - 1)];
  const p1 = samples[idx];
  const p2 = samples[idx + 1];
  const p3 = samples[Math.min(samples.length - 1, idx + 2)];

  const span = p2.t - p1.t;
  const t = span > 0 ? (target - p1.t) / span : 0;

  return {
    t: target,
    lat: cubicHermite(p0.lat, p1.lat, p2.lat, p3.lat, t),
    lon: cubicHermite(p0.lon, p1.lon, p2.lon, p3.lon, t),
    alt: cubicHermite(p0.alt, p1.alt, p2.alt, p3.alt, t),
    radioAlt: cubicHermite(p0.radioAlt, p1.radioAlt, p2.radioAlt, p3.radioAlt, t),
    heading: lerpAngle(p1.heading, p2.heading, t),
    pitch: cubicHermite(p0.pitch, p1.pitch, p2.pitch, p3.pitch, t),
    roll: cubicHermite(p0.roll, p1.roll, p2.roll, p3.roll, t),
    ias: cubicHermite(p0.ias, p1.ias, p2.ias, p3.ias, t),
    gs: cubicHermite(p0.gs, p1.gs, p2.gs, p3.gs, t),
    vs: cubicHermite(p0.vs, p1.vs, p2.vs, p3.vs, t),
    flap: lerp(p1.flap, p2.flap, t),
    gear: lerp(p1.gear, p2.gear, t),
    n1_1: lerp(p1.n1_1, p2.n1_1, t),
    n1_2: lerp(p1.n1_2, p2.n1_2, t),
    windDir: lerpAngle(p1.windDir, p2.windDir, t),
    windSpd: lerp(p1.windSpd, p2.windSpd, t),
  };
}

export function downsample<T>(arr: T[], targetLen: number): T[] {
  if (arr.length <= targetLen) return arr;
  const stride = Math.ceil(arr.length / targetLen);
  const out: T[] = [];
  for (let i = 0; i < arr.length; i += stride) out.push(arr[i]);
  if (out[out.length - 1] !== arr[arr.length - 1]) out.push(arr[arr.length - 1]);
  return out;
}
