/* ---------- REAL TERRAIN ----------
   Elevation tiles in, hill shading and contour lines out, all worked out on
   the phone. Source: Terrain Tiles on AWS Open Data (Mapzen's compilation of
   USGS 3DEP, SRTM and others), keyless, "terrarium" PNGs that pack an
   elevation in meters into each pixel's red, green and blue.

   The PNG is decoded here instead of being drawn to a canvas and read back:
   Safari and Brave add noise to canvas readback to stop fingerprinting, and
   one step of noise in the red channel is a 256 m cliff. */
import type { TileRange } from "./sheet";
import { TERRAIN_MAX_Z, tileKeys } from "./sheet";
import { keptTile } from "./kept";
import { pull } from "./pull";

export const TERRAIN_URL = "https://s3.amazonaws.com/elevation-tiles-prod/terrarium";
const N = 256;
const FT = 3.28084;

/** 8-bit RGB, non-interlaced PNG to raw pixels: the only kind the terrain tiles use. */
export async function decodePng(buf: ArrayBuffer): Promise<{ w: number; h: number; rgb: Uint8Array }> {
  const dv = new DataView(buf), bytes = new Uint8Array(buf);
  if (dv.getUint32(0) !== 0x89504e47) throw new Error("not a png");
  let w = 0, h = 0;
  const idat: Uint8Array[] = [];
  for (let p = 8; p + 8 <= buf.byteLength;) {
    const len = dv.getUint32(p), type = dv.getUint32(p + 4), at = p + 8;
    if (type === 0x49484452) {
      w = dv.getUint32(at); h = dv.getUint32(at + 4);
      if (bytes[at + 8] !== 8 || bytes[at + 9] !== 2 || bytes[at + 12] !== 0) throw new Error("unexpected png format");
    } else if (type === 0x49444154) idat.push(bytes.subarray(at, at + len));
    else if (type === 0x49454e44) break;
    p = at + len + 4;
  }
  const stream = new Blob(idat as BlobPart[]).stream().pipeThrough(new DecompressionStream("deflate"));
  const raw = new Uint8Array(await new Response(stream).arrayBuffer());
  const stride = w * 3, rgb = new Uint8Array(stride * h);
  if (raw.length < (stride + 1) * h) throw new Error("short png");
  for (let y = 0; y < h; y++) {
    const f = raw[y * (stride + 1)], src = y * (stride + 1) + 1, row = y * stride;
    for (let i = 0; i < stride; i++) {
      const a = i >= 3 ? rgb[row + i - 3] : 0, b = y ? rgb[row + i - stride] : 0, c = i >= 3 && y ? rgb[row + i - stride - 3] : 0;
      let add = 0;
      if (f === 1) add = a;
      else if (f === 2) add = b;
      else if (f === 3) add = (a + b) >> 1;
      else if (f === 4) {
        const q = a + b - c, pa = Math.abs(q - a), pb = Math.abs(q - b), pc = Math.abs(q - c);
        add = pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      }
      rgb[row + i] = raw[src + i] + add;
    }
  }
  return { w, h, rgb };
}

/** One tile's bytes, straight from the service. */
export const loadTerrain = (z: number, x: number, y: number, stop?: AbortSignal): Promise<ArrayBuffer> => pull(`${TERRAIN_URL}/${z}/${x}/${y}.png`, stop);

/** One tile's elevations in feet, row by row from the northwest corner. From a saved area if it's there. */
export const fetchHeights = async (z: number, x: number, y: number): Promise<Float32Array> =>
  heightsOf((await keptTile("t", z, x, y)) ?? (await loadTerrain(z, x, y)));

async function heightsOf(png: ArrayBuffer): Promise<Float32Array> {
  const { w, h, rgb } = await decodePng(png);
  if (w !== N || h !== N) throw new Error("unexpected tile size");
  const out = new Float32Array(N * N);
  for (let i = 0; i < out.length; i++) out[i] = (rgb[i * 3] * 256 + rgb[i * 3 + 1] + rgb[i * 3 + 2] / 256 - 32768) * FT;
  return out;
}

export interface Grid { w: number; h: number; ft: Float32Array }

/** Stitches tiles into one grid, so shading and contours run across tile edges. Missing tiles are NaN. */
export function stitch(range: TileRange, tiles: Map<string, Float32Array>): Grid {
  const w = (range.x1 - range.x0 + 1) * N, h = (range.y1 - range.y0 + 1) * N;
  const ft = new Float32Array(w * h).fill(NaN);
  for (const { x, y } of tileKeys(range)) {
    const t = tiles.get(`${range.z}/${x}/${y}`);
    if (!t) continue;
    const ox = (x - range.x0) * N, oy = (y - range.y0) * N;
    for (let r = 0; r < N; r++) ft.set(t.subarray(r * N, (r + 1) * N), (oy + r) * w + ox);
  }
  return { w, h, ft };
}

