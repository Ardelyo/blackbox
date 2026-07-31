"use client";

import { useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { Sky, Stars } from "@react-three/drei";
import * as THREE from "three";
import * as SunCalc from "suncalc";
import { FlightSample } from "@/lib/types";
import { LocalFrame } from "@/lib/simulation/geodesy";
import { usePlaybackStore } from "@/store/playbackStore";
import { interpolateSample } from "@/lib/simulation/interpolation";

interface AtmosphericSkyProps {
  samples: FlightSample[];
  frame: LocalFrame;
  flightDate: Date;
}

export function AtmosphericSky({ samples, frame, flightDate }: AtmosphericSkyProps) {
  const currentTime = usePlaybackStore((s) => s.currentTime);
  const directionalLightRef = useRef<THREE.DirectionalLight>(null);
  
  // Create cloud particles
  const clouds = useMemo(() => {
    const arr: { position: THREE.Vector3; scale: number }[] = [];
    for (let i = 0; i < 500; i++) {
      const x = (Math.random() - 0.5) * 40000;
      const z = (Math.random() - 0.5) * 40000;
      const y = 3000 + Math.random() * 2000; // Cloud base
      const scale = 500 + Math.random() * 500;
      arr.push({ position: new THREE.Vector3(x, y, z), scale });
    }
    return arr;
  }, []);

  const cloudTexture = useMemo(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 128;
    canvas.height = 128;
    const ctx = canvas.getContext("2d");
    if (ctx) {
      const grad = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
      grad.addColorStop(0, "rgba(255, 255, 255, 0.8)");
      grad.addColorStop(1, "rgba(255, 255, 255, 0)");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 128, 128);
    }
    const tex = new THREE.CanvasTexture(canvas);
    return tex;
  }, []);

  const currentSunMoon = useMemo(() => {
    const s = interpolateSample(samples, currentTime);
    if (!s || isNaN(s.lat) || isNaN(s.lon)) {
      return { sunPos: new THREE.Vector3(0, 1, 0), moonPos: new THREE.Vector3(0, -1, 0), isNight: false, azimuth: 0, altitude: Math.PI/2 };
    }
    
    const d = new Date(flightDate.getTime() + currentTime * 1000);
    const sun = SunCalc.getPosition(d, s.lat, s.lon);
    const moon = SunCalc.getMoonPosition(d, s.lat, s.lon);

    // Convert spherical to Cartesian, where Y is up
    const sunVec = new THREE.Vector3(
      Math.sin(sun.azimuth) * Math.cos(sun.altitude),
      Math.sin(sun.altitude),
      Math.cos(sun.azimuth) * Math.cos(sun.altitude)
    ).normalize();

    const moonVec = new THREE.Vector3(
      Math.sin(moon.azimuth) * Math.cos(moon.altitude),
      Math.sin(moon.altitude),
      Math.cos(moon.azimuth) * Math.cos(moon.altitude)
    ).normalize();

    return { 
      sunPos: sunVec, 
      moonPos: moonVec, 
      isNight: sun.altitude < -0.1,
      azimuth: sun.azimuth,
      altitude: sun.altitude
    };
  }, [samples, currentTime, flightDate]);

  useFrame(() => {
    if (directionalLightRef.current) {
      directionalLightRef.current.position.copy(currentSunMoon.sunPos.clone().multiplyScalar(10000));
      // update shadow cam target
      directionalLightRef.current.target.position.set(0, 0, 0);
      directionalLightRef.current.target.updateMatrixWorld();
    }
  });

  return (
    <>
      <Sky 
        sunPosition={currentSunMoon.sunPos} 
        turbidity={1.5} 
        rayleigh={2} 
        mieCoefficient={0.005} 
        mieDirectionalG={0.8} 
      />
      {currentSunMoon.isNight && <Stars radius={10000} depth={50} count={5000} factor={4} saturation={0} fade speed={1} />}
      
      {/* Sun Light (Shadow Casting) */}
      {currentSunMoon.altitude > -0.1 && (
        <directionalLight
          ref={directionalLightRef}
          color="#ffffee"
          intensity={Math.max(0, Math.min(1, currentSunMoon.altitude * 2)) * 4.0}
          castShadow
          shadow-mapSize-width={2048}
          shadow-mapSize-height={2048}
          shadow-camera-near={10}
          shadow-camera-far={20000}
          shadow-camera-left={-200}
          shadow-camera-right={200}
          shadow-camera-top={200}
          shadow-camera-bottom={-200}
          shadow-bias={-0.0005}
        />
      )}

      {/* Moon Light */}
      {currentSunMoon.isNight && (
        <directionalLight 
          position={currentSunMoon.moonPos.clone().multiplyScalar(10000)} 
          color="#aaaaff" 
          intensity={0.2} 
        />
      )}

      {/* Ambient and Fill Lights */}
      <ambientLight color={currentSunMoon.isNight ? "#222244" : "#ffffff"} intensity={currentSunMoon.isNight ? 0.1 : 0.6} />
      <directionalLight position={[-100, -100, -100]} color="#aaaaaa" intensity={0.3} />

      {/* Particle Clouds */}
      <group>
        {clouds.map((c, i) => (
          <sprite key={i} position={c.position} scale={[c.scale, c.scale, 1]}>
            <spriteMaterial 
              map={cloudTexture} 
              transparent 
              opacity={0.6} 
              color={currentSunMoon.isNight ? "#444455" : "#ffffff"} 
            />
          </sprite>
        ))}
      </group>
    </>
  );
}