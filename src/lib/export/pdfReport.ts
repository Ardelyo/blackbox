import { jsPDF } from "jspdf";
import type { FlightData, FlightSample } from "@/lib/types";

export function generatePdfReport(data: FlightData, samples: FlightSample[]) {
  const doc = new jsPDF();

  // Title
  doc.setFont("courier", "bold");
  doc.setFontSize(18);
  doc.text("FLIGHT REPLAY 3D - INVESTIGATION REPORT", 14, 20);

  // Flight Info
  doc.setFontSize(10);
  doc.setFont("courier", "normal");
  doc.text(`CALLSIGN: ${data.callsign || "UNKNOWN"}`, 14, 30);
  doc.text(`ROUTE / AIRPORT: ${data.airport || "N/A"}`, 14, 36);
  doc.text(`DURATION: ${Math.floor(data.duration / 60)}m ${Math.floor(data.duration % 60)}s`, 14, 42);
  doc.text(`SAMPLES LOADED: ${samples.length}`, 14, 48);
  doc.text(`REPORT GENERATED: ${new Date().toISOString()}`, 14, 54);

  // Line
  doc.setLineWidth(0.5);
  doc.line(14, 60, 196, 60);

  // Detected Events
  doc.setFont("courier", "bold");
  doc.setFontSize(12);
  doc.text("SIGNIFICANT EVENTS & PHASES", 14, 70);

  let y = 80;
  doc.setFontSize(9);
  doc.setFont("courier", "normal");

  if (data.events && data.events.length > 0) {
    data.events.forEach((ev) => {
      if (y > 270) {
        doc.addPage();
        y = 20;
      }
      const timeStr = `${Math.floor(ev.t / 60)}m ${Math.floor(ev.t % 60)}s`;
      doc.text(`[${timeStr}] ${ev.severity.toUpperCase()}: ${ev.label}`, 14, y);
      y += 6;
    });
  } else {
    doc.text("No specific automated events detected.", 14, y);
    y += 10;
  }

  y += 10;
  doc.setFont("courier", "bold");
  doc.setFontSize(12);
  doc.text("FLIGHT PHASES SUMMARY", 14, y);
  y += 10;

  doc.setFontSize(9);
  doc.setFont("courier", "normal");
  if (data.phases && data.phases.length > 0) {
    data.phases.forEach((p) => {
      if (y > 270) {
        doc.addPage();
        y = 20;
      }
      const startStr = `${Math.floor(p.start / 60)}m ${Math.floor(p.start % 60)}s`;
      const endStr = `${Math.floor(p.end / 60)}m ${Math.floor(p.end % 60)}s`;
      doc.text(`${startStr} - ${endStr}: ${p.label} (${p.kind})`, 14, y);
      y += 6;
    });
  }

  // Save the PDF
  doc.save(`flight-report-${data.callsign || "investigation"}.pdf`);
}
