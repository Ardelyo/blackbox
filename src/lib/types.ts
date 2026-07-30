/**
 * Core type definitions for the Flight Data Replay & 3D Simulation app.
 *
 * All flight data is normalized to a canonical schema after parsing so that
 * downstream components (3D scene, instruments, charts, transcript) can rely
 * on a stable shape regardless of the source CSV/XLSX column naming.
 */

/** A single normalized flight parameter sample at a point in time. */
export interface FlightSample {
  /** Elapsed time since flight start, in seconds. */
  t: number;
  /** Latitude in decimal degrees (WGS84). NaN if missing. */
  lat: number;
  /** Longitude in decimal degrees (WGS84). NaN if missing. */
  lon: number;
  /** Pressure altitude in feet. NaN if missing. */
  alt: number;
  /** Radio (AGL) altitude in feet. NaN if missing. */
  radioAlt: number;
  /** Heading / yaw in degrees (0–360). NaN if missing. */
  heading: number;
  /** Pitch in degrees (-90..90). NaN if missing. */
  pitch: number;
  /** Roll / bank in degrees (-180..180). NaN if missing. */
  roll: number;
  /** Indicated airspeed in knots. NaN if missing. */
  ias: number;
  /** Ground speed in knots. NaN if missing. */
  gs: number;
  /** Vertical speed in feet/min. NaN if missing. */
  vs: number;
  /** Flap position (0..30 typical, or lever detent). NaN if missing. */
  flap: number;
  /** Gear position: 0 = up, 1 = down. NaN if missing. */
  gear: number;
  /** Engine 1 N1 in percent. NaN if missing. */
  n1_1: number;
  /** Engine 2 N1 in percent. NaN if missing. */
  n1_2: number;
  /** Wind direction in degrees. NaN if missing. */
  windDir: number;
  /** Wind speed in knots. NaN if missing. */
  windSpd: number;
}

/** Canonical flight-phase enum, derived from data heuristics. */
export type FlightPhaseKind =
  | "TAXI"
  | "TAKEOFF"
  | "INITIAL_CLIMB"
  | "CLIMB"
  | "CRUISE"
  | "DESCENT"
  | "APPROACH"
  | "LANDING"
  | "OTHER";

export interface FlightPhase {
  kind: FlightPhaseKind;
  label: string;
  /** Start time in seconds (inclusive). */
  start: number;
  /** End time in seconds (exclusive). */
  end: number;
}

export type EventSeverity = "info" | "warning" | "critical";

export interface FlightEvent {
  id: string;
  /** Time in seconds. */
  t: number;
  label: string;
  description?: string;
  severity: EventSeverity;
  category:
    | "GPWS"
    | "FLAP"
    | "GEAR"
    | "ALTITUDE"
    | "SPEED"
    | "ATTITUDE"
    | "ENGINE"
    | "TRANSCRIPT"
    | "OTHER";
}

/** A single transcript/CVR/ATC entry. */
export interface TranscriptEntry {
  /** Start time in seconds (relative to flight start). */
  startTime: number;
  /** End time in seconds (optional, for subtitle ranges). */
  endTime?: number;
  speaker?: string;
  text: string;
}

/** Mapping from a canonical field to the raw column name in the source file. */
export type ColumnMapping = Partial<
  Record<keyof FlightSample | "timestamp", string>
>;

/** Metadata describing the parsed dataset. */
export interface FlightData {
  /** All normalized samples, sorted by time. */
  samples: FlightSample[];
  /** Detected flight phases. */
  phases: FlightPhase[];
  /** Detected events. */
  events: FlightEvent[];
  /** Original column names found in the source file. */
  rawColumns: string[];
  /** The column mapping applied during parsing. */
  mapping: ColumnMapping;
  /** Total flight duration in seconds. */
  duration: number;
  /** Start time in epoch ms (if absolute timestamps were available). */
  startEpochMs?: number;
  /** Number of rows that were skipped due to errors. */
  skippedRows: number;
  /** Optional ICAO code for the departure/arrival airport (heuristic). */
  airport?: string;
  /** Optional callsign or flight number. */
  callsign?: string;
}

/** Camera mode for the 3D view. */
export type CameraMode = "chase" | "cockpit" | "orbit" | "tower" | "cinematic" | "free";

/** Tab keys for the center panel. */
export type CenterTab = "3d" | "map" | "config";
