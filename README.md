# FlightReplay 3D

Upload FDR/QAR flight data and an optional CVR/ATC transcript to generate a synchronized, timestamp-accurate 3D flight replay with cockpit instruments, strip charts, and caption overlays.

![FlightReplay 3D](https://img.shields.io/badge/Next.js-16-black) ![TypeScript](https://img.shields.io/badge/TypeScript-5-blue) ![Three.js](https://img.shields.io/badge/Three.js-0.185-green)

---

## ✨ Features

- **3D georeferenced flight path** — aircraft flies the exact recorded lat/lon/alt trajectory with correct pitch/roll/heading at every instant.
- **Custom GLTF aircraft model** — 60m-wingspan commercial airliner (A320/B737 scale) built with Python/trimesh, PBR materials, white fuselage with blue tail fin and red stripe, dark gray engines, 22 passenger windows per side, red/green/white nav lights with emissive glow halos.
- **Real-world terrain toggle** — optional toggle fetches real DEM elevation data from the Open-Meteo Elevation API and renders a color-shaded terrain mesh (sandy coast → green lowland → brown hills → white snow caps). For production accident reconstruction.
- **Atmospheric sky with sun** — gradient sky shader (bright blue day → purple/orange golden hour → red sunset → starry night) with multi-layer sun glow, procedural clouds, and time-of-day slider (0:00–24:00).
- **Detailed synthetic airport** — runway with threshold markings, centerline dashes, edge lights, approach lighting system (ALS), PAPI lights, taxiway, terminal building with warm-glow windows, jet bridge, control tower with cab windows and red antenna, hangar with curved roof.
- **Glass-cockpit PFD** — attitude indicator (ADI), airspeed tape, altitude tape with VS trend arrow, heading compass, dual N1 arc gauges, flap/gear/radio-altitude config readout.
- **Synchronized strip charts** — altitude, radio alt, airspeed, vertical speed, N1, pitch, roll — each with phase bands, current-value cursor, and click-to-seek.
- **CVR/ATC transcript overlay** — supports `.srt`, `.vtt`, `.csv`, and `.txt` (with inline `[HH:MM:SS]` timestamps). Floating caption overlay on the 3D view + scrollable transcript panel with click-to-seek.
- **Top-down minimap** — phase-colored flight path with live aircraft marker and click-to-seek.
- **Transport controls** — play/pause, 0.25×–16× speed, scrubber with phase bands and event markers, prev/next event jumps, step ±1s, loop toggle, UTC + elapsed time display.
- **4 camera modes** — chase (adaptive distance based on altitude), cockpit (first-person), orbit (200m radius auto-rotation around aircraft), tower (fixed ground observer).
- **Visualization controls** — toggle Real Terrain on/off, toggle Engine Trail, time-of-day slider for sun position.
- **Automatic flight-phase detection** — Taxi, Takeoff, Initial Climb, Climb, Cruise, Descent, Approach, Landing.
- **Automatic event detection** — gear up/down, flap changes, liftoff/touchdown, GPWS-style warnings, radio-altitude callouts (100/50/40/30/20/10), high-bank/pitch excursions, Top of Climb.
- **HUD overlay** — UTC time, countdown to next event, altitude AGL, roll/pitch readouts, lat/lon.
- **Intelligent column mapping** — auto-detects common column aliases (lat/LAT/Latitude, alt/ALT/pressure_alt, etc.) with manual override UI.
- **Demo flight bundled** — synthetic KLAS → KSFO flight with realistic CVR transcript for instant verification.
- **100% client-side** — no flight data ever leaves the browser. No backend, no telemetry.

---

## 🚀 Quick Start

```bash
# Install dependencies
bun install

# Run dev server
bun run dev

# Open http://localhost:3000 (or click the Preview button in your sandbox)
```

### First Run

1. Click **"Load Demo Flight (KLAS → KSFO)"** for instant verification.
2. The 3D scene loads with the aircraft on the ground at KLAX. Click ▶ to play.
3. Use the speed buttons (0.25×–16×) to fast-forward through the 60-minute flight.
4. Try the camera modes (Chase / Cockpit / Orbit / Tower) on the left of the 3D view.
5. Switch the center tab to "Top-Down" for the minimap view.
6. Watch the transcript panel auto-scroll and highlight the active ATC/CVR line.

### Upload Your Own Data

1. Click **"Flight Data"** and select a `.csv` or `.xlsx` file.
2. (Optional) Click **"CVR / ATC Transcript"** and select a `.srt`, `.vtt`, `.csv`, or `.txt` transcript file.
3. Click **Continue** → review the auto-detected column mapping → adjust if needed.
4. Click **Generate Simulation**.

---

## 📊 Expected CSV/XLSX Format

The app uses intelligent column auto-detection, so you don't need to follow a strict schema. The following column aliases are recognized (case-insensitive, ignores non-alphanumerics):

| Canonical Field | Recognized Aliases |
|---|---|
| `timestamp` | timestamp, time, UTC, GMT, elapsed_time, datetime |
| `latitude` | latitude, lat, LAT |
| `longitude` | longitude, lon, lng, LONG |
| `altitude` | altitude, alt, ALT, pressure_alt, baro_alt, PA |
| `radioAlt` | radio_altitude, radio_alt, RA, AGL, height |
| `heading` | heading, hdg, HEADING, track, yaw |
| `pitch` | pitch, PITCH, theta |
| `roll` | roll, ROLL, phi, bank |
| `airspeed` | IAS, CAS, indicated_airspeed, airspeed, speed, kts |
| `groundspeed` | GS, ground_speed, groundspd |
| `vertical_speed` | VS, vertical_speed, VSI, climb_rate |
| `flap` | flap, flaps, FLAP, flap_position |
| `gear` | gear, landing_gear, GEAR |
| `engine_n1` | N1, N1_1, N11, eng1_n1 |
| `engine_n1_2` | N12, N1_2, eng2_n1 |
| `wind_direction` | wind_dir, wind_direction, WD |
| `wind_speed` | wind_spd, wind_speed, WS |

### Timestamp Formats Supported

- **Elapsed seconds** (number): `0`, `1.5`, `120`
- **HH:MM:SS**: `00:01:30`, `1:23:45`
- **HH:MM:SS.mmm**: `00:01:30.500`
- **ISO 8601 datetime**: `2024-01-15T10:30:00Z`, `2024-01-15 10:30:00`
- **Epoch milliseconds** (large numbers)

All timestamps are normalized to a zero-based elapsed-seconds timeline. If absolute UTC datetimes are provided, the original epoch is preserved for the HUD UTC display.

### Transcript Formats

- **SRT** (`/path/to/file.srt`) — standard subtitle format
- **VTT** (`/path/to/file.vtt`) — WebVTT
- **CSV** — columns `timestamp, speaker, text` (or `start_time, end_time, speaker, text`)
- **TXT** — plain text with inline timestamps like `[00:12:34] CAPT: Flaps 15`

---

## 🏗️ Architecture

```
src/
├── app/                          # Next.js app router
│   ├── layout.tsx                # Root layout (dark theme)
│   └── page.tsx                  # Mounts upload wizard or simulation view
├── components/
│   ├── simulation/
│   │   ├── SimulationView.tsx    # Top-level layout: PFD | 3D | Charts | Transcript | Transport
│   │   ├── scene3d/
│   │   │   ├── AircraftModel.tsx # Procedural low-poly airliner
│   │   │   ├── FlightScene.tsx   # R3F Canvas, terrain, path trail, camera rig
│   │   │   ├── TopDownMap.tsx    # Canvas-based minimap
│   │   │   └── HUDOverlay.tsx    # On-3D-view telemetry overlay
│   │   ├── cockpit/
│   │   │   ├── PFDPanel.tsx      # Container bound to currentTime
│   │   │   ├── AttitudeIndicator.tsx
│   │   │   ├── TapeGauge.tsx     # Airspeed/altitude tape
│   │   │   ├── HeadingCompass.tsx
│   │   │   ├── ArcGauge.tsx      # N1/EGT gauge
│   │   │   └── ConfigReadout.tsx # Flap/gear/radio-alt
│   │   ├── charts/
│   │   │   └── ChartsPanel.tsx   # Multi-track canvas strip charts
│   │   ├── transcript/
│   │   │   └── TranscriptPanel.tsx  # List + caption overlay
│   │   └── timeline/
│   │       └── TransportControls.tsx  # Play/pause/scrub/speed
│   └── upload/
│       └── UploadWizard.tsx      # Drag-drop + column mapping
├── hooks/
│   └── useSimulationTick.ts      # Single RAF loop driving currentTime
├── lib/
│   ├── types.ts                  # FlightSample, FlightPhase, FlightEvent, etc.
│   ├── parsing/
│   │   ├── columnDetection.ts    # Alias-based auto-detection
│   │   ├── valueParsing.ts       # Timestamp + numeric value parsing
│   │   ├── csvParser.ts          # PapaParse wrapper
│   │   ├── xlsxParser.ts         # SheetJS wrapper
│   │   └── transcriptParser.ts   # SRT/VTT/CSV/TXT parser
│   ├── simulation/
│   │   ├── interpolation.ts      # Binary search + lerp + angle lerp
│   │   ├── phaseDetection.ts     # Heuristic phase classifier
│   │   ├── eventDetection.ts     # Threshold-based event detector
│   │   └── geodesy.ts            # LocalFrame ENU converter
│   └── demo/
│       └── demoFlight.ts         # Synthetic KLAS → KSFO flight + transcript
└── store/
    ├── flightDataStore.ts        # Parsed samples, phases, events, transcript
    └── playbackStore.ts          # currentTime, isPlaying, speed, camera mode
```

### Single Source of Truth

One `requestAnimationFrame` loop in `useSimulationTick` advances `currentTime` in the Zustand `playbackStore` based on real wall-clock delta × playback speed. Every visual component subscribes to `currentTime` and recomputes its display via `interpolateSample()` (binary search + linear interpolation). This guarantees zero drift between the 3D aircraft, instruments, charts, transcript, and minimap.

---

## 🎨 Design Notes

The UI is inspired by both reference screenshots provided:

1. **Legacy FDR analysis tool** — dark charcoal panels, bright green/amber/cyan instrument text, yellow flight-path line, multi-track oscillograph with phase labels.
2. **ATSB accident investigation animation** — orange accent color, monospaced data fonts, prominent caption overlays, inset map.

Color palette:
- Background: `#020617` (near-black) / `#0a0e14` (panels)
- Accent (primary): `#fbbf24` (amber)
- Normal status: `#34d399` (green)
- Warning: `#fbbf24` (amber)
- Critical: `#ef4444` (red)
- Text: `#e5e7eb` (off-white)
- Mono font throughout for numeric readouts

---

## 🧪 Testing

Manual smoke test path:
1. Click "Load Demo Flight" → simulation should appear with aircraft at KLAX.
2. Click Play → aircraft should move along the path, instruments should update, charts cursor should advance, transcript should highlight active line.
3. Click on the scrubber → all views should jump to that time.
4. Click on a chart → playback should seek to that time.
5. Click on a transcript line → playback should seek to that line's start time.
6. Switch camera modes → camera should smoothly transition.
7. Switch to "Top-Down" tab → minimap should show with current position pulsing.
8. Change speed to 16× → playback should fast-forward without drift.
9. Click "Config" tab → should show all detected phases, events, and column mapping.

---

## 📦 Tech Stack

- **Framework**: Next.js 16, React 19, TypeScript 5
- **3D**: Three.js 0.185, @react-three/fiber 9, @react-three/drei 10
- **Parsing**: PapaParse 5, SheetJS (xlsx) 0.18
- **State**: Zustand 5
- **Styling**: Tailwind CSS 4, shadcn/ui
- **Icons**: Lucide React

See [RESEARCH.md](./RESEARCH.md) for the full library comparison and selection rationale.

---

## 📝 License

Code released under MIT. Procedural aircraft model and demo flight data are original works generated for this project.
