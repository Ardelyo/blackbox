import type { FlightSample, ColumnMapping } from "../types";

/** Parse a numeric value, returning NaN if invalid or empty. */
function num(v: unknown): number {
  if (v === null || v === undefined) return NaN;
  if (typeof v === "number") return isFinite(v) ? v : NaN;
  const s = String(v).trim();
  if (!s) return NaN;
  // Strip common units/suffixes
  const cleaned = s.replace(/[,\s]/g, "").replace(/[^0-9.\-+eE]/g, "");
  if (!cleaned) return NaN;
  const n = Number(cleaned);
  return isFinite(n) ? n : NaN;
}

/**
 * Parse a timestamp value into elapsed seconds from a reference epoch.
 *
 * Supports:
 *  - Pure number (treated as elapsed seconds, or epoch ms if very large)
 *  - ISO 8601 / common date strings (parsed via Date.parse)
 *  - HH:MM:SS or HH:MM:SS.mmm strings (treated as elapsed time of day)
 *
 * Returns `{ seconds, epochMs? }`.
 */
export function parseTimestamp(v: unknown): {
  seconds: number;
  epochMs?: number;
} {
  if (v === null || v === undefined) return { seconds: NaN };
  if (typeof v === "number") {
    if (!isFinite(v)) return { seconds: NaN };
    // Heuristic: epoch ms if > year 2000 in seconds (946684800)
    if (v > 1e11) return { seconds: v / 1000, epochMs: v };
    if (v > 946684800) return { seconds: v, epochMs: v * 1000 };
    return { seconds: v };
  }
  const s = String(v).trim();
  if (!s) return { seconds: NaN };

  // Try ISO datetime first
  const ms = Date.parse(s);
  if (!isNaN(ms)) {
    return { seconds: ms / 1000, epochMs: ms };
  }

  // HH:MM:SS or HH:MM:SS.mmm — treat as elapsed seconds in day
  const m = s.match(/^(\d{1,3}):(\d{2}):(\d{2})(?:\.(\d{1,3}))?$/);
  if (m) {
    const h = parseInt(m[1], 10);
    const mi = parseInt(m[2], 10);
    const se = parseInt(m[3], 10);
    const msPart = m[4] ? parseInt(m[4].padEnd(3, "0"), 10) : 0;
    return { seconds: h * 3600 + mi * 60 + se + msPart / 1000 };
  }

  // MM:SS.mmm
  const m2 = s.match(/^(\d{1,3}):(\d{2})(?:\.(\d{1,3}))?$/);
  if (m2) {
    const mi = parseInt(m2[1], 10);
    const se = parseInt(m2[2], 10);
    const msPart = m2[3] ? parseInt(m2[3].padEnd(3, "0"), 10) : 0;
    return { seconds: mi * 60 + se + msPart / 1000 };
  }

  // Pure numeric string
  const n = Number(s.replace(/[,\s]/g, ""));
  if (isFinite(n)) {
    if (n > 1e11) return { seconds: n / 1000, epochMs: n };
    if (n > 946684800) return { seconds: n, epochMs: n * 1000 };
    return { seconds: n };
  }

  return { seconds: NaN };
}

/**
 * Convert a raw row (object keyed by column name) into a normalized FlightSample
 * using the provided column mapping. Also returns the parsed absolute epoch (if any).
 *
 * The caller is responsible for shifting `t` so the first sample is at t=0.
 */
export function rowToSample(
  row: Record<string, unknown>,
  mapping: ColumnMapping,
): { sample: FlightSample; epochMs?: number } {
  const get = (key: keyof ColumnMapping) =>
    mapping[key] ? row[mapping[key] as string] : undefined;

  const tsRaw = get("timestamp");
  const ts = parseTimestamp(tsRaw);

  const sample: FlightSample = {
    t: ts.seconds,
    lat: num(get("lat")),
    lon: num(get("lon")),
    alt: num(get("alt")),
    radioAlt: num(get("radioAlt")),
    heading: num(get("heading")),
    pitch: num(get("pitch")),
    roll: num(get("roll")),
    ias: num(get("ias")),
    gs: num(get("gs")),
    vs: num(get("vs")),
    flap: num(get("flap")),
    gear: num(get("gear")),
    n1_1: num(get("n1_1")),
    n1_2: num(get("n1_2")),
    windDir: num(get("windDir")),
    windSpd: num(get("windSpd")),
  };

  return { sample, epochMs: ts.epochMs };
}

/** Normalize a heading to 0..360. */
export function normalizeHeading(h: number): number {
  if (isNaN(h)) return NaN;
  return ((h % 360) + 360) % 360;
}

/** Normalize an angle to -180..180. */
export function normalizeAngle(a: number): number {
  if (isNaN(a)) return NaN;
  let r = a;
  while (r > 180) r -= 360;
  while (r < -180) r += 360;
  return r;
}
