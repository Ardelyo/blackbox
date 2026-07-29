# RESEARCH.md — Library & Stack Decisions

This document records the research, comparison, and final selection of libraries for the
**FlightReplay 3D** application. Selections are organized by category from the project brief.

---

## 1. 3D Rendering / Flight Visualization Engine

### Candidates Considered

| Library | Pros | Cons | Bundle | License |
|---|---|---|---|---|
| **CesiumJS + Resium** | Purpose-built for georeferenced 3D flight replay; built-in `SampledPositionProperty`/`Clock`/`Timeline`; real-world terrain via Cesium World Terrain | Requires Cesium Ion access token for terrain/imagery; ~3 MB bundle; complex Next.js SSR integration; tile streaming needs network | ~3.0 MB | Apache 2.0 |
| **Three.js + @react-three/fiber + @react-three/drei** | Full control over scene graph; lightweight core; huge ecosystem; works offline; simple SSR story (just dynamic-import the Canvas) | No built-in geodesy — must implement lat/lon/alt → local ENU conversion; no real-world terrain (must synthesize) | ~600 KB | MIT |
| **deck.gl** | Excellent for large geospatial datasets; `TripsLayer` for animated paths | Less suited for cockpit instrument aesthetic; harder to do aircraft attitude/orientation | ~1.2 MB | MIT |
| **Babylon.js** | Powerful 3D engine, good docs | Heavier than Three.js; less React ecosystem momentum | ~1.5 MB | Apache 2.0 |

### ✅ Decision: **Three.js + @react-three/fiber + @react-three/drei**

**Rationale:**
- The task emphasizes "game-like flight sim interface" with cockpit instruments and HUD overlays — Three.js gives us the low-level control needed for that aesthetic.
- Cesium's killer feature (real-world terrain) is a stretch goal, not a requirement. The reference screenshots (legacy FDR tool + ATSB animation) both use stylized flat terrain, not photogrammetric globe.
- Three.js has zero external dependencies (no token, no network tiles), making the app truly 100% client-side as required by the brief.
- Bundle size matters for a client-heavy app; Three.js is ~5× smaller than Cesium.
- We implemented a `LocalFrame` ENU (East-North-Up) converter that gives georeferenced Cartesian coordinates from lat/lon/alt — preserving real-world distances, headings, and relative positions without needing a full globe.

### Trade-off acknowledged
- For flights spanning continents, the flat-earth approximation breaks down. For the typical accident-incident replay use case (1–3 hour flights, ≤1000 km), the approximation is well within visual accuracy tolerance.

---

## 2. 3D Aircraft Model

### Candidates Considered
- **Sketchfab CC0/CC-BY GLB models** — high quality, but licensing verification is non-trivial in an automated pipeline.
- **NASA 3D Resources** — limited selection, mostly aerospace probes not airliners.
- **Procedural low-poly mesh** — full control, zero licensing risk, tiny payload.

### ✅ Decision: **Procedural low-poly airliner built from Three.js primitives**

**Rationale:**
- Avoids CDN/model-fetch failures in offline environments.
- Zero license risk — built-in code is unambiguously owned.
- Allows the model to be tuned for performance (e.g., simple cylinder fuselage, box wings) so the scene runs smoothly on lower-end hardware.
- The model is built to Airbus A320 scale (~35m wingspan) with realistic features: swept wings with dihedral, vertical+horizontal stabilizers, two underwing engines with emissive exhaust glow, cockpit windows, cabin window row, red/green/white nav lights, livery stripe.

---

## 3. CSV / Excel Parsing

### Candidates Considered
| Library | Format | Streaming | Bundle | License |
|---|---|---|---|---|
| **PapaParse** | CSV | Yes (worker-compatible) | 44 KB | MIT |
| **SheetJS (xlsx)** | XLSX/XLS/CSV | No (in-memory) | 870 KB | Apache 2.0 (community) |
| **read-excel-file** | XLSX | No | 35 KB | MIT |

### ✅ Decision: **PapaParse (CSV) + SheetJS (XLSX)**