/** Small binomial blur: takes out buildings and survey noise so contours read as land. */
export function smooth(g: Grid, passes = 2): Grid {
  let a = g.ft;
  const { w, h } = g;
  for (let n = 0; n < passes; n++) for (const step of [1, w]) {
    const b = new Float32Array(a.length);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x;
      const edge = step === 1 ? x === 0 || x === w - 1 : y === 0 || y === h - 1;
      const v = edge ? a[i] : (a[i - step] + 2 * a[i] + a[i + step]) / 4;
      b[i] = Number.isNaN(v) ? a[i] : v; // beside a missing tile, keep the reading as it is
    }
    a = b;
  }
  return { w, h, ft: a };
}

/** Light from the northwest, the mapmaker's convention. -1 full shade, 0 level ground, 1 full light. */
export function shade(g: Grid, cellFt: number, exaggerate: number): Float32Array {
  const { w, h, ft } = g;
  const out = new Float32Array(w * h);
  const s = exaggerate / (2 * cellFt);
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const i = y * w + x;
    const gx = (ft[i + 1] - ft[i - 1]) * s, gy = (ft[i + w] - ft[i - w]) * s;
    const lit = (gx + gy) / Math.sqrt(1 + gx * gx + gy * gy); // uphill toward the southeast faces the light
    out[i] = Number.isNaN(lit) ? 0 : Math.tanh(lit * 1.15);
  }
  for (let x = 0; x < w; x++) { out[x] = out[w + x]; out[(h - 1) * w + x] = out[(h - 2) * w + x]; }
  for (let y = 0; y < h; y++) { out[y * w] = out[y * w + 1]; out[y * w + w - 1] = out[y * w + w - 2]; }
  return out;
}

/** Shading as see-through ink: warm shadow, light paper. RGBA pixels. */
export function shadePixels(shades: Float32Array): Uint8ClampedArray {
  const out = new Uint8ClampedArray(shades.length * 4);
  for (let i = 0; i < shades.length; i++) {
    const s = shades[i], o = i * 4;
    if (s < 0) { out[o] = 92; out[o + 1] = 70; out[o + 2] = 42; out[o + 3] = Math.min(150, -s * 165); }
    else { out[o] = 255; out[o + 1] = 252; out[o + 2] = 238; out[o + 3] = Math.min(150, s * 150); }
  }
  return out;
}

const INTERVALS = [10, 20, 40, 80, 100, 200, 400, 500, 1000];

/**
 * Contour interval for the part of the grid on show (x0..x1, y0..y1 in cells): the
 * tightest standard one that keeps the sheet readable. The interval already in use
 * stays while it still suits, so a small pan doesn't redraw every line.
 */
export function intervalFor(g: Grid, win: { x0: number; y0: number; x1: number; y1: number }, inUse = 0, maxLines = 22): number {
  const s: number[] = [];
  const x0 = Math.max(0, Math.floor(win.x0)), x1 = Math.min(g.w, Math.ceil(win.x1)), y0 = Math.max(0, Math.floor(win.y0)), y1 = Math.min(g.h, Math.ceil(win.y1));
  const step = Math.max(1, Math.floor(Math.max(x1 - x0, y1 - y0) / 60));
  for (let y = y0; y < y1; y += step) for (let x = x0; x < x1; x += step) { const v = g.ft[y * g.w + x]; if (!Number.isNaN(v)) s.push(v); }
  if (!s.length) return 0;
  s.sort((a, b) => a - b);
  const relief = s[Math.floor(s.length * 0.98)] - s[Math.floor(s.length * 0.02)];
  if (inUse && relief / inUse <= maxLines * 1.3 && relief / inUse >= maxLines / 4) return inUse;
  return INTERVALS.find((n) => relief / n <= maxLines) ?? INTERVALS[INTERVALS.length - 1];
}

export interface Contour { ft: number; index: boolean; pts: Float32Array; closed: boolean }

