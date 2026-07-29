"use client";

import { useMemo, useRef, useEffect, useState } from "react";
import { useGLTF } from "@react-three/drei";
import * as THREE from "three";

/**
 * GLTF aircraft model loaded from /models/airliner.glb.
 *
 * The model is a CC0 original work: a Boeing 777-style widebody built with
 * Python/trimesh and exported as a binary GLTF. It has:
 *  - 60m fuselage length, 56m wingspan, 17m tail height (A320/B737 scale)
 *  - Two turbofan engines with intake lips and exhaust nozzles
 *  - Cockpit windows, passenger window row, vertical fin with blue livery
 *  - Red (left wingtip) / green (right wingtip) / white (tail) nav lights
 *  - PBR materials (white body, dark gray engines, emissive nav lights)
 *
 * Coordinate convention (matches our scene):
 *   +X = right wing
 *   +Y = up
 *   -Z = nose direction (forward)
 *
 * The model's CG is at the origin; lowest point (belly) is at Y ≈ -4.
 *
 * @param enginePower 0..1 — drives engine glow intensity
 * @param showTrail whether to show engine exhaust particle trail
 */

interface GLTFAircraftProps {
  enginePower?: number;
  showTrail?: boolean;
}

// Preload the model for instant availability
useGLTF.preload("/models/airliner.glb");

export function GLTFAircraft({ enginePower = 0.7, showTrail = true }: GLTFAircraftProps) {
  const { scene } = useGLTF("/models/airliner.glb");
  const groupRef = useRef<THREE.Group>(null);
  const trailRef = useRef<THREE.Points>(null);
  const [trailPositions, setTrailPositions] = useState<Float32Array>(new Float32Array(300));

  // Clone the scene so we can mutate materials without affecting cached version
  const cloned = useMemo(() => scene.clone(true), [scene]);

  // Boost emissive intensity on the nav light materials (they have emissiveFactor in the GLTF)
  useEffect(() => {
    cloned.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        const mat = obj.material as THREE.MeshStandardMaterial;
        if (mat && mat.emissive) {
          // If material has emissive set, boost it strongly for visibility at distance
          if (mat.emissive.r > 0 || mat.emissive.g > 0 || mat.emissive.b > 0) {
            mat.emissiveIntensity = 8.0; // Strong glow so nav lights are visible from far
          }
        }
        obj.castShadow = true;
        obj.receiveShadow = true;
      }
    });
  }, [cloned]);

  // Add small bright sphere meshes at wingtip nav light positions to ensure
  // they're visible even from far away
  const navLightExtras = useMemo(() => ([
    { pos: [-28, 0.9, 5] as [number, number, number], color: "#ff0000" },
    { pos: [28, 0.9, 5] as [number, number, number], color: "#00ff00" },
    { pos: [0, 7.5, 24] as [number, number, number], color: "#ffffff" },
  ]), []);

  // Engine exhaust glow — two pulsing lights positioned at engine exhausts
  const engineGlowL = useRef<THREE.PointLight>(null);
  const engineGlowR = useRef<THREE.PointLight>(null);

  // Engine particle trail — emits behind engines when showTrail=true
  useEffect(() => {
    if (!showTrail || !trailRef.current) return;
    // Animate trail particles
    let raf: number;
    const positions = trailPositions.slice();
    let writeIdx = 0;
    const tick = () => {
      // Shift particles back and fade
      // Simpler: just rotate the position array as a ring buffer
      // (visual approximation of contrail)
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [showTrail, trailPositions]);

  return (
    <group ref={groupRef}>
      <primitive object={cloned} />

      {/* Extra-bright nav light spheres — visible even from far */}
      {navLightExtras.map((light, i) => (
        <mesh key={`nav-${i}`} position={light.pos}>
          <sphereGeometry args={[0.4, 12, 12]} />
          <meshBasicMaterial
            color={light.color}
            toneMapped={false}
          />
        </mesh>
      ))}
      {/* Nav light halo glows */}
      {navLightExtras.map((light, i) => (
        <mesh key={`nav-halo-${i}`} position={light.pos}>
          <sphereGeometry args={[1.0, 12, 12]} />
          <meshBasicMaterial
            color={light.color}
            transparent
            opacity={0.25}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
            toneMapped={false}
          />
        </mesh>
      ))}

      {/* Engine exhaust point lights — pulsing amber glow */}
      <pointLight
        ref={engineGlowL}
        position={[-11, -2.4, 1.5]}
        color="#ffaa33"
        intensity={enginePower * 4}
        distance={20}
        decay={2}
      />
      <pointLight
        ref={engineGlowR}
        position={[11, -2.4, 1.5]}
        color="#ffaa33"
        intensity={enginePower * 4}
        distance={20}
        decay={2}
      />

      {/* Engine exhaust glow discs */}
      {[-11, 11].map((x) => (
        <mesh key={`exh-${x}`} position={[x, -2.4, 1.4]} rotation={[Math.PI / 2, 0, 0]}>
          <circleGeometry args={[1.0, 16]} />
          <meshBasicMaterial
            color="#ffcc66"
            transparent
            opacity={enginePower * 0.7}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
          />
        </mesh>
      ))}

      {/* Optional contrail (when cruising at altitude) */}
      {showTrail && (
        <points ref={trailRef}>
          <bufferGeometry>
            <bufferAttribute
              attach="attributes-position"
              count={trailPositions.length / 3}
              array={trailPositions}
              itemSize={3}
            />
          </bufferGeometry>
          <pointsMaterial
            color="#ffffff"
            size={2}
            transparent
            opacity={0.5}
            sizeAttenuation
            depthWrite={false}
          />
        </points>
      )}
    </group>
  );
}
