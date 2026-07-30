# FlightReplay 3D — Advanced Web-Based Aviation Trajectory Replay & Accident Reconstruction Engine

FlightReplay 3D is a production-grade, highly optimized, 100% client-side web application designed for visualizing flight data recorder (FDR) telemetry, quick access recorder (QAR) files, and cockpit voice recorder (CVR) transcripts. It features high-precision 3D aircraft rendering, physical flight dynamics, synchronized telemetry charts, interactive camera rigs, and a full glass cockpit Primary Flight Display (PFD).

![FlightReplay 3D](https://img.shields.io/badge/Next.js-16-black) ![TypeScript](https://img.shields.io/badge/TypeScript-5-blue) ![Three.js](https://img.shields.io/badge/Three.js-0.185-green) ![WebGL](https://img.shields.io/badge/WebGL-2.0-orange)

---

## ✨ Features

### 1. **Visual 3D Terrain & Airport Scenery**
*   **Photorealistic 3D Satellite Terrain**: Fetches real elevation DEM data from the Open-Meteo API and stitches high-resolution global satellite imagery from Esri World Imagery tiles directly onto the displaced 3D mesh.
*   **Aviation Lighting & Scenery**: Procedural runway and airport layout at the origin, including threshold markings, centerline dashes, PAPI (Precision Approach Path Indicator) lights, approach lighting systems (ALS), taxiway strips, control tower with blinking red beacon antenna, and terminals.
*   **Atmospheric Sky Box**: Realistic sun elevation and solar trajectory (driven by a time-of-day slider, 00:00–24:00) with custom sky gradient shaders (daylight blue, purple/golden twilight, red sunset, night starfields) and responsive fog/haze.

### 2. **Physically Accurate Aircraft & Aerodynamics**
*   **Real 3D Airliner Model**: Loads a detailed, lightweight GLB airliner model (`Cesium_Air.glb` by CesiumGS/Khronos Group) with custom materials, shadows, and dynamic bounding box calculations.
*   **Coordinated Turn Tilting (Roll Banking)**: Automatically calculates the physically correct bank angle based on true airspeed ($V$) and turn rate ($\omega$) using flight mechanics:
    $$\phi = \arctan\left(\frac{V \cdot \omega}{g}\right)$$
    clamped to airliner envelopes ($\pm 30^\circ$) with quaternion slerp smoothing.
*   **Flight Dynamics Pitch**: Accurately handles pitch during all flight phases, including takeoff roll ($0^\circ$), liftoff rotation ($+8^\circ \to +14^\circ$), climbing climb angles, descent pitch-down angles ($-2^\circ \to -6^\circ$), and landing flare ($+3.5^\circ$).
*   **Dynamic Visual FX**: Navigation lights (red port, green starboard, white tail) with emissive halo glows, contrails at altitude, and responsive engine exhaust point lights pulsed by engine power ($N_1$).

### 3. **Interactive Camera Rig (6 Modes)**
*   **Lock-on Tracking**: Camera targets and position displacement are tied directly to the moving aircraft, preventing the plane from ever drifting out of bounds.
*   **Chase**: Smoothly lags behind and above the aircraft tail, adapting height based on altitude.
*   **Cockpit**: First-person view from inside the pilot cabin looking forward.
*   **Cinematic**: Dynamic cinematic director mode that cycles through 4 sweeping shots (low-angle tracking, wing-tip cam, flyby gate, sweeping orbit flyover) every 8 seconds.
*   **Orbit (Interactive Drag & Zoom)**: Lets the user click-and-drag to orbit 360°, pan, and scroll/pinch to zoom from 5m to 4000m while the airplane travels.
*   **Free**: Free camera orbiting the plane.
*   **Tower**: Fixed ground tower observation post tracking the plane.

### 4. **Glass Cockpit Primary Flight Display (PFD)**
*   **Flight Mode Annunciator (FMA)**: Real-time autopilot status readout banner (`AP1 | FD1 | A/THR | NAV | ALT CRZ`).
*   **Flight Director (FD)**: Magenta vertical and horizontal guide bars overlaying the artificial horizon.
*   **Vertical Speed Indicator (VSI)**: Dedicated tape gauge indicating vertical speed rate up to $\pm 6000\,\text{fpm}$.
*   **Speed & Altitude Tapes**: Scrolling IAS and altitude ribbons with metric displays, trend arrows, and custom caution/danger ranges.
*   **Attitude Indicator (ADI)**: Multi-color sky/ground pitch ladder with roll ticking and fixed aircraft reference.

### 5. **CVR / ATC Transcript Voice Synthesis & Search**
*   **Live Text Search**: Interactive filter with quick speaker pill selectors (`ALL`, `CAPT`, `FO`, `ATC`, `GPWS`).
*   **Web Speech API Voice Synthesis**: Real-time TTS (Text-to-Speech) audio synthesis option that reads out active CVR/ATC entries aloud in sync with playback.

### 6. **Charts & Telemetry Panel**
*   Synchronized time cursor playhead and crosshairs.
*   Displays N1 engine speed, Pitch, and Roll curves with custom phase bands and event annotations.
*   Export current 3D viewport canvas frame as a PNG snapshot with a single click.

---

## 🏗️ Architecture

```
flight-replay-3d/
├── public/
│   ├── models/
│   │   └── airliner.glb          ← Sourced 3D aircraft model (Cesium_Air.glb)
│   ├── data/
│   │   └── sample_flight_cactus1549.json  ← Flight telemetries & ATC transcript
├── src/
│   ├── app/                          # Next.js App Router (Page views)
│   ├── components/
│   │   ├── simulation/
│   │   │   ├── SimulationView.tsx    # Top-level view & layout coordinator
│   │   │   ├── scene3d/
│   │   │   │   ├── FlightScene.tsx   # React Three Fiber canvas, cameras, trail path
│   │   │   │   ├── GLTFAircraft.tsx  # GLTF model bounding scale & lighting FX
│   │   │   │   ├── RealTerrain.tsx   # Open-Meteo elevation + Esri satellite tiles
│   │   │   │   ├── TopDownMap.tsx    # Canvas 2D Overview Map / Minimap
│   │   │   │   └── HUDOverlay.tsx    # Over-the-air HUD readout
│   │   │   ├── cockpit/
│   │   │   │   ├── PFDPanel.tsx      # Main avionics container with VSI & FMA
│   │   │   │   ├── AttitudeIndicator.tsx # SVG horizon sphere & Flight Director
│   │   │   │   ├── TapeGauge.tsx     # Airspeed & Altitude tapes
│   │   │   │   └── HeadingCompass.tsx # Compasses & track diamonds
│   │   │   ├── charts/
│   │   │   │   └── ChartsPanel.tsx   # Canvas strip charts with event annotations
│   │   │   └── transcript/
│   │   │       └── TranscriptPanel.tsx # Transcript filter, search & TTS synthesis
│   │   └── upload/
│   │       └── UploadWizard.tsx      # Interactive CSV/XLSX uploader & mapping
│   ├── store/
│   │   ├── flightDataStore.ts        # Telemetry, transcript, and event stores
│   │   └── playbackStore.ts          # Replay clock, play/pause, speed, and cameras
│   ├── lib/
│   │   ├── types.ts                  # Shared flight telemetry types
│   │   └── simulation/
│   │       ├── attitude.ts           # Aerodynamics (Coordinated roll, pitch from VS)
│   │       └── geodesy.ts            # Local ENU (East-North-Up) coordinates
```

---

## 📦 Tech Stack & Sourced Assets

*   **3D Render Engine**: Three.js, React Three Fiber (`@react-three/fiber`), React Three Drei (`@react-three/drei`).
*   **Avionics & UI Layout**: Tailwind CSS 4, Lucide React Icons, Radix UI.
*   **State Clock Manager**: Zustand (Single-Source-of-Truth Replay Clock).
*   **File Parsers**: PapaParse (CSV), SheetJS (XLSX).
*   **3D Aircraft Model**: `Cesium_Air.glb` (Apache 2.0 / CC0) provided by CesiumGS/Khronos Group, locally cached at `public/models/airliner.glb`.
*   **Terrain Data**: Open-Meteo Elevation DEM API (Free, Public domain) combined with Esri World Imagery (ArcGIS Map Server Tiles) for satellite textures.

---

## 🚀 Installation & Local Run

1.  **Clone the project** and navigate to the directory:
    ```bash
    cd blackbox
    ```

2.  **Install dependencies** using Bun:
    ```bash
    bun install
    ```

3.  **Start the development server**:
    ```bash
    bun run dev
    ```

4.  **Open in your browser**:
    Navigate to **[http://localhost:3000](http://localhost:3000)**.

---

## 📊 Telemetry Data Formats

### 1. **JSON Schema**
The application supports standard flight telemetries. A complete sample matching NTSB data of **US Airways Flight 1549 (Cactus 1549 Hudson River Ditching)** is available under `public/data/sample_flight_cactus1549.json` with the following schema:
```json
{
  "flight_id": "N106US_CACTUS1549",
  "callsign": "CACTUS 1549",
  "origin": "KLGA",
  "destination": "KCLT",
  "aircraft_type": "A320",
  "date": "2009-01-15",
  "samples": [
    {
      "timestamp": 0,
      "utc": "15:24:56",
      "latitude": 40.7769,
      "longitude": -73.874,
      "altitude_msl": 15,
      "altitude_agl": 0,
      "ias": 10.0,
      "tas": 10.5,
      "gs": 10.0,
      "heading": 40.0,
      "pitch": 0.0,
      "roll": 0.0,
      "vs": 0.0,
      "n1_left": 25.0,
      "n1_right": 25.0,
      "flaps": 10,
      "gear": "DOWN",
      "on_ground": true,
      "radio_alt": 0
    }
  ],
  "atc_messages": [
    {
      "time": 5,
      "utc": "15:24:56",
      "speaker": "ATC",
      "callsign": "Cactus 1549",
      "message": "Cactus 1549, runway 4, cleared for takeoff."
    }
  ],
  "events": [
    {
      "time": 98,
      "type": "EMERGENCY",
      "label": "Bird Strike & Dual Engine Flameout",
      "severity": "critical"
    }
  ]
}
```

### 2. **CSV / XLSX Auto-Detection**
The upload wizard supports automatic column mapping detection for common FDR outputs:
*   **Latitude**: `lat`, `latitude`, `latdeg`
*   **Longitude**: `lon`, `longitude`, `londeg`, `lng`
*   **Altitude**: `alt`, `altitude`, `altitudeft`, `baroalt`
*   **Radio Altitude**: `radioalt`, `radio_alt`, `AGL`, `radio_altitude`
*   **Heading**: `heading`, `hdg`, `track`, `yaw`
*   **Pitch & Roll**: `pitch`, `roll`, `theta`, `phi`, `bank`
*   **Airspeed**: `ias`, `indicated_airspeed`, `CAS`

---

## ⌨️ Keyboard Shortcuts

*   **`Space`**: Toggle Play / Pause playback.
*   **`ArrowLeft` / `ArrowRight`**: Step -5s / +5s.
*   **`1`**: Chase Camera mode.
*   **`2`**: Cockpit Camera mode.
*   **`3`**: Cinematic Camera mode.
*   **`4`**: Orbit (Drag & Zoom) Camera mode.
*   **`F`**: Toggle Fullscreen 3D View.

---

## 📝 License

Released under the **MIT License**. Sourced 3D aircraft model is licensed under **Apache 2.0 / CC0** by CesiumGS/Khronos Group.
