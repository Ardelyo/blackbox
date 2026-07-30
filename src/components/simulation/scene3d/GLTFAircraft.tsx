"use client";

import { useMemo, useRef, useEffect, useState, Component, ReactNode } from "react";
import { useGLTF } from "@react-three/drei";
import * as THREE from "three";
import { AircraftModel } from "./AircraftModel";

/**
 * High-quality 3D Aircraft Model loaded from /models/airliner.glb (binary GLTF airliner).
 *
 * Automatically computes bounding box dimensions to dynamically place:
 *  - Wingtip nav lights (red port / green starboard / white tail)
 *  - Engine turbofan glows & exhaust discs
 *  - Engine contrails
 * Includes ErrorBoundary fallback to procedural model if GLTF fails.
 */

interface GLTFAircraftProps {
  enginePower?: number;
  showTrail?: boolean;
}

// Preload the model for instant availability
useGLTF.preload("/models/airliner.glb");

function GLTFAircraftInner({ enginePower = 0.7, showTrail = true }: GLTFAircraftProps) {
  const { scene } = useGLTF("/models/airliner.glb");
  const groupRef = useRef<THREE.Group>(null);

  // Clone scene so we can mutate materials safely
  const cloned = useMemo(() => scene.clone(true), [scene]);

  // Compute model dimensions for accurate light & engine positioning
  const bounds = useMemo(() => {
    const box = new THREE.Box3().setFromObject(cloned);
    const size = box.getSize(new THREE.Vector3());
    const center = box.getCenter(new THREE.Vector3());

    // Scale model to standard 45m wingspan if needed
    let scale = 1.0;
    if (size.x > 0 && (size.x < 15 || size.x > 80)) {
      scale = 45.0 / size.x;
    }

    const wingX = (size.x / 2) * scale;
    const tailY = (box.max.y - center.y) * scale;
    const tailZ = (box.max.z - center.z) * scale;
    const engineX = wingX * 0.35;
    const engineY = (box.min.y - center.y) * scale * 0.5;

    return { scale, wingX, tailY, tailZ, engineX, engineY, size };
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

  // Wingtip nav light extra overlays for far visibility
  const navLights = useMemo(() => [
    { pos: [-bounds.wingX, 0.5, 0] as [number, number, number], color: "#ff0000" }, // Left port (red)
    { pos: [bounds.wingX, 0.5, 0] as [number, number, number], color: "#00ff00" },  // Right starboard (green)
    { pos: [0, bounds.tailY, bounds.tailZ] as [number, number, number], color: "#ffffff" }, // Tail (white)
  ], [bounds]);

  return (
    <group ref={groupRef} scale={[bounds.scale, bounds.scale, bounds.scale]}>
      <primitive object={cloned} />

      {/* Nav lights & halo glows */}
      {navLights.map((light, i) => (
        <group key={`nav-${i}`} position={light.pos}>
          <mesh>
            <sphereGeometry args={[0.5, 12, 12]} />
            <meshBasicMaterial color={light.color} toneMapped={false} />
          </mesh>
          <mesh>
            <sphereGeometry args={[1.2, 12, 12]} />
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

      {/* Engine exhaust point lights */}
      {[-bounds.engineX, bounds.engineX].map((x, i) => (
        <group key={`engine-${i}`} position={[x, bounds.engineY, 0]}>
          <pointLight
            color="#ffaa33"
            intensity={enginePower * 5}
            distance={25}
            decay={2}
          />
          <mesh rotation={[Math.PI / 2, 0, 0]}>
            <circleGeometry args={[1.2, 16]} />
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
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  componentDidCatch(err: unknown) {
    console.warn("GLTFAircraft load failed, using procedural fallback model:", err);
  }
  render() {
    if (this.state.hasError) {
      return this.props.fallback;
    }
    return this.props.children;
  }
}

export function GLTFAircraft(props: GLTFAircraftProps) {
  return (
    <GLTFErrorBoundary fallback={<AircraftModel enginePower={props.enginePower} />}>
      <GLTFAircraftInner {...props} />
    </GLTFErrorBoundary>
  );
}
