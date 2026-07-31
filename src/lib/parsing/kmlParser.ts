import { kml, gpx } from "@tmcw/togeojson";
import { DOMParser } from "@xmldom/xmldom";

export function parseKmlBuffer(buffer: ArrayBuffer, fileName: string): { columns: string[], rows: Record<string, unknown>[] } {
  try {
    const text = new TextDecoder().decode(buffer);
    const parser = new DOMParser();
    const doc = parser.parseFromString(text, "text/xml");
    
    // Check if it's GPX
    let geojson;
    if (fileName.toLowerCase().endsWith(".gpx") || text.includes("<gpx")) {
      geojson = gpx(doc);
    } else {
      geojson = kml(doc);
    }

    const rows: Record<string, unknown>[] = [];
    
    // Flatten GeoJSON features
    if (geojson.features) {
      for (const feature of geojson.features) {
        if (feature.geometry && feature.geometry.type === "LineString") {
          const coords = feature.geometry.coordinates;
          const times = feature.properties?.coordTimes || [];
          
          for (let i = 0; i < coords.length; i++) {
            const pt = coords[i]; // [lon, lat, alt]
            const row: Record<string, unknown> = {
              lon: pt[0],
              lat: pt[1],
            };
            if (pt.length > 2) {
              row.alt = pt[2] * 3.28084; // Convert meters to feet
            }
            if (times[i]) {
              row.timestamp = times[i];
            } else {
              // Synthetic timestamp if missing (assume 1 point per second for replay)
              row.timestamp = i;
            }
            
            // Calculate heading from previous point
            if (i > 0) {
              const prev = coords[i-1];
              const dy = pt[1] - prev[1];
              const dx = Math.cos(Math.PI / 180 * prev[1]) * (pt[0] - prev[0]);
              let hdg = Math.atan2(dx, dy) * 180 / Math.PI;
              if (hdg < 0) hdg += 360;
              row.heading = hdg;
            } else {
              row.heading = 0;
            }
            
            rows.push(row);
          }
        }
      }
    }
    
    // Create column map based on what we found
    const cols = new Set<string>();
    rows.forEach(r => Object.keys(r).forEach(k => cols.add(k)));

    return {
      columns: Array.from(cols),
      rows
    };
  } catch (err) {
    console.error("KML Parse error", err);
    throw new Error("Failed to parse KML/GPX file. Make sure it contains valid track data.");
  }
}
