import * as THREE from "three";
import { getTileUrl } from "./tiles";

export const MAPBOX_ACCESS_TOKEN = process.env.NEXT_PUBLIC_MAPBOX_TOKEN || "";

const textureLoader = new THREE.TextureLoader();

export async function loadElevationTexture(x: number, y: number, z: number): Promise<THREE.DataTexture | null> {
  const url = getTileUrl(x, y, z, "elevation");
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.src = url;
    img.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = 256;
      canvas.height = 256;
      const ctx = canvas.getContext("2d");
      if (!ctx) return resolve(null);
      ctx.drawImage(img, 0, 0);
      const imgData = ctx.getImageData(0, 0, 256, 256);
      const data = new Float32Array(256 * 256);
      for (let i = 0; i < 256 * 256; i++) {
        const r = imgData.data[i * 4];
        const g = imgData.data[i * 4 + 1];
        const b = imgData.data[i * 4 + 2];
        let height = 0;
        if (MAPBOX_ACCESS_TOKEN) {
          // Mapbox Terrain-RGB format: h = -10000 + ((R * 256 * 256 + G * 256 + B) * 0.1)
          height = -10000 + ((r * 256 * 256 + g * 256 + b) * 0.1);
        } else {
          // AWS Terrarium format: h = (R * 256 + G + B / 256) - 32768
          height = (r * 256 + g + b / 256) - 32768;
        }
        data[i] = height; // raw height in meters
      }
      const tex = new THREE.DataTexture(data, 256, 256, THREE.RedFormat, THREE.FloatType);
      tex.needsUpdate = true;
      resolve(tex);
    };
    img.onerror = () => {
      // Return flat tile on error
      const data = new Float32Array(256 * 256).fill(0);
      const tex = new THREE.DataTexture(data, 256, 256, THREE.RedFormat, THREE.FloatType);
      tex.needsUpdate = true;
      resolve(tex);
    };
  });
}

export async function loadSatelliteTexture(x: number, y: number, z: number): Promise<THREE.Texture> {
  const url = getTileUrl(x, y, z, "satellite");
  return new Promise((resolve) => {
    textureLoader.load(
      url,
      (tex) => {
        tex.colorSpace = THREE.SRGBColorSpace;
        resolve(tex);
      },
      undefined,
      () => {
        const t = new THREE.Texture();
        resolve(t);
      }
    );
  });
}
