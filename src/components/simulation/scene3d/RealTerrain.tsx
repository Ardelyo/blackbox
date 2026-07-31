"use client";

import { useMemo, useEffect, useState, useRef } from "react";
import * as THREE from "three";
import { FlightSample } from "@/lib/types";
import { LocalFrame } from "@/lib/simulation/geodesy";
import { usePlaybackStore } from "@/store/playbackStore";
import { interpolateSample } from "@/lib/simulation/interpolation";
import { lon2tile, lat2tile, getTileBounds } from "@/lib/simulation/terrain/tiles";
import { loadElevationTexture, loadSatelliteTexture, MAPBOX_ACCESS_TOKEN } from "@/lib/simulation/terrain/loader";

interface TileData {
  id: string;
  x: number;
  y: number;
  z: number;
  meshX: number;
  meshZ: number;
  width: number;
  height: number;
  satTex: THREE.Texture | null;
  elTex: THREE.DataTexture | null;
}

export function RealTerrain({ samples, frame }: { samples: FlightSample[]; frame: LocalFrame }) {
  const currentTime = usePlaybackStore((s) => s.currentTime);
  const [tiles, setTiles] = useState<TileData[]>([]);
  const cacheRef = useRef<Set<string>>(new Set());

  // Calculate the bounds of the flight path
  const bounds = useMemo(() => {
    let minLat = 90, maxLat = -90, minLon = 180, maxLon = -180;
    samples.forEach(s => {
      if (!isNaN(s.lat) && !isNaN(s.lon)) {
        minLat = Math.min(minLat, s.lat);
        maxLat = Math.max(maxLat, s.lat);
        minLon = Math.min(minLon, s.lon);
        maxLon = Math.max(maxLon, s.lon);
      }
    });
    // Add padding
    minLat -= 0.1; maxLat += 0.1;
    minLon -= 0.1; maxLon += 0.1;
    return { minLat, maxLat, minLon, maxLon };
  }, [samples]);

  // Multi-Scale Clipmap Terrain Logic
  // Load low-res macro tiles once at zoom level 10
  useEffect(() => {
    const baseZ = 10;
    const minX = lon2tile(bounds.minLon, baseZ);
    const maxX = lon2tile(bounds.maxLon, baseZ);
    const minY = lat2tile(bounds.maxLat, baseZ); // lat2tile is inverted
    const maxY = lat2tile(bounds.minLat, baseZ);

    const newTiles: TileData[] = [];
    for (let x = minX; x <= maxX; x++) {
      for (let y = minY; y <= maxY; y++) {
        const id = `base-${baseZ}-${x}-${y}`;
        if (!cacheRef.current.has(id)) {
          cacheRef.current.add(id);
          const tBounds = getTileBounds(x, y, baseZ);
          
          // Get local coordinates for the tile center
          const centerLat = (tBounds.north + tBounds.south) / 2;
          const centerLon = (tBounds.east + tBounds.west) / 2;
          const [meshX, _, meshZ] = frame.toLocal(centerLat, centerLon, 0);
          
          // Rough width/height in meters
          const [eX, __, eZ] = frame.toLocal(tBounds.south, tBounds.east, 0);
          const [wX, ___, wZ] = frame.toLocal(tBounds.north, tBounds.west, 0);
          const width = Math.abs(eX - wX);
          const height = Math.abs(eZ - wZ);

          newTiles.push({ id, x, y, z: baseZ, meshX, meshZ, width, height, satTex: null, elTex: null });
        }
      }
    }
    
    if (newTiles.length > 0) {
      setTiles(prev => [...prev, ...newTiles]);
      
      // Load textures
      newTiles.forEach(async t => {
        const [satTex, elTex] = await Promise.all([
          loadSatelliteTexture(t.x, t.y, t.z),
          loadElevationTexture(t.x, t.y, t.z)
        ]);
        setTiles(prev => prev.map(pt => pt.id === t.id ? { ...pt, satTex, elTex } : pt));
      });
    }
  }, [bounds, frame]);

  // Dynamic high-res micro tiles (Zoom 13) streamed around aircraft position
  useEffect(() => {
    const s = interpolateSample(samples, currentTime);
    if (!s || isNaN(s.lat) || isNaN(s.lon)) return;

    // Only stream high-res tiles if we are below 25,000 feet AGL to save memory
    if (s.alt > 25000) return;

    const highZ = 13;
    const cx = lon2tile(s.lon, highZ);
    const cy = lat2tile(s.lat, highZ);

    const dynTiles: TileData[] = [];
    for (let dx = -2; dx <= 2; dx++) {
      for (let dy = -2; dy <= 2; dy++) {
        const x = cx + dx;
        const y = cy + dy;
        const id = `high-${highZ}-${x}-${y}`;
        if (!cacheRef.current.has(id)) {
          cacheRef.current.add(id);
          const tBounds = getTileBounds(x, y, highZ);
          const centerLat = (tBounds.north + tBounds.south) / 2;
          const centerLon = (tBounds.east + tBounds.west) / 2;
          const [meshX, _, meshZ] = frame.toLocal(centerLat, centerLon, 0);
          const [eX, __, eZ] = frame.toLocal(tBounds.south, tBounds.east, 0);
          const [wX, ___, wZ] = frame.toLocal(tBounds.north, tBounds.west, 0);
          const width = Math.abs(eX - wX);
          const height = Math.abs(eZ - wZ);
          dynTiles.push({ id, x, y, z: highZ, meshX, meshZ, width, height, satTex: null, elTex: null });
        }
      }
    }

    if (dynTiles.length > 0) {
      setTiles(prev => {
        // Culling: Keep base tiles and recently loaded dynamic tiles (max 100)
        const kept = [...prev, ...dynTiles];
        if (kept.length > 100) {
          return kept.filter(t => t.z === 10 || dynTiles.some(dt => dt.id === t.id) || prev.indexOf(t) > prev.length - 25);
        }
        return kept;
      });

      dynTiles.forEach(async t => {
        const [satTex, elTex] = await Promise.all([
          loadSatelliteTexture(t.x, t.y, t.z),
          loadElevationTexture(t.x, t.y, t.z)
        ]);
        setTiles(prev => prev.map(pt => pt.id === t.id ? { ...pt, satTex, elTex } : pt));
      });
    }
  }, [currentTime, samples, frame]);

  return (
    <group>
      {/* Infinite High-Altitude Horizon Disc to eliminate black voids at cruise altitude */}
      <mesh position={[0, -10, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <circleGeometry args={[120000, 64]} />
        <meshStandardMaterial color="#2d3748" roughness={0.9} />
      </mesh>

      {tiles.map(t => {
        if (!t.satTex || !t.elTex) return null;
        return (
          <mesh 
            key={t.id} 
            position={[t.meshX, 0, t.meshZ]} 
            rotation={[-Math.PI / 2, 0, 0]}
            receiveShadow
          >
            <planeGeometry args={[t.width, t.height, 64, 64]} />
            <meshStandardMaterial 
              map={t.satTex} 
              displacementMap={t.elTex}
              displacementScale={1.0} // Scale is 1:1 since elevation is in meters and scene is in meters
              roughness={0.8}
            />
          </mesh>
        );
      })}
    </group>
  );
}