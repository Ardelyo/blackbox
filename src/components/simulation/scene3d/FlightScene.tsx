"use client";

import { useMemo, useRef, useEffect, Suspense } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import type { FlightSample } from "@/lib/types";
import { LocalFrame } from "@/lib/simulation/geodesy";
import { interpolateSample } from "@/lib/simulation/interpolation";
import { GLTFAircraft } from "./GLTFAircraft";
import { AtmosphericSky } from "./AtmosphericSky";
import { SyntheticTerrain } from "./SyntheticTerrain";
import { RealTerrain } from "./RealTerrain";
import { usePlaybackStore } from "@/store/playbackStore";

interface SceneProps {
  samples: FlightSample[];
  frame: LocalFrame;
}

/** Convert heading/pitch/roll to Three.js Euler rotation. */
function attitudeEuler(headingDeg: number, pitchDeg: number, rollDeg: number): THREE.Euler {
  const yaw = THREE.MathUtils.degToRad(headingDeg);
  const pitch = THREE.MathUtils.degToRad(pitchDeg);
  const roll = THREE.MathUtils.degToRad(rollDeg);
  return new THREE.Euler(pitch, yaw + Math.PI, -roll, "YXZ");
}

/** Animated aircraft driven by playback currentTime. */
function AnimatedAircraft({ samples, frame }: { samples: FlightSample[]; frame: LocalFrame }) {
  const groupRef = useRef<THREE.Group>(null);
  const currentTime = usePlaybackStore((s) => s.currentTime);
  const cameraMode = usePlaybackStore((s) => s.cameraMode);
  const showEngineTrail = usePlaybackStore((s) => s.showEngineTrail);
  const { camera } = useThree();

  // Build the flight path geometry once
  const pathPoints = useMemo(() => {
    return samples
      .filter((s) => !isNaN(s.lat) && !isNaN(s.lon))
      .map((s) => {
        const [x, y, z] = frame.toLocal(s.lat, s.lon, s.alt);
        return new THREE.Vector3(x, Math.max(y, 0.5), z);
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
    const currentV = new THREE.Vector3(x, Math.max(y, 0.5), z);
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
    const currentV = new THREE.Vector3(x, Math.max(y, 0.5), z);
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
    const safeY = Math.max(y, 0.5);

    groupRef.current.position.set(x, safeY, z);
    const heading = !isNaN(sample.heading) ? sample.heading : 0;
    const pitch = !isNaN(sample.pitch) ? sample.pitch : 0;
    const roll = !isNaN(sample.roll) ? sample.roll : 0;
    groupRef.current.rotation.copy(attitudeEuler(heading, pitch, roll));

    // Camera rig — adapt offset based on altitude for better framing
    const acPos = new THREE.Vector3(x, safeY, z);
    if (cameraMode === "chase") {
      const yaw = THREE.MathUtils.degToRad(heading);
      // Closer camera when on ground (so runway/airport is visible),
      // wider camera when at altitude (so we can see the aircraft against terrain)
      const altitudeFactor = Math.min(safeY / 1000, 1);
      const offsetDist = 70 + altitudeFactor * 60; // 70m on ground, 130m at altitude
      const offsetHeight = 25 + altitudeFactor * 25;
      const fwd = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw));
      const camPos = acPos.clone()
        .sub(fwd.clone().multiplyScalar(offsetDist))
        .add(new THREE.Vector3(0, offsetHeight, 0));
      // Use a higher lerp factor (0.15) so camera keeps up at high playback speeds
      camera.position.lerp(camPos, 0.15);
      // Look at point ahead of and slightly below aircraft
      const lookAt = acPos.clone().add(fwd.clone().multiplyScalar(30)).add(new THREE.Vector3(0, -8, 0));
      camera.lookAt(lookAt);
    } else if (cameraMode === "cockpit") {
      const yaw = THREE.MathUtils.degToRad(heading);
      const fwd = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw));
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
