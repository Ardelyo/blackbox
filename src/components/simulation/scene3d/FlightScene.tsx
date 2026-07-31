"use client";

import { useMemo, useRef, useEffect, Suspense } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { createXRStore, XR } from "@react-three/xr";
import { OrbitControls } from "@react-three/drei";

const store = createXRStore();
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
import { RealTerrain } from "./RealTerrain";
import { SyntheticTerrain } from "./SyntheticTerrain";
import { Airport } from "./Airport";
import { usePlaybackStore } from "@/store/playbackStore";

interface SceneProps {
  samples: FlightSample[];
  frame: LocalFrame;
  comparisonSamples?: FlightSample[];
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
  const currentPosRef = useRef<THREE.Vector3>(new THREE.Vector3());
  const smoothedQuatRef = useRef<THREE.Quaternion>(new THREE.Quaternion());
  const smoothedHeadingRef = useRef<number>(0);
  const initRef = useRef<boolean>(false);
  const currentTime = usePlaybackStore((s) => s.currentTime);
  const showEngineTrail = usePlaybackStore((s) => s.showEngineTrail);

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
    if (pathPoints.length < 4) return new THREE.BufferGeometry().setFromPoints(pathPoints);
    // Smooth CatmullRom Curve for smooth flight trajectories with proper turn radii
    const curve = new THREE.CatmullRomCurve3(pathPoints, false, "catmullrom", 0.15);
    const curvePoints = curve.getPoints(pathPoints.length * 4);
    return new THREE.BufferGeometry().setFromPoints(curvePoints);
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
    let gearCompressionOffset = 0;

    if (!isNaN(sample.radioAlt) && sample.radioAlt < 100) {
      wheelAltitudeM = sample.radioAlt * 0.3048;
      if (sample.radioAlt < 5) {
        // Weight on wheels gear compression: strut compresses down by 0.8m when on ground
        gearCompressionOffset = -0.8;
      }
    }
    const safeY = Math.max(wheelAltitudeM, 0) + MODEL_CG_HEIGHT + gearCompressionOffset;
    const targetPos = new THREE.Vector3(x, safeY, z);

