/* ---------- THE SHEET'S PROJECTION ----------
   Web Mercator, re-centered on the search point and scaled so one unit is one
   mile there (x east, y south). Mercator because the terrain and map tiles
   come that way, so the ground lines up under the trails at any zoom. */

const R_MI = 3958.8; // same earth as geo.ts haversineMi
const RAD = Math.PI / 180;

const mercU = (lon: number) => (lon + 180) / 360;
const mercV = (lat: number) => 0.5 - Math.log(Math.tan(Math.PI / 4 + (lat * RAD) / 2)) / (2 * Math.PI);

export interface Sheet {
  /** miles around the whole world at this sheet's scale: tile math needs it */
  worldMi: number;
  u0: number; v0: number;
  x: (lon: number) => number;
  y: (lat: number) => number;
}

export function sheetAt(lat: number, lon: number): Sheet {
  const worldMi = 2 * Math.PI * R_MI * Math.cos(lat * RAD);
  const u0 = mercU(lon), v0 = mercV(lat);
  return { worldMi, u0, v0, x: (lo) => (mercU(lo) - u0) * worldMi, y: (la) => (mercV(la) - v0) * worldMi };
}

/** A true circle of `mi` straight-line miles, as [lat, lon] points clockwise from north. */
export function ringPoints(lat: number, lon: number, mi: number, n: number): [number, number][] {
  const d = mi / R_MI, la = lat * RAD;
  return Array.from({ length: n }, (_, i) => {
    const b = (i / n) * 2 * Math.PI;
    const la2 = Math.asin(Math.sin(la) * Math.cos(d) + Math.cos(la) * Math.sin(d) * Math.cos(b));
    const lo2 = lon * RAD + Math.atan2(Math.sin(b) * Math.sin(d) * Math.cos(la), Math.cos(d) - Math.sin(la) * Math.sin(la2));
    return [la2 / RAD, lo2 / RAD];
  });
}

/** The closest levels the map services have: features (OpenFreeMap) and elevations (Terrain Tiles). */
export const FEATURES_MAX_Z = 14, TERRAIN_MAX_Z = 13;

export interface View { cx: number; cy: number; k: number }
export interface TileRange { z: number; x0: number; x1: number; y0: number; y1: number }

/** Zoom level at which one tile is `tilePx` pixels wide in this view. */
export const zoomFor = (sheet: Sheet, k: number, tilePx: number) => Math.log2((sheet.worldMi * k) / tilePx);

/* The search point is told to map services rounded to 0.01 degrees and no finer
   (docs/DISCOVERY.md). Tiles keep that promise: the window asked for is centered
   on a rounded point and padded by half a step, so which tiles are fetched says
   nothing the rounded point wouldn't. */
const STEP = 0.01 / 360;

/** The tiles that cover a w by h pixel window of this view at level z. */
export function tilesFor(sheet: Sheet, view: View, w: number, h: number, z: number): TileRange {
  const n = 2 ** z;
  const u = Math.round((sheet.u0 + view.cx / sheet.worldMi) / STEP) * STEP;
  const v = Math.round((sheet.v0 + view.cy / sheet.worldMi) / STEP) * STEP;
  const hu = w / 2 / view.k / sheet.worldMi + STEP / 2, hv = h / 2 / view.k / sheet.worldMi + STEP / 2;
  const clamp = (t: number) => Math.max(0, Math.min(n - 1, Math.floor(t)));
  return { z, x0: clamp((u - hu) * n), x1: clamp((u + hu) * n), y0: clamp((v - hv) * n), y1: clamp((v + hv) * n) };
}

export const tileKeys = (r: TileRange) => {
  const out: { x: number; y: number }[] = [];
  for (let y = r.y0; y <= r.y1; y++) for (let x = r.x0; x <= r.x1; x++) out.push({ x, y });
  return out;
};
