"use client";

import { useMemo, useRef, useEffect, Suspense } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import type { FlightSample } from "@/lib/types";
import { LocalFrame } from "@/lib/simulation/geodesy";
import { interpolateSample } from "@/lib/simulation/interpolation";
import {
  attitudeToQuaternion,
  resolveAttitude,
  smoothAttitude,
  slerpAngle,
} from "@/lib/simulation/attitude";
import { GLTFAircraft } from "./GLTFAircraft";
import { AtmosphericSky } from "./AtmosphericSky";
import { SyntheticTerrain } from "./SyntheticTerrain";
import { RealTerrain } from "./RealTerrain";
import { usePlaybackStore } from "@/store/playbackStore";

interface SceneProps {
  samples: FlightSample[];
  frame: LocalFrame;
}

/**
 * Compute the forward direction vector (unit) for a given heading in the ENU scene.
 *
 * Heading 0 = North = -Z, 90 = East = +X, 180 = South = +Z, 270 = West = -X.
 * The forward vector is:
 *   forward = (sin(heading), 0, -cos(heading))
 *
 * (Because positive heading rotates clockwise from above, and in our ENU scene
 * North is -Z, East is +X. At heading=0: (0, 0, -1) = North. At heading=90:
 * (1, 0, 0) = East. ✓)
 */
function headingForwardVec(headingDeg: number): THREE.Vector3 {
  const h = THREE.MathUtils.degToRad(headingDeg);
  return new THREE.Vector3(Math.sin(h), 0, -Math.cos(h));
}

/** Slerp a heading value (degrees, [0,360)) toward a target, shortest arc. */
function slerpHeading(current: number, target: number, factor: number): number {
  return slerpAngle(current, target, factor);
}

/**
 * The aircraft model's lowest point (wheel bottom) is at model Y=0, and the
 * CG is at model Y≈7. When the scene places the group at scene Y = `safeY`,
 * the wheels touch the ground when `safeY` = 0.
 *
 * `altitude` from FDR is the aircraft's MSL altitude in feet, converted to
 * meters by LocalFrame. When alt=0 (on ground), the CG should be at scene
 * Y = MODEL_CG_HEIGHT (so wheels are at scene Y=0). When airborne, the CG
 * should be at scene Y = alt_m + MODEL_CG_HEIGHT.
 *
 * However, for visual simplicity we treat `safeY` as the WHEEL-ALTITUDE
 * (AGL of the wheels), so when alt=0 the wheels are on the ground. This
 * makes the aircraft sit correctly on the runway during taxi/takeoff/landing.
 */
const MODEL_CG_HEIGHT = 7.0; // model Y of the CG (wheels at Y=0, CG at Y≈7)

/** Animated aircraft driven by playback currentTime.
 *
 * Uses `resolveAttitude` with `useTrackHeading: true` so the aircraft's nose
 * always points along its trajectory (no drift). Attitude is smoothed via
 * quaternion slerp to avoid jitter on coarse FDR data.
 */
