/* ---------- WATER, PARKS, ROADS, NAMES ----------
   OpenStreetMap as vector tiles in the OpenMapTiles layout, served keyless by
   OpenFreeMap. The app draws them itself, so the sheet keeps its own paper
   and ink. Trails in these tiles are skipped: the sheet's trails come from
   the trail sources, with their names and managers. */
import { VectorTile } from "@mapbox/vector-tile";
import type { VectorTileFeature } from "@mapbox/vector-tile";
import { PbfReader } from "pbf";
import { keptTile } from "./kept";
import { pull } from "./pull";

export const FEATURES_URL = "https://tiles.openfreemap.org/planet";

export const FILLS = ["town", "wood", "grass", "sand", "ice", "wetland", "reserve", "park", "field", "water"] as const;
export type Fill = (typeof FILLS)[number];
export const LINES = ["reserve", "county", "state", "stream", "river", "rail", "lane", "minor", "tertiary", "secondary", "primary", "motorway"] as const;
export type Line = (typeof LINES)[number];
export type LabelKind = "city" | "town" | "village" | "hamlet" | "water" | "park" | "peak" | "interstate" | "highway";
/** A name on the ground. `u`,`v` are world fractions (Mercator); a lower rank matters more. */
export interface GroundLabel { kind: LabelKind; text: string; sub?: string; u: number; v: number; rank: number }

type Pt = { x: number; y: number };
export interface Sorted {
  fills: Partial<Record<Fill, Pt[][][]>>;
  lines: Partial<Record<Line, Pt[][][]>>;
  labels: GroundLabel[];
  extent: number;
}

const str = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : null);
const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);

const ROAD: Record<string, Line> = {
  motorway: "motorway", trunk: "primary", primary: "primary", secondary: "secondary", tertiary: "tertiary",
  minor: "minor", service: "lane", track: "lane", rail: "rail",
};
const PLACE: Record<string, { kind: LabelKind; base: number }> = {
  city: { kind: "city", base: 0 }, town: { kind: "town", base: 20 }, village: { kind: "village", base: 40 },
  suburb: { kind: "hamlet", base: 60 }, hamlet: { kind: "hamlet", base: 70 }, neighbourhood: { kind: "hamlet", base: 80 },
};

function fillOf(layer: string, p: Record<string, unknown>): Fill | null {
  const c = p.class;
  if (layer === "water") return c === "swimming_pool" ? null : "water";
  if (layer === "park") return "reserve";
  if (layer === "landcover") {
    if (c === "wood" || c === "sand" || c === "ice" || c === "wetland") return c;
    if (c === "grass") return /^(park|golf_course|garden|recreation_ground|village_green)$/.test(String(p.subclass)) ? "park" : "grass";
    return null;
  }
  if (layer === "landuse") {
    if (c === "residential" || c === "suburb" || c === "quarter" || c === "neighbourhood" || c === "commercial" || c === "retail" || c === "industrial") return "town";
    if (c === "pitch" || c === "playground" || c === "cemetery" || c === "zoo" || c === "stadium") return "field";
  }
  return null;
}

/** Shields only for numbered interstates and US or state highways, with the number the sign shows. */
function shieldOf(p: Record<string, unknown>): { kind: LabelKind; text: string; rank: number } | null {
  const ref = str(p.ref);
  if (!ref) return null;
  const n = ref.split(";")[0].replace(/^[A-Z]+[\s-]*/i, "").trim();
  if (!/^\d{1,3}[A-Z]?$/.test(n)) return null;
  if (p.network === "us-interstate") return { kind: "interstate", text: n, rank: 25 };
  if (p.network === "us-highway") return { kind: "highway", text: n, rank: 45 };
  if (p.network === "us-state" && (p.class === "motorway" || p.class === "trunk" || p.class === "primary")) return { kind: "highway", text: n, rank: 65 };
  return null;
}

/* "Mount Guyot (Colorado)" is a disambiguation for a list, not a name for a map */
const nameOf = (p: Record<string, unknown>) => (str(p["name:en"]) ?? str(p.name_en) ?? str(p["name:latin"]) ?? str(p.name))?.replace(/\s*\([^)]*\)$/, "") || null;

/** The point halfway along the longest line of a feature. */
function midpoint(lines: Pt[][]): { p: Pt; len: number } | null {
  let best: { p: Pt; len: number } | null = null;
  for (const l of lines) {
    let len = 0;
    for (let i = 1; i < l.length; i++) len += Math.hypot(l[i].x - l[i - 1].x, l[i].y - l[i - 1].y);
    if (len === 0 || (best && len <= best.len)) continue;
    let run = 0;
    for (let i = 1; i < l.length; i++) {
      const s = Math.hypot(l[i].x - l[i - 1].x, l[i].y - l[i - 1].y);
      if (run + s >= len / 2) {
        const t = s ? (len / 2 - run) / s : 0;
        best = { len, p: { x: l[i - 1].x + (l[i].x - l[i - 1].x) * t, y: l[i - 1].y + (l[i].y - l[i - 1].y) * t } };
        break;
      }
      run += s;
    }
  }
  return best;
}

