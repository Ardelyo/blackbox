import type { FlightSample } from "../types";

/** Conversion: 1 foot = 0.3048 meters. Aviation data uses feet for altitude. */
const FT_TO_M = 0.3048;

/**
 * Local ENU (East-North-Up) coordinate converter.
 *
 * Anchors the flight at the first sample's lat/lon and converts all subsequent
 * lat/lon/alt to local meters. This gives a flat Cartesian scene for Three.js
 * that preserves real-world distances and headings, without needing Cesium's
 * full globe.
 *
 * Altitude is converted from feet to meters so that all scene units are
 * consistent (the aircraft model is sized in meters — A320 ~35m wingspan).
 *
 * For flights spanning > ~500 km this approximation starts to break down, but
 * for replay visualization it is more than sufficient.
 */
export class LocalFrame {
  readonly originLat: number;
  readonly originLon: number;
  readonly originAlt: number;
  private readonly cosLat: number;

  constructor(samples: FlightSample[]) {
    if (samples.length === 0) {
      this.originLat = 0;
      this.originLon = 0;
      this.originAlt = 0;
    } else {
      // Use first sample with valid lat/lon
      const first = samples.find((s) => !isNaN(s.lat) && !isNaN(s.lon)) ?? samples[0];
      this.originLat = first.lat;
      this.originLon = first.lon;
      this.originAlt = isNaN(first.alt) ? 0 : first.alt;
    }
    this.cosLat = Math.cos((this.originLat * Math.PI) / 180);
  }

  /** Convert lat/lon/alt (alt in feet) to local ENU coordinates in meters. */
  toLocal(lat: number, lon: number, alt: number): [number, number, number] {
    if (isNaN(lat) || isNaN(lon)) {
      return [0, isNaN(alt) ? 0 : (alt - this.originAlt) * FT_TO_M, 0];
    }
    const dLat = (lat - this.originLat) * Math.PI / 180;
    const dLon = (lon - this.originLon) * Math.PI / 180;
    // Earth radius in meters
    const R = 6378137;
    const east = R * dLon * this.cosLat;
    const north = R * dLat;
    // Convert altitude from feet to meters so units are consistent with x/z
    const up = (isNaN(alt) ? 0 : alt - this.originAlt) * FT_TO_M;
    // Three.js: x = east, y = up, z = south (so north is -z, standard right-handed)
    return [east, up, -north];
  }

  /** Bounding box of the entire flight in local coords (meters). */
  bounds(samples: FlightSample[]): {
    min: [number, number, number];
    max: [number, number, number];
  } {
    let min: [number, number, number] = [Infinity, Infinity, Infinity];
    let max: [number, number, number] = [-Infinity, -Infinity, -Infinity];
    for (const s of samples) {
      if (isNaN(s.lat) || isNaN(s.lon)) continue;
      const [x, y, z] = this.toLocal(s.lat, s.lon, s.alt);
      if (x < min[0]) min[0] = x;
      if (y < min[1]) min[1] = y;
      if (z < min[2]) min[2] = z;
      if (x > max[0]) max[0] = x;
      if (y > max[1]) max[1] = y;
      if (z > max[2]) max[2] = z;
    }
    if (!isFinite(min[0])) {
      min = [0, 0, 0];
      max = [0, 0, 0];
    }
    return { min, max };
  }
}
