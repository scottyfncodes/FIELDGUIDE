/* ---------- WHICH MAP SQUARES A SAVED AREA NEEDS ----------
   Everything the map asks for while someone looks around a saved area: a few
   wide squares for the zoomed-out view, then close-up squares over the area
   itself, from the middle outward.

   OpenFreeMap's terms (openfreemap.org/tos, "Offline Downloads") allow at most
   3,000 tiles and 50 MB per download, at most 4 requests at a time, each
   download started by the user. The plan stays well inside the first; areas.ts
   keeps to the rest. */
import { FEATURES_MAX_Z, TERRAIN_MAX_Z, sheetAt, tileKeys, tilesFor } from "./sheet";
import type { TileRange } from "./sheet";
import { tileKey } from "./kept";
import type { TileKind } from "./kept";

export const MAX_FEATURE_TILES = 3000, MAX_FEATURE_BYTES = 48_000_000, MAX_AT_ONCE = 4;
/** The widest area a saved copy covers. */
export const MAX_SAVE_MI = 25;

export interface Detail { vec: number; land: number }
/** The closest levels saved, by radius: a smaller area gets a closer map. */
export const detailFor = (radiusMi: number): Detail => (radiusMi <= 5 ? { vec: FEATURES_MAX_Z, land: TERRAIN_MAX_Z } : { vec: 13, land: 12 });

export interface PlanTile { key: string; kind: TileKind; z: number; x: number; y: number; /** which index square it belongs to; -1 for the wide view */ sq: number }
export interface Plan { tiles: PlanTile[]; /** the index map's squares */ index: TileRange; detail: Detail }

const WIDEST_Z = 6, WIDE_MI = 60; // the fall-color map shows 50 miles around

/** Planned from the point rounded to 0.01 degrees, so the squares asked for say no more than that. */
export function planFor(lat: number, lon: number, radiusMi: number): Plan {
  const sheet = sheetAt(Math.round(lat * 100) / 100, Math.round(lon * 100) / 100), detail = detailFor(radiusMi);
  /* half the width of ground to cover: the area and a margin close up; for wider levels, a screenful */
  const reach = (z: number, seenFrom: number) => {
    if (z >= detail.land) return radiusMi * 1.1;
    const perMi = (512 * 2 ** (z - seenFrom)) / sheet.worldMi;
    return Math.max(radiusMi * 1.1, Math.min(radiusMi * 3, 500 / perMi), z <= 8 ? WIDE_MI : 0);
  };
  const range = (z: number, seenFrom: number) => { const mi = reach(z, seenFrom); return tilesFor(sheet, { cx: 0, cy: 0, k: 1 }, mi * 2, mi * 2, z); };
  const index = range(detail.land, 0), across = index.x1 - index.x0 + 1;

  const tiles: PlanTile[] = [];
  const add = (kind: TileKind, z: number, seenFrom: number) => {
    for (const { x, y } of tileKeys(range(z, seenFrom))) {
      const up = 2 ** (z - detail.land);
      tiles.push({ key: tileKey(kind, z, x, y), kind, z, x, y, sq: z < detail.land ? -1 : (Math.floor(y / up) - index.y0) * across + (Math.floor(x / up) - index.x0) });
    }
  };
  /* MapGround picks round(zoom + 0.3) for features and round(zoom + 0.6) for terrain */
  for (let z = WIDEST_Z; z <= detail.vec; z++) add("f", z, 0.8);
  for (let z = WIDEST_Z; z <= detail.land; z++) add("t", z, 1.1);

  const mx = (index.x0 + index.x1) / 2, my = (index.y0 + index.y1) / 2;
  const out = (t: PlanTile) => (t.sq < 0 ? -1 : Math.hypot((t.sq % across) + index.x0 - mx, Math.floor(t.sq / across) + index.y0 - my));
  tiles.sort((a, b) => out(a) - out(b) || a.sq - b.sq || a.z - b.z);
  return { tiles, index, detail };
}

/** How much of a plan is here: how many tiles, how full each index square is (0 to 1), and the closest levels held all over. */
export function heldOf(plan: Plan, has: (key: string) => boolean): { held: number; squares: number[]; detail: Detail | null } {
  let held = 0;
  const n = (plan.index.x1 - plan.index.x0 + 1) * (plan.index.y1 - plan.index.y0 + 1);
  const of = new Array<number>(n).fill(0), got = new Array<number>(n).fill(0), gap = { f: Infinity, t: Infinity };
  for (const t of plan.tiles) {
    const here = has(t.key);
    if (t.sq >= 0) { of[t.sq]++; if (here) got[t.sq]++; }
    if (here) held++; else gap[t.kind] = Math.min(gap[t.kind], t.z);
  }
  const vec = Math.min(plan.detail.vec, gap.f - 1), land = Math.min(plan.detail.land, gap.t - 1);
  return { held, squares: of.map((k, i) => (k ? got[i] / k : 1)), detail: vec < WIDEST_Z || land < WIDEST_Z ? null : { vec, land } };
}
