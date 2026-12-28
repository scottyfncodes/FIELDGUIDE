/* Terrain math runs here, off the page's thread: fetching and decoding a dozen
   elevation tiles and tracing their contours takes a phone long enough to
   stutter a pan. One question at a time; a newer one replaces an older one. */
import { contourLabels, contours, fetchHeights, intervalFor, shade, shadePixels, smooth, stitch } from "./terrain";
import type { Contour, Grid } from "./terrain";
import { tileKeys } from "./sheet";
import type { TileRange } from "./sheet";

export interface LandAsk {
  id: number; range: TileRange;
  /** the part on show, in grid cells, and the width of a cell in feet */
  win: { x0: number; y0: number; x1: number; y1: number }; cellFt: number;
  inUse: number; maxLines: number;
  /** what the page already has, so an unchanged answer costs nothing */
  have: string | null;
}
export type LandAnswer = { id: number; key: string } & (
  | { state: "same" } | { state: "none" }
  | { state: "ok"; range: TileRange; w: number; h: number; interval: number; shade: Uint8ClampedArray; lines: Contour[]; labels: ReturnType<typeof contourLabels> });

const RETRY_MS = 20_000, KEEP = 40;
const tiles = new Map<string, { p: Promise<Float32Array | null>; failedAt?: number }>();
function height(z: number, x: number, y: number): Promise<Float32Array | null> {
  const key = `${z}/${x}/${y}`, had = tiles.get(key);
  if (had && !(had.failedAt && Date.now() - had.failedAt > RETRY_MS)) { tiles.delete(key); tiles.set(key, had); return had.p; }
  const e: { p: Promise<Float32Array | null>; failedAt?: number } = { p: fetchHeights(z, x, y).catch(() => { e.failedAt = Date.now(); return null; }) };
  tiles.set(key, e);
  for (const k of tiles.keys()) { if (tiles.size <= KEEP) break; tiles.delete(k); }
  return e.p;
}

let latest = 0;
let land: { key: string; raw: Grid; grid: Grid } | null = null;
const reply = (m: LandAnswer, transfer: Transferable[] = []) => (self as unknown as Worker).postMessage(m, transfer);

self.onmessage = async ({ data: q }: MessageEvent<LandAsk>) => {
  latest = q.id;
  const { z, x0, x1, y0, y1 } = q.range;
  const got = new Map<string, Float32Array>();
  await Promise.all(tileKeys(q.range).map(async (t) => { const h = await height(z, t.x, t.y); if (h) got.set(`${z}/${t.x}/${t.y}`, h); }));
  if (q.id !== latest) return;
  if (!got.size) { reply({ id: q.id, key: "", state: "none" }); return; }
  const gridKey = `${z}/${x0}-${x1}/${y0}-${y1}/${got.size}`;
  if (land?.key !== gridKey) {
    const raw = smooth(stitch(q.range, got), 1);
    land = { key: gridKey, raw, grid: smooth(raw, 2) };
  }
  const { raw, grid } = land, interval = intervalFor(grid, q.win, q.inUse, q.maxLines), key = `${gridKey}@${interval}`;
  if (key === q.have) { reply({ id: q.id, key, state: "same" }); return; }
  /* wide views flatten slopes, so they get more lift, as printed shaded relief does */
  const px = shadePixels(shade(raw, q.cellFt, 1.6 + Math.max(0, 13 - z) * 0.6));
  const lines = contours(grid, interval);
  reply({ id: q.id, key, state: "ok", range: q.range, w: grid.w, h: grid.h, interval, shade: px, lines, labels: contourLabels(lines) },
    [px.buffer, ...lines.map((l) => l.pts.buffer)]);
};