/** Marching squares, chained into lines. Points are in grid cells (pixel centers), every fifth line is an index contour. */
export function contours(g: Grid, interval: number, minPts = 14): Contour[] {
  if (!interval) return [];
  const { w, h, ft } = g;
  /* a crossing is named by the grid edge it sits on: 2*i for the edge right of node i, 2*i+1 for the edge below it */
  const levels = new Map<number, Map<number, number[]>>();
  const link = (lv: number, a: number, b: number) => {
    let m = levels.get(lv);
    if (!m) levels.set(lv, (m = new Map()));
    const A = m.get(a), B = m.get(b);
    if (A) A.push(b); else m.set(a, [b]);
    if (B) B.push(a); else m.set(b, [a]);
  };
  for (let y = 0; y < h - 1; y++) for (let x = 0; x < w - 1; x++) {
    const i = y * w + x;
    const a = ft[i], b = ft[i + 1], c = ft[i + w + 1], d = ft[i + w];
    const lo = Math.min(a, b, c, d), hi = Math.max(a, b, c, d);
    if (!(hi - lo < 1e6)) continue; // a missing corner
    for (let n = Math.floor(lo / interval) + 1; n * interval <= hi; n++) {
      const L = n * interval;
      const top = 2 * i, left = 2 * i + 1, right = 2 * (i + 1) + 1, bottom = 2 * (i + w);
      const code = (a >= L ? 8 : 0) | (b >= L ? 4 : 0) | (c >= L ? 2 : 0) | (d >= L ? 1 : 0);
      switch (code) {
        case 1: case 14: link(n, left, bottom); break;
        case 2: case 13: link(n, bottom, right); break;
        case 3: case 12: link(n, left, right); break;
        case 4: case 11: link(n, top, right); break;
        case 6: case 9: link(n, top, bottom); break;
        case 7: case 8: link(n, left, top); break;
        case 5: case 10: {
          const up = (a + b + c + d) / 4 >= L;
          if ((code === 5) === up) { link(n, left, top); link(n, bottom, right); } else { link(n, left, bottom); link(n, top, right); }
          break;
        }
      }
    }
  }
  const out: Contour[] = [];
  for (const [n, m] of levels) {
    const L = n * interval;
    const at = (e: number, to: number[]) => {
      const i = e >> 1, j = e & 1 ? i + w : i + 1;
      const t = (L - ft[i]) / (ft[j] - ft[i] || 1);
      to.push((i % w) + (e & 1 ? 0 : t), Math.floor(i / w) + (e & 1 ? t : 0));
    };
    const seen = new Set<number>();
    const walk = (from: number) => {
      const pts: number[] = [];
      let prev = -1, cur = from, closed = false;
      for (;;) {
        seen.add(cur); at(cur, pts);
        const nb = m.get(cur)!;
        const next = nb.find((q) => q !== prev && !seen.has(q));
        if (next === undefined) { closed = pts.length > 6 && nb.includes(from) && prev !== from; break; }
        prev = cur; cur = next;
      }
      if (pts.length / 2 >= minPts) out.push({ ft: L, index: n % 5 === 0, pts: Float32Array.from(pts), closed });
    };
    for (const [e, nb] of m) if (nb.length === 1 && !seen.has(e)) walk(e); // open lines first, from an end
    for (const e of m.keys()) if (!seen.has(e)) walk(e);
  }
  return out;
}

export interface ContourLabel { x: number; y: number; a: number; ft: number }

/** Spots to print heights: along the index lines, every so often, where the line runs straightest. */
export function contourLabels(lines: Contour[]): ContourLabel[] {
  const out: ContourLabel[] = [];
  const R = 9, STEP = 150;
  for (const c of lines) {
    if (!c.index) continue;
    const n = c.pts.length / 2;
    for (let from = R; from + R < n; from += STEP) {
      let best = -1, bend = 1.12;
      for (let i = from; i < Math.min(from + STEP * 0.7, n - R); i += 3) {
        let run = 0;
        for (let j = i - R + 1; j <= i + R; j++) run += Math.hypot(c.pts[j * 2] - c.pts[j * 2 - 2], c.pts[j * 2 + 1] - c.pts[j * 2 - 1]);
        const chord = Math.hypot(c.pts[(i + R) * 2] - c.pts[(i - R) * 2], c.pts[(i + R) * 2 + 1] - c.pts[(i - R) * 2 + 1]);
        const b = run / (chord || 0.01);
        if (b < bend) { bend = b; best = i; }
      }
      if (best < 0) continue;
      let a = Math.atan2(c.pts[(best + R) * 2 + 1] - c.pts[(best - R) * 2 + 1], c.pts[(best + R) * 2] - c.pts[(best - R) * 2]);
      if (a > Math.PI / 2) a -= Math.PI; else if (a < -Math.PI / 2) a += Math.PI;
      out.push({ x: c.pts[best * 2], y: c.pts[best * 2 + 1], a, ft: c.ft });
    }
  }
  return out;
}

/** Elevations in meters along a line, read from saved terrain. Null unless every point has a saved square under it. */
export async function keptElevations(pts: [number, number][]): Promise<number[] | null> {
  if (!pts.length) return null;
  const squares = new Map<string, Promise<Float32Array | null>>();
  const at = async (lat: number, lon: number): Promise<number | null> => {
    const u = (lon + 180) / 360, v = 0.5 - Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360)) / (2 * Math.PI);
    for (let z = TERRAIN_MAX_Z; z >= 11; z--) { // wider squares are too coarse to add up a climb
      const px = u * 2 ** z, py = v * 2 ** z, x = Math.floor(px), y = Math.floor(py), key = `${z}/${x}/${y}`;
      if (!squares.has(key)) squares.set(key, keptTile("t", z, x, y).then((b) => (b ? heightsOf(b) : null)).catch(() => null));
      const h = await squares.get(key);
      if (h) return h[Math.floor((py - y) * N) * N + Math.floor((px - x) * N)] / FT;
    }
    return null;
  };
  const out = await Promise.all(pts.map(([la, lo]) => at(la, lo)));
  return out.every((m): m is number => m != null && Number.isFinite(m)) ? out : null;
}