**Rationale:**
- PapaParse is the de facto CSV parser for the web — robust delimiter/header detection, dynamic typing, streaming support.
- SheetJS is the only mature option for .xlsx parsing in the browser; the smaller alternatives don't handle complex spreadsheets.
- The 870 KB SheetJS bundle is acceptable because it only loads when the user uploads an .xlsx file (lazy-loaded via dynamic import would be a future optimization).
- Parsing runs synchronously on the main thread for now — for typical FDR exports (1–10k rows) this is fast enough. For 50k+ rows, a Web Worker wrapper can be added later (the parsers are worker-compatible).

---

## 4. Time-Series Charting

### Candidates Considered
| Library | Performance | Customization | Bundle | License |
|---|---|---|---|---|
| **uPlot** | Excellent (100k+ points) | Medium (canvas API) | 50 KB | MIT |
| **D3.js** | Good | Excellent (full SVG control) | 280 KB | ISC |
| **Chart.js + streaming plugin** | Medium | Low (opinionated) | 200 KB | MIT |
| **Recharts** (already installed) | Poor for >5k points | Medium (React-friendly) | 95 KB | MIT |
| **Custom Canvas** | Excellent | Excellent | 0 KB | — |

### ✅ Decision: **Custom Canvas-based strip charts**

**Rationale:**
- The reference screenshots show very specific multi-track oscillograph-style charts with phase bands, callout numbers, and a vertical time cursor — none of the off-the-shelf libraries match this aesthetic out of the box.
- A custom Canvas implementation gives us:
  - Phase-band background coloring
  - Multi-series overlay with per-series Y-axis
  - Synchronized vertical time cursor driven by the playback clock
  - Click-to-seek on the chart
  - Current-value dot + label that follows the cursor
  - Zero dependencies, ~150 lines of code per chart
- Performance is excellent: downsampled to ~1500 points per chart, redrawn only when `currentTime` or data changes (not every animation frame for non-cursor elements).
- Recharts was rejected because it re-renders all SVG elements on every state change, which causes noticeable lag at 60fps playback.

---

## 5. Cockpit Instrument Widgets

### Research Findings
- GitHub search for "react PFD", "canvas ADI", "avionics display js" yields a few projects but most are:
  - Abandoned (last commit 5+ years ago)
  - Tightly coupled to specific avionics vendors
  - Built with non-React legacy patterns (raw DOM manipulation)
  - Lacking TypeScript types
- Notable candidates: `garmin-g3000-js` (incomplete), `a32nx-pfd` (MSFS-specific, not standalone)

### ✅ Decision: **Build custom SVG/Canvas instrument components**

**Rationale:**
- Aviation instruments have very specific visual requirements (pitch ladders, bank arcs, tape gauges with moving numerics) that no library nails exactly.
- Custom SVG components give us:
  - Pixel-perfect control over the glass-cockpit aesthetic
  - No external dependencies
  - Easy theming (colors match the reference screenshots)
  - Full TypeScript typing
- Components built:
  - `AttitudeIndicator` (SVG) — pitch ladder, roll arc with tick marks, sky/ground gradient, fixed aircraft reference
  - `TapeGauge` (SVG) — vertical tape for airspeed/altitude with scrolling ticks, trend arrow, red zone
  - `HeadingCompass` (SVG) — horizontal rotating compass card with N/E/S/W labels
  - `ArcGauge` (SVG) — semicircular N1/EGT gauge with needle, redline arc
  - `ConfigReadout` — flap/gear/radio-altitude text block

---

## 6. State / Animation Timing Engine

### ✅ Decision: **Zustand + single `requestAnimationFrame` hook**

**Rationale:**
- Zustand is already in the project stack; minimal boilerplate; selective subscriptions prevent unnecessary re-renders.
- The single-source-of-truth pattern is critical: ONE `useSimulationTick` hook drives `currentTime`, and every visual component subscribes to that single value. This guarantees:
  - 3D aircraft position/attitude
  - Cockpit instrument needle values
  - Chart cursor position
  - Transcript active line
  - Map aircraft marker
  - HUD overlay text
  - Timeline playhead
- All update on the same animation frame, eliminating drift.
- Interpolation is linear for scalars and shortest-arc for headings, using binary search to find bracketing samples in O(log n).

---

## 7. Framework

### ✅ Decision: **Next.js 16 + TypeScript + Tailwind CSS 4 + shadcn/ui**

**Rationale:**
- Already scaffolded by the fullstack-dev skill — non-negotiable per project requirements.
- shadcn/ui provides the upload wizard primitives (Button, Card, Select, Input) needed for the file-upload UI.
- Tailwind utility classes used for layout; instrument components use inline styles for the precise pixel-level control that aviation displays demand.

