"use client";

import { useMemo, useEffect, useState } from "react";
import * as THREE from "three";
import { LocalFrame } from "@/lib/simulation/geodesy";

interface AirportProps {
  airportIcao: string;
  frame: LocalFrame;
}

interface RunwayData {
  id: string;
  leLat: number;
  leLon: number;
  heLat: number;
  heLon: number;
  widthFt: number;
  lengthFt: number;
}

export function Airport({ airportIcao, frame }: AirportProps) {
  const [runways, setRunways] = useState<RunwayData[]>([]);

  const [buildings, setBuildings] = useState<{ id: string; points: THREE.Vector3[]; height: number }[]>([]);
  const [taxiways, setTaxiways] = useState<{ id: string; points: THREE.Vector3[] }[]>([]);

  useEffect(() => {
    if (!airportIcao) return;
    
    // Fetch runways from ourairports
    fetch("https://davidmegginson.github.io/ourairports-data/runways.csv")
      .then(res => res.text())
      .then(csv => {
        const lines = csv.split("\n");
        const headers = lines[0].split(",");
        const rws: RunwayData[] = [];
        
        const identIdx = headers.findIndex(h => h.includes("airport_ident"));
        const leLatIdx = headers.findIndex(h => h.includes("le_latitude_deg"));
        const leLonIdx = headers.findIndex(h => h.includes("le_longitude_deg"));
        const heLatIdx = headers.findIndex(h => h.includes("he_latitude_deg"));
        const heLonIdx = headers.findIndex(h => h.includes("he_longitude_deg"));
        const widthIdx = headers.findIndex(h => h.includes("width_ft"));
        const lengthIdx = headers.findIndex(h => h.includes("length_ft"));

        let latSum = 0, lonSum = 0, count = 0;

        for (let i = 1; i < lines.length; i++) {
          const cols = lines[i].split(",");
          if (cols.length > identIdx && cols[identIdx]?.replace(/"/g, "") === airportIcao) {
            const leLat = parseFloat(cols[leLatIdx]?.replace(/"/g, "") || "0");
            const leLon = parseFloat(cols[leLonIdx]?.replace(/"/g, "") || "0");
            rws.push({
              id: lines[i],
              leLat,
              leLon,
              heLat: parseFloat(cols[heLatIdx]?.replace(/"/g, "") || "0"),
              heLon: parseFloat(cols[heLonIdx]?.replace(/"/g, "") || "0"),
              widthFt: parseFloat(cols[widthIdx]?.replace(/"/g, "") || "150"),
              lengthFt: parseFloat(cols[lengthIdx]?.replace(/"/g, "") || "8000"),
            });
            if (leLat) { latSum += leLat; lonSum += leLon; count++; }
          }
        }
        setRunways(rws);

        // If we found runways, let's fetch OSM data around the airport center
        if (count > 0) {
          const centerLat = latSum / count;
          const centerLon = lonSum / count;
          const bbox = `${centerLat - 0.02},${centerLon - 0.02},${centerLat + 0.02},${centerLon + 0.02}`;
          
          const query = `
            [out:json];
            (
              way["building"](${bbox});
              way["aeroway"="taxiway"](${bbox});
              way["aeroway"="apron"](${bbox});
            );
            out body;
            >;
            out skel qt;
          `;
          
          fetch("https://overpass-api.de/api/interpreter", {
            method: "POST",
            body: query
          })
          .then(res => res.json())
          .then(data => {
            const nodes = new Map<number, { lat: number, lon: number }>();
            if (data.elements) {
              data.elements.forEach((e: any) => {
                if (e.type === "node") nodes.set(e.id, { lat: e.lat, lon: e.lon });
              });
              
              const bldgs: { id: string; points: THREE.Vector3[]; height: number }[] = [];
              const txs: { id: string; points: THREE.Vector3[] }[] = [];

              data.elements.forEach((e: any) => {
                if (e.type === "way" && e.nodes) {
                  const pts: THREE.Vector3[] = [];
                  e.nodes.forEach((nId: number) => {
                    const nd = nodes.get(nId);
                    if (nd) {
                      const [x, y, z] = frame.toLocal(nd.lat, nd.lon, 0);
                      pts.push(new THREE.Vector3(x, 0, z));
                    }
                  });
                  
                  if (e.tags?.building) {
                    const levels = parseInt(e.tags["building:levels"] || "2");
                    bldgs.push({ id: `b-${e.id}`, points: pts, height: levels * 4 });
                  } else if (e.tags?.aeroway === "taxiway" || e.tags?.aeroway === "apron") {
                    txs.push({ id: `t-${e.id}`, points: pts });
                  }
                }
              });
              
              setBuildings(bldgs);
              setTaxiways(txs);
            }
          })
          .catch(e => console.warn("Overpass fetch failed", e));
        }
      })
      .catch(err => console.error("Failed to load runways", err));
  }, [airportIcao]);

  return (
    <group>
      {runways.map((rw, i) => {
        if (!rw.leLat || !rw.heLat) return null;
        
        // Convert to local coordinates
        const [x1, y1, z1] = frame.toLocal(rw.leLat, rw.leLon, 0);
        const [x2, y2, z2] = frame.toLocal(rw.heLat, rw.heLon, 0);
        
        const start = new THREE.Vector3(x1, 0.5, z1); // slightly elevated
        const end = new THREE.Vector3(x2, 0.5, z2);
        const dir = new THREE.Vector3().subVectors(end, start);
        const lengthM = dir.length();
        const widthM = rw.widthFt * 0.3048;
        
        const center = new THREE.Vector3().addVectors(start, end).multiplyScalar(0.5);
        const angle = Math.atan2(-dir.z, dir.x); // Rotation on Y axis

        // Canvas texture for runway markings
        const canvas = document.createElement("canvas");
        canvas.width = 512;
        canvas.height = 2048;
        const ctx = canvas.getContext("2d");
        if (ctx) {
          ctx.fillStyle = "#333333";
          ctx.fillRect(0, 0, 512, 2048);
          // Centerline
          ctx.fillStyle = "#ffffff";
          for (let y = 100; y < 1948; y += 100) {
            ctx.fillRect(240, y, 32, 60);
          }
          // Threshold markings
          for (let x = 100; x < 400; x += 40) {
            ctx.fillRect(x, 20, 20, 150);
            ctx.fillRect(x, 2048 - 170, 20, 150);
          }
        }
        const tex = new THREE.CanvasTexture(canvas);
        tex.anisotropy = 16;
        tex.wrapS = THREE.RepeatWrapping;
        tex.wrapT = THREE.RepeatWrapping;
        tex.repeat.set(1, lengthM / 100);

        return (
          <group key={i} position={center} rotation={[0, angle, 0]}>
            <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
              <planeGeometry args={[lengthM, widthM]} />
              <meshStandardMaterial map={tex} roughness={0.9} />
            </mesh>
            {/* Runway Edge Lights */}
            {Array.from({ length: Math.floor(lengthM / 60) }).map((_, j) => {
              const lx = -lengthM / 2 + j * 60;
              return (
                <group key={`lights-${j}`}>
                  <pointLight position={[lx, 1, widthM / 2]} color="#ffffff" intensity={2} distance={200} decay={2} />
                  <pointLight position={[lx, 1, -widthM / 2]} color="#ffffff" intensity={2} distance={200} decay={2} />
                  <mesh position={[lx, 0.5, widthM / 2]}>
                    <sphereGeometry args={[0.3]} />
                    <meshBasicMaterial color="#ffffff" />
                  </mesh>
                  <mesh position={[lx, 0.5, -widthM / 2]}>
                    <sphereGeometry args={[0.3]} />
                    <meshBasicMaterial color="#ffffff" />
                  </mesh>
                </group>
              );
            })}
          </group>
        );
      })}

      {/* Render Taxiways & Aprons */}
      {taxiways.map((tw) => {
        if (tw.points.length < 3) return null; // Only render valid polygons or fat lines
        // A simple approach for taxiways: render them as flat polygons slightly above terrain
        const shape = new THREE.Shape();
        shape.moveTo(tw.points[0].x, tw.points[0].z);
        for (let i = 1; i < tw.points.length; i++) {
          shape.lineTo(tw.points[i].x, tw.points[i].z);
        }
        
        return (
          <mesh key={tw.id} position={[0, 0.2, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
            <shapeGeometry args={[shape]} />
            <meshStandardMaterial color="#555555" roughness={0.9} side={THREE.DoubleSide} />
          </mesh>
        );
      })}

      {/* Render Buildings */}
      {buildings.map((bldg) => {
        if (bldg.points.length < 3) return null;
        const shape = new THREE.Shape();
        shape.moveTo(bldg.points[0].x, bldg.points[0].z);
        for (let i = 1; i < bldg.points.length; i++) {
          shape.lineTo(bldg.points[i].x, bldg.points[i].z);
        }

        const extrudeSettings = {
          depth: bldg.height,
          bevelEnabled: false,
        };

        return (
          <mesh key={bldg.id} position={[0, 0, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow castShadow>
            <extrudeGeometry args={[shape, extrudeSettings]} />
            <meshStandardMaterial color="#cccccc" roughness={0.7} />
          </mesh>
        );
      })}
    </group>
  );
}