    if (!initRef.current) {
      currentPosRef.current.copy(targetPos);
      groupRef.current.position.copy(targetPos);
    } else {
      // Exponential position smoothing (anti-teleport filter on sharp dives/jumps)
      currentPosRef.current.lerp(targetPos, 0.25);
      groupRef.current.position.copy(currentPosRef.current);
    }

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
        <GLTFAircraft samples={samples} enginePower={enginePower} showTrail={showEngineTrail} />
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

/** Master Camera Controller: handles Chase, Cockpit, Cinematic, Orbit, Free, & Tower modes
 * while ALWAYS tracking the moving aircraft position so the aircraft is NEVER left behind!
 * Supports click-drag orbit, pan, & scroll zoom in ALL modes.
 */
function MasterCameraController({ samples, frame }: { samples: FlightSample[]; frame: LocalFrame }) {
  const cameraMode = usePlaybackStore((s) => s.cameraMode);
  const currentTime = usePlaybackStore((s) => s.currentTime);
  const { camera } = useThree();
  const controlsRef = useRef<any>(null);
  const prevAcPosRef = useRef<THREE.Vector3 | null>(null);
  const isUserInteractingRef = useRef<boolean>(false);

  // Detect user drag start/end on OrbitControls
  useEffect(() => {
    const controls = controlsRef.current;
    if (!controls) return;
    const start = () => { isUserInteractingRef.current = true; };
    const end = () => { isUserInteractingRef.current = false; };
    controls.addEventListener("start", start);
    controls.addEventListener("end", end);
    return () => {
      controls.removeEventListener("start", start);
      controls.removeEventListener("end", end);
    };
  }, []);

  useFrame(() => {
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
    const acPos = new THREE.Vector3(x, safeY, z);

    // Compute plane movement delta between frames
    const delta = prevAcPosRef.current ? acPos.clone().sub(prevAcPosRef.current) : new THREE.Vector3();
    prevAcPosRef.current = acPos.clone();

    const controls = controlsRef.current;

    // Shift OrbitControls target & camera by delta on every frame
    // This guarantees the camera travels WITH the aircraft and NEVER leaves it behind!
    if (controls) {
      controls.target.copy(acPos);
      if (delta.lengthSq() > 0.000001) {
        camera.position.add(delta);
      }
    }

    const heading = !isNaN(sample.heading) ? sample.heading : 0;
    const fwd = headingForwardVec(heading);
    const right = new THREE.Vector3(-fwd.z, 0, fwd.x);

    // CAMERA MODE BEHAVIORS:
    if (cameraMode === "chase") {
      if (camera instanceof THREE.PerspectiveCamera) {
        camera.fov = THREE.MathUtils.lerp(camera.fov, 55, 0.1);
        camera.updateProjectionMatrix();
      }
      if (!isUserInteractingRef.current) {
        // Auto-follow behind tail when not user dragging. Camera default position places horizon in upper 1/3 of view
        const altitudeFactor = Math.min(safeY / 1000, 1);
        const offsetDist = 70 + altitudeFactor * 60;
        const offsetHeight = 35 + altitudeFactor * 30; // Increased height to look down more, showing terrain below and horizon above
        const targetPos = acPos.clone()
          .sub(fwd.clone().multiplyScalar(offsetDist))
          .add(new THREE.Vector3(0, offsetHeight, 0));
        
        // Look slightly below the aircraft to frame it against the ground
        const lookTarget = acPos.clone().sub(new THREE.Vector3(0, 10, 0));
        controls.target.lerp(lookTarget, 0.1);
        
        camera.position.lerp(targetPos, 0.1);
      }
    } else if (cameraMode === "cockpit") {
      if (camera instanceof THREE.PerspectiveCamera) {
        camera.fov = THREE.MathUtils.lerp(camera.fov, 65, 0.1);
        camera.updateProjectionMatrix();
      }
      if (!isUserInteractingRef.current) {
        const targetPos = acPos.clone().add(fwd.clone().multiplyScalar(-3)).add(new THREE.Vector3(0, 2.5, 0));
        camera.position.lerp(targetPos, 0.4);
      }
    } else if (cameraMode === "tower") {
      if (!isUserInteractingRef.current) {
        // Find the airport origin (approx tower location)
        const towerPos = new THREE.Vector3(150, 45, -150); // Typical offset from runway
        camera.position.lerp(towerPos, 0.05);
        
        // Track the aircraft with the camera target, simulating a tower operator looking at the plane
        controls.target.lerp(acPos, 0.2);
        
        // Simulate zoom lens narrowing as aircraft gets further away (Priority 11)
        if (camera instanceof THREE.PerspectiveCamera) {
          const distance = towerPos.distanceTo(acPos);
          const fov = Math.max(10, Math.min(60, 60 - (distance / 5000) * 50));
          camera.fov = THREE.MathUtils.lerp(camera.fov, fov, 0.1);
          camera.updateProjectionMatrix();
        }
      }
    } else if (cameraMode === "cinematic") {
      if (camera instanceof THREE.PerspectiveCamera) {
        camera.fov = THREE.MathUtils.lerp(camera.fov, 45, 0.1);
        camera.updateProjectionMatrix();
      }
      if (!isUserInteractingRef.current) {
        const t = currentTime;
        const shot = Math.floor((t % 24) / 6); // 6 seconds per shot
        let camPos = new THREE.Vector3();
        let lookPos = acPos.clone();

        if (shot === 0) {
          // Low-Angle Tracking (Looking up at aircraft)
          camPos = acPos.clone().sub(fwd.clone().multiplyScalar(45)).sub(new THREE.Vector3(0, 10, 0)).add(right.clone().multiplyScalar(12));
        } else if (shot === 1) {
          // Wingtip Action Cam (Looking across the wing)
          camPos = acPos.clone().add(right.clone().multiplyScalar(-24)).add(new THREE.Vector3(0, 3, 0)).add(fwd.clone().multiplyScalar(-6));
        } else if (shot === 2) {
          // High Angle Profile (Looking down from side)
          camPos = acPos.clone().add(right.clone().multiplyScalar(60)).add(new THREE.Vector3(0, 40, 0));
        } else {
          // Ahead Flyby
          const flybyProgress = ((t % 6) / 6) * 150 - 50;
          camPos = acPos.clone().add(fwd.clone().multiplyScalar(100 - flybyProgress)).add(right.clone().multiplyScalar(30)).add(new THREE.Vector3(0, -5, 0));
          lookPos = acPos.clone().add(fwd.clone().multiplyScalar(20)); // Look slightly ahead of plane
        }
        
        controls.target.lerp(lookPos, 0.15);
        camera.position.lerp(camPos, 0.08);
      }
    }
    // "orbit" and "free" modes: camera continuously travels with plane, and OrbitControls lets user drag & zoom 360° freely!
    if (cameraMode === "orbit" || cameraMode === "free") {
      if (camera instanceof THREE.PerspectiveCamera) {
        camera.fov = THREE.MathUtils.lerp(camera.fov, 55, 0.1);
        camera.updateProjectionMatrix();
      }
    }

    if (controls) {
      controls.update();
    }
  });

  return (
    <OrbitControls
      ref={controlsRef}
      makeDefault
      enableDamping
      dampingFactor={0.08}
      rotateSpeed={0.8}
      zoomSpeed={1.2}
      panSpeed={0.8}
      minDistance={5}
      maxDistance={8000}
    />
  );
}

interface FlightSceneProps extends SceneProps {
  useRealTerrain: boolean;
  timeOfDay: number;
  flightDate?: Date;
  airportIcao?: string;
}

export function FlightScene({ samples, frame, comparisonSamples, useRealTerrain, timeOfDay, flightDate, airportIcao }: FlightSceneProps) {
  const d = flightDate || new Date();
  if (timeOfDay !== undefined) {
    d.setHours(Math.floor(timeOfDay), (timeOfDay % 1) * 60);
  }

  return (
    <>
      <button 
        onClick={() => store.enterVR()}
        className="absolute top-2 left-2 z-50 px-3 py-1 bg-avionic-header border border-avionic-active text-avionic-current rounded text-[10px] font-mono hover:bg-avionic-active transition-all shadow-lg"
      >
        ENTER VR
      </button>
      <Canvas
        shadows
        camera={{ fov: 55, near: 0.5, far: 100000, position: [90, 38, 90] }}
        gl={{ antialias: true, powerPreference: "high-performance" }}
        dpr={[1, 2]}
      >
        <fog attach="fog" args={["#a0c4ff", 3000, 45000]} />
        <XR store={store}>
          <Suspense fallback={null}>
            <AtmosphericSky samples={samples} frame={frame} flightDate={d} />
            {useRealTerrain ? (
              <RealTerrain samples={samples} frame={frame} />
            ) : (
              <SyntheticTerrain samples={samples} frame={frame} />
            )}
            {airportIcao && <Airport airportIcao={airportIcao} frame={frame} />}
            <AnimatedAircraft samples={samples} frame={frame} />
            {comparisonSamples && (
              <AnimatedAircraft samples={comparisonSamples} frame={frame} />
            )}
            <MasterCameraController samples={samples} frame={frame} />
          </Suspense>
        </XR>
      </Canvas>
    </>
  );
}