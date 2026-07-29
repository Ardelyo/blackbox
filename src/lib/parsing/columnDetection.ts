import type { ColumnMapping } from "../types";

/**
 * Aliases used to auto-detect the canonical column mapping from a list of raw
 * column headers. Matching is case-insensitive and ignores non-alphanumerics.
 *
 * The lists are ordered by preference — the first matching alias wins.
 */
export const COLUMN_ALIASES: Record<string, string[]> = {
  timestamp: [
    "timestamp",
    "time",
    "utc",
    "gmt",
    "times",
    "elapsedtime",
    "elapsedtimeinseconds",
    "timesec",
    "t",
    "clock",
    "datetime",
    "datetimeutc",
  ],
  lat: ["latitude", "lat", "lattitude", "latdeg"],
  lon: ["longitude", "lon", "lng", "long", "londeg"],
  alt: [
    "altitude",
    "alt",
    "altitudeft",
    "pressurealtitude",
    "altitudeftmsl",
    "baroalt",
    "baroaltitude",
    "pa",
    "palt",
  ],
  radioAlt: [
    "radioaltitude",
    "radioalt",
    "ra",
    "radioheight",
    "agl",
    "height",
    "heightagl",
    "radioaltitudef",
  ],
  heading: [
    "heading",
    "hdg",
    "yaw",
    "track",
    "headingtrue",
    "hdgt",
    "magneticheading",
    "hdgm",
  ],
  pitch: ["pitch", "theta", "pitchangle", "pitchdeg"],
  roll: ["roll", "phi", "bank", "rollangle", "bankangle", "rolldeg"],
  ias: [
    "ias",
    "indicatedairspeed",
    "calibratedairspeed",
    "cas",
    "airspeed",
    "speed",
    "kts",
    "airspeedkt",
    "tas",
  ],
  gs: ["gs", "groundspeed", "groundspd", "spd", "speedkt"],
  vs: ["vs", "verticalspeed", "vsi", "climbrate", "verticalspeedfpm"],
  flap: ["flap", "flaps", "flapposition", "flapsetting", "flapconfig"],
  gear: [
    "gear",
    "landinggear",
    "geardown",
    "gearposition",
    "gearpos",
    "lg",
  ],
  n1_1: ["n11", "n1_1", "n1", "eng1n1", "n1eng1", "enginen1_1", "leftn1"],
  n1_2: ["n12", "n1_2", "n22", "eng2n1", "n1eng2", "enginen1_2", "rightn1"],
  windDir: ["winddir", "winddirection", "wd"],
  windSpd: ["windspd", "windspeed", "ws", "windvel"],
};

/** Normalize a string for alias matching: lowercase + strip non-alphanumerics. */
function normalizeKey(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]/g, "");
}

/**
 * Try to auto-detect a column mapping from raw column headers.
 * Returns a partial mapping — only fields for which a confident match was found.
 */
export function autoDetectMapping(rawColumns: string[]): ColumnMapping {
  const mapping: ColumnMapping = {};
  const normalized = rawColumns.map((c) => ({
    raw: c,
    key: normalizeKey(c),
  }));

  for (const [canonical, aliases] of Object.entries(COLUMN_ALIASES)) {
    const normalizedAliases = aliases.map(normalizeKey);
    // Exact match first
    for (const alias of normalizedAliases) {
      const hit = normalized.find((c) => c.key === alias);
      if (hit) {
        mapping[canonical as keyof ColumnMapping] = hit.raw;
        break;
      }
    }
    if (mapping[canonical as keyof ColumnMapping]) continue;
    // Prefix/contains match as fallback
    for (const alias of normalizedAliases) {
      const hit = normalized.find(
        (c) => c.key.includes(alias) || alias.includes(c.key),
      );
      if (hit && hit.key.length > 1) {
        mapping[canonical as keyof ColumnMapping] = hit.raw;
        break;
      }
    }
  }

  return mapping;
}

/** All canonical field names, in display order. */
export const CANONICAL_FIELDS: {
  key: keyof ColumnMapping;
  label: string;
  unit: string;
  required: boolean;
}[] = [
  { key: "timestamp", label: "Timestamp", unit: "s or UTC", required: true },
  { key: "lat", label: "Latitude", unit: "deg", required: true },
  { key: "lon", label: "Longitude", unit: "deg", required: true },
  { key: "alt", label: "Altitude (MSL)", unit: "ft", required: true },
  { key: "radioAlt", label: "Radio Altitude (AGL)", unit: "ft", required: false },
  { key: "heading", label: "Heading / Yaw", unit: "deg", required: false },
  { key: "pitch", label: "Pitch", unit: "deg", required: false },
  { key: "roll", label: "Roll / Bank", unit: "deg", required: false },
  { key: "ias", label: "Indicated Airspeed", unit: "kt", required: false },
  { key: "gs", label: "Ground Speed", unit: "kt", required: false },
  { key: "vs", label: "Vertical Speed", unit: "fpm", required: false },
  { key: "flap", label: "Flap Position", unit: "deg", required: false },
  { key: "gear", label: "Gear (0=up,1=down)", unit: "", required: false },
  { key: "n1_1", label: "Engine 1 N1", unit: "%", required: false },
  { key: "n1_2", label: "Engine 2 N1", unit: "%", required: false },
  { key: "windDir", label: "Wind Direction", unit: "deg", required: false },
  { key: "windSpd", label: "Wind Speed", unit: "kt", required: false },
];