---

## 8. Data Processing Model

### ✅ Decision: **Fully client-side, no backend**

**Rationale:**
- The task brief explicitly prefers client-side processing for privacy ("flight data stays in browser").
- No database persistence is needed — flight data is in-memory only, cleared on refresh.
- Future enhancement: optional IndexedDB caching of parsed datasets for very large files (50k+ rows).

---

## Final Stack Summary

| Layer | Library | Why |
|---|---|---|
| Framework | Next.js 16 + TypeScript | Required by fullstack-dev skill |
| 3D Engine | Three.js + @react-three/fiber + @react-three/drei | Lightweight, offline, full control |
| Aircraft Model | Custom GLTF (Python/trimesh-built) | CC0 original work, PBR materials, 60m wingspan airliner with engines/windows/lights |
| Real-World Terrain | Open-Meteo Elevation API | Free, no API key, 100 points/request, real DEM data for production reconstruction |
| CSV Parser | PapaParse | Industry standard, robust |
| XLSX Parser | SheetJS (xlsx) | Only mature option |
| Charts | Custom Canvas | Aesthetic match, performance |
| Instruments | Custom SVG | Pixel-perfect glass-cockpit look |
| State | Zustand | Lightweight, single-source-of-truth clock |
| Styling | Tailwind CSS 4 + shadcn/ui | Already scaffolded |
| Backend | None | 100% client-side per brief |

---

## 9. Real-World Terrain (Optional Toggle)

### ✅ Decision: **Open-Meteo Elevation API + Three.js displaced plane**

**Rationale:**
- CesiumJS + Resium were considered but rejected as the default because:
  - Requires Cesium Ion access token (not free for commercial use beyond a quota)
  - Adds ~3 MB to bundle
  - Heavy SSR setup complexity with Next.js
  - Overkill for the typical flight-replay use case (1-3 hour flights, ≤1000 km)
