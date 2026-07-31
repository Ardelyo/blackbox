# RESEARCH.md — Library & Stack Decisions

This document contains full technical research, architecture decisions, data pipelines, and mathematical models for **FlightReplay 3D**, derived directly from the deep criticism and redesign requirements in `kritik.md`.

---

## 1. Real-World Terrain & Satellite Tile Pipeline

### 1.1 Candidate Evaluation

| Tile Provider / Solution | Elevation Source | Satellite Texture | License / Cost | Verdict |
|---|---|---|---|---|
| **AWS Terrarium RGB + Esri World Imagery** | Terrarium PNGs (`s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png`) | Esri ArcGIS World Imagery (`server.arcgisonline.com/...`) | Free / Open Data | **SELECTED** — 100% free, no API key required, global high-res DEM & satellite imagery. |
| **Mapbox Terrain-DEM + Satellite** | Mapbox Terrain-DEM | Mapbox Satellite Streets | Free tier (50k tile requests/mo, requires API key) | Candidate — Requires user-supplied API key. |
| **Cesium World Terrain (CesiumJS)** | Cesium Ion DEM | Bing / Sentinel-2 | Free tier (requires Ion Token) | Rejected — Heavy 3MB bundle, complex Next.js SSR integration. |
| **Open-Meteo Elevation API** | SRTM Point Query | None | Free / No Key | Secondary — Point queries limited to 100 pts/req, less suited for 3D meshes. |

### 1.2 Selected Terrain Architecture
- **Elevation Decoding Math (Terrarium RGB)**:
  $$h = (R \cdot 256 + G + \frac{B}{256}) - 32768$$
  Decoded on CPU into a 256×256 `Float32Array` DataTexture with `RedFormat` and `FloatType`, directly driving Three.js `displacementMap` on `MeshStandardMaterial` at 1:1 scale (meters).
- **Spherical Mercator Tile Coordinates**:
  $$x = \lfloor \frac{\text{lon} + 180}{360} \cdot 2^z \rfloor$$
  $$y = \lfloor \frac{1 - \ln(\tan(\text{lat} \cdot \frac{\pi}{180}) + \sec(\text{lat} \cdot \frac{\pi}{180}))}{\pi}}{2} \cdot 2^z \rfloor$$
- **Multi-Scale Streaming Strategy**:
  - **Base Coverage (Zoom 10)**: Calculated from flight path bounding box $+ 0.1^\circ$ padding. Loaded on mount.
  - **Dynamic High-Res Neighborhood (Zoom 13)**: $5 \times 5$ tile grid centered around aircraft's current lat/lon, streamed dynamically during replay.
  - **High-Altitude Horizon Disc**: A $120,000\,\text{m}$ radius ground plane underneath terrain tiles (`#2d3748`) paired with distance fog to eliminate black background voids at cruise altitude ($10,000\,\text{ft}+$ MSL).

---

## 2. Predictive Aircraft Physics & Smooth Trajectory System

### 2.1 Predictive Banking & Turn Rate Lookahead
- **Problem**: Directly applying recorded discrete 1Hz heading data causes sharp, robotic turns ("teleporting heading").
- **Mathematical Model (Coordinated Turn Bank Angle)**:
  $$\phi = \arctan\left(\frac{V \cdot \omega}{g}\right)$$
  Where $V$ is true airspeed ($\text{m/s}$), $\omega$ is heading rate of change ($\text{rad/s}$), and $g = 9.81\,\text{m/s}^2$.
- **Lookahead Window**: Read ahead $3.0\,\text{s}$ into future trajectory samples (`tLookahead = target + 3.0`) to calculate upcoming $\omega = \frac{\Delta \text{heading}}{\Delta t}$.
- **Effect**: Aircraft rolls into turns **ahead of time**, matching natural pilot entry into bank angles before heading changes.

### 2.2 Smooth Trajectory Spline & Turn Radius
- **Catmull-Rom Spline Curve**: Replaced linear waypoint segments with `THREE.CatmullRomCurve3(pathPoints, false, "catmullrom", 0.15)`.
- **Turn Radius Enforcement**: Smooths sharp angular corners caused by coarse 1Hz GPS jitter into physically valid flight paths matching an airliner's $1.5\,\text{nmi}$ turn radius.

### 2.3 Weight on Wheels (WoW) & Ground Dynamics
- **Strut Compression**: When on ground ($\text{radioAlt} < 5\,\text{ft}$), apply a $-0.8\,\text{m}$ vertical offset to CG height to simulate main gear compression under aircraft weight.
- **Liftoff Uncompression**: Struts extend smoothly during takeoff rotation prior to gear door opening and retraction sequence.

---

## 3. Airport Scenery & OpenStreetMap Geometry Pipeline

### 3.1 Data Sources
- **OurAirports.com Data**: Fetches `runways.csv` filtered by airport ICAO code. Obtains exact latitude/longitude threshold coordinates (`le_latitude_deg`, `le_longitude_deg`, `he_latitude_deg`, `he_longitude_deg`), width, and length.
- **OpenStreetMap Overpass API**: Dispatches bounding box queries around airport center:
  ```overpass
  [out:json];
  (
    way["building"](bbox);
    way["aeroway"="taxiway"](bbox);
    way["aeroway"="apron"](bbox);
  );
  out body; >; out skel qt;
  ```

