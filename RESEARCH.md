# RESEARCH.md — Architecture & Implementation Research

This document captures the detailed technical research, architectural strategies, and feature pipelines based on the comprehensive critique of the FlightReplay 3D application.

---

## 1. Terrain & Geography System

### 1.1 Mapbox Integration
The core requirement is to replace the fictional flat plane with accurate real-world geography.

* **Provider**: Mapbox
* **Tilesets**: `mapbox.mapbox-terrain-dem-v1` (Elevation) and `mapbox.satellite` (Imagery).
* **Decoding Formula**: Mapbox DEM encodes height in RGB.
  $$ \text{Elevation (m)} = -10000 + ((R \times 256 \times 256 + G \times 256 + B) \times 0.1) $$
* **Implementation Strategy**:
  Extract the flight's bounding box and dynamically fetch tiles. Apply the decoded height map to a Three.js `PlaneGeometry` displacement map and use the satellite imagery as the base color texture.

### 1.2 The Altitude Illusion (Multi-Scale LOD)
Rendering the world at 35,000 feet requires thousands of high-res tiles, which destroys performance.
* **Solution**: Implement Clipmap Multi-Scale Terrain.
  * **< 5,000 ft AGL**: 10-meter posting high-res tiles.
  * **5,000 – 25,000 ft AGL**: 100-meter posting medium-res tiles.
  * **> 25,000 ft AGL**: 1-kilometer posting low-res tiles wrapping a spherical earth model to simulate horizon curvature.
* A logarithmic depth buffer must be used in Three.js (`logarithmicDepthBuffer: true`) to handle clip distances up to 1000 km without Z-fighting.

---

## 2. Predictive Physics & Smooth Motion

### 2.1 The Lookahead System
Raw FDR data updates at 1 Hz, which creates "teleporting" headings and robotic flight paths.
* **Predictive Banking**: Read ahead 10-15 seconds in the data stream. Calculate the rate of heading change ($\omega$) over the next 5 seconds. Use the coordinated turn formula $\phi = \arctan(V \times \omega / g)$ to preemptively roll the aircraft before the heading change starts.
* **Pitch Prediction**: Derive required pitch from vertical speed and airspeed trends 3-5 seconds ahead.
* **Ground Dynamics**: Implement Weight-on-Wheels (strut compression) and Ground Effect (slight float before gear retract).

### 2.2 Catmull-Rom Spline Path
* **Method**: Replace linear line segments with `THREE.CatmullRomCurve3`.
* **Validation**: Restrict curve tangents to the aircraft's structural turn limits (e.g., A320 max bank of 67°, or ~35 seconds for a 120° turn at 210 knots).

---

## 3. Atmospheric Environment & Lighting

### 3.1 Sky & Scattering
The scene cannot look like a vacuum.
* **Rayleigh & Mie Scattering**: Use a custom atmospheric shader to calculate realistic sky gradients based on altitude and viewing angle.
* **Haze**: Objects at distance must fade into the sky color (blue-gray daytime, amber twilight).

### 3.2 Cloud System Architecture
* **Low/Mid Clouds**: Volumetric noise slabs using Fractal Brownian Motion (FBM). Flying through these should heavily obscure visibility.
* **High Cirrus**: Billboard textures representing high altitude layers.
* **Weather Integration (Future)**: Seed clouds dynamically from historical NOAA METAR records.

### 3.3 Solar Positioning
* **Calculation**: Use standard astronomical formulas (or the `suncalc` library) with the flight's exact UTC timestamp and geographic coordinates.
* **Impact**: Sun angle drives shadows, atmospheric haze colors, and surface reflections on the PBR aircraft material.

---

## 4. Professional Airport Scenery System

An airport should not be a black rectangle. We need an automated pipeline to build airports dynamically:
1. **OurAirports.com**: Fetch CSV data for exact runway threshold coordinates, headings, width, and length.
2. **OpenStreetMap Overpass API**: Query aeroway polygons (`runway`, `taxiway`, `apron`, `terminal`) inside the airport bounding box.
3. **Procedural Markings**: Use a custom texture generator or shader to draw centerlines, aiming points, threshold stripes, and touchdown zones.
4. **Lighting**: Map standard FAA lighting configurations using Three.js point lights: REIL (flashing white), PAPI (red/white glidepath), edge lights (white), and threshold lights (green/red).

---

## 5. Aircraft Model Requirements

The generic model must be upgraded to a highly detailed, web-optimized asset.
* **Specs**: < 150k polygons for high LOD, < 20k for low LOD. Commercial narrowbody (A320 style).
* **Materials**: PBR (albedo, metalness, roughness, normal).
* **Hierarchy**: Control surfaces must be strictly separated and properly named (e.g., `aileron_left`, `elevator_right`, `rudder`, `flap_inboard`, `spoiler`, `gear_strut`).
* **Animation Engine**: An independent controller that reads current flight state and drives Euler rotations on the named meshes, restricted to accurate aerodynamic limits (e.g., Ailerons ±25°, Elevators ±30°).

---

## 6. Layout & Reference Tool Integration

* **2D Minimap**: An overhead airport diagram overlay tracking the aircraft in real-time.
* **Data Quality Indicators**: Expose the percentage of valid vs. estimated/interpolated parameters.
* **Analog Instruments**: An option to switch the digital glass cockpit PFD to classic analog dials.
* **Camera Framing**: Default Chase camera must show the horizon in the upper 1/3 of the screen and terrain in the lower 2/3.