/** Sorts one tile's features into the sheet's few fills, lines and names. */
export function sortTile(buf: ArrayBuffer | Uint8Array, z: number, x: number, y: number): Sorted {
  const tile = new VectorTile(new PbfReader(buf instanceof Uint8Array ? buf : new Uint8Array(buf)));
  const out: Sorted = { fills: {}, lines: {}, labels: [], extent: 4096 };
  const n = 2 ** z;
  const each = (name: string, f: (feat: VectorTileFeature) => void) => {
    const l = tile.layers[name];
    if (!l) return;
    out.extent = l.extent;
    for (let i = 0; i < l.length; i++) f(l.feature(i));
  };
  const label = (l: Omit<GroundLabel, "u" | "v">, p: Pt) => {
    /* names just past the tile edge belong to the next tile */
    if (p.x < 0 || p.y < 0 || p.x >= out.extent || p.y >= out.extent) return;
    out.labels.push({ ...l, u: (x + p.x / out.extent) / n, v: (y + p.y / out.extent) / n });
  };
  for (const layer of ["landuse", "landcover", "park", "water"]) each(layer, (f) => {
    if (f.type === 3) {
      const k = fillOf(layer, f.properties);
      if (k) (out.fills[k] ??= []).push(f.loadGeometry());
    } else if (layer === "park" && f.type === 1) {
      const name = nameOf(f.properties);
      if (name) label({ kind: "park", text: name, rank: 50 + (num(f.properties.rank) ?? 10) * 2 }, f.loadGeometry()[0][0]);
    }
  });
  each("waterway", (f) => {
    if (f.type === 2) (out.lines[f.properties.class === "river" ? "river" : "stream"] ??= []).push(f.loadGeometry());
  });
  each("boundary", (f) => {
    const a = num(f.properties.admin_level);
    if (f.type !== 2 || a == null || f.properties.maritime === 1) return;
    if (a === 2 || a === 4) (out.lines.state ??= []).push(f.loadGeometry());
    else if (a === 6) (out.lines.county ??= []).push(f.loadGeometry());
  });
  each("transportation", (f) => {
    const k = ROAD[String(f.properties.class)];
    if (k && f.type === 2 && f.properties.brunnel !== "tunnel") (out.lines[k] ??= []).push(f.loadGeometry());
  });
  const shields = new Map<string, { s: NonNullable<ReturnType<typeof shieldOf>>; at: Pt; len: number }>();
  each("transportation_name", (f) => {
    const s = shieldOf(f.properties);
    if (!s || f.type !== 2) return;
    const m = midpoint(f.loadGeometry());
    const key = s.kind + s.text;
    if (m && m.len > (shields.get(key)?.len ?? 0)) shields.set(key, { s, at: m.p, len: m.len });
  });
  for (const { s, at } of shields.values()) label(s, at);
  each("place", (f) => {
    const c = PLACE[String(f.properties.class)], name = nameOf(f.properties);
    if (c && name && f.type === 1) label({ kind: c.kind, text: name, rank: c.base + (num(f.properties.rank) ?? 10) }, f.loadGeometry()[0][0]);
  });
  each("water_name", (f) => {
    const name = nameOf(f.properties);
    if (!name) return;
    const g = f.loadGeometry();
    const p = f.type === 1 ? g[0][0] : midpoint(g)?.p;
    if (p) label({ kind: "water", text: name, rank: 48 }, p);
  });
  each("mountain_peak", (f) => {
    const name = nameOf(f.properties);
    if (!name || f.type !== 1 || (f.properties.class !== "peak" && f.properties.class !== "volcano")) return;
    const ft = num(f.properties.ele_ft) ?? (num(f.properties.ele) != null ? Math.round(num(f.properties.ele)! * 3.28084) : null);
    /* higher ground first: a sheet names its tallest summits */
    label({ kind: "peak", text: name, sub: ft ? ft.toLocaleString("en-US") : undefined, rank: 58 - (ft ?? 0) / 1000 }, f.loadGeometry()[0][0]);
  });
  return out;
}

/* OpenFreeMap names each weekly build in its tile addresses, so the address is looked up once a visit */
let template: Promise<string> | null = null;
function tileTemplate(): Promise<string> {
  template ??= fetch(FEATURES_URL, { signal: AbortSignal.timeout(15_000) }).then(async (r) => {
    if (!r.ok) throw new Error(`map tiles ${r.status}`);
    const t = (await r.json())?.tiles?.[0];
    if (typeof t !== "string" || !t.startsWith("https://")) throw new Error("no tile address");
    return t;
  }).catch((e) => { template = null; throw e; });
  return template;
}

/** One tile's bytes, straight from the service. Empty where the map has nothing. */
export const loadFeatures = async (z: number, x: number, y: number, stop?: AbortSignal): Promise<ArrayBuffer> =>
  pull((await tileTemplate()).replace("{z}", String(z)).replace("{x}", String(x)).replace("{y}", String(y)), stop);

/** One tile, from a saved area if it's there. */
export const fetchFeatures = async (z: number, x: number, y: number): Promise<Sorted> =>
  sortTile((await keptTile("f", z, x, y)) ?? (await loadFeatures(z, x, y)), z, x, y);
