import * as THREE from "three";
import type { FlightSample } from "../types";

/**
 * Aircraft attitude computation utilities.
 *
 * CONVENTIONS:
 * - Model space: nose = -Z, right wing = +X, up = +Y
 * - Scene space (ENU): +X = East, +Y = Up, -Z = North
 * - Heading: 0 = North, 90 = East, 180 = South, 270 = West (clockwise from above)
 * - Pitch: positive = nose up
 * - Roll: positive = right wing down (bank right)
 *
 * AEROSPACE 3-2-1 EULER CONVENTION (yaw-pitch-roll, applied intrinsically):
 *   1. Yaw (ψ) around Y axis
 *   2. Pitch (θ) around X axis (after yaw)
 *   3. Roll (φ) around Z axis (after yaw+pitch)
 *
 * In Three.js Euler "YXZ" order, rotation = (x, y, z) is applied as
 *   v' = Ry(y) * Rx(x) * Rz(z) * v
 * which matches the intrinsic yaw-pitch-roll convention.
 *
 * MAPPING (for nose=-Z model in ENU scene):
 *   rotation.x = -pitch  (negative because +X rotation tilts nose DOWN)
 *   rotation.y = -heading (negative because +Y rotation takes North→West, but heading increases North→East)
 *   rotation.z = -roll   (negative because +Z rotation lifts right wing, but +roll drops right wing)
 *
 * Pitch sign note: a positive rotation around the X axis rotates -Z toward -Y (nose DOWN).
 * So to pitch the nose UP (positive pitch), we need rotation.x = -pitch.
 */

export interface AircraftAttitude {
  /** Heading in degrees [0, 360), 0=North, 90=East. */
  heading: number;
  /** Pitch in degrees, positive = nose up. */
  pitch: number;
  /** Roll in degrees, positive = right wing down. */
  roll: number;
}

/**
 * Compute a Three.js Euler rotation (YXZ order) from heading/pitch/roll.
 *
 * MAPPING (for nose=-Z model in ENU scene):
 *   rotation.x = +pitch   (positive pitch = nose tilts UP towards +Y sky)
 *   rotation.y = -heading (negative because +Y rotation takes North→West, but heading increases North→East)
 *   rotation.z = -roll    (negative because +Z rotation lifts right wing, but +roll drops right wing)
 */
export function attitudeToEuler(att: AircraftAttitude): THREE.Euler {
  const yaw = THREE.MathUtils.degToRad(-att.heading);
  const pitch = THREE.MathUtils.degToRad(att.pitch);
  const roll = THREE.MathUtils.degToRad(-att.roll);
  return new THREE.Euler(pitch, yaw, roll, "YXZ");
}

/**
 * Compute a Three.js Quaternion from heading/pitch/roll.
 * Quaternions avoid gimbal lock and are smoother for slerp interpolation.
 */
export function attitudeToQuaternion(att: AircraftAttitude): THREE.Quaternion {
  const e = attitudeToEuler(att);
  return new THREE.Quaternion().setFromEuler(e);
}

/**
 * Compute the TRACK HEADING (direction of motion) from a sequence of position
 * samples. This is the GROUND TRACK angle, which may differ from the aircraft's
 * nose heading due to wind crabbing — but for replay visualization it's the
 * most reliable way to ensure the aircraft points along its trajectory.
 *
 * Returns heading in degrees [0, 360), or NaN if positions are identical.
 *
 * @param lat1, lon1  Start position (decimal degrees)
 * @param lat2, lon2  End position (decimal degrees)
 */
export function trackHeading(lat1: number, lon1: number, lat2: number, lon2: number): number {
  if (isNaN(lat1) || isNaN(lon1) || isNaN(lat2) || isNaN(lon2)) return NaN;
  // Use the standard bearing formula
  const φ1 = (lat1 * Math.PI) / 180;
  const φ2 = (lat2 * Math.PI) / 180;
  const Δλ = ((lon2 - lon1) * Math.PI) / 180;
  const y = Math.sin(Δλ) * Math.cos(φ2);
  const x =
    Math.cos(φ1) * Math.sin(φ2) -
    Math.sin(φ1) * Math.cos(φ2) * Math.cos(Δλ);
  const θ = Math.atan2(y, x);
  return ((θ * 180) / Math.PI + 360) % 360;
}

/**
 * Smoothly blend two angles (degrees) taking the shortest path around the circle.
 * At t=0 returns a, at t=1 returns b.
 */
export function slerpAngle(a: number, b: number, t: number): number {
  if (isNaN(a) && isNaN(b)) return NaN;
  if (isNaN(a)) return b;
  if (isNaN(b)) return a;
  let diff = ((b - a + 540) % 360) - 180; // shortest signed difference
  return a + diff * t;
}

/**
 * Compute the physically-correct roll angle for a coordinated turn.
 *
 * In a coordinated turn, the aircraft banks so that the horizontal component
 * of lift provides the centripetal force. The bank angle is:
 *   φ = atan(V * ω / g)
 * where V = true airspeed (m/s), ω = turn rate (rad/s), g = 9.81 m/s².
 *
 * For replay, we approximate ω from the heading rate of change.
 *
 * @param tasKt        True airspeed in knots
 * @param headingRate  Heading rate of change in degrees per second
 * @returns Bank angle in degrees (positive = right wing down for right turn)
 */
export function coordinatedTurnRoll(tasKt: number, headingRateDegPerSec: number): number {
  if (isNaN(tasKt) || tasKt < 10 || isNaN(headingRateDegPerSec)) return 0;
  const vMs = tasKt * 0.514444; // kt to m/s
  const omega = (headingRateDegPerSec * Math.PI) / 180; // rad/s
  const g = 9.81;
  const rollRad = Math.atan((vMs * omega) / g);
  let rollDeg = (rollRad * 180) / Math.PI;
  // Clamp to realistic airliner bank angle limit (+-30 deg)
  return Math.max(-30, Math.min(30, rollDeg));
}

/**
 * Compute a physically-reasonable pitch angle from vertical speed and airspeed.
 *
 * In steady flight: VS (fpm) ≈ TAS (kt) * sin(pitch) * 6076/60
 * (6076 ft per nautical mile, 60 seconds per minute)
 *
 * So pitch ≈ asin(VS_fpm / (TAS_kt * 101.27))
 *
 * For climb (VS > 0), pitch is positive. For descent, negative.
 * We clamp to a sane envelope [-15°, +20°] for typical transport aircraft.
 *
 * @param vsFpm   Vertical speed in feet per minute
 * @param tasKt   True airspeed in knots
 * @returns Pitch in degrees
 */
export function pitchFromVS(vsFpm: number, tasKt: number): number {
  if (isNaN(vsFpm) || isNaN(tasKt) || tasKt < 30) return 0;
  const vsFps = vsFpm / 60; // ft/sec
  const tasFps = tasKt * 1.68781; // kt to ft/sec
  const sinPitch = vsFps / tasFps;
  if (Math.abs(sinPitch) > 0.9) return Math.sign(sinPitch) * 20;
  const pitchRad = Math.asin(sinPitch);
  let pitchDeg = (pitchRad * 180) / Math.PI;
  // Clamp to transport aircraft envelope
  pitchDeg = Math.max(-15, Math.min(20, pitchDeg));
  return pitchDeg;
}

/**
 * Resolve the best attitude (heading, pitch, roll) at a target time, using
 * a combination of recorded FDR data and physically-derived fallbacks.
 *
 * Strategy:
 * 1. HEADING: If the recorded heading is valid, use it. Otherwise (or if the
 *    `useTrackHeading` flag is set), derive it from the position trajectory
 *    (track heading). This guarantees the aircraft always points along its
 *    path — no drift.
 * 2. PITCH: If recorded pitch is valid, use it. Otherwise derive from VS+TAS
 *    and flight phase (takeoff rotation, climb, descent, flare).
 * 3. ROLL: Automatically calculate coordinated turn bank angle from track heading rate
 *    and airspeed so turning ALWAYS tilts naturally according to physics.
 *
 * All values are slerp-smoothed over a small time window to avoid jitter.
 */
