"use client";

import { useMemo, useRef, useEffect } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import type { FlightSample } from "@/lib/types";
import { LocalFrame } from "@/lib/simulation/geodesy";
import { interpolateSample } from "@/lib/simulation/interpolation";
import { AircraftModel } from "./AircraftModel";
import { usePlaybackStore } from "@/store/playbackStore";
import { useFlightDataStore } from "@/store/flightDataStore";

interface SceneProps {
  samples: FlightSample[];
  frame: LocalFrame;
}

/**
 * Convert heading/pitch/roll to a Three.js Euler rotation.
 *
 * Convention: aircraft model has nose toward -Z, right wing toward +X, up toward +Y.
 * Heading 0 = nose pointing north (toward -Z in our local ENU frame).
 *
 * We apply rotations in order: Y (yaw/heading) -> X (pitch) -> Z (roll).
 */
function attitudeEuler(headingDeg: number, pitchDeg: number, rollDeg: number): THREE.Euler {
  const yaw = THREE.MathUtils.degToRad(headingDeg);
  const pitch = THREE.MathUtils.degToRad(pitchDeg);
  const roll = THREE.MathUtils.degToRad(rollDeg);
  // In Three.js, default aircraft faces -Z. To point nose along heading 0 (north = -Z),
  // we rotate yaw around Y by `heading`.
  return new THREE.Euler(pitch, yaw + Math.PI, -roll, "YXZ");
}