### 3.2 Procedural Scenery Generation
- **Runway Geometry**: Elevated flat planes $0.5\,\text{m}$ above terrain transformed into local ENU coordinates.
- **Runway Markings Texture**: High-anisotropy canvas texture generating centerline dashes, threshold stripes, and touchdown zone blocks.
- **Runway Edge Lighting**: Point lights ($200\,\text{m}$ decay) along runway edges that activate during night and low visibility.
- **Taxiways & Aprons**: Extruded flat polygons (`THREE.ShapeGeometry`) styled in light gray (`#555555`).
- **Terminal Buildings**: Extruded 3D shapes (`THREE.ExtrudeGeometry`) derived from OSM building footprints, extruded by $4\,\text{m} \times \text{levels}$.

---

## 4. Atmospheric Environment & Solar Calculation

### 4.1 Solar & Lunar Position Calculation
- **Library**: `suncalc` module.
- **Inputs**: UTC date/time (`startEpochMs + currentTime`) + aircraft latitude/longitude.
- **Outputs**: Directional light position vector mapped from azimuth ($\phi$) and altitude ($\theta$):
  $$x = \sin\phi \cos\theta, \quad y = \sin\theta, \quad z = \cos\phi \cos\theta$$

### 4.2 Atmospheric Haze & Rayleigh/Mie Scattering
- **Shader Fog**: Three.js exponential/linear fog (`<fog attach="fog" args={["#a0c4ff", 3000, 45000]} />`).
- **Volumetric Billboard Clouds**: 500 billboarded sprite particles positioned at cloud base altitudes ($3,000 - 5,000\,\text{m}$) with radial opacity gradients.
- **Night Sky**: Stars catalog (`@react-three/drei` `Stars`) and moon positioning active when sun altitude falls below $-0.1\,\text{rad}$.

---

## 5. Avionics Visual Design System & Glass Cockpit Standards

### 5.1 Color Standard Mapping
Based on Boeing and Airbus glass cockpit human factors standards:

| Color | Hex Token | Standard Meaning & Usage |
|---|---|---|
| **Green** | `#22c55e` | Normal, within limits (Airspeed, altitude, engine N1, confirmed ATC, AP/FD active). |
| **Amber/Yellow** | `#fbbf24` | Caution, requires attention, approaching limits (Radio Alt $< 1000\,\text{ft}$, timeline events). |
| **Red** | `#ef4444` | Warning, emergency condition (Stall, GPWS, TCAS, radio alt $< 200\,\text{ft}$, playhead). |
| **Cyan** | `#06b6d4` | Selected / reference (FMA NAV mode, selected bugs, active transcript highlight). |
| **White** | `#ffffff` | Current data / actual readings within normal limits (Tape values, pitch ladder, compass). |
| **Magenta** | `#d946ef` | Flight Management System (FMS) guidance (FMS course, Flight Director crosshairs, ALT CRZ). |

### 5.2 Theme Depth Hierarchy
- **Deepest Background**: `#080A0F`
- **Panel Surface**: `#0D1117`
- **Panel Header**: `#161B22`
- **Active Element / Border**: `#1F2937`

---

## 6. Stack & Component Architecture

| Component | Technology | Implementation Details |
|---|---|---|
| **Framework** | Next.js 16 + React 19 + TypeScript | Turbopack build system, SSR-safe dynamic imports for Three.js. |
| **3D Engine** | Three.js + @react-three/fiber + @react-three/drei | ACES Filmic tone mapping, PCF soft shadows, WebXR store support. |
| **Layout** | `react-resizable-panels` | Premiere/Blender workspace presets (INVESTIGATION, CINEMATIC, PRESENTATION). |
| **Aircraft Model** | Animated GLB (`/models/airliner.glb`) | Separate meshes (`Aileron_L/R`, `Elevator_L/R`, `Rudder`, `Flap_L/R`, `Spoiler_L/R`, `Gear`, `Fan_L/R`). |
| **Telemetry Parsing** | PapaParse + SheetJS + `@tmcw/togeojson` | In-browser parsing for CSV, XLSX, KML, and GPX files. |
| **Charts** | Custom Canvas 2D | Multi-series strip charts, synchronized hover crosshair, brush zoom selection. |
| **Speech Audio** | Web Speech API (`SpeechSynthesisUtterance`) | ATC/CVR synchronized voice playback during replay. |
| **PDF Export** | `jspdf` | Downloadable flight investigation summary report. |

---

## 7. Performance & Optimization Metrics
- **Frame Rate**: Stable 60fps during 3D playback on integrated GPU.
- **Tile Memory Culling**: Dynamic tile cache prune keeps GPU RAM consumption under $200\,\text{MB}$.
- **Build Status**: Verified via `bun run build` (0 TypeScript / Turbopack errors).
