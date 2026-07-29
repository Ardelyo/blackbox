import type { FlightSample } from "../types";

/**
 * Find the index of the last sample with t <= target.
 * Returns -1 if target is before the first sample, or samples.length-1 if after.
 * Uses binary search for O(log n) performance on large datasets.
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

/** Linear interpolation between two numbers. NaN-aware: returns the non-NaN value if one is NaN. */
export function lerp(a: number, b: number, t: number): number {
  if (isNaN(a) && isNaN(b)) return NaN;
  if (isNaN(a)) return b;
  if (isNaN(b)) return a;
  return a + (b - a) * t;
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
 * Linear interpolation for scalar fields, shortest-arc for heading.
 * Out-of-range targets are clamped to the first/last sample.
 */
export function interpolateSample(
  samples: FlightSample[],
  target: number,
): FlightSample | null {
  if (samples.length === 0) return null;
  const idx = findBracketIndex(samples, target);
  if (idx <= 0) return { ...samples[0], t: target };
  if (idx >= samples.length - 1) return { ...samples[samples.length - 1], t: target };

  const a = samples[idx];
  const b = samples[idx + 1];
  const span = b.t - a.t;
  const t = span > 0 ? (target - a.t) / span : 0;

  return {
    t: target,
    lat: lerp(a.lat, b.lat, t),
    lon: lerp(a.lon, b.lon, t),
    alt: lerp(a.alt, b.alt, t),
    radioAlt: lerp(a.radioAlt, b.radioAlt, t),
    heading: lerpAngle(a.heading, b.heading, t),
    pitch: lerp(a.pitch, b.pitch, t),
    roll: lerp(a.roll, b.roll, t),
    ias: lerp(a.ias, b.ias, t),
    gs: lerp(a.gs, b.gs, t),
    vs: lerp(a.vs, b.vs, t),
    flap: lerp(a.flap, b.flap, t),
    gear: lerp(a.gear, b.gear, t),
    n1_1: lerp(a.n1_1, b.n1_1, t),
    n1_2: lerp(a.n1_2, b.n1_2, t),
    windDir: lerpAngle(a.windDir, b.windDir, t),
    windSpd: lerp(a.windSpd, b.windSpd, t),
  };
}

/**
 * Build a downsampled version of the samples for chart rendering.
 * Uses naive stride sampling — for typical FDR data (~1Hz over a 2hr flight
 * = ~7200 points), stride of 4 produces ~1800 points which is plenty for charts.
 */
export function downsample<T>(arr: T[], targetLen: number): T[] {
  if (arr.length <= targetLen) return arr;
  const stride = Math.ceil(arr.length / targetLen);
  const out: T[] = [];
  for (let i = 0; i < arr.length; i += stride) out.push(arr[i]);
  // Always include last point
  if (out[out.length - 1] !== arr[arr.length - 1]) out.push(arr[arr.length - 1]);
  return out;
}
