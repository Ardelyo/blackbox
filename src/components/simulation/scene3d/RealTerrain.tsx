"use client";

import { useMemo, useRef, useEffect, useState } from "react";
import * as THREE from "three";
import type { FlightSample } from "@/lib/types";
import { LocalFrame } from "@/lib/simulation/geodesy";

/**
 * Real-world terrain mesh generated from open elevation data.
 *
 * Approach:
 * 1. Compute the flight path's lat/lon bounding box.
 * 2. Query a public DEM (digital elevation model) API for a grid of elevation
 *    samples within that bbox.
 * 3. Build a Three.js PlaneGeometry and displace each vertex by its elevation.
 * 4. Apply a satellite imagery texture (also fetched from a public tile server)
 *    as the surface material, OR use elevation-based color shading.
 *
 * We use the free Open-Meteo elevation API (no API key required, generous rate
 * limits, supports up to 100 points per request) and a color-shaded material
 * (no satellite texture, to avoid tile-server rate limits).
 *
 * For production accident reconstruction with real satellite imagery, swap the
 * material for a Cesium World Imagery texture (requires Cesium Ion token).
 */

interface TerrainProps {
  samples: FlightSample[];
  frame: LocalFrame;
}

interface ElevationResponse {
  elevation: number[];
  latitude: number[];
  longitude: number[];
}

const GRID_SIZE = 24; // 24x24 = 576 elevation samples per terrain patch (6 API chunks)

