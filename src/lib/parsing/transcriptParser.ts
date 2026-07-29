import type { TranscriptEntry } from "../types";
import { parseCsvText } from "./csvParser";
import { parseTimestamp } from "./valueParsing";

/**
 * Parse a transcript file in any of the supported formats:
 *  - SRT (SubRip)
 *  - VTT (WebVTT)
 *  - CSV with columns: timestamp, speaker, text (or startTime/endTime)
 *  - Plain TXT with inline timestamps: [00:12:34] CAPT: text
 *
 * Returns a normalized array of TranscriptEntry sorted by startTime.
 * Timestamps are in elapsed seconds (relative; caller shifts to flight start if needed).
 */
export function parseTranscript(
  text: string,
  filename?: string,
): TranscriptEntry[] {
  const lower = (filename ?? "").toLowerCase();
  if (lower.endsWith(".srt")) return parseSrt(text);
  if (lower.endsWith(".vtt")) return parseVtt(text);
  if (lower.endsWith(".csv")) return parseCsvTranscript(text);
  // Default: try SRT/VTT then fall back to inline-timestamp TXT
  const trimmed = text.trim();
  if (trimmed.startsWith("WEBVTT")) return parseVtt(text);
  if (/^\d+\s*\n\s*\d{2}:\d{2}:\d{2}/.test(trimmed)) return parseSrt(text);
  return parseInlineTxt(text);
}

function parseTimestampToSeconds(ts: string): number {
  return parseTimestamp(ts.trim()).seconds;
}

function parseSrt(text: string): TranscriptEntry[] {
  const entries: TranscriptEntry[] = [];
  const blocks = text.replace(/\r\n/g, "\n").split(/\n\n+/);
  for (const block of blocks) {
    const lines = block.split("\n").filter((l) => l.trim());
    if (lines.length < 2) continue;
    // Optional index line
    let lineIdx = 0;
    if (/^\d+$/.test(lines[0].trim())) lineIdx = 1;
    const timeLine = lines[lineIdx];
    const m = timeLine.match(
      /(\d{1,2}:\d{2}:\d{2}[,.]\d{1,3})\s*-->\s*(\d{1,2}:\d{2}:\d{2}[,.]\d{1,3})/,
    );
    if (!m) continue;
    const startTime = parseTimestampToSeconds(m[1]);
    const endTime = parseTimestampToSeconds(m[2]);
    const textLines = lines.slice(lineIdx + 1);
    const { speaker, text: body } = splitSpeaker(textLines.join(" "));
    entries.push({ startTime, endTime, speaker, text: body });
  }
  return entries.sort((a, b) => a.startTime - b.startTime);
}

function parseVtt(text: string): TranscriptEntry[] {
  // Strip WEBVTT header and NOTE blocks
  const cleaned = text
    .replace(/\r\n/g, "\n")
    .replace(/^WEBVTT.*\n/, "")
    .replace(/NOTE.*?(?:\n\n|$)/g, "");
  return parseSrt(cleaned);
}

function parseCsvTranscript(text: string): TranscriptEntry[] {
  const { rows } = parseCsvText(text);
  const entries: TranscriptEntry[] = [];
  for (const row of rows) {
    const keys = Object.keys(row).map((k) => k.toLowerCase());
    const tKey = keys.find((k) =>
      ["timestamp", "time", "starttime", "start_time", "t"].includes(k),
    );
    const eKey = keys.find((k) =>
      ["endtime", "end_time"].includes(k),
    );
    const sKey = keys.find((k) => ["speaker", "source", "who"].includes(k));
    const xKey = keys.find((k) =>
      ["text", "transcript", "message", "content", "speech"].includes(k),
    );
    if (!tKey || !xKey) continue;
    const startTime = parseTimestamp(
      row[Object.keys(row).find((k) => k.toLowerCase() === tKey)!],
    ).seconds;
    if (!isFinite(startTime)) continue;
    const endTime = eKey
      ? parseTimestamp(
          row[Object.keys(row).find((k) => k.toLowerCase() === eKey)!],
        ).seconds
      : undefined;
    const speaker = sKey
      ? String(
          row[Object.keys(row).find((k) => k.toLowerCase() === sKey)!] ?? "",
        ).trim() || undefined
      : undefined;
    const body = String(
      row[Object.keys(row).find((k) => k.toLowerCase() === xKey)!] ?? "",
    ).trim();
    if (!body) continue;
    entries.push({ startTime, endTime, speaker, text: body });
  }
  return entries.sort((a, b) => a.startTime - b.startTime);
}

function parseInlineTxt(text: string): TranscriptEntry[] {
  const entries: TranscriptEntry[] = [];
  const lines = text.replace(/\r\n/g, "\n").split("\n");
  // Pattern: [00:12:34] or 00:12:34 or [12:34] at start of line, optional speaker
  const re =
    /^\s*(?:\[?)?(\d{1,2}:\d{2}(?::\d{2})?(?:\.\d{1,3})?)(?:\]?)\s*(?:(?:CAPT|FO|CAM|HOT|HOT-1|HOT-2|PA|ATC|RDO|GPWS|TCAS|FLT|ELEV)?[:\-])?\s*(.*)$/i;
  for (const line of lines) {
    if (!line.trim()) continue;
    const m = line.match(re);
    if (m) {
      const startTime = parseTimestampToSeconds(m[1]);
      if (!isFinite(startTime)) continue;
      const { speaker, text: body } = splitSpeaker(m[2]);
      entries.push({ startTime, speaker, text: body });
    } else {
      // Append to previous entry (multi-line)
      if (entries.length > 0) {
        entries[entries.length - 1].text += " " + line.trim();
      }
    }
  }
  return entries.sort((a, b) => a.startTime - b.startTime);
}

function splitSpeaker(s: string): { speaker?: string; text: string } {
  const m = s.match(
    /^\s*(CAPT|FO|CAM-\d|CAM|HOT-\d|HOT|PA|ATC|RDO-\d|RDO|GPWS|TCAS|FLT|ELEV|F\/O|CAPTAIN|FIRST\s+OFFICER)\s*[:\-]\s*(.*)$/i,
  );
  if (m) {
    return {
      speaker: m[1].toUpperCase().replace(/\s+/g, " "),
      text: m[2].trim(),
    };
  }
  return { text: s.trim() };
}
