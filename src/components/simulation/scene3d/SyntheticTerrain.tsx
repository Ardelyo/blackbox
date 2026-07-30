"use client";

import { useMemo } from "react";
import * as THREE from "three";
import type { FlightSample } from "@/lib/types";
import { LocalFrame } from "@/lib/simulation/geodesy";

/**
 * Improved synthetic ground: textured ground plane, runway with threshold
 * markings, centerline dashes, touchdown zone markers, approach lighting
 * system (ALS), and perimeter taxiway.
 *
 * Used as the default terrain when real-world terrain is disabled.
 */

interface TerrainProps {
  samples: FlightSample[];
  frame: LocalFrame;
}

export function SyntheticTerrain({ samples, frame }: TerrainProps) {
  const bounds = useMemo(() => frame.bounds(samples), [frame, samples]);
  const size = useMemo(() => {
    const dx = bounds.max[0] - bounds.min[0];
    const dz = bounds.max[2] - bounds.min[2];
    return Math.max(8000, dx + 1000, dz + 1000);
  }, [bounds]);
  const centerX = (bounds.min[0] + bounds.max[0]) / 2;
  const centerZ = (bounds.min[2] + bounds.max[2]) / 2;

  // Build a procedural ground texture using a CanvasTexture (so we don't depend on external assets)
  const groundTexture = useMemo(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 512;
    canvas.height = 512;
    const ctx = canvas.getContext("2d")!;
    // Base dirt color
    ctx.fillStyle = "#4a3a28";
    ctx.fillRect(0, 0, 512, 512);
    // Add noise (random darker/lighter patches for texture)
    for (let i = 0; i < 8000; i++) {
      const x = Math.random() * 512;
      const y = Math.random() * 512;
      const r = Math.random() * 3 + 0.5;
      const shade = Math.random();
      if (shade < 0.5) {
        ctx.fillStyle = `rgba(60, 45, 30, ${Math.random() * 0.5})`;
      } else {
        ctx.fillStyle = `rgba(120, 95, 70, ${Math.random() * 0.4})`;
      }
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
    // A few green vegetation patches
    for (let i = 0; i < 30; i++) {
      const x = Math.random() * 512;
      const y = Math.random() * 512;
      const r = Math.random() * 20 + 5;
      ctx.fillStyle = `rgba(60, 80, 40, ${Math.random() * 0.4 + 0.2})`;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(40, 40);
    return tex;
  }, []);

  // Runway threshold markings (the big white blocks at runway ends)
  const thresholdBars = useMemo(() => {
    const bars: { pos: [number, number, number]; size: [number, number] }[] = [];
    // Runway runs along Z axis from z=-400 to z=+400
    // Threshold at z=-400 (north end) — 8 bars
    for (let i = 0; i < 8; i++) {
      const x = -21 + i * 6;
      bars.push({ pos: [x, 0.12, -380], size: [3, 30] });
    }
    // Threshold at z=+400 (south end)
    for (let i = 0; i < 8; i++) {
      const x = -21 + i * 6;
      bars.push({ pos: [x, 0.12, 380], size: [3, 30] });
    }
    return bars;
  }, []);

  // Touchdown zone markers (pairs of bars on either side of centerline)
  const touchdownBars = useMemo(() => {
    const bars: { pos: [number, number, number]; size: [number, number] }[] = [];
    for (let z = -300; z <= 300; z += 150) {
      bars.push({ pos: [-12, 0.12, z], size: [3, 12] });
      bars.push({ pos: [12, 0.12, z], size: [3, 12] });
    }
    return bars;
  }, []);

  // Approach lighting system (bars of lights extending out from runway threshold)
  const approachLights = useMemo(() => {
    const lights: [number, number, number][] = [];
    // North approach (z < -400)
    for (let i = 0; i < 9; i++) {
      const z = -500 - i * 60;
      lights.push([0, 1, z]);
      if (i > 2) {
        lights.push([-6, 1, z]);
        lights.push([6, 1, z]);
      }
    }
    return lights;
  }, []);

  return (
    <group>
      {/* Large textured ground plane */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[centerX, 0, centerZ]} receiveShadow>
        <planeGeometry args={[size, size]} />
        <meshStandardMaterial map={groundTexture} roughness={0.95} metalness={0} />
      </mesh>

      {/* Subtle grid overlay for distance reference */}
      <gridHelper
        args={[size, 100, "#5a4830", "#3a2c20"]}
        position={[centerX, 0.05, centerZ]}
      />

      {/* Runway strip (dark asphalt) */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.1, 0]} receiveShadow>
        <planeGeometry args={[60, 800]} />
        <meshStandardMaterial color="#1f2937" roughness={0.7} metalness={0.1} />
      </mesh>

      {/* Runway threshold bars */}
      {thresholdBars.map((b, i) => (
        <mesh
          key={`tb-${i}`}
          rotation={[-Math.PI / 2, 0, 0]}
          position={b.pos}
        >
          <planeGeometry args={b.size} />
          <meshStandardMaterial
            color="#ffffff"
            emissive="#ffffff"
            emissiveIntensity={0.2}
            roughness={0.5}
          />
        </mesh>
      ))}

      {/* Touchdown zone marker bars */}
      {touchdownBars.map((b, i) => (
        <mesh
          key={`td-${i}`}
          rotation={[-Math.PI / 2, 0, 0]}
          position={b.pos}
        >
          <planeGeometry args={b.size} />
          <meshStandardMaterial
            color="#ffffff"
            emissive="#ffffff"
            emissiveIntensity={0.2}
            roughness={0.5}
          />
        </mesh>
      ))}

      {/* Centerline dashes (yellow) */}
      {Array.from({ length: 40 }).map((_, i) => (
        <mesh
          key={`rwy-${i}`}
          rotation={[-Math.PI / 2, 0, 0]}
          position={[0, 0.12, -390 + i * 20]}
        >
          <planeGeometry args={[1.2, 12]} />
          <meshStandardMaterial
            color="#fbbf24"
            emissive="#fbbf24"
            emissiveIntensity={0.3}
          />
        </mesh>
      ))}

      {/* Runway edge lights (white) */}
      {Array.from({ length: 40 }).map((_, i) => {
        const z = -390 + i * 20;
        return (
          <group key={`edge-${i}`}>
            <mesh position={[-30, 0.5, z]}>
              <sphereGeometry args={[0.4, 8, 8]} />
              <meshBasicMaterial color="#ffffff" />
            </mesh>
            <mesh position={[30, 0.5, z]}>
              <sphereGeometry args={[0.4, 8, 8]} />
              <meshBasicMaterial color="#ffffff" />
            </mesh>
          </group>
        );
      })}

      {/* Approach lighting system (bar of red/white lights extending north) */}
      {approachLights.map((pos, i) => (
        <mesh key={`al-${i}`} position={pos}>
          <sphereGeometry args={[0.6, 8, 8]} />
          <meshBasicMaterial color={i < 5 ? "#ffffff" : "#ff8c00"} />
        </mesh>
      ))}

      {/* PAPI lights (precision approach path indicator) — 4 lights */}
      {[0, 1, 2, 3].map((i) => (
        <mesh key={`papi-${i}`} position={[-20, 1, -410 - i * 2]}>
          <boxGeometry args={[3, 1, 1]} />
          <meshBasicMaterial color={i < 2 ? "#ffffff" : "#ef4444"} />
        </mesh>
      ))}

      {/* Taxiway strip (parallel to runway) */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[80, 0.1, 0]} receiveShadow>
        <planeGeometry args={[20, 700]} />
        <meshStandardMaterial color="#1a1f2e" roughness={0.8} />
      </mesh>

      {/* Terminal building (box) — gives scale reference, positioned closer to runway */}
      <mesh position={[80, 10, 0]} castShadow receiveShadow>
        <boxGeometry args={[40, 20, 120]} />
        <meshStandardMaterial color="#4b5563" roughness={0.7} metalness={0.2} />
      </mesh>
      {/* Terminal roof (slightly darker) */}
      <mesh position={[80, 21, 0]} castShadow>
        <boxGeometry args={[42, 2, 122]} />
        <meshStandardMaterial color="#1f2937" roughness={0.8} />
      </mesh>
      {/* Terminal windows (subtle warm glow strip) */}
      <mesh position={[60, 11, 0]}>
        <boxGeometry args={[0.5, 6, 110]} />
        <meshStandardMaterial
          color="#fbbf24"
          emissive="#fbbf24"
          emissiveIntensity={0.3}
        />
      </mesh>
      {/* Jet bridge (connector) */}
      <mesh position={[55, 8, 30]} castShadow>
        <boxGeometry args={[10, 4, 8]} />
        <meshStandardMaterial color="#6b7280" roughness={0.8} />
      </mesh>

      {/* Control tower (closer, taller for visibility) */}
      <mesh position={[100, 18, 200]} castShadow>
        <cylinderGeometry args={[3, 4, 36, 16]} />
        <meshStandardMaterial color="#9ca3af" roughness={0.6} />
      </mesh>
      <mesh position={[100, 38, 200]} castShadow>
        <boxGeometry args={[10, 6, 10]} />
        <meshStandardMaterial
          color="#1f2937"
          roughness={0.5}
        />
      </mesh>
      {/* Tower cab windows (subtle glow) */}
      <mesh position={[100, 38, 200]}>
        <boxGeometry args={[10.5, 2, 10.5]} />
        <meshStandardMaterial
          color="#0ea5e9"
          emissive="#0ea5e9"
          emissiveIntensity={0.2}
        />
      </mesh>
      {/* Tower antenna */}
      <mesh position={[100, 45, 200]}>
        <cylinderGeometry args={[0.2, 0.2, 6, 8]} />
        <meshStandardMaterial color="#ef4444" emissive="#ef4444" emissiveIntensity={0.3} />
      </mesh>

      {/* Hangar buildings (further away) */}
      <mesh position={[-100, 12, -250]} castShadow receiveShadow>
        <boxGeometry args={[80, 24, 60]} />
        <meshStandardMaterial color="#374151" roughness={0.7} metalness={0.3} />
      </mesh>
      {/* Hangar roof (curved - approximated with a half-cylinder) */}
      <mesh position={[-100, 25, -250]} castShadow>
        <cylinderGeometry args={[30, 30, 80, 16, 1, false, 0, Math.PI]} />
        <meshStandardMaterial color="#4b5563" roughness={0.6} metalness={0.4} side={THREE.DoubleSide} />
      </mesh>
    </group>
  );
}
