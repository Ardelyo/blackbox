import Papa from "papaparse";
import type { ColumnMapping, FlightSample } from "../types";
import { rowToSample } from "./valueParsing";

export interface RawParseResult {
  columns: string[];
  rows: Record<string, unknown>[];
}

/**
 * Parse CSV text into rows + columns using PapaParse.
 * Auto-detects delimiter and header row.
 */
export function parseCsvText(text: string): RawParseResult {
  const result = Papa.parse<Record<string, unknown>>(text, {
    header: true,
    dynamicTyping: true,
    skipEmptyLines: true,
    transformHeader: (h) => h.trim(),
  });

  const columns = result.meta.fields ?? [];
  const rows = (result.data as Record<string, unknown>[]).filter(
    (r) => r && typeof r === "object",
  );

  return { columns, rows };
}

/**
 * Parse an ArrayBuffer of CSV bytes into rows + columns.
 */
export function parseCsvBuffer(buf: ArrayBuffer): RawParseResult {
  const text = new TextDecoder("utf-8").decode(buf);
  return parseCsvText(text);
}

export interface NormalizeOptions {
  mapping: ColumnMapping;
  /** If true, shift all timestamps so the first sample is at t=0. */
  shiftToZero?: boolean;
}

export interface NormalizeResult {
  samples: FlightSample[];
  skippedRows: number;
  startEpochMs?: number;
}

/**
 * Convert raw rows into normalized FlightSample[] sorted by time.
 * Skips rows with invalid timestamps; fills missing numeric fields with NaN.
 */
export function normalizeRows(
  rows: Record<string, unknown>[],
  opts: NormalizeOptions,
): NormalizeResult {
  const { mapping, shiftToZero = true } = opts;
  const intermediate: { sample: FlightSample; epochMs?: number }[] = [];
  let skipped = 0;

  for (const row of rows) {
    const { sample, epochMs } = rowToSample(row, mapping);
    if (!isFinite(sample.t)) {
      skipped++;
      continue;
    }
    // Require either lat OR alt OR ias — otherwise the row is unusable
    if (
      !isFinite(sample.lat) &&
      !isFinite(sample.alt) &&
      !isFinite(sample.ias)
    ) {
      skipped++;
      continue;
    }
    intermediate.push({ sample, epochMs });
  }

  // Sort by time
  intermediate.sort((a, b) => a.sample.t - b.sample.t);

  // Shift to zero-based timeline
  let startEpochMs: number | undefined;
  if (intermediate.length > 0) {
    const firstT = intermediate[0].sample.t;
    startEpochMs = intermediate[0].epochMs;
    if (shiftToZero && firstT !== 0) {
      for (const it of intermediate) {
        it.sample.t -= firstT;
      }
    }
  }

  return {
    samples: intermediate.map((i) => i.sample),
    skippedRows: skipped,
    startEpochMs,
  };
}