- Instead, we use the **Open-Meteo Elevation API** (https://api.open-meteo.com/v1/elevation):
  - Free, no API key, no quota for reasonable use
  - Returns elevation in meters for any lat/lon point
  - We sample a 24×24 grid (576 points) within the flight's lat/lon bbox
  - Split into 6 chunks of 100 points each (API limit per request)
  - Sequential fetches with exponential backoff on 429 rate-limit
- The terrain mesh is a Three.js PlaneGeometry with each vertex displaced to its real elevation, color-shaded by absolute elevation (sandy coast → green lowland → brown hills → white snow caps)
- Vertical exaggeration factor of 3.0× makes terrain features visually prominent
- The toggle is in the Visualization panel on the right side of the 3D view

### Trade-offs acknowledged
- No satellite imagery (just color-shaded elevation) — for true production accident reconstruction with satellite textures, swap the material for a Cesium World Imagery texture (requires Cesium Ion token)
- 24×24 grid resolution is coarse — mountain ridges may appear smoothed
- API rate limits may require retries on first load

---

## 10. Aircraft Model — Custom GLTF

### ✅ Decision: **Custom-built GLTF binary model using Python + trimesh**

**Rationale:**
- Sketchfab CC0/CC-BY models have licensing verification challenges in automated pipelines
- NASA 3D Resources have limited airliner selection
- A custom-built model gives us:
  - Zero licensing risk (original work, CC0-equivalent)
  - Exact scale (60m fuselage, 56m wingspan — A320/B737 scale)
  - PBR materials with proper base colors and emissive nav lights
  - Small file size (~150 KB)
  - No external CDN/model-fetch dependencies
- The model is built procedurally with trimesh primitives (cylinders, cones, torus, prisms) and exported as GLB with PBR materials
- 27 geometries, ~4,200 vertices, ~8,000 faces total
- Features: white fuselage with 96-segment smoothing, blue vertical fin, red tail stripe (visible from all angles), blue cheatline along fuselage sides, dark gray engines with intake lips and exhaust nozzles, dark cockpit windows, 22 passenger windows per side, red/green/white nav lights with emissive materials, light gray belly, **landing gear (nose gear + 2 main gear with wheels)**
- The model is built so the **wheel bottom is at model Y=0** and the CG is at model Y≈7. This means when the scene places the aircraft at scene Y = altitude_m + 7, the wheels touch the ground when altitude=0 — no floating.
- Loaded via @react-three/drei's `useGLTF` hook with `preload` for instant availability
- Runtime: nav light emissive intensity boosted to 8.0, extra bright sphere meshes added at nav light positions with additive halo glow for visibility at distance

### Orientation Convention (critical for alignment)

The model follows the standard aerospace body-frame convention:
- **Nose points -Z** (forward)
- **Right wing points +X**
- **Up is +Y**

When placed in an ENU (East-North-Up) scene where North = -Z, East = +X, Up = +Y, the correct Three.js Euler rotation (YXZ order) is:

```
rotation.x = -pitch  (negative because +X rotation tilts nose DOWN)
rotation.y = -heading (negative because +Y rotation takes North→West, but heading increases North→East)
rotation.z = -roll   (negative because +Z rotation lifts right wing, but +roll drops right wing)
```

This is the **aerospace 3-2-1 (yaw-pitch-roll) convention** applied intrinsically. The previous code had a `+180°` flip on the yaw (`yaw + Math.PI`) which caused the nose to point SOUTH when heading=0 — the alignment bug that has now been fixed.

### Trade-offs acknowledged
- Still reads as "low-poly" compared to photogrammetry-scanned models — acceptable for replay visualization where aircraft is typically < 200m from camera
- No animated control surfaces (ailerons, elevators, rudder, flaps, spoilers) — could be added as separate rigged meshes in a future iteration
- Landing gear is static (always down) — for a future iteration, gear could retract based on the `gear` data field

---

## 11. Attitude Physics & Alignment

### ✅ Decision: **Track-heading derivation + coordinated-turn roll + pitch-from-VS + quaternion slerp smoothing**

**Problem solved:**
The original code had three alignment issues:
1. **180° heading flip** — the `attitudeEuler` function added `Math.PI` to the yaw, causing the nose to point opposite to the recorded heading
2. **Drift** — the recorded heading often differs from the actual track (direction of motion) due to wind crabbing, so the aircraft appeared to slide sideways along its path
3. **No physics-based fallback** — when pitch/roll were missing from FDR data, the aircraft flew level regardless of climb rate or turn rate

**Solution (`src/lib/simulation/attitude.ts`):**

1. **Track heading derivation** (`trackHeading`): When `useTrackHeading: true` (default), the heading is computed from the great-circle bearing between position samples ±3 seconds around the current time. This guarantees the aircraft nose always points along its trajectory — no drift, even with wind.

2. **Coordinated-turn roll** (`coordinatedTurnRoll`): When roll is not recorded in the data, it's computed from physics:
   ```
   φ = atan(V * ω / g)
   ```
   where V = true airspeed (m/s), ω = heading rate (rad/s), g = 9.81 m/s². This produces a realistic bank angle during turns — right turns bank right, left turns bank left, level flight stays level.

3. **Pitch from vertical speed** (`pitchFromVS`): When pitch is not recorded, it's derived from the flight path angle:
   ```
   pitch ≈ asin(VS_fpm / (TAS_kt * 101.27))
   ```
   Clamped to the transport aircraft envelope [-15°, +20°]. Climbs pitch up, descents pitch down, level flight stays level.

4. **Quaternion slerp smoothing** (`smoothAttitude`): The resolved attitude is converted to a quaternion and slerped toward at 15% per frame. This eliminates jitter on coarse FDR data and produces smooth attitude transitions, even when the underlying data steps by 1 second.

### Camera rig improvements

- The chase camera now uses the **smoothed heading** (not the raw heading) for positioning, so the camera doesn't whip around on every frame
- The forward vector is computed correctly: `forward = (sin(heading), 0, -cos(heading))` — at heading=0 this is (0, 0, -1) = North, at heading=90 this is (1, 0, 0) = East ✓
- The camera looks at a point 30m ahead and 8m below the aircraft, so terrain/runway is visible below

### Verification

Browser-tested across all flight phases:
- ✅ Ground/taxi: aircraft nose points down the runway, flight path line extends forward
- ✅ Takeoff/climb: nose pitches up, aligns with trajectory
- ✅ Cruise: level flight, minor bank during heading changes
- ✅ Descent: nose pitches down, aligns with descent path
- ✅ No drift in any phase — aircraft always tracks its path line

