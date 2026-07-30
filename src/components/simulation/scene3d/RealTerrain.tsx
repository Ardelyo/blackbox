"use client";

import { useMemo, useRef, useEffect, useState } from "react";
import * as THREE from "three";
import type { FlightSample } from "@/lib/types";
import { LocalFrame } from "@/lib/simulation/geodesy";

/**
 * Real-world terrain mesh generated from open DEM elevation data
 * and textured with high-resolution satellite map imagery (Esri World Imagery).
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

const GRID_SIZE = 24; // 24x24 elevation grid

function latLonToTile(lat: number, lon: number, z: number) {
  const latRad = (lat * Math.PI) / 180;
  const n = Math.pow(2, z);
  const xTile = Math.floor(((lon + 180) / 360) * n);
  const yTile = Math.floor(
    ((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * n
  );
  return { x: xTile, y: yTile };
}

function tileToLatLonBounds(x: number, y: number, z: number) {
  const n = Math.pow(2, z);
  const lonMin = (x / n) * 360 - 180;
  const lonMax = ((x + 1) / n) * 360 - 180;
  const latMaxRad = Math.atan(Math.sinh(Math.PI * (1 - (2 * y) / n)));
  const latMinRad = Math.atan(Math.sinh(Math.PI * (1 - (2 * (y + 1)) / n)));
  const latMin = (latMinRad * 180) / Math.PI;
  const latMax = (latMaxRad * 180) / Math.PI;
  return { latMin, latMax, lonMin, lonMax };
}

export function RealTerrain({ samples, frame }: TerrainProps) {
  const [elevations, setElevations] = useState<number[] | null>(null);
  const [satelliteTexture, setSatelliteTexture] = useState<THREE.CanvasTexture | null>(null);
  const [loading, setLoading] = useState(true);

  // Flight lat/lon bounding box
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
      return { minLat: 33.5, maxLat: 38.0, minLon: -118.5, maxLon: -122.5 };
    }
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

    const chunkSize = 100;
    const chunks: { lats: number[]; lons: number[] }[] = [];
    for (let i = 0; i < lats.length; i += chunkSize) {
      chunks.push({
        lats: lats.slice(i, i + chunkSize),
        lons: lons.slice(i, i + chunkSize),
      });
    }

    (async () => {
      try {
        const allElevations: number[][] = [];
        for (let chunkIdx = 0; chunkIdx < chunks.length; chunkIdx++) {
          if (cancelled) return;
          const c = chunks[chunkIdx];
          const url = `https://api.open-meteo.com/v1/elevation?latitude=${c.lats.join(",")}&longitude=${c.lons.join(",")}`;

          let r: Response | null = null;
          for (let attempt = 0; attempt < 3; attempt++) {
            if (cancelled) return;
            r = await fetch(url);
            if (r.ok) break;
            if (r.status === 429) {
              await new Promise((res) => setTimeout(res, 500 * (attempt + 1)));
            }
          }
          if (r && r.ok) {
            const data: ElevationResponse = await r.json();
            allElevations.push(data.elevation);
          }
          await new Promise((res) => setTimeout(res, 150));
        }
        if (!cancelled && allElevations.length > 0) {
          setElevations(allElevations.flat());
          setLoading(false);
        }
      } catch (e) {
        console.warn("Elevation fetch warning:", e);
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [bbox]);

  // Fetch Esri World Imagery satellite map tiles & stitch onto Canvas texture
  useEffect(() => {
    let cancelled = false;

    const latSpan = bbox.maxLat - bbox.minLat;
    let z = 11;
    if (latSpan < 0.2) z = 13;
    else if (latSpan > 2.0) z = 9;

    const tMin = latLonToTile(bbox.maxLat, bbox.minLon, z); // North-West tile
    const tMax = latLonToTile(bbox.minLat, bbox.maxLon, z); // South-East tile

    const xCount = Math.min(6, Math.max(1, tMax.x - tMin.x + 1));
    const yCount = Math.min(6, Math.max(1, tMax.y - tMin.y + 1));

    const tileSize = 256;
    const canvas = document.createElement("canvas");
    canvas.width = xCount * tileSize;
    canvas.height = yCount * tileSize;
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = "#1e293b";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    let loadedCount = 0;
    const totalTiles = xCount * yCount;

    for (let dy = 0; dy < yCount; dy++) {
      for (let dx = 0; dx < xCount; dx++) {
        const tx = tMin.x + dx;
        const ty = tMin.y + dy;
        const img = new Image();
        img.crossOrigin = "anonymous";
        img.src = `https://services.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${z}/${ty}/${tx}`;

        img.onload = () => {
          if (cancelled) return;
          ctx.drawImage(img, dx * tileSize, dy * tileSize, tileSize, tileSize);
          loadedCount++;
          if (loadedCount === totalTiles) {
            const tex = new THREE.CanvasTexture(canvas);
            tex.needsUpdate = true;
            tex.wrapS = THREE.ClampToEdgeWrapping;
            tex.wrapT = THREE.ClampToEdgeWrapping;
            setSatelliteTexture(tex);
          }
        };
        img.onerror = () => {
          loadedCount++;
          if (loadedCount === totalTiles && !cancelled) {
            const tex = new THREE.CanvasTexture(canvas);
            tex.needsUpdate = true;
            setSatelliteTexture(tex);
          }
        };
      }
    }

    return () => {
      cancelled = true;
    };
  }, [bbox]);

  // Build terrain mesh geometry
  const meshData = useMemo(() => {
    const geo = new THREE.PlaneGeometry(1, 1, GRID_SIZE - 1, GRID_SIZE - 1);
    const positions = geo.attributes.position;
    const uvs = new Float32Array(GRID_SIZE * GRID_SIZE * 2);

    const VERTICAL_EXAGGERATION = 2.0;

    for (let i = 0; i < GRID_SIZE; i++) {
      for (let j = 0; j < GRID_SIZE; j++) {
        const lat = bbox.minLat + (i / (GRID_SIZE - 1)) * (bbox.maxLat - bbox.minLat);
        const lon = bbox.minLon + (j / (GRID_SIZE - 1)) * (bbox.maxLon - bbox.minLon);
        const [x, , z] = frame.toLocal(lat, lon, 0);

        const eIdx = i * GRID_SIZE + j;
        const elev = elevations ? (elevations[eIdx] ?? 0) : 0;
        const y = elev * VERTICAL_EXAGGERATION;

        const vertIdx = i * GRID_SIZE + j;
        positions.setXYZ(vertIdx, x, y, z);

        // UV mapping relative to bbox
        const u = j / (GRID_SIZE - 1);
        const v = i / (GRID_SIZE - 1);
        uvs[vertIdx * 2] = u;
        uvs[vertIdx * 2 + 1] = v;
      }
    }

    positions.needsUpdate = true;
    geo.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
    geo.computeVertexNormals();

    // Elevation color shading fallback
    const colors = new Float32Array(GRID_SIZE * GRID_SIZE * 3);
    for (let i = 0; i < (elevations ? elevations.length : GRID_SIZE * GRID_SIZE); i++) {
      const e = elevations ? elevations[i] : 0;
      let r = 0.3, g = 0.5, b = 0.2;
      if (e < 50) { r = 0.65; g = 0.60; b = 0.45; }
      else if (e < 500) { r = 0.25; g = 0.48; b = 0.20; }
      else if (e < 1500) { r = 0.42; g = 0.40; b = 0.22; }
      else if (e < 2500) { r = 0.55; g = 0.42; b = 0.28; }
      else { r = 0.90; g = 0.90; b = 0.90; }

      colors[i * 3] = r;
      colors[i * 3 + 1] = g;
      colors[i * 3 + 2] = b;
    }
    geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));

    return { geometry: geo };
  }, [elevations, bbox, frame]);

  return (
    <mesh geometry={meshData.geometry} receiveShadow>
      <meshStandardMaterial
        map={satelliteTexture ?? undefined}
        vertexColors={!satelliteTexture}
        roughness={0.8}
        metalness={0.0}
        side={THREE.DoubleSide}
      />
    </mesh>
  );
}
