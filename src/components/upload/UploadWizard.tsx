"use client";

import { useState, useCallback, useRef } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { useFlightDataStore } from "@/store/flightDataStore";
import { usePlaybackStore } from "@/store/playbackStore";
import { parseCsvBuffer } from "@/lib/parsing/csvParser";
import { parseXlsxBuffer } from "@/lib/parsing/xlsxParser";
import { normalizeRows } from "@/lib/parsing/csvParser";
import { autoDetectMapping, CANONICAL_FIELDS } from "@/lib/parsing/columnDetection";
import { parseTranscript } from "@/lib/parsing/transcriptParser";
import { generateDemoFlight, generateDemoTranscript } from "@/lib/demo/demoFlight";
import type { ColumnMapping } from "@/lib/types";
import { Plane, Upload, FileSpreadsheet, FileText, Play, ChevronRight, Loader2, AlertTriangle } from "lucide-react";

type Step = "upload" | "mapping" | "loading";

export function UploadWizard() {
  const [step, setStep] = useState<Step>("upload");
  const [rawColumns, setRawColumns] = useState<string[]>([]);
  const [rawRows, setRawRows] = useState<Record<string, unknown>[]>([]);
  const [mapping, setMapping] = useState<ColumnMapping>({});
  const [flightFileName, setFlightFileName] = useState<string>("");
  const [transcriptFileName, setTranscriptFileName] = useState<string>("");
  const [transcriptText, setTranscriptText] = useState<string>("");
  const [error, setError] = useState<string | null>(null);
  const [warningCount, setWarningCount] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const transcriptInputRef = useRef<HTMLInputElement>(null);
  const { toast } = useToast();
  const setData = useFlightDataStore((s) => s.setData);
  const setTranscript = useFlightDataStore((s) => s.setTranscript);
  const reset = usePlaybackStore((s) => s.reset);

  const handleFile = useCallback(
    async (file: File) => {
      setError(null);
      setWarningCount(0);
      const lower = file.name.toLowerCase();
      try {
        let parsed;
        if (lower.endsWith(".csv")) {
          const buf = await file.arrayBuffer();
          parsed = parseCsvBuffer(buf);
        } else if (lower.endsWith(".xlsx") || lower.endsWith(".xls")) {
          const buf = await file.arrayBuffer();
          parsed = parseXlsxBuffer(buf);
        } else {
          throw new Error(`Unsupported file type: ${file.name}. Please upload .csv, .xlsx, or .xls`);
        }

        if (parsed.rows.length === 0) {
          throw new Error("No data rows found in the file.");
        }

        setRawColumns(parsed.columns);
        setRawRows(parsed.rows);
        setFlightFileName(file.name);
        const detected = autoDetectMapping(parsed.columns);
        setMapping(detected);
        setStep("mapping");

        if (!detected.timestamp) {
          setError("Could not auto-detect a timestamp column. Please map it manually.");
        }
        if (!detected.lat && !detected.alt && !detected.ias) {
          setError(
            (prev) =>
              (prev ?? "") +
              " Could not detect any positional or kinematic columns. Please map them manually.",
          );
        }

        toast({
          title: "File parsed",
          description: `${parsed.rows.length} rows found in ${file.name}. Review the column mapping.`,
        });
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        setError(msg);
        toast({ title: "Parse error", description: msg, variant: "destructive" });
      }
    },
    [toast],
  );

  const handleTranscriptFile = useCallback(
    async (file: File) => {
      try {
        const text = await file.text();
        setTranscriptText(text);
        setTranscriptFileName(file.name);
        toast({
          title: "Transcript loaded",
          description: `${file.name} will be parsed when you generate the simulation.`,
        });
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        toast({ title: "Transcript error", description: msg, variant: "destructive" });
      }
    },
    [toast],
  );

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      setIsDragging(false);
      const file = e.dataTransfer.files?.[0];
      if (file) handleFile(file);
    },
    [handleFile],
  );

  const generateSimulation = useCallback(() => {
    if (!mapping.timestamp) {
      setError("Timestamp column is required.");
      return;
    }
    setStep("loading");

    // Defer heavy work to next tick so the loading UI can render
    setTimeout(() => {
      try {
        const result = normalizeRows(rawRows, { mapping, shiftToZero: true });
        if (result.samples.length === 0) {
          throw new Error("No valid samples after normalization. Check column mapping.");
        }
        setData(result.samples, {
          rawColumns,
          mapping,
          startEpochMs: result.startEpochMs,
          skippedRows: result.skippedRows,
        });
        setWarningCount(result.skippedRows);

        if (transcriptText) {
          const entries = parseTranscript(transcriptText, transcriptFileName);
          // Shift transcript times to flight-relative if needed
          // (If transcript uses absolute UTC that matches flight start, it's already aligned)
          setTranscript(entries);
        } else {
          setTranscript([]);
        }

        reset();
        toast({
          title: "Simulation ready",
          description: `${result.samples.length} samples loaded. ${result.skippedRows} rows skipped.`,
        });
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        setError(msg);
        setStep("mapping");
        toast({ title: "Generation failed", description: msg, variant: "destructive" });
      }
    }, 50);
  }, [mapping, rawRows, rawColumns, transcriptText, transcriptFileName, setData, setTranscript, reset, toast]);

  const loadDemo = useCallback(() => {
    setStep("loading");
    setTimeout(() => {
      const samples = generateDemoFlight();
      const transcript = generateDemoTranscript();
      setData(samples, {
        rawColumns: ["timestamp", "lat", "lon", "alt", "radioAlt", "heading", "pitch", "roll", "ias", "gs", "vs", "flap", "gear", "n1_1", "n1_2", "windDir", "windSpd"],
        mapping: {
          timestamp: "timestamp",
          lat: "lat",
          lon: "lon",
          alt: "alt",
          radioAlt: "radioAlt",
          heading: "heading",
          pitch: "pitch",
          roll: "roll",
          ias: "ias",
          gs: "gs",
          vs: "vs",
          flap: "flap",
          gear: "gear",
          n1_1: "n1_1",
          n1_2: "n1_2",
          windDir: "windDir",
          windSpd: "windSpd",
        },
        airport: "KLAS-KSFO",
        callsign: "Cactus 1549",
      });
      setTranscript(transcript);
      reset();
      toast({
        title: "Demo flight loaded",
        description: "KLAS → KSFO synthetic flight with CVR transcript.",
      });
    }, 50);
  }, [setData, setTranscript, reset, toast]);

  if (step === "loading") {
    return (
      <div
        style={{
          minHeight: "100vh",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          gap: 16,
          background: "#020617",
          color: "#e5e7eb",
          fontFamily: "monospace",
        }}
      >
        <Loader2 size={48} className="animate-spin" style={{ color: "#fbbf24" }} />
        <div style={{ fontSize: 14, color: "#fbbf24" }}>Parsing flight data...</div>
        <div style={{ fontSize: 11, color: "#6b7280" }}>
          Normalizing timestamps, detecting phases & events...
        </div>
      </div>
    );
  }

  if (step === "mapping") {
    return (
      <div
        style={{
          minHeight: "100vh",
          padding: 24,
          background: "#020617",
          color: "#e5e7eb",
          fontFamily: "monospace",
        }}
      >
        <div style={{ maxWidth: 900, margin: "0 auto" }}>
          <div style={{ marginBottom: 16 }}>
            <h2 style={{ fontSize: 18, color: "#fbbf24", marginBottom: 4 }}>
              Map Columns
            </h2>
            <p style={{ fontSize: 12, color: "#9ca3af" }}>
              Auto-detected mapping for <span style={{ color: "#fbbf24" }}>{flightFileName}</span>.
              Adjust if needed, then click Generate Simulation.
            </p>
            {warningCount > 0 && (
              <div
                style={{
                  marginTop: 8,
                  padding: 8,
                  background: "rgba(251, 191, 36, 0.1)",
                  border: "1px solid rgba(251, 191, 36, 0.4)",
                  borderRadius: 4,
                  fontSize: 11,
                  color: "#fbbf24",
                  display: "flex",
                  alignItems: "center",
                  gap: 6,
                }}
              >
                <AlertTriangle size={14} />
                {warningCount} rows will be skipped due to missing/invalid timestamps.
              </div>
            )}
            {error && (
              <div
                style={{
                  marginTop: 8,
                  padding: 8,
                  background: "rgba(239, 68, 68, 0.1)",
                  border: "1px solid rgba(239, 68, 68, 0.4)",
                  borderRadius: 4,
                  fontSize: 11,
                  color: "#ef4444",
                }}
              >
                {error}
              </div>
            )}
          </div>

          <Card
            style={{
              background: "#0a0e14",
              borderColor: "#1f2937",
              padding: 16,
            }}
          >
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "1fr 1fr",
                gap: 12,
              }}
            >
              {CANONICAL_FIELDS.map((f) => {
                const mapped = mapping[f.key];
                return (
                  <div
                    key={f.key}
                    style={{
                      display: "flex",
                      flexDirection: "column",
                      gap: 4,
                    }}
                  >
                    <label
                      style={{
                        fontSize: 11,
                        color: f.required ? "#fbbf24" : "#9ca3af",
                        fontWeight: f.required ? "bold" : "normal",
                      }}
                    >
                      {f.label} {f.required && "*"}
                      {f.unit && (
                        <span style={{ color: "#6b7280", fontWeight: "normal" }}> ({f.unit})</span>
                      )}
                    </label>
                    <Select
                      value={mapped ?? "__none__"}
                      onValueChange={(v) =>
                        setMapping((m) => ({
                          ...m,
                          [f.key]: v === "__none__" ? undefined : v,
                        }))
                      }
                    >
                      <SelectTrigger
                        style={{
                          background: "#020617",
                          borderColor: "#374151",
                          color: mapped ? "#fbbf24" : "#6b7280",
                          fontSize: 11,
                          height: 32,
                        }}
                      >
                        <SelectValue placeholder="— not mapped —" />
                      </SelectTrigger>
                      <SelectContent
                        style={{
                          background: "#0a0e14",
                          borderColor: "#374151",
                          maxHeight: 240,
                        }}
                      >
                        <SelectItem value="__none__">— not mapped —</SelectItem>
                        {rawColumns.map((c) => (
                          <SelectItem key={c} value={c}>
                            {c}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                );
              })}
            </div>
          </Card>

          <div
            style={{
              marginTop: 16,
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              gap: 8,
            }}
          >
            <Button
              variant="ghost"
              onClick={() => setStep("upload")}
              style={{ color: "#9ca3af" }}
            >
              Back
            </Button>
            <Button
              onClick={generateSimulation}
              disabled={!mapping.timestamp}
              style={{
                background: "#fbbf24",
                color: "#000",
                fontWeight: "bold",
              }}
            >
              <Play size={14} />
              Generate Simulation
              <ChevronRight size={14} />
            </Button>
          </div>
        </div>
      </div>
    );
  }

  // Upload step
  return (
    <div
      style={{
        minHeight: "100vh",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        padding: 24,
        background: "linear-gradient(135deg, #020617 0%, #0a0e14 100%)",
        color: "#e5e7eb",
        fontFamily: "monospace",
        position: "relative",
        overflow: "hidden",
      }}
    >
      {/* Decorative grid background */}
      <div
        style={{
          position: "absolute",
          inset: 0,
          backgroundImage:
            "linear-gradient(rgba(251,191,36,0.04) 1px, transparent 1px), linear-gradient(90deg, rgba(251,191,36,0.04) 1px, transparent 1px)",
          backgroundSize: "40px 40px",
          pointerEvents: "none",
        }}
      />

      <div style={{ position: "relative", maxWidth: 720, width: "100%" }}>
        {/* Header */}
        <div style={{ textAlign: "center", marginBottom: 32 }}>
          <div
            style={{
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              width: 80,
              height: 80,
              borderRadius: "50%",
              background: "rgba(251, 191, 36, 0.1)",
              border: "2px solid #fbbf24",
              marginBottom: 16,
            }}
          >
            <Plane size={40} style={{ color: "#fbbf24", transform: "rotate(45deg)" }} />
          </div>
          <h1 style={{ fontSize: 32, fontWeight: "bold", color: "#fbbf24", letterSpacing: 2 }}>
            FLIGHTREPLAY 3D
          </h1>
          <p style={{ fontSize: 13, color: "#9ca3af", marginTop: 8 }}>
            Upload FDR / QAR flight data and CVR transcript to generate a synchronized,
            timestamp-accurate 3D flight simulation.
          </p>
        </div>

        {error && (
          <div
            style={{
              marginBottom: 16,
              padding: 12,
              background: "rgba(239, 68, 68, 0.1)",
              border: "1px solid rgba(239, 68, 68, 0.4)",
              borderRadius: 6,
              fontSize: 12,
              color: "#ef4444",
              display: "flex",
              alignItems: "center",
              gap: 8,
            }}
          >
            <AlertTriangle size={14} />
            {error}
          </div>
        )}

        {/* Upload zones */}
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "1fr 1fr",
            gap: 12,
            marginBottom: 16,
          }}
        >
          {/* Flight data drop zone */}
          <Card
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={handleDrop}
            onClick={() => fileInputRef.current?.click()}
            style={{
              background: isDragging ? "rgba(251, 191, 36, 0.08)" : "#0a0e14",
              borderColor: isDragging ? "#fbbf24" : "#1f2937",
              borderStyle: "dashed",
              borderWidth: 2,
              cursor: "pointer",
              padding: 24,
              textAlign: "center",
              transition: "all 0.2s",
            }}
          >
            <FileSpreadsheet size={36} style={{ color: "#fbbf24", margin: "0 auto 8px" }} />
            <div style={{ fontSize: 13, color: "#fbbf24", fontWeight: "bold" }}>
              Flight Data
            </div>
            <div style={{ fontSize: 10, color: "#9ca3af", marginTop: 4 }}>
              Drop .csv / .xlsx here or click to browse
            </div>
            {flightFileName && (
              <div
                style={{
                  marginTop: 8,
                  padding: "4px 8px",
                  background: "rgba(52, 211, 153, 0.1)",
                  border: "1px solid #34d399",
                  borderRadius: 3,
                  fontSize: 10,
                  color: "#34d399",
                }}
              >
                ✓ {flightFileName}
              </div>
            )}
          </Card>

          {/* Transcript drop zone */}
          <Card
            onClick={() => transcriptInputRef.current?.click()}
            style={{
              background: "#0a0e14",
              borderColor: "#1f2937",
              borderStyle: "dashed",
              borderWidth: 2,
              cursor: "pointer",
              padding: 24,
              textAlign: "center",
              transition: "all 0.2s",
            }}
          >
            <FileText size={36} style={{ color: "#a78bfa", margin: "0 auto 8px" }} />
            <div style={{ fontSize: 13, color: "#a78bfa", fontWeight: "bold" }}>
              CVR / ATC Transcript
            </div>
            <div style={{ fontSize: 10, color: "#9ca3af", marginTop: 4 }}>
              .srt / .vtt / .csv / .txt (optional)
            </div>
            {transcriptFileName && (
              <div
                style={{
                  marginTop: 8,
                  padding: "4px 8px",
                  background: "rgba(52, 211, 153, 0.1)",
                  border: "1px solid #34d399",
                  borderRadius: 3,
                  fontSize: 10,
                  color: "#34d399",
                }}
              >
                ✓ {transcriptFileName}
              </div>
            )}
          </Card>
        </div>

        {/* Actions */}
        <div style={{ display: "flex", gap: 8 }}>
          <Button
            onClick={loadDemo}
            variant="outline"
            style={{
              flex: 1,
              background: "transparent",
              borderColor: "#374151",
              color: "#e5e7eb",
              height: 44,
            }}
          >
            <Plane size={16} />
            Load Demo Flight (KLAS → KSFO)
          </Button>
          <Button
            onClick={() => flightFileName && setStep("mapping")}
            disabled={!flightFileName}
            style={{
              flex: 1,
              background: flightFileName ? "#fbbf24" : "#1f2937",
              color: flightFileName ? "#000" : "#6b7280",
              height: 44,
              fontWeight: "bold",
            }}
          >
            <Upload size={16} />
            Continue
          </Button>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept=".csv,.xlsx,.xls"
          style={{ display: "none" }}
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) handleFile(f);
            e.target.value = "";
          }}
        />
        <input
          ref={transcriptInputRef}
          type="file"
          accept=".csv,.srt,.vtt,.txt"
          style={{ display: "none" }}
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) handleTranscriptFile(f);
            e.target.value = "";
          }}
        />

        {/* Feature list */}
        <div
          style={{
            marginTop: 24,
            padding: 12,
            background: "rgba(251, 191, 36, 0.05)",
            border: "1px solid rgba(251, 191, 36, 0.2)",
            borderRadius: 6,
            fontSize: 10,
            color: "#9ca3af",
            lineHeight: 1.6,
          }}
        >
          <div style={{ color: "#fbbf24", fontWeight: "bold", marginBottom: 4 }}>
            Supported features:
          </div>
          • 3D georeferenced flight path with realistic aircraft model
          <br />
          • Glass-cockpit PFD (ADI, airspeed/altitude tapes, heading, N1 gauges)
          <br />
          • Synchronized strip charts with phase bands and event markers
          <br />
          • ATC/CVR transcript overlay with click-to-seek
          <br />
          • Playback controls (0.25×–16×), scrubbing, event jumps
          <br />• 100% client-side — your flight data never leaves the browser
        </div>
      </div>
    </div>
  );
}
