"use client";

import { useMemo, useRef, useEffect, Component, ReactNode } from "react";
import { useGLTF } from "@react-three/drei";
import * as THREE from "three";
import { AircraftModel } from "./AircraftModel";
import { usePlaybackStore } from "@/store/playbackStore";
import { FlightSample } from "@/lib/types";
import { interpolateSample } from "@/lib/simulation/interpolation";

interface GLTFAircraftProps {
  samples: FlightSample[];
  enginePower?: number;
  showTrail?: boolean;
}

useGLTF.preload("/models/airliner.glb");

function GLTFAircraftInner({ samples, enginePower = 0.7, showTrail = true }: GLTFAircraftProps) {
  const { scene } = useGLTF("/models/airliner.glb");
  const groupRef = useRef<THREE.Group>(null);
  const currentTime = usePlaybackStore((s) => s.currentTime);

  const cloned = useMemo(() => scene.clone(true), [scene]);

  const bounds = useMemo(() => {
    const box = new THREE.Box3().setFromObject(cloned);
    const rawSize = box.getSize(new THREE.Vector3());
    let scale = 1.0;
    if (rawSize.x > 0 && (rawSize.x < 15 || rawSize.x > 80)) {
      scale = 45.0 / rawSize.x;
    }
    const wingX = (rawSize.x / 2) * scale;
    const tailY = 5.4 * scale;
    const tailZ = 13.4 * scale;
    const engineX = 3.4 * scale;
    const engineY = -0.7 * scale;
    const engineZ = -1.9 * scale;
    return { scale, wingX, tailY, tailZ, engineX, engineY, engineZ };
  }, [cloned]);

  // Find moving parts
  const parts = useMemo(() => {
    const p = {
      aileronL: cloned.getObjectByName("Aileron_L") || cloned.getObjectByName("aileron_left"),
      aileronR: cloned.getObjectByName("Aileron_R") || cloned.getObjectByName("aileron_right"),
      elevatorL: cloned.getObjectByName("Elevator_L") || cloned.getObjectByName("elevator_left"),
      elevatorR: cloned.getObjectByName("Elevator_R") || cloned.getObjectByName("elevator_right"),
      rudder: cloned.getObjectByName("Rudder") || cloned.getObjectByName("rudder"),
      flapL: cloned.getObjectByName("Flap_L") || cloned.getObjectByName("flap_left"),
      flapR: cloned.getObjectByName("Flap_R") || cloned.getObjectByName("flap_right"),
      spoilerL: cloned.getObjectByName("Spoiler_L") || cloned.getObjectByName("spoiler_left"),
      spoilerR: cloned.getObjectByName("Spoiler_R") || cloned.getObjectByName("spoiler_right"),
      gearNose: cloned.getObjectByName("Gear_Nose") || cloned.getObjectByName("gear_nose"),
      gearNoseDoor: cloned.getObjectByName("Gear_Nose_Door") || cloned.getObjectByName("gear_nose_door"),
      gearMainL: cloned.getObjectByName("Gear_Main_L") || cloned.getObjectByName("gear_main_left"),
      gearMainR: cloned.getObjectByName("Gear_Main_R") || cloned.getObjectByName("gear_main_right"),
      fanL: cloned.getObjectByName("Engine_Fan_L") || cloned.getObjectByName("fan_left"),
      fanR: cloned.getObjectByName("Engine_Fan_R") || cloned.getObjectByName("fan_right"),
    };
    return p;
  }, [cloned]);

  useEffect(() => {
    cloned.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.castShadow = true;
        obj.receiveShadow = true;
        if (obj.material) {
          const mat = obj.material as THREE.MeshStandardMaterial;
          if (mat.emissive && (mat.emissive.r > 0 || mat.emissive.g > 0 || mat.emissive.b > 0)) {
            mat.emissiveIntensity = 8.0;
          }
        }
      }
    });
  }, [cloned]);

  const navLights = useMemo(() => [
    { pos: [-bounds.wingX, 0.5, 0] as [number, number, number], color: "#ff0000" },
    { pos: [bounds.wingX, 0.5, 0] as [number, number, number], color: "#00ff00" },
    { pos: [0, bounds.tailY, bounds.tailZ] as [number, number, number], color: "#ffffff" },
  ], [bounds]);

  useEffect(() => {
    // Animation loop per frame using requestAnimationFrame instead of useFrame inside the component
    // Actually we can just update in a useEffect or useFrame by extracting to a hook
  }, []);

  // Update control surfaces on every frame
  const animFrameId = useRef<number>(0);
  useEffect(() => {
    const loop = () => {
      const s = interpolateSample(samples, usePlaybackStore.getState().currentTime);
      if (s) {
        // Synthesize control surface positions from flight data
        // Ailerons (derived from roll delta or just raw roll mapping for visual effect)
        const rollRad = THREE.MathUtils.degToRad(s.roll || 0);
        const pitchRad = THREE.MathUtils.degToRad(s.pitch || 0);
        const flap = s.flap || 0; // 0 to 30
        const gear = s.gear !== undefined ? s.gear : (s.alt > 1000 ? 0 : 1);
        
        // Ailerons: left up, right down for left roll
        if (parts.aileronL) parts.aileronL.rotation.x = rollRad * 0.5;
        if (parts.aileronR) parts.aileronR.rotation.x = -rollRad * 0.5;
        
        // Elevators: up for pitch up
        if (parts.elevatorL) parts.elevatorL.rotation.x = pitchRad;
        if (parts.elevatorR) parts.elevatorR.rotation.x = pitchRad;
        
        // Rudder (visual estimation from heading change or wind correction, mapping to small random if unavailable)
        if (parts.rudder) parts.rudder.rotation.y = THREE.MathUtils.degToRad(-rollRad * 0.2); // coordinated turn approx

        // Flaps: deploy down
        const flapRad = THREE.MathUtils.degToRad(flap);
        if (parts.flapL) parts.flapL.rotation.x = flapRad;
        if (parts.flapR) parts.flapR.rotation.x = flapRad;

        // Spoilers: deploy if on ground and low thrust, or if descending fast
        const spoilerDeploy = (!isNaN(s.vs) && s.vs < -3000) || (s.radioAlt < 10 && s.gs > 40 && s.n1_1 < 40) ? 0.6 : 0;
        if (parts.spoilerL) parts.spoilerL.rotation.x = -spoilerDeploy;
        if (parts.spoilerR) parts.spoilerR.rotation.x = -spoilerDeploy;

        // Gear: rotation or translation based on gear value (0=up, 1=down)
        // Simplified: just translate them up into the fuselage if 0
        const gearY = gear === 1 ? 0 : 5.0; // move 5m up
        if (parts.gearNose) parts.gearNose.position.y = gearY;
        if (parts.gearMainL) parts.gearMainL.position.y = gearY;
        if (parts.gearMainR) parts.gearMainR.position.y = gearY;
        
        // Engine Fans: continuous rotation
        const fanSpeedL = (s.n1_1 || 70) * 0.005;
        const fanSpeedR = (s.n1_2 || 70) * 0.005;
        if (parts.fanL) parts.fanL.rotation.z += fanSpeedL;
        if (parts.fanR) parts.fanR.rotation.z += fanSpeedR;
      }
      animFrameId.current = requestAnimationFrame(loop);
    };
    loop();
    return () => cancelAnimationFrame(animFrameId.current!);
  }, [samples, parts]);

  return (
    <group ref={groupRef}>
      <primitive object={cloned} rotation={[0, Math.PI, 0]} scale={[bounds.scale, bounds.scale, bounds.scale]} />

      {navLights.map((light, i) => (
        <group key={`nav-${i}`} position={light.pos}>
          <mesh>
            <sphereGeometry args={[0.4, 12, 12]} />
            <meshBasicMaterial color={light.color} toneMapped={false} />
          </mesh>
          <mesh>
            <sphereGeometry args={[1.0, 12, 12]} />
            <meshBasicMaterial
              color={light.color}
              transparent
              opacity={0.3}
              blending={THREE.AdditiveBlending}
              depthWrite={false}
              toneMapped={false}
            />
          </mesh>
        </group>
      ))}

      {[-bounds.engineX, bounds.engineX].map((x, i) => (
        <group key={`engine-${i}`} position={[x, bounds.engineY, bounds.engineZ]}>
          <pointLight
            color="#ffaa33"
            intensity={enginePower * 5}
            distance={25}
            decay={2}
          />
          <mesh rotation={[Math.PI / 2, 0, 0]}>
            <circleGeometry args={[1.0, 16]} />
            <meshBasicMaterial
              color="#ffcc66"
              transparent
              opacity={enginePower * 0.8}
              blending={THREE.AdditiveBlending}
              depthWrite={false}
            />
          </mesh>
        </group>
      ))}
    </group>
  );
}

class GLTFErrorBoundary extends Component<{ children: ReactNode; fallback: ReactNode }, { hasError: boolean }> {
  state = { hasError: false };
  static getDerivedStateFromError() { return { hasError: true }; }
  componentDidCatch(err: unknown) { console.warn("GLTFAircraft load failed:", err); }
  render() { return this.state.hasError ? this.props.fallback : this.props.children; }
}

export function GLTFAircraft(props: GLTFAircraftProps) {
  return (
    <GLTFErrorBoundary fallback={<AircraftModel enginePower={props.enginePower} />}>
      <GLTFAircraftInner {...props} />
    </GLTFErrorBoundary>
  );
}