export interface AttitudeResolveOptions {
  /** Prefer track heading over recorded heading (default: false). */
  useTrackHeading?: boolean;
  /** Time window for smoothing (seconds, default 2.0). */
  smoothWindow?: number;
  /** Whether to compute roll from coordinated-turn physics when not recorded. */
  computeRoll?: boolean;
  /** Whether to compute pitch from VS when not recorded. */
  computePitch?: boolean;
}

export function resolveAttitude(
  samples: FlightSample[],
  target: number,
  opts: AttitudeResolveOptions = {},
): AircraftAttitude {
  const {
    useTrackHeading = false,
    smoothWindow = 2.0,
    computeRoll = true,
    computePitch = true,
  } = opts;

  if (samples.length === 0) {
    return { heading: 0, pitch: 0, roll: 0 };
  }
  if (samples.length === 1) {
    return {
      heading: !isNaN(samples[0].heading) ? samples[0].heading : 0,
      pitch: !isNaN(samples[0].pitch) ? samples[0].pitch : 0,
      roll: !isNaN(samples[0].roll) ? samples[0].roll : 0,
    };
  }

  // Find the bracketing sample index
  let idx = 0;
  if (target <= samples[0].t) idx = 0;
  else if (target >= samples[samples.length - 1].t) idx = samples.length - 2;
  else {
    let lo = 0;
    let hi = samples.length - 1;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (samples[mid].t <= target) lo = mid;
      else hi = mid;
    }
    idx = lo;
  }
  const a = samples[idx];
  const b = samples[Math.min(idx + 1, samples.length - 1)];
  const span = b.t - a.t;
  const t = span > 0 ? (target - a.t) / span : 0;

  // --- HEADING ---
  let heading: number;
  if (useTrackHeading || isNaN(a.heading) || isNaN(b.heading)) {
    // Derive from trajectory. Use samples ±smoothWindow/2 for stability.
    const tLookback = Math.max(0, target - smoothWindow);
    const tLookahead = Math.min(samples[samples.length - 1].t, target + smoothWindow);
    const sBack = findSampleAt(samples, tLookback) ?? a;
    const sFwd = findSampleAt(samples, tLookahead) ?? b;
    if (
      !isNaN(sBack.lat) && !isNaN(sBack.lon) &&
      !isNaN(sFwd.lat) && !isNaN(sFwd.lon) &&
      (sFwd.lat !== sBack.lat || sFwd.lon !== sBack.lon)
    ) {
      const trackA = trackHeading(sBack.lat, sBack.lon, sFwd.lat, sFwd.lon);
      const trackB = trackHeading(a.lat, a.lon, b.lat, b.lon);
      heading = isNaN(trackB) ? trackA : slerpAngle(trackA, trackB, 0.5);
    } else if (!isNaN(a.heading)) {
      heading = a.heading;
    } else {
      heading = 0;
    }
  } else {
    heading = slerpAngle(a.heading, b.heading, t);
  }

  // --- PITCH ---
  let pitch: number;
  const recordedPitch = (!isNaN(a.pitch) && !isNaN(b.pitch)) ? (a.pitch + (b.pitch - a.pitch) * t) : NaN;
  const vs = !isNaN(a.vs) ? a.vs : 0;
  const tas = !isNaN(a.ias) ? a.ias : !isNaN(a.gs) ? a.gs : 250;
  const radioAlt = !isNaN(a.radioAlt) ? a.radioAlt : !isNaN(a.alt) ? a.alt : 1000;

  let physicsPitch = pitchFromVS(vs, tas);

  // Takeoff / Rotation & Landing flare flight dynamics
  if (radioAlt < 200 && vs > 300) {
    // Rotation on takeoff: pitch up smoothly 8 - 14 deg
    const rotationProgress = Math.min(1, vs / 1000);
    physicsPitch = Math.max(physicsPitch, 8 + rotationProgress * 6);
  } else if (radioAlt < 15 && vs <= 300) {
    // On ground / taxi / takeoff roll before rotation
    physicsPitch = 0;
  } else if (radioAlt < 50 && vs < -100) {
    // Flare before touchdown
    physicsPitch = Math.max(physicsPitch, 3.5);
  }

  if (!isNaN(recordedPitch) && Math.abs(recordedPitch) > 1.0 && !computePitch) {
    pitch = recordedPitch;
  } else if (!isNaN(physicsPitch)) {
    pitch = physicsPitch;
  } else {
    pitch = !isNaN(recordedPitch) ? recordedPitch : 0;
  }

  // --- ROLL (TILTING WITH LOOKAHEAD) ---
  // Read ahead 2.5 seconds to predict upcoming heading changes & roll into the turn BEFORE the turn starts!
  const tLookback = Math.max(0, target - 1.0);
  const tLookahead = Math.min(samples[samples.length - 1].t, target + 3.0); // 3-second lookahead
  const sBack = findSampleAt(samples, tLookback) ?? a;
  const sFwd = findSampleAt(samples, tLookahead) ?? b;
  let hBack = !isNaN(sBack.heading) ? sBack.heading : trackHeading(sBack.lat, sBack.lon, a.lat, a.lon);
  let hFwd = !isNaN(sFwd.heading) ? sFwd.heading : trackHeading(b.lat, b.lon, sFwd.lat, sFwd.lon);

  let dt = Math.max(0.2, tLookahead - tLookback);
  let hRate = 0;
  if (!isNaN(hBack) && !isNaN(hFwd) && dt > 0) {
    let diff = ((hFwd - hBack + 540) % 360) - 180;
    hRate = diff / dt; // deg/sec
  }

  const physicsRoll = coordinatedTurnRoll(tas, hRate);
  const recordedRoll = (!isNaN(a.roll) && !isNaN(b.roll)) ? (a.roll + (b.roll - a.roll) * t) : NaN;

  let roll: number;
  if (radioAlt < 15) {
    // Lock roll to wings-level (0 deg) when on ground/takeoff roll
    roll = 0;
  } else if (!isNaN(physicsRoll) && Math.abs(physicsRoll) > 0.1) {
    if (!isNaN(recordedRoll) && Math.abs(recordedRoll) > 1.0) {
      // Blend recorded roll with predictive physics-calculated bank angle
      roll = recordedRoll * 0.3 + physicsRoll * 0.7;
    } else {
      roll = physicsRoll;
    }
  } else {
    roll = !isNaN(recordedRoll) ? recordedRoll : 0;
  }

  return { heading, pitch, roll };
}

/** Find the sample closest to (but not after) the target time. Returns null if none. */
function findSampleAt(samples: FlightSample[], target: number): FlightSample | null {
  if (samples.length === 0) return null;
  if (target <= samples[0].t) return samples[0];
  if (target >= samples[samples.length - 1].t) return samples[samples.length - 1];
  let lo = 0;
  let hi = samples.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (samples[mid].t <= target) lo = mid;
    else hi = mid;
  }
  return samples[lo];
}

/**
 * Quaternion-based attitude smoothing. Given previous and target quaternions,
 * slerp toward the target by a factor (0..1). Use a small factor (e.g. 0.1)
 * for smooth interpolation that lags slightly but never jitters.
 */
export function smoothAttitude(
  current: THREE.Quaternion,
  target: THREE.Quaternion,
  factor: number,
): THREE.Quaternion {
  const out = new THREE.Quaternion();
  out.slerpQuaternions(current, target, factor);
  return out;
}