/** Animated aircraft driven by playback currentTime. */
function AnimatedAircraft({ samples, frame }: { samples: FlightSample[]; frame: LocalFrame }) {
  const groupRef = useRef<THREE.Group>(null);
  const currentTime = usePlaybackStore((s) => s.currentTime);
  const cameraMode = usePlaybackStore((s) => s.cameraMode);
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

  // Trail geometry: a line for the full path, plus an indicator for "current progress"
  const pathGeometry = useMemo(() => {
    if (pathPoints.length < 2) return null;
    const geo = new THREE.BufferGeometry().setFromPoints(pathPoints);
    return geo;
  }, [pathPoints]);

  // Flight progress (past = colored, future = faint)
  const progressGeometry = useMemo(() => {
    if (pathPoints.length < 2) return null;
    const sample = interpolateSample(samples, currentTime);
    if (!sample || isNaN(sample.lat) || isNaN(sample.lon)) return null;
    const [x, y, z] = frame.toLocal(sample.lat, sample.lon, sample.alt);
    const currentV = new THREE.Vector3(x, Math.max(y, 0.5), z);
    // Find closest index in pathPoints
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

    // Camera rig
    const acPos = new THREE.Vector3(x, safeY, z);
    if (cameraMode === "chase") {
      // Behind and above the aircraft, looking forward along heading
      const yaw = THREE.MathUtils.degToRad(heading);
      const offsetDist = 80;
      const offsetHeight = 35;
      // Forward direction (nose = -Z when yaw=0). Forward vector:
      const fwd = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw));
      const camPos = acPos.clone()
        .sub(fwd.clone().multiplyScalar(offsetDist))
        .add(new THREE.Vector3(0, offsetHeight, 0));
      camera.position.lerp(camPos, 0.12);
      // Look at a point slightly ahead of and below the aircraft so terrain is visible
      const lookAt = acPos.clone().add(fwd.clone().multiplyScalar(40)).add(new THREE.Vector3(0, -8, 0));
      camera.lookAt(lookAt);
    } else if (cameraMode === "cockpit") {
      // Just ahead of CG, looking forward
      const yaw = THREE.MathUtils.degToRad(heading);
      const fwd = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw));
      const camPos = acPos.clone().add(fwd.clone().multiplyScalar(-2)).add(new THREE.Vector3(0, 1.5, 0));
      camera.position.lerp(camPos, 0.5);
      const lookAt = acPos.clone().add(fwd.clone().multiplyScalar(50)).add(new THREE.Vector3(0, 0, 0));
      camera.lookAt(lookAt);
    } else if (cameraMode === "tower") {
      // Fixed ground observer near the origin
      const towerPos = new THREE.Vector3(200, 30, 200);
      camera.position.lerp(towerPos, 0.05);
      camera.lookAt(acPos);
    }
    // orbit mode is handled by OrbitControls in the parent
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
        <AircraftModel enginePower={enginePower} />
      </group>

      {/* Full path (faint) */}
      {pathGeometry && (
        <line>
          <primitive object={pathGeometry} attach="geometry" />
          <lineBasicMaterial color="#475569" transparent opacity={0.35} />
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

/** Ground plane + grid + runway marker. */
function Terrain({ frame, samples }: { frame: LocalFrame; samples: FlightSample[] }) {
  const bounds = useMemo(() => frame.bounds(samples), [frame, samples]);
  const size = useMemo(() => {
    const dx = bounds.max[0] - bounds.min[0];
    const dz = bounds.max[2] - bounds.min[2];
    return Math.max(2000, dx + 500, dz + 500);
  }, [bounds]);
  const centerX = (bounds.min[0] + bounds.max[0]) / 2;
  const centerZ = (bounds.min[2] + bounds.max[2]) / 2;

  return (
    <group>
      {/* Large ground plane */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[centerX, 0, centerZ]} receiveShadow>
        <planeGeometry args={[size, size]} />
        <meshStandardMaterial color="#4a3a28" roughness={0.95} metalness={0} />
      </mesh>
      {/* Grid overlay */}
      <gridHelper
        args={[size, 50, "#7c6244", "#5a4830"]}
        position={[centerX, 0.05, centerZ]}
      />
      {/* Runway strip near origin (departure airport) */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.1, 0]}>
        <planeGeometry args={[60, 800]} />
        <meshStandardMaterial color="#1f2937" />
      </mesh>
      {/* Runway centerline dashes */}
      {Array.from({ length: 30 }).map((_, i) => (
        <mesh
          key={`rwy-${i}`}
          rotation={[-Math.PI / 2, 0, 0]}
          position={[0, 0.12, -400 + i * 27]}
        >
          <planeGeometry args={[1, 12]} />
          <meshStandardMaterial color="#fbbf24" emissive="#fbbf24" emissiveIntensity={0.2} />
        </mesh>
      ))}
    </group>
  );
}

/** Orbit camera mode — wraps drei OrbitControls lazily. */
function OrbitController({ samples, frame }: { samples: FlightSample[]; frame: LocalFrame }) {
  const cameraMode = usePlaybackStore((s) => s.cameraMode);
  const { camera } = useThree();
  const targetRef = useRef<THREE.Vector3>(new THREE.Vector3());
  const initialized = useRef(false);

  useEffect(() => {
    if (cameraMode !== "orbit") return;
    const bounds = frame.bounds(samples);
    const cx = (bounds.min[0] + bounds.max[0]) / 2;
    const cy = (bounds.min[1] + bounds.max[1]) / 2;
    const cz = (bounds.min[2] + bounds.max[2]) / 2;
    const dx = bounds.max[0] - bounds.min[0];
    const dz = bounds.max[2] - bounds.min[2];
    const dy = bounds.max[1] - bounds.min[1];
    const dist = Math.max(dx, dz, 1000) * 1.2 + dy;
    if (!initialized.current) {
      camera.position.set(cx + dist * 0.6, Math.max(cy + dist * 0.4, 300), cz + dist * 0.6);
      initialized.current = true;
    }
    targetRef.current.set(cx, Math.max(cy, 100), cz);
    camera.lookAt(targetRef.current);
  }, [cameraMode, samples, frame, camera]);

  useFrame(() => {
    if (cameraMode !== "orbit") return;
    // Slow auto-orbit
    const t = performance.now() * 0.0001;
    const bounds = frame.bounds(samples);
    const cx = (bounds.min[0] + bounds.max[0]) / 2;
    const cy = (bounds.min[1] + bounds.max[1]) / 2;
    const cz = (bounds.min[2] + bounds.max[2]) / 2;
    const dx = bounds.max[0] - bounds.min[0];
    const dz = bounds.max[2] - bounds.min[2];
    const dy = bounds.max[1] - bounds.min[1];
    const dist = Math.max(dx, dz, 1000) * 1.2 + dy;
    camera.position.set(
      cx + Math.cos(t) * dist * 0.8,
      Math.max(cy + dist * 0.5, 300),
      cz + Math.sin(t) * dist * 0.8,
    );
    camera.lookAt(cx, Math.max(cy, 100), cz);
  });

  return null;
}

/** Sky background — gradient via fog + scene background. */
function Sky() {
  return (
    <>
      <color attach="background" args={["#1e3a5f"]} />
      <fog attach="fog" args={["#1e3a5f", 2000, 30000]} />
    </>
  );
}

/** Lighting. */
function Lights() {
  return (
    <>
      <ambientLight intensity={0.5} />
      <directionalLight
        position={[500, 1000, 300]}
        intensity={1.2}
        castShadow
        shadow-mapSize={[2048, 2048]}
      />
      <hemisphereLight args={["#87ceeb", "#3a3022", 0.5]} />
    </>
  );
}

export function FlightScene({ samples, frame }: SceneProps) {
  return (
    <Canvas
      shadows
      camera={{ fov: 55, near: 0.5, far: 20000, position: [60, 25, 60] }}
      gl={{ antialias: true, powerPreference: "high-performance" }}
      dpr={[1, 2]}
    >
      <Sky />
      <Lights />
      <Terrain frame={frame} samples={samples} />
      <AnimatedAircraft samples={samples} frame={frame} />
      <OrbitController samples={samples} frame={frame} />
    </Canvas>
  );
}
