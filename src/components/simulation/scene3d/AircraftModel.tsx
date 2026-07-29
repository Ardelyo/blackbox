"use client";

import { useMemo } from "react";
import * as THREE from "three";

/**
 * Low-poly procedural commercial-airliner-style aircraft.
 *
 * Built from primitive geometries (no external GLB dependency — keeps the
 * bundle small and avoids CDN/model-license issues).
 *
 * Coordinate convention (Three.js right-handed, Y-up):
 *   +X = right wing
 *   +Y = up
 *   +Z = back (tail direction) — nose points toward -Z
 *
 * The model is centered at the origin and is roughly 35m wingspan (A320-scale).
 */

export interface AircraftModelProps {
  /** Optional engine power factor (0-1) used to tint engine glow. */
  enginePower?: number;
}

export function AircraftModel({ enginePower = 0.7 }: AircraftModelProps) {
  // Materials
  const fuselageMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: "#f5f5f5",
        roughness: 0.5,
        metalness: 0.3,
      }),
    [],
  );
  const tailMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: "#1e3a8a",
        roughness: 0.5,
        metalness: 0.3,
      }),
    [],
  );
  const stripeMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: "#dc2626",
        roughness: 0.4,
        metalness: 0.2,
      }),
    [],
  );
  const engineMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: "#374151",
        roughness: 0.4,
        metalness: 0.7,
      }),
    [],
  );
  const engineGlowMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: "#fbbf24",
        emissive: "#f59e0b",
        emissiveIntensity: enginePower * 1.5,
        roughness: 0.3,
      }),
    [enginePower],
  );
  const windowMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: "#0ea5e9",
        emissive: "#0ea5e9",
        emissiveIntensity: 0.4,
        roughness: 0.1,
        metalness: 0.8,
      }),
    [],
  );

  return (
    <group>
      {/* Fuselage — elongated cylinder along Z axis */}
      <mesh rotation={[Math.PI / 2, 0, 0]} material={fuselageMat} castShadow>
        <cylinderGeometry args={[1.5, 1.5, 30, 24]} />
      </mesh>
      {/* Nose cone */}
      <mesh position={[0, 0, -16]} rotation={[Math.PI / 2, 0, 0]} material={fuselageMat}>
        <coneGeometry args={[1.5, 3, 24]} />
      </mesh>
      {/* Tail cone (tapered up) */}
      <mesh position={[0, 1.2, 15]} rotation={[-Math.PI / 2, 0, 0]} material={fuselageMat}>
        <coneGeometry args={[1.5, 4, 24]} />
      </mesh>

      {/* Red stripe along fuselage */}
      <mesh position={[0, 0.6, 0]} rotation={[Math.PI / 2, 0, 0]} material={stripeMat}>
        <cylinderGeometry args={[1.51, 1.51, 28, 24, 1, true, 0, Math.PI * 0.18]} />
      </mesh>

      {/* Cockpit windows */}
      <mesh position={[0, 0.7, -13]} rotation={[0, 0, 0]} material={windowMat}>
        <boxGeometry args={[2.2, 0.9, 1.5]} />
      </mesh>
      {/* Cabin windows (row of small boxes) */}
      {Array.from({ length: 18 }).map((_, i) => (
        <mesh
          key={`win-${i}`}
          position={[1.4, 0.3, -10 + i * 1.2]}
          material={windowMat}
        >
          <boxGeometry args={[0.05, 0.3, 0.5]} />
        </mesh>
      ))}
      {Array.from({ length: 18 }).map((_, i) => (
        <mesh
          key={`win-l-${i}`}
          position={[-1.4, 0.3, -10 + i * 1.2]}
          material={windowMat}
        >
          <boxGeometry args={[0.05, 0.3, 0.5]} />
        </mesh>
      ))}

      {/* Main wings — swept, dihedral */}
      <mesh position={[0, -0.4, -2]} rotation={[0, 0, 0]} material={fuselageMat} castShadow>
        <boxGeometry args={[34, 0.4, 4]} />
      </mesh>
      {/* Wingtips (slight upward) */}
      <mesh position={[17.5, 0, -2.5]} rotation={[0, 0, Math.PI * 0.08]} material={fuselageMat}>
        <boxGeometry args={[3, 0.3, 3]} />
      </mesh>
      <mesh position={[-17.5, 0, -2.5]} rotation={[0, 0, -Math.PI * 0.08]} material={fuselageMat}>
        <boxGeometry args={[3, 0.3, 3]} />
      </mesh>

      {/* Horizontal stabilizer */}
      <mesh position={[0, 1, 13.5]} material={tailMat} castShadow>
        <boxGeometry args={[12, 0.3, 2.5]} />
      </mesh>
      {/* Vertical stabilizer (tail fin) */}
      <mesh position={[0, 3.5, 14]} material={tailMat} castShadow>
        <boxGeometry args={[0.3, 5, 4]} />
      </mesh>

      {/* Engines under wings */}
      <group position={[8, -1.2, -3]}>
        <mesh rotation={[Math.PI / 2, 0, 0]} material={engineMat} castShadow>
          <cylinderGeometry args={[1.1, 1.1, 3.5, 20]} />
        </mesh>
        <mesh position={[0, 0, -1.9]} rotation={[Math.PI / 2, 0, 0]} material={engineGlowMat}>
          <circleGeometry args={[0.95, 20]} />
        </mesh>
        <mesh position={[0, 0, 1.9]} rotation={[-Math.PI / 2, 0, 0]} material={engineMat}>
          <ringGeometry args={[0.7, 1.1, 20]} />
        </mesh>
      </group>
      <group position={[-8, -1.2, -3]}>
        <mesh rotation={[Math.PI / 2, 0, 0]} material={engineMat} castShadow>
          <cylinderGeometry args={[1.1, 1.1, 3.5, 20]} />
        </mesh>
        <mesh position={[0, 0, -1.9]} rotation={[Math.PI / 2, 0, 0]} material={engineGlowMat}>
          <circleGeometry args={[0.95, 20]} />
        </mesh>
        <mesh position={[0, 0, 1.9]} rotation={[-Math.PI / 2, 0, 0]} material={engineMat}>
          <ringGeometry args={[0.7, 1.1, 20]} />
        </mesh>
      </group>

      {/* Nav lights */}
      <mesh position={[17.5, -0.4, -2]}>
        <sphereGeometry args={[0.15, 8, 8]} />
        <meshStandardMaterial color="#00ff00" emissive="#00ff00" emissiveIntensity={2} />
      </mesh>
      <mesh position={[-17.5, -0.4, -2]}>
        <sphereGeometry args={[0.15, 8, 8]} />
        <meshStandardMaterial color="#ff0000" emissive="#ff0000" emissiveIntensity={2} />
      </mesh>
      <mesh position={[0, 5.5, 14]}>
        <sphereGeometry args={[0.15, 8, 8]} />
        <meshStandardMaterial color="#ffffff" emissive="#ffffff" emissiveIntensity={2} />
      </mesh>
    </group>
  );
}
