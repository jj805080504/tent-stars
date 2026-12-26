import lpGridRaw from "@/data/korea-lp-grid.json";

export interface LightPollutionSample {
  ratio: number; // artificial skyglow / natural sky brightness
  mpsas: number; // zenith sky brightness in mag/arcsec^2
  bortle: number; // 1..9 estimated Bortle class
  inKoreaBounds: boolean;
}

let decoded2025: Uint16Array | null = null;
let decoded2016: Uint16Array | null = null;

function decodeB64Uint16(b64: string): Uint16Array {
  let bytes: Uint8Array;
  if (typeof Buffer !== "undefined") {
    bytes = Uint8Array.from(Buffer.from(b64, "base64"));
  } else {
    const bin = atob(b64);
    bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  }
  const out = new Uint16Array(bytes.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = bytes[i * 2] | (bytes[i * 2 + 1] << 8);
  }
  return out;
}

export function mpsasToBortle(mpsas: number): number {
  if (mpsas >= 21.99) return 1;
  if (mpsas >= 21.89) return 2;
  if (mpsas >= 21.69) return 3;
  if (mpsas >= 20.49) return 4;
  if (mpsas >= 19.5) return 5;
  if (mpsas >= 18.94) return 6;
  if (mpsas >= 18.38) return 7;
  if (mpsas >= 17.8) return 8;
  return 9;
}

/**
 * Sample David Lorenz (2025 / 2016) NASA VIIRS-derived zenith sky brightness
 * at ANY coordinate in South Korea (33.0..38.8N, 124.5..129.95E) directly on-device.
 */
export function sampleKoreaLightPollution(
  lat: number,
  lon: number,
  year: 2025 | 2016 = 2025
): LightPollutionSample {
  const { lat_min, lat_max, lon_min, lon_max, step_deg, rows, cols, offset } = lpGridRaw;
  const inKoreaBounds = lat >= lat_min && lat <= lat_max && lon >= lon_min && lon <= lon_max;
  const clat = Math.max(lat_min, Math.min(lat_max, lat));
  const clon = Math.max(lon_min, Math.min(lon_max, lon));

  if (!decoded2025) decoded2025 = decodeB64Uint16(lpGridRaw.grid2025_b64);
  if (!decoded2016) decoded2016 = decodeB64Uint16(lpGridRaw.grid2016_b64);
  const grid = year === 2025 ? decoded2025 : decoded2016;

  const r = Math.max(0, Math.min(rows - 1, Math.round((clat - lat_min) / step_deg)));
  const c = Math.max(0, Math.min(cols - 1, Math.round((clon - lon_min) / step_deg)));
  const comp = grid[r * cols + c] - offset;

  const ratio = Math.max(0, (5.0 / 195.0) * (Math.exp(0.0195 * comp) - 1.0));
  const mpsas = 22.0 - (5.0 * Math.log(1.0 + ratio)) / Math.log(100.0);

  return {
    ratio: Math.round(ratio * 1000) / 1000,
    mpsas: Math.round(mpsas * 100) / 100,
    bortle: mpsasToBortle(mpsas),
    inKoreaBounds,
  };
}
