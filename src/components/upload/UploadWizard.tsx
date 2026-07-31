"use client";

import { useState, useCallback } from "react";
import { useFlightDataStore } from "@/store/flightDataStore";
import { generateDemoFlight, generateDemoTranscript } from "@/lib/demo/demoFlight";
import { parseCsvBuffer, normalizeRows } from "@/lib/parsing/csvParser";
import { parseXlsxBuffer } from "@/lib/parsing/xlsxParser";
import { parseKmlBuffer } from "@/lib/parsing/kmlParser";
import { parseTranscript } from "@/lib/parsing/transcriptParser";
import { autoDetectMapping, CANONICAL_FIELDS } from "@/lib/parsing/columnDetection";
import type { ColumnMapping } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Upload, Plane, FileText, Sparkles, AlertCircle, CheckCircle2, ArrowRight } from "lucide-react";

export function UploadWizard() {
  const setData = useFlightDataStore((s) => s.setData);
  const setTranscript = useFlightDataStore((s) => s.setTranscript);

  const [rawColumns, setRawColumns] = useState<string[]>([]);
  const [rawRows, setRawRows] = useState<Record<string, unknown>[]>([]);
  const [mapping, setMapping] = useState<ColumnMapping>({});
  const [fdrFileName, setFdrFileName] = useState<string | null>(null);
  const [transcriptFileName, setTranscriptFileName] = useState<string | null>(null);
  const [parsedTranscriptCount, setParsedTranscriptCount] = useState<number>(0);
  const [step, setStep] = useState<"upload" | "map">("upload");
  const [error, setError] = useState<string | null>(null);

  // Load demo flight instantly
  const handleLoadDemo = useCallback(() => {
    const samples = generateDemoFlight();
    const transcript = generateDemoTranscript();
    setData(samples, { callsign: "CACTUS 1549", airport: "KLAX / KSFO" });
    setTranscript(transcript);
  }, [setData, setTranscript]);

  // Handle FDR file drop / select
  const handleFdrFile = useCallback(async (file: File) => {
    setError(null);
    try {
      const buf = await file.arrayBuffer();
      let res: { columns: string[]; rows: Record<string, unknown>[] };
      const nameLower = file.name.toLowerCase();
      if (nameLower.endsWith(".xlsx") || nameLower.endsWith(".xls")) {
        res = parseXlsxBuffer(buf);
      } else if (nameLower.endsWith(".kml") || nameLower.endsWith(".gpx")) {
        res = parseKmlBuffer(buf, file.name);
      } else {
        res = parseCsvBuffer(buf);
      }

      if (res.rows.length === 0) {
        setError("File contains no data rows.");
        return;
      }

      setFdrFileName(file.name);
      setRawColumns(res.columns);
      setRawRows(res.rows);

      const detected = autoDetectMapping(res.columns);
      setMapping(detected);
      setStep("map");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to parse file.");
    }
  }, []);

  // Handle Transcript file drop / select
  const handleTranscriptFile = useCallback(async (file: File) => {
    try {
      const text = await file.text();
      const entries = parseTranscript(text, file.name);
      setTranscript(entries);
      setTranscriptFileName(file.name);
      setParsedTranscriptCount(entries.length);
    } catch (err) {
      console.warn("Transcript parse failed:", err);
    }
  }, [setTranscript]);

  // Finalize mapping and launch simulation
  const handleLaunch = useCallback(() => {
    if (!mapping.lat && !mapping.alt && !mapping.ias) {
      setError("Please map at least Latitude, Altitude, or Airspeed.");
      return;
    }

    const { samples, skippedRows, startEpochMs } = normalizeRows(rawRows, {
      mapping,
      shiftToZero: true,
    });

    if (samples.length === 0) {
      setError("No valid flight samples after applying column mapping.");
      return;
    }

    setData(samples, {
      rawColumns,
      mapping,
      startEpochMs,
      skippedRows,
      callsign: fdrFileName ? fdrFileName.split(".")[0].toUpperCase() : "FLIGHT",
    });
  }, [mapping, rawRows, rawColumns, setData, fdrFileName]);

  return (
    <div
      style={{
        minHeight: "100vh",
        width: "100vw",
        background: "linear-gradient(to bottom, #020617, #0a0e1a)",
        color: "#e5e7eb",
        fontFamily: "monospace",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: 24,
      }}
    >
      <div style={{ maxWidth: 800, width: "100%" }}>
        {/* Title / Header */}
        <div style={{ textAlign: "center", marginBottom: 32 }}>
          <div
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 8,
              padding: "4px 12px",
              background: "rgba(251, 191, 36, 0.1)",
              border: "1px solid rgba(251, 191, 36, 0.3)",
              borderRadius: 20,
              fontSize: 11,
              color: "#fbbf24",
              fontWeight: "bold",
              letterSpacing: 2,
              marginBottom: 12,
            }}
          >
            <Plane size={14} /> FLIGHTREPLAY 3D ENGINE
          </div>
          <h1 style={{ fontSize: 28, fontWeight: "bold", color: "#f3f4f6", margin: "0 0 8px 0" }}>
            Flight Data Replay & Accident Reconstruction
          </h1>
          <p style={{ color: "#9ca3af", fontSize: 13, margin: 0 }}>
            Load FDR telemetry data (CSV / XLSX) & CVR transcripts to launch 3D replay
          </p>
        </div>

        {error && (
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 8,
              padding: "10px 14px",
              background: "rgba(239, 68, 68, 0.15)",
              border: "1px solid #ef4444",
              borderRadius: 6,
              color: "#fca5a5",
              fontSize: 12,
              marginBottom: 20,
            }}
          >
            <AlertCircle size={16} />
            <span>{error}</span>
          </div>
        )}

        {step === "upload" ? (
          <div style={{ display: "grid", gap: 20 }}>
            {/* Quick Demo Launch Card */}
            <Card style={{ background: "#0f172a", borderColor: "#1e293b", color: "#e5e7eb" }}>
              <CardHeader>
                <CardTitle style={{ fontSize: 16, color: "#fbbf24", display: "flex", alignItems: "center", gap: 8 }}>
                  <Sparkles size={18} /> Quick Start — Demo Flight
                </CardTitle>
                <CardDescription style={{ color: "#9ca3af", fontSize: 12 }}>
                  Launch a sample commercial airliner flight (KLAX → KSFO) with full telemetry, ATC transcripts, and phase events.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <Button
                  onClick={handleLoadDemo}
                  style={{
                    width: "100%",
                    background: "#fbbf24",
                    color: "#000",
                    fontWeight: "bold",
                    fontSize: 13,
                    fontFamily: "monospace",
                  }}
                >
                  Load Demo Flight & Start 3D Replay <ArrowRight size={16} style={{ marginLeft: 8 }} />
                </Button>
              </CardContent>
            </Card>

            {/* Custom FDR / CVR File Upload */}
            <Card style={{ background: "#0f172a", borderColor: "#1e293b", color: "#e5e7eb" }}>
              <CardHeader>
                <CardTitle style={{ fontSize: 16, color: "#f3f4f6", display: "flex", alignItems: "center", gap: 8 }}>
                  <Upload size={18} /> Upload Flight Telemetry & Transcript
                </CardTitle>
                <CardDescription style={{ color: "#9ca3af", fontSize: 12 }}>
                  Upload FDR telemetry (CSV or XLSX) and optional CVR transcript (SRT, VTT, or TXT)
                </CardDescription>
              </CardHeader>
              <CardContent style={{ display: "grid", gap: 16 }}>
                {/* FDR Dropzone */}
                <div>
                  <label style={{ fontSize: 12, color: "#9ca3af", display: "block", marginBottom: 6 }}>
                    1. FDR Flight Telemetry File (.csv / .xlsx / .kml / .gpx) *
                  </label>
                  <label
                    style={{
                      display: "flex",
                      flexDirection: "column",
                      alignItems: "center",
                      justifyContent: "center",
                      padding: 24,
                      border: "2px dashed #334155",
                      borderRadius: 8,
                      background: "rgba(15, 23, 42, 0.5)",
                      cursor: "pointer",
                      transition: "border-color 0.2s",
                    }}
                  >
                    <Upload size={24} style={{ color: "#64748b", marginBottom: 8 }} />
                    <span style={{ fontSize: 12, color: "#e2e8f0" }}>
                      {fdrFileName ? fdrFileName : "Click or drag telemetry file here"}
                    </span>
                    <input
                      type="file"
                      accept=".csv,.xlsx,.xls,.kml,.gpx"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) handleFdrFile(file);
                      }}
                      style={{ display: "none" }}
                    />
                  </label>
                </div>

                {/* CVR Dropzone */}
                <div>
                  <label style={{ fontSize: 12, color: "#9ca3af", display: "block", marginBottom: 6 }}>
                    2. CVR Transcript File (.srt / .vtt / .csv / .txt) (Optional)
                  </label>
                  <label
                    style={{
                      display: "flex",
                      flexDirection: "column",
                      alignItems: "center",
                      justifyContent: "center",
                      padding: 18,
                      border: "1px dashed #334155",
                      borderRadius: 8,
                      background: "rgba(15, 23, 42, 0.5)",
                      cursor: "pointer",
                    }}
                  >
                    <FileText size={20} style={{ color: "#64748b", marginBottom: 6 }} />
                    <span style={{ fontSize: 12, color: "#e2e8f0" }}>
                      {transcriptFileName
                        ? `${transcriptFileName} (${parsedTranscriptCount} entries)`
                        : "Click to upload CVR transcript file"}
                    </span>
                    <input
                      type="file"
                      accept=".srt,.vtt,.csv,.txt"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) handleTranscriptFile(file);
                      }}
                      style={{ display: "none" }}
                    />
                  </label>
                </div>
              </CardContent>
            </Card>
          </div>
        ) : (
          /* Step 2: Column Mapping */
          <Card style={{ background: "#0f172a", borderColor: "#1e293b", color: "#e5e7eb" }}>
            <CardHeader>
              <CardTitle style={{ fontSize: 16, color: "#fbbf24", display: "flex", alignItems: "center", gap: 8 }}>
                <CheckCircle2 size={18} /> Map FDR Telemetry Columns ({rawRows.length} rows loaded)
              </CardTitle>
              <CardDescription style={{ color: "#9ca3af", fontSize: 12 }}>
                Confirm or adjust telemetry field mapping for 3D flight reconstruction
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12, maxHeight: 360, overflowY: "auto", paddingRight: 8 }}>
                {CANONICAL_FIELDS.map((field) => (
                  <div key={field.key} style={{ background: "#020617", padding: 8, borderRadius: 6, border: "1px solid #1e293b" }}>
                    <div style={{ display: "flex", justifyContent: "space-between", fontSize: 11, marginBottom: 4 }}>
                      <span style={{ color: field.required ? "#fbbf24" : "#9ca3af", fontWeight: field.required ? "bold" : "normal" }}>
                        {field.label} {field.required && "*"}
                      </span>
                      <span style={{ color: "#64748b", fontSize: 10 }}>{field.unit}</span>
                    </div>
                    <select
                      value={mapping[field.key as keyof ColumnMapping] ?? ""}
                      onChange={(e) => setMapping((prev) => ({ ...prev, [field.key]: e.target.value || undefined }))}
                      style={{
                        width: "100%",
                        background: "#0f172a",
                        color: "#e2e8f0",
                        border: "1px solid #334155",
                        borderRadius: 4,
                        padding: "4px 8px",
                        fontSize: 11,
                        fontFamily: "monospace",
                      }}
                    >
                      <option value="">-- Unmapped --</option>
                      {rawColumns.map((col) => (
                        <option key={col} value={col}>
                          {col}
                        </option>
                      ))}
                    </select>
                  </div>
                ))}
              </div>

              <div style={{ display: "flex", justifyContent: "space-between", marginTop: 20 }}>
                <Button
                  variant="outline"
                  onClick={() => setStep("upload")}
                  style={{ borderColor: "#334155", color: "#9ca3af", fontSize: 12, fontFamily: "monospace" }}
                >
                  Back
                </Button>
                <Button
                  onClick={handleLaunch}
                  style={{ background: "#fbbf24", color: "#000", fontWeight: "bold", fontSize: 13, fontFamily: "monospace" }}
                >
                  Launch 3D Replay <ArrowRight size={16} style={{ marginLeft: 6 }} />
                </Button>
              </div>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}
