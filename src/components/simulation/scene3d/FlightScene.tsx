"use client";

import { useMemo, useRef, Suspense } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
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

function headingForwardVec(headingDeg: number): THREE.Vector3 {
  const h = THREE.MathUtils.degToRad(headingDeg);
  return new THREE.Vector3(Math.sin(h), 0, -Math.cos(h));
}

function slerpHeading(current: number, target: number, factor: number): number {
  return slerpAngle(current, target, factor);
}

const MODEL_CG_HEIGHT = 7.0;

function AnimatedAircraft({ samples, frame }: { samples: FlightSample[]; frame: LocalFrame }) {
  const groupRef = useRef<THREE.Group>(null);
  const smoothedQuatRef = useRef<THREE.Quaternion>(new THREE.Quaternion());
  const smoothedHeadingRef = useRef<number>(0);
  const initRef = useRef<boolean>(false);
  const currentTime = usePlaybackStore((s) => s.currentTime);
  const cameraMode = usePlaybackStore((s) => s.cameraMode);
  const showEngineTrail = usePlaybackStore((s) => s.showEngineTrail);
  const { camera } = useThree();

  const pathPoints = useMemo(() => {
    return samples
      .filter((s) => !isNaN(s.lat) && !isNaN(s.lon))
      .map((s) => {
        const [x, y, z] = frame.toLocal(s.lat, s.lon, s.alt);
        return new THREE.Vector3(x, Math.max(y, 0) + MODEL_CG_HEIGHT, z);
      });
  }, [samples, frame]);

  const pathGeometry = useMemo(() => {
    if (pathPoints.length < 2) return null;
    return new THREE.BufferGeometry().setFromPoints(pathPoints);
  }, [pathPoints]);

  const progressGeometry = useMemo(() => {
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
    const pastPoints = pathPoints.slice(0, closestIdx + 1);
    pastPoints.push(currentV);
    if (pastPoints.length < 2) return null;
    return new THREE.BufferGeometry().setFromPoints(pastPoints);
  }, [pathPoints, samples, currentTime, frame]);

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

  useFrame(() => {
    if (!groupRef.current) return;
    const sample = interpolateSample(samples, currentTime);
    if (!sample) return;

    const [x, y, z] = frame.toLocal(
      !isNaN(sample.lat) ? sample.lat : frame.originLat,
      !isNaN(sample.lon) ? sample.lon : frame.originLon,
      !isNaN(sample.alt) ? sample.alt : 0,
    );

    let wheelAltitudeM = y;
    if (!isNaN(sample.radioAlt) && sample.radioAlt < 100) {
      wheelAltitudeM = sample.radioAlt * 0.3048;
    }
    const safeY = Math.max(wheelAltitudeM, 0) + MODEL_CG_HEIGHT;

    groupRef.current.position.set(x, safeY, z);

    const att = resolveAttitude(samples, currentTime, {
      useTrackHeading: true,
      smoothWindow: 3.0,
      computeRoll: true,
      computePitch: true,
    });

    if (!initRef.current) {
      smoothedHeadingRef.current = att.heading;
      smoothedQuatRef.current.copy(attitudeToQuaternion(att));
      initRef.current = true;
    } else {
      smoothedHeadingRef.current = slerpHeading(smoothedHeadingRef.current, att.heading, 0.15);
      const targetQuat = attitudeToQuaternion(att);
      smoothedQuatRef.current = smoothAttitude(smoothedQuatRef.current, targetQuat, 0.15);
    }
    groupRef.current.quaternion.copy(smoothedQuatRef.current);

    // === CAMERA RIG & CINEMATIC ANGLES ===
    const camHeading = smoothedHeadingRef.current;
    const acPos = new THREE.Vector3(x, safeY, z);

    if (cameraMode === "chase") {
      const altitudeFactor = Math.min(safeY / 1000, 1);
      const offsetDist = 70 + altitudeFactor * 60;
      const offsetHeight = 25 + altitudeFactor * 25;
      const fwd = headingForwardVec(camHeading);
      const camPos = acPos.clone()
        .sub(fwd.clone().multiplyScalar(offsetDist))
        .add(new THREE.Vector3(0, offsetHeight, 0));
      camera.position.lerp(camPos, 0.15);
      const lookAt = acPos.clone().add(fwd.clone().multiplyScalar(30)).add(new THREE.Vector3(0, -8, 0));
      camera.lookAt(lookAt);
    } else if (cameraMode === "cockpit") {
      const fwd = headingForwardVec(camHeading);
      const camPos = acPos.clone().add(fwd.clone().multiplyScalar(-3)).add(new THREE.Vector3(0, 2.5, 0));
      camera.position.lerp(camPos, 0.4);
      const lookAt = acPos.clone().add(fwd.clone().multiplyScalar(80)).add(new THREE.Vector3(0, 0, 0));
      camera.lookAt(lookAt);
    } else if (cameraMode === "tower") {
      const towerPos = new THREE.Vector3(300, 35, 250);
      camera.position.lerp(towerPos, 0.04);
      camera.lookAt(acPos);
    } else if (cameraMode === "cinematic") {
      // Dynamic Cinematic Mode — cycles through 4 cinematic angles every 8 seconds
      const t = currentTime;
      const shot = Math.floor((t % 32) / 8);
      const fwd = headingForwardVec(camHeading);
      const right = new THREE.Vector3(-fwd.z, 0, fwd.x);

      let camPos = new THREE.Vector3();
      let lookAt = acPos.clone();

      if (shot === 0) {
        // Hero Low-Angle Tracking (Below & Behind looking up at belly & engines)
        camPos = acPos.clone()
          .sub(fwd.clone().multiplyScalar(45))
          .sub(new THREE.Vector3(0, 12, 0))
          .add(right.clone().multiplyScalar(12));
        lookAt = acPos.clone().add(new THREE.Vector3(0, 4, 0));
      } else if (shot === 1) {
        // Wingtip Action Cam (Attached near left wingtip facing fuselage)
        camPos = acPos.clone()
          .add(right.clone().multiplyScalar(-24))
          .add(new THREE.Vector3(0, 3, 0))
          .add(fwd.clone().multiplyScalar(-6));
        lookAt = acPos.clone().add(fwd.clone().multiplyScalar(12));
      } else if (shot === 2) {
        // Flyby Gate (Stationary ahead on flight path, tracking plane zooming past)
        const flybyProgress = ((t % 8) / 8) * 200 - 100; // -100m to +100m
        camPos = acPos.clone()
          .add(fwd.clone().multiplyScalar(flybyProgress))
          .add(right.clone().multiplyScalar(30))
          .add(new THREE.Vector3(0, -8, 0));
        lookAt = acPos.clone();
      } else {
        // Sweeping Orbit Flyover
        const angle = (t % 8) * 0.25;
        const rad = 120;
        camPos = acPos.clone().add(new THREE.Vector3(
          Math.cos(angle) * rad,
          40,
          Math.sin(angle) * rad
        ));
        lookAt = acPos.clone();
      }

      camera.position.lerp(camPos, 0.08);
      camera.lookAt(lookAt);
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

      {pathGeometry && (
        <line>
          <primitive object={pathGeometry} attach="geometry" />
          <lineBasicMaterial color="#475569" transparent opacity={0.25} />
        </line>
      )}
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
      {progressGeometry && (
        <line>
          <primitive object={progressGeometry} attach="geometry" />
          <lineBasicMaterial color="#fbbf24" linewidth={2} />
        </line>
      )}
    </>
  );
}

/** Interactive Orbit / Drag Camera Controller — enables click-drag orbit, pan, & scroll zoom */
function DraggableCameraController({ samples, frame }: { samples: FlightSample[]; frame: LocalFrame }) {
  const cameraMode = usePlaybackStore((s) => s.cameraMode);
  const currentTime = usePlaybackStore((s) => s.currentTime);
  const controlsRef = useRef<any>(null);

  const sample = interpolateSample(samples, currentTime);
  const acPos = useMemo(() => {
    if (!sample) return new THREE.Vector3();
    const [x, y, z] = frame.toLocal(
      !isNaN(sample.lat) ? sample.lat : frame.originLat,
      !isNaN(sample.lon) ? sample.lon : frame.originLon,
      !isNaN(sample.alt) ? sample.alt : 0,
    );
    return new THREE.Vector3(x, Math.max(y, 0) + MODEL_CG_HEIGHT, z);
  }, [sample, frame]);

  useFrame(() => {
    if (controlsRef.current && (cameraMode === "orbit" || cameraMode === "free")) {
      controlsRef.current.target.copy(acPos);
      controlsRef.current.update();
    }
  });

  if (cameraMode !== "orbit" && cameraMode !== "free") return null;

  return (
    <OrbitControls
      ref={controlsRef}
      makeDefault
      enableDamping
      dampingFactor={0.08}
      rotateSpeed={0.8}
      zoomSpeed={1.2}
      minDistance={10}
      maxDistance={4000}
      target={acPos}
    />
  );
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
        <DraggableCameraController samples={samples} frame={frame} />
      </Suspense>
    </Canvas>
  );
}
