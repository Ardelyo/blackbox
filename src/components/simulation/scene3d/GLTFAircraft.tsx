"use client";

import { useMemo, useRef, useEffect, Component, ReactNode } from "react";
import { useGLTF } from "@react-three/drei";
import * as THREE from "three";
import { AircraftModel } from "./AircraftModel";

/**
 * High-quality 3D Aircraft Model loaded from /models/airliner.glb.
 *
 * Fixed orientation:
 * Rotates the mesh 180° around Y-axis so nose points toward -Z (forward),
 * tail at +Z, left wing at -X, and right wing at +X.
 */

interface GLTFAircraftProps {
  enginePower?: number;
  showTrail?: boolean;
}

// Preload the model
useGLTF.preload("/models/airliner.glb");

function GLTFAircraftInner({ enginePower = 0.7, showTrail = true }: GLTFAircraftProps) {
  const { scene } = useGLTF("/models/airliner.glb");
  const groupRef = useRef<THREE.Group>(null);

  // Clone scene so we can mutate materials safely
  const cloned = useMemo(() => scene.clone(true), [scene]);

  // Compute model dimensions after 180° Y rotation alignment
  const bounds = useMemo(() => {
    // Rotate a temporary box to compute aligned local bounds
    const box = new THREE.Box3().setFromObject(cloned);
    const rawSize = box.getSize(new THREE.Vector3());

    // Scale model to realistic ~45m wingspan
    let scale = 1.0;
    if (rawSize.x > 0 && (rawSize.x < 15 || rawSize.x > 80)) {
      scale = 45.0 / rawSize.x;
    }

    // After 180° rotation:
    // Nose is at -Z (approx -8m * scale)
    // Tail is at +Z (approx +13.4m * scale)
    // Left wingtip at -X (approx -12.87m * scale)
    // Right wingtip at +X (approx +12.87m * scale)
    const wingX = (rawSize.x / 2) * scale;
    const tailY = 5.4 * scale;
    const tailZ = 13.4 * scale;
    const engineX = 3.4 * scale;
    const engineY = -0.7 * scale;
    const engineZ = -1.9 * scale;

    return { scale, wingX, tailY, tailZ, engineX, engineY, engineZ };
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

  // Nav light positions in aligned model space (nose = -Z, tail = +Z)
  const navLights = useMemo(() => [
    { pos: [-bounds.wingX, 0.5, 0] as [number, number, number], color: "#ff0000" }, // Port / Left (red)
    { pos: [bounds.wingX, 0.5, 0] as [number, number, number], color: "#00ff00" },  // Starboard / Right (green)
    { pos: [0, bounds.tailY, bounds.tailZ] as [number, number, number], color: "#ffffff" }, // Tail (white)
  ], [bounds]);

  return (
    <group ref={groupRef}>
      {/* 180° Y-rotation aligns mesh nose to -Z (forward along flight path) */}
      <primitive object={cloned} rotation={[0, Math.PI, 0]} scale={[bounds.scale, bounds.scale, bounds.scale]} />

      {/* Nav lights & halo glows */}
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

      {/* Engine exhaust point lights & glow discs at engine exhausts */}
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
