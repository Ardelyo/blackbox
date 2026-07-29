import * as XLSX from "xlsx";
import type { RawParseResult } from "./csvParser";

/**
 * Parse an XLSX/XLS ArrayBuffer into rows + columns using SheetJS.
 * Reads the first worksheet and treats the first row as a header.
 */
export function parseXlsxBuffer(buf: ArrayBuffer): RawParseResult {
  const wb = XLSX.read(buf, { type: "array" });
  const sheetName = wb.SheetNames[0];
  if (!sheetName) return { columns: [], rows: [] };
  const sheet = wb.Sheets[sheetName];
  // header: 1 returns array-of-arrays; we want the first row as headers
  const aoa = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
    header: 1,
    defval: null,
    blankrows: false,
  });
  if (aoa.length === 0) return { columns: [], rows: [] };

  const headerRow = (aoa[0] as unknown[]).map((h, i) =>
    h !== null && h !== undefined ? String(h).trim() : `col_${i}`,
  );

  const rows: Record<string, unknown>[] = [];
  for (let i = 1; i < aoa.length; i++) {
    const row = aoa[i] as unknown[];
    if (!row || row.every((v) => v === null || v === undefined)) continue;
    const obj: Record<string, unknown> = {};
    for (let j = 0; j < headerRow.length; j++) {
      obj[headerRow[j]] = row[j];
    }
    rows.push(obj);
  }

  return { columns: headerRow, rows };
}