export function RealTerrain({ samples, frame }: TerrainProps) {
  const [elevations, setElevations] = useState<number[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Compute lat/lon bbox of the flight
  const bbox = useMemo(() => {
    let minLat = Infinity, maxLat = -Infinity, minLon = Infinity, maxLon = -Infinity;
    for (const s of samples) {
      if (isNaN(s.lat) || isNaN(s.lon)) continue;
      if (s.lat < minLat) minLat = s.lat;
      if (s.lat > maxLat) maxLat = s.lat;
      if (s.lon < minLon) minLon = s.lon;
      if (s.lon > maxLon) maxLon = s.lon;
    }
    if (!isFinite(minLat)) {
      // Fallback to demo route
      return { minLat: 33.5, maxLat: 38.0, minLon: -118.5, maxLon: -122.5 };
    }
    // Tighter bbox (5% padding) so terrain features are visible
    const padLat = (maxLat - minLat) * 0.05 + 0.02;
    const padLon = (maxLon - minLon) * 0.05 + 0.02;
    return {
      minLat: minLat - padLat,
      maxLat: maxLat + padLat,
      minLon: minLon - padLon,
      maxLon: maxLon + padLon,
    };
  }, [samples]);

  // Fetch elevation data from Open-Meteo elevation API
  useEffect(() => {
    let cancelled = false;

    // Generate grid of lat/lon points
    const lats: number[] = [];
    const lons: number[] = [];
    for (let i = 0; i < GRID_SIZE; i++) {
      const lat = bbox.minLat + (i / (GRID_SIZE - 1)) * (bbox.maxLat - bbox.minLat);
      for (let j = 0; j < GRID_SIZE; j++) {
        const lon = bbox.minLon + (j / (GRID_SIZE - 1)) * (bbox.maxLon - bbox.minLon);
        lats.push(lat);
        lons.push(lon);
      }
    }

    // Open-Meteo API limit: ~100 points per request. We have 1024 — split into chunks.
    const chunkSize = 100;
    const chunks: { lats: number[]; lons: number[] }[] = [];
    for (let i = 0; i < lats.length; i += chunkSize) {
      chunks.push({
        lats: lats.slice(i, i + chunkSize),
        lons: lons.slice(i, i + chunkSize),
      });
    }

    // Sequential fetch with retry on rate-limit (avoid 429 from parallel requests)
    (async () => {
      try {
        const allElevations: number[][] = [];
        for (let chunkIdx = 0; chunkIdx < chunks.length; chunkIdx++) {
          if (cancelled) return;
          const c = chunks[chunkIdx];
          const latStr = c.lats.join(",");
          const lonStr = c.lons.join(",");
          const url = `https://api.open-meteo.com/v1/elevation?latitude=${latStr}&longitude=${lonStr}`;

          // Retry with exponential backoff on rate-limit (429)
          let r: Response | null = null;
          for (let attempt = 0; attempt < 4; attempt++) {
            if (cancelled) return;
            r = await fetch(url);
            if (r.ok) break;
            if (r.status === 429) {
              // Exponential backoff: 1s, 2s, 4s, 8s
              const waitMs = 1000 * Math.pow(2, attempt);
              console.warn(`Elevation API 429 (chunk ${chunkIdx}, attempt ${attempt + 1}), retrying in ${waitMs}ms...`);
              await new Promise((resolve) => setTimeout(resolve, waitMs));
              continue;
            }
            throw new Error(`Elevation API error: ${r.status}`);
          }
          if (!r || !r.ok) {
            throw new Error(`Elevation API failed after retries: ${r?.status ?? "no response"}`);
          }
          const data: ElevationResponse = await r.json();
          allElevations.push(data.elevation);
          // Small delay between successful requests
          await new Promise((resolve) => setTimeout(resolve, 300));
        }
        if (cancelled) return;
        const flat = allElevations.flat();
        setElevations(flat);
        setLoading(false);
        setError(null);
      } catch (e) {
        if (cancelled) return;
        console.warn("Real terrain fetch failed:", e);
        setError(e instanceof Error ? e.message : String(e));
        setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [bbox]);

  // Build the terrain mesh
  const meshData = useMemo(() => {
    if (!elevations) return null;

    // Find elevation range for normalization
    let minEl = Infinity;
    let maxEl = -Infinity;
    for (const e of elevations) {
      if (e < minEl) minEl = e;
      if (e > maxEl) maxEl = e;
    }
    const elRange = Math.max(maxEl - minEl, 1);

    // Build geometry: a GRID_SIZE x GRID_SIZE plane
    const geo = new THREE.PlaneGeometry(1, 1, GRID_SIZE - 1, GRID_SIZE - 1);
    const positions = geo.attributes.position;

    // Vertical exaggeration factor — real terrain is too flat to see at flight scale.
    // Multiply elevation by 3.0 so a 3000m mountain becomes 9000m visually, making
    // terrain features clearly visible from the air.
    const VERTICAL_EXAGGERATION = 3.0;

    // Compute local coordinates for each grid corner using the LocalFrame
    for (let i = 0; i < GRID_SIZE; i++) {
      for (let j = 0; j < GRID_SIZE; j++) {
        const lat = bbox.minLat + (i / (GRID_SIZE - 1)) * (bbox.maxLat - bbox.minLat);
        const lon = bbox.minLon + (j / (GRID_SIZE - 1)) * (bbox.maxLon - bbox.minLon);
        const [x, , z] = frame.toLocal(lat, lon, 0);
        const eIdx = i * GRID_SIZE + j;
        const elev = elevations[eIdx] ?? 0;
        // Apply vertical exaggeration for visual clarity
        const y = elev * VERTICAL_EXAGGERATION;

        const vertIdx = i * GRID_SIZE + j;
        positions.setXYZ(vertIdx, x, y, z);
      }
    }
    positions.needsUpdate = true;
    geo.computeVertexNormals();

    // Color vertices based on ABSOLUTE elevation thresholds (so the same color
    // means the same thing regardless of flight bbox).
    const colors = new Float32Array(GRID_SIZE * GRID_SIZE * 3);
    for (let i = 0; i < elevations.length; i++) {
      const e = elevations[i];
      let r, g, b;
      if (e < 100) {
        // Sea level / coastal — sandy
        r = 0.65; g = 0.60; b = 0.45;
      } else if (e < 500) {
        // Lowland — green
        r = 0.30; g = 0.50; b = 0.20;
      } else if (e < 1500) {
        // Hills — darker green/brown
        r = 0.40; g = 0.40; b = 0.20;
      } else if (e < 2500) {
        // Mountain — brown
        r = 0.50; g = 0.40; b = 0.25;
      } else if (e < 3500) {
        // High mountain — light brown/gray
        r = 0.60; g = 0.55; b = 0.50;
      } else {
        // Snow caps — white
        r = 0.95; g = 0.95; b = 0.95;
      }
      colors[i * 3] = r;
      colors[i * 3 + 1] = g;
      colors[i * 3 + 2] = b;
    }
    geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));

    return { geometry: geo, minEl, maxEl };
  }, [elevations, bbox, frame]);

  if (loading) {
    return (
      <mesh>
        <boxGeometry args={[1, 1, 1]} />
        <meshBasicMaterial color="#fbbf24" wireframe />
      </mesh>
    );
  }

  if (error || !meshData) {
    // Fallback: render a flat plane with grid
    return (
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[50000, 50000]} />
        <meshStandardMaterial color="#3a3022" roughness={0.95} />
      </mesh>
    );
  }

  return (
    <mesh geometry={meshData.geometry} rotation={[0, 0, 0]} receiveShadow>
      <meshStandardMaterial
        vertexColors
        roughness={0.9}
        metalness={0.0}
        flatShading={false}
        side={THREE.DoubleSide}
      />
    </mesh>
  );
}
