"use client";

import { useMemo } from "react";
import * as THREE from "three";

/**
 * Atmospheric sky dome with sun, gradient horizon, and optional clouds.
 *
 * Uses a custom ShaderMaterial for the gradient sky (top deep blue → horizon
 * pale blue → ground haze). A directional sun light source is positioned
 * based on `timeOfDay` (0-24 hours). Optionally renders procedural cloud
 * puffs as additive billboards.
 */

interface SkyProps {
  /** Time of day in hours (0-24). Sun position is computed from this. */
  timeOfDay?: number;
  /** Whether to render procedural clouds. */
  showClouds?: boolean;
}

export function AtmosphericSky({ timeOfDay = 12, showClouds = true }: SkyProps) {
  // Compute sun position from time of day
  const sunData = useMemo(() => {
    // 6am = east horizon, 12pm = top, 6pm = west horizon
    const t = (timeOfDay / 24) * Math.PI * 2 - Math.PI / 2;
    const sunElevation = Math.sin(t); // -1 (midnight) to 1 (noon)
    const sunAzimuth = Math.cos(t); // -1 (west) to 1 (east)
    const sunDist = 5000;
    const sunPos: [number, number, number] = [
      sunAzimuth * sunDist,
      Math.max(sunElevation, 0.05) * sunDist,
      0,
    ];

    // Sky colors based on sun elevation
    const el = Math.max(sunElevation, 0);
    let topColor: THREE.Color;
    let horizonColor: THREE.Color;
    let sunColor: THREE.Color;

    if (el > 0.5) {
      // Day — bright blue sky
      topColor = new THREE.Color("#4a90e2");
      horizonColor = new THREE.Color("#cfe8ff");
      sunColor = new THREE.Color("#fffbeb");
    } else if (el > 0.15) {
      // Golden hour
      topColor = new THREE.Color("#7c3aed");
      horizonColor = new THREE.Color("#fb923c");
      sunColor = new THREE.Color("#ff8c00");
    } else if (el > 0) {
      // Sunrise/sunset
      topColor = new THREE.Color("#1e1b4b");
      horizonColor = new THREE.Color("#dc2626");
      sunColor = new THREE.Color("#ff4500");
    } else {
      // Night
      topColor = new THREE.Color("#020617");
      horizonColor = new THREE.Color("#0f172a");
      sunColor = new THREE.Color("#1e293b");
    }

    // Fog color matches horizon
    const fogColor = horizonColor.clone();

    return { sunPos, topColor, horizonColor, sunColor, fogColor, sunElevation: el };
  }, [timeOfDay]);

  // Sky dome shader
  const skyMaterial = useMemo(() => {
    return new THREE.ShaderMaterial({
      uniforms: {
        topColor: { value: sunData.topColor },
        bottomColor: { value: sunData.horizonColor },
        offset: { value: 100 },
        exponent: { value: 0.6 },
      },
      vertexShader: `
        varying vec3 vWorldPosition;
        void main() {
          vec4 worldPosition = modelMatrix * vec4(position, 1.0);
          vWorldPosition = worldPosition.xyz;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 topColor;
        uniform vec3 bottomColor;
        uniform float offset;
        uniform float exponent;
        varying vec3 vWorldPosition;
        void main() {
          float h = normalize(vWorldPosition + offset).y;
          gl_FragColor = vec4(mix(bottomColor, topColor, max(pow(max(h, 0.0), exponent), 0.0)), 1.0);
        }
      `,
      side: THREE.BackSide,
      depthWrite: false,
    });
  }, [sunData]);

  // Cloud instances (procedural — spheres of white additive material)
  const cloudPositions = useMemo(() => {
    const positions: [number, number, number][] = [];
    for (let i = 0; i < 12; i++) {
      const angle = (i / 12) * Math.PI * 2;
      const r = 3000 + Math.random() * 2000;
      const x = Math.cos(angle) * r;
      const z = Math.sin(angle) * r;
      const y = 800 + Math.random() * 600;
      positions.push([x, y, z]);
    }
    return positions;
  }, []);

  return (
    <group>
      {/* Sky dome */}
      <mesh material={skyMaterial}>
        <sphereGeometry args={[20000, 32, 32]} />
      </mesh>

      {/* Fog (color matches horizon) — only used at long distances */}
      <fog attach="fog" args={[sunData.fogColor.getHex(), 5000, 25000]} />

      {/* Sun — bright glowing disc (visible at any distance) */}
      <mesh position={sunData.sunPos}>
        <sphereGeometry args={[300, 32, 32]} />
        <meshBasicMaterial
          color={sunData.sunColor}
          fog={false}
          toneMapped={false}
        />
      </mesh>

      {/* Sun halo — large additive glow */}
      <mesh position={sunData.sunPos}>
        <sphereGeometry args={[600, 32, 32]} />
        <meshBasicMaterial
          color={sunData.sunColor}
          transparent
          opacity={0.35}
          fog={false}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          toneMapped={false}
        />
      </mesh>

      {/* Sun outer glow — very large soft halo */}
      <mesh position={sunData.sunPos}>
        <sphereGeometry args={[1200, 32, 32]} />
        <meshBasicMaterial
          color={sunData.sunColor}
          transparent
          opacity={0.12}
          fog={false}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          toneMapped={false}
        />
      </mesh>

      {/* Directional sun light (drives scene lighting) */}
      <directionalLight
        position={sunData.sunPos}
        intensity={Math.max(sunData.sunElevation, 0.05) * 1.5 + 0.3}
        color={sunData.sunColor}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-camera-far={20000}
        shadow-camera-left={-2000}
        shadow-camera-right={2000}
        shadow-camera-top={2000}
        shadow-camera-bottom={-2000}
      />

      {/* Ambient + hemisphere fill */}
      <ambientLight intensity={0.25 + sunData.sunElevation * 0.3} />
      <hemisphereLight
        args={[sunData.topColor.getHex(), sunData.horizonColor.getHex(), 0.4]}
      />

      {/* Stars at night */}
      {sunData.sunElevation < 0.15 && (
        <points>
          <bufferGeometry>
            <bufferAttribute
              attach="attributes-position"
              args={[generateStars(800), 3]}
            />
          </bufferGeometry>
          <pointsMaterial
            color="#ffffff"
            size={12}
            sizeAttenuation
            transparent
            opacity={1 - sunData.sunElevation * 6}
            fog={false}
          />
        </points>
      )}

      {/* Procedural clouds */}
      {showClouds && sunData.sunElevation > 0 && cloudPositions.map((p, i) => (
        <group key={`cloud-${i}`} position={p}>
          {[0, 1, 2, 3, 4].map((j) => {
            const offX = (j - 2) * 80 + (j % 2) * 40;
            const offY = Math.sin(j) * 30;
            const offZ = (j % 3) * 50;
            const r = 120 + j * 20;
            return (
              <mesh key={j} position={[offX, offY, offZ]}>
                <sphereGeometry args={[r, 12, 12]} />
                <meshStandardMaterial
                  color="#ffffff"
                  transparent
                  opacity={0.7}
                  roughness={1}
                  metalness={0}
                  depthWrite={false}
                />
              </mesh>
            );
          })}
        </group>
      ))}
    </group>
  );
}

/** Generate random star positions on a large sphere. */
function generateStars(count: number): Float32Array {
  const arr = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    // Random point on upper hemisphere (so stars are above horizon)
    const u = Math.random();
    const v = Math.random() * 0.5; // upper half only
    const theta = 2 * Math.PI * u;
    const phi = Math.acos(1 - 2 * v);
    const r = 18000;
    arr[i * 3] = r * Math.sin(phi) * Math.cos(theta);
    arr[i * 3 + 1] = r * Math.cos(phi);
    arr[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
  }
  return arr;
}
