import { MAPBOX_ACCESS_TOKEN } from "./loader";

export function lon2tile(lon: number, zoom: number): number {
  return Math.floor(((lon + 180) / 360) * Math.pow(2, zoom));
}

export function lat2tile(lat: number, zoom: number): number {
  return Math.floor(
    ((1 - Math.log(Math.tan((lat * Math.PI) / 180) + 1 / Math.cos((lat * Math.PI) / 180)) / Math.PI) / 2) *
      Math.pow(2, zoom)
  );
}

export function tile2lon(x: number, z: number): number {
  return (x / Math.pow(2, z)) * 360 - 180;
}

export function tile2lat(y: number, z: number): number {
  const n = Math.PI - (2 * Math.PI * y) / Math.pow(2, z);
  return (180 / Math.PI) * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n)));
}

export function getTileBounds(x: number, y: number, z: number) {
  const west = tile2lon(x, z);
  const north = tile2lat(y, z);
  const east = tile2lon(x + 1, z);
  const south = tile2lat(y + 1, z);
  return { north, south, east, west };
}

export function getTileUrl(x: number, y: number, z: number, type: "satellite" | "elevation"): string {
  if (type === "satellite") {
    if (MAPBOX_ACCESS_TOKEN) {
      return `https://api.mapbox.com/v4/mapbox.satellite/${z}/${x}/${y}@2x.webp?access_token=${MAPBOX_ACCESS_TOKEN}`;
    }
    // Fallback: Esri World Imagery
    return `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${z}/${y}/${x}`;
  } else {
    if (MAPBOX_ACCESS_TOKEN) {
      // Mapbox Terrain-RGB
      return `https://api.mapbox.com/v4/mapbox.terrain-rgb/${z}/${x}/${y}.pngraw?access_token=${MAPBOX_ACCESS_TOKEN}`;
    }
    // Fallback: AWS terrarium
    return `https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${z}/${x}/${y}.png`;
  }
}