function AnimatedAircraft({ samples, frame }: { samples: FlightSample[]; frame: LocalFrame }) {
  const groupRef = useRef<THREE.Group>(null);
  // Smoothed attitude quaternion — persists across frames for slerp smoothing
  const smoothedQuatRef = useRef<THREE.Quaternion>(new THREE.Quaternion());
  const smoothedHeadingRef = useRef<number>(0);
  const initRef = useRef<boolean>(false);
  const currentTime = usePlaybackStore((s) => s.currentTime);
  const cameraMode = usePlaybackStore((s) => s.cameraMode);
  const showEngineTrail = usePlaybackStore((s) => s.showEngineTrail);
  const { camera } = useThree();

  // Build the flight path geometry once.
  // The path is drawn at the aircraft's CG altitude (model Y=7 above wheels),
  // so the line passes through the aircraft body, not under it.
  const pathPoints = useMemo(() => {
    return samples
      .filter((s) => !isNaN(s.lat) && !isNaN(s.lon))
      .map((s) => {
        const [x, y, z] = frame.toLocal(s.lat, s.lon, s.alt);
        // Path is at CG height: scene Y = altitude_m + MODEL_CG_HEIGHT
        return new THREE.Vector3(x, Math.max(y, 0) + MODEL_CG_HEIGHT, z);
      });
  }, [samples, frame]);

  const pathGeometry = useMemo(() => {
    if (pathPoints.length < 2) return null;
    return new THREE.BufferGeometry().setFromPoints(pathPoints);
  }, [pathPoints]);

  // Past progress line (bright yellow)
  const progressGeometry = useMemo(() => {
    if (pathPoints.length < 2) return null;
    const sample = interpolateSample(samples, currentTime);
    if (!sample || isNaN(sample.lat) || isNaN(sample.lon)) return null;
    const [x, y, z] = frame.toLocal(sample.lat, sample.lon, sample.alt);
    // Match the CG-height offset used in pathPoints
    const currentV = new THREE.Vector3(x, Math.max(y, 0) + MODEL_CG_HEIGHT, z);
    let closestIdx = 0;
    let closestDist = Infinity;
    for (let i = 0; i < pathPoints.length; i++) {
      const d = pathPoints[i].distanceTo(currentV);
      if (d < closestDist) {
        closestDist = d;
        closestIdx = i;
      }
    }
    const pastPoints = pathPoints.slice(0, closestIdx + 1);
    pastPoints.push(currentV);
    if (pastPoints.length < 2) return null;
    return new THREE.BufferGeometry().setFromPoints(pastPoints);
  }, [pathPoints, samples, currentTime, frame]);

  // Future path (faint)
  const futureGeometry = useMemo(() => {
    if (pathPoints.length < 2) return null;
    const sample = interpolateSample(samples, currentTime);
    if (!sample || isNaN(sample.lat) || isNaN(sample.lon)) return null;
    const [x, y, z] = frame.toLocal(sample.lat, sample.lon, sample.alt);
    const currentV = new THREE.Vector3(x, Math.max(y, 0) + MODEL_CG_HEIGHT, z);
    let closestIdx = 0;
    let closestDist = Infinity;
    for (let i = 0; i < pathPoints.length; i++) {
      const d = pathPoints[i].distanceTo(currentV);
      if (d < closestDist) {
        closestDist = d;
        closestIdx = i;
      }
    }
    const futurePoints = [currentV, ...pathPoints.slice(closestIdx + 1)];
    if (futurePoints.length < 2) return null;
    return new THREE.BufferGeometry().setFromPoints(futurePoints);
  }, [pathPoints, samples, currentTime, frame]);

  // Update aircraft position/attitude each frame
  useFrame(() => {
    if (!groupRef.current) return;
    const sample = interpolateSample(samples, currentTime);
    if (!sample) return;

    const [x, y, z] = frame.toLocal(
      !isNaN(sample.lat) ? sample.lat : frame.originLat,
      !isNaN(sample.lon) ? sample.lon : frame.originLon,
      !isNaN(sample.alt) ? sample.alt : 0,
    );
    // `y` is the altitude in meters (MSL, relative to origin airport).
    // When y=0 (on ground), we want the WHEELS at scene Y=0, so the CG (model Y=7)
    // is at scene Y=7. When airborne, CG is at scene Y = y + MODEL_CG_HEIGHT.
    // Use radio altitude if available for more precise ground contact.
    let wheelAltitudeM = y;
    if (!isNaN(sample.radioAlt) && sample.radioAlt < 100) {
      // Use radio altitude (AGL) when close to ground — it's more accurate.
      // radioAlt is in feet; convert to meters.
      wheelAltitudeM = sample.radioAlt * 0.3048;
    }
    const safeY = Math.max(wheelAltitudeM, 0) + MODEL_CG_HEIGHT;

    groupRef.current.position.set(x, safeY, z);

    // === ATTITUDE ===
    // Resolve the best attitude (heading/pitch/roll) at this time.
    // useTrackHeading: true ensures the aircraft nose always points along its
    // trajectory (eliminates drift). Coordinated-turn roll + pitch-from-VS
    // physics are applied when not recorded in the data.
    const att = resolveAttitude(samples, currentTime, {
      useTrackHeading: true,
      smoothWindow: 3.0,
      computeRoll: true,
      computePitch: true,
    });

    // Smooth the heading for camera rig (avoid jitter on coarse data)
    if (!initRef.current) {
      smoothedHeadingRef.current = att.heading;
      smoothedQuatRef.current.copy(attitudeToQuaternion(att));
      initRef.current = true;
    } else {
      // Slerp the heading (shortest arc)
      smoothedHeadingRef.current = slerpHeading(smoothedHeadingRef.current, att.heading, 0.15);
      // Slerp the attitude quaternion for smooth visual transitions
      const targetQuat = attitudeToQuaternion(att);
      smoothedQuatRef.current = smoothAttitude(smoothedQuatRef.current, targetQuat, 0.15);
    }
    groupRef.current.quaternion.copy(smoothedQuatRef.current);

    // === CAMERA RIG ===
    // Use the SMOOTHED heading for camera positioning so the camera doesn't
    // whip around on every frame.
    const camHeading = smoothedHeadingRef.current;
    const acPos = new THREE.Vector3(x, safeY, z);
    if (cameraMode === "chase") {
      // Closer camera when on ground (so runway/airport is visible),
      // wider camera when at altitude (so we can see the aircraft against terrain)
      const altitudeFactor = Math.min(safeY / 1000, 1);
      const offsetDist = 70 + altitudeFactor * 60; // 70m on ground, 130m at altitude
      const offsetHeight = 25 + altitudeFactor * 25;
      const fwd = headingForwardVec(camHeading);
      const camPos = acPos.clone()
        .sub(fwd.clone().multiplyScalar(offsetDist))
        .add(new THREE.Vector3(0, offsetHeight, 0));
      // Use a higher lerp factor (0.15) so camera keeps up at high playback speeds
      camera.position.lerp(camPos, 0.15);
      // Look at point ahead of and slightly below aircraft
      const lookAt = acPos.clone().add(fwd.clone().multiplyScalar(30)).add(new THREE.Vector3(0, -8, 0));
      camera.lookAt(lookAt);
    } else if (cameraMode === "cockpit") {
      const fwd = headingForwardVec(camHeading);
      // Position camera just behind nose, looking forward
      const camPos = acPos.clone().add(fwd.clone().multiplyScalar(-3)).add(new THREE.Vector3(0, 2.5, 0));
      camera.position.lerp(camPos, 0.4);
      const lookAt = acPos.clone().add(fwd.clone().multiplyScalar(80)).add(new THREE.Vector3(0, 0, 0));
      camera.lookAt(lookAt);
    } else if (cameraMode === "tower") {
      const towerPos = new THREE.Vector3(300, 35, 250);
      camera.position.lerp(towerPos, 0.04);
      camera.lookAt(acPos);
    }
  });

  const enginePower = useMemo(() => {
    const s = interpolateSample(samples, currentTime);
    if (!s) return 0.7;
    const n1 = !isNaN(s.n1_1) ? s.n1_1 : 70;
    return Math.min(1, n1 / 100);
  }, [samples, currentTime]);

  return (
    <>
      <group ref={groupRef}>
        <GLTFAircraft enginePower={enginePower} showTrail={showEngineTrail} />
      </group>

      {/* Full path (faint) */}
      {pathGeometry && (
        <line>
          <primitive object={pathGeometry} attach="geometry" />
          <lineBasicMaterial color="#475569" transparent opacity={0.25} />
        </line>
      )}
      {/* Future path (dashed cyan) */}
      {futureGeometry && (
        <line>
          <primitive object={futureGeometry} attach="geometry" />
          <lineDashedMaterial
            color="#06b6d4"
            dashSize={8}
            gapSize={4}
            transparent
            opacity={0.4}
          />
        </line>
      )}
      {/* Past path (bright yellow) */}
      {progressGeometry && (
        <line>
          <primitive object={progressGeometry} attach="geometry" />
          <lineBasicMaterial color="#fbbf24" linewidth={2} />
        </line>
      )}
    </>
  );
}

/** Orbit camera mode — slow auto-rotation around the AIRCRAFT (not scene center). */
function OrbitController({ samples, frame }: { samples: FlightSample[]; frame: LocalFrame }) {
  const cameraMode = usePlaybackStore((s) => s.cameraMode);
  const currentTime = usePlaybackStore((s) => s.currentTime);
  const { camera } = useThree();

  useFrame(() => {
    if (cameraMode !== "orbit") return;
    const sample = interpolateSample(samples, currentTime);
    if (!sample) return;
    const [x, y, z] = frame.toLocal(
      !isNaN(sample.lat) ? sample.lat : frame.originLat,
      !isNaN(sample.lon) ? sample.lon : frame.originLon,
      !isNaN(sample.alt) ? sample.alt : 0,
    );
    const acPos = new THREE.Vector3(x, Math.max(y, 0.5), z);

    // Slow auto-rotation around the aircraft, with a reasonable radius
    const t = performance.now() * 0.0003;
    const radius = 200; // 200m orbit radius — close enough to see aircraft detail
    const heightOffset = 80;
    camera.position.set(
      acPos.x + Math.cos(t) * radius,
      acPos.y + heightOffset,
      acPos.z + Math.sin(t) * radius,
    );
    camera.lookAt(acPos);
  });

  return null;
}

interface FlightSceneProps extends SceneProps {
  useRealTerrain: boolean;
  timeOfDay: number;
}

export function FlightScene({ samples, frame, useRealTerrain, timeOfDay }: FlightSceneProps) {
  return (
    <Canvas
      shadows
      camera={{ fov: 55, near: 0.5, far: 50000, position: [90, 38, 90] }}
      gl={{ antialias: true, powerPreference: "high-performance" }}
      dpr={[1, 2]}
    >
      <Suspense fallback={null}>
        <AtmosphericSky timeOfDay={timeOfDay} showClouds />
        {useRealTerrain ? (
          <RealTerrain samples={samples} frame={frame} />
        ) : (
          <SyntheticTerrain samples={samples} frame={frame} />
        )}
        <AnimatedAircraft samples={samples} frame={frame} />
        <OrbitController samples={samples} frame={frame} />
      </Suspense>
    </Canvas>
  );
}
