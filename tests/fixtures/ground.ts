/* Test ground: an elevation tile and a vector tile, encoded the way the live
   services encode theirs (terrarium PNG; Mapbox Vector Tile in the OpenMapTiles
   layout). The shapes and names are test data only. */
import { deflateSync } from "node:zlib";
import { PbfWriter } from "pbf";

/** A terrarium PNG. `meters` gives each pixel's height; `filter` picks the PNG row filter. */
export function terrainPng(meters: (x: number, y: number) => number, filter: 0 | 1 | 2 | 3 | 4 = 0, n = 256): Buffer {
  const stride = n * 3, px = Buffer.alloc(stride * n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const v = Math.round((meters(x, y) + 32768) * 256), o = y * stride + x * 3;
    px[o] = v >> 16; px[o + 1] = (v >> 8) & 255; px[o + 2] = v & 255;
  }
  const raw = Buffer.alloc((stride + 1) * n);
  for (let y = 0; y < n; y++) {
    raw[y * (stride + 1)] = filter;
    for (let i = 0; i < stride; i++) {
      const at = y * stride + i, a = i >= 3 ? px[at - 3] : 0, b = y ? px[at - stride] : 0, c = i >= 3 && y ? px[at - stride - 3] : 0;
      const q = a + b - c, pa = Math.abs(q - a), pb = Math.abs(q - b), pc = Math.abs(q - c);
      const guess = [0, a, b, (a + b) >> 1, pa <= pb && pa <= pc ? a : pb <= pc ? b : c][filter];
      raw[y * (stride + 1) + 1 + i] = px[at] - guess;
    }
  }
  const chunk = (type: string, data: Buffer) => {
    const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
    return Buffer.concat([len, Buffer.from(type), data, Buffer.alloc(4)]); // the app doesn't check CRCs
  };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(n, 0); ihdr.writeUInt32BE(n, 4); ihdr[8] = 8; ihdr[9] = 2;
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10]), chunk("IHDR", ihdr), chunk("IDAT", deflateSync(raw)), chunk("IEND", Buffer.alloc(0))]);
}

type Props = Record<string, string | number>;
interface Feat { type: 1 | 2 | 3; geom: [number, number][][]; props: Props }

const zz = (n: number) => (n << 1) ^ (n >> 31);
function commands(f: Feat): number[] {
  const out: number[] = [];
  let px = 0, py = 0;
  const to = ([x, y]: [number, number]) => { out.push(zz(x - px), zz(y - py)); px = x; py = y; };
  for (const part of f.geom) {
    out.push((1 << 3) | 1); to(part[0]);
    if (part.length > 1) { out.push(((part.length - 1) << 3) | 2); part.slice(1).forEach(to); }
    if (f.type === 3) out.push((1 << 3) | 7);
  }
  return out;
}

export function vectorTile(layers: Record<string, Feat[]>): Uint8Array {
  const pbf = new PbfWriter();
  for (const [name, feats] of Object.entries(layers)) pbf.writeMessage(3, (_: unknown, w: PbfWriter) => {
    const keys: string[] = [], values: (string | number)[] = [];
    const idx = <T,>(a: T[], v: T) => (a.includes(v) ? a.indexOf(v) : a.push(v) - 1);
    w.writeVarintField(15, 2); w.writeStringField(1, name); w.writeVarintField(5, 4096);
    for (const f of feats) w.writeMessage(2, (_f: unknown, fw: PbfWriter) => {
      fw.writePackedVarint(2, Object.entries(f.props).flatMap(([k, v]) => [idx(keys, k), idx(values, v)]));
      fw.writeVarintField(3, f.type);
      fw.writePackedVarint(4, commands(f));
    }, null);
    keys.forEach((k) => w.writeStringField(3, k));
    values.forEach((v) => w.writeMessage(4, (_v: unknown, vw: PbfWriter) => { if (typeof v === "string") vw.writeStringField(1, v); else vw.writeDoubleField(3, v); }, null));
  }, null);
  return pbf.finish();
}

const box = (x0: number, y0: number, x1: number, y1: number): [number, number][] => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
export const groundTile = () => vectorTile({
  landcover: [
    { type: 3, geom: [box(0, 0, 1800, 4096)], props: { class: "wood", subclass: "forest" } },
    { type: 3, geom: [box(2300, 600, 3000, 1200)], props: { class: "grass", subclass: "park" } },
  ],
  water: [{ type: 3, geom: [box(2600, 2400, 3300, 2900)], props: { class: "lake" } }, { type: 3, geom: [box(10, 10, 40, 40)], props: { class: "swimming_pool" } }],
  waterway: [{ type: 2, geom: [[[0, 3300], [2000, 3100], [4096, 3400]]], props: { class: "river", name: "Fixture River" } }],
  transportation: [
    { type: 2, geom: [[[2100, 0], [2100, 4096]]], props: { class: "motorway" } },
    { type: 2, geom: [[[0, 2000], [4096, 2000]]], props: { class: "secondary" } },
    { type: 2, geom: [[[100, 100], [900, 900]]], props: { class: "path", subclass: "footway" } },
  ],
  transportation_name: [
    { type: 2, geom: [[[2100, 0], [2100, 4096]]], props: { class: "motorway", ref: "I 25", network: "us-interstate" } },
    { type: 2, geom: [[[0, 2000], [4096, 2000]]], props: { class: "secondary", ref: "CR 7", network: "road" } },
  ],
  place: [
    { type: 1, geom: [[[3000, 3350]]], props: { class: "city", name: "Fixtureville", rank: 5 } },
    ...[[600, 700], [3400, 900], [700, 2900], [2000, 1500], [2300, 3900]].map(([x, y], i): Feat => ({ type: 1, geom: [[[x, y]]], props: { class: "town", name: `Town ${i + 1}`, rank: 8 } })),
    { type: 1, geom: [[[4200, 1500]]], props: { class: "town", name: "Next Tile Over", rank: 5 } },
  ],
  water_name: [{ type: 1, geom: [[[2950, 2650]]], props: { class: "lake", name: "Test Lake" } }],
  mountain_peak: [{ type: 1, geom: [[[900, 1200]]], props: { class: "peak", name: "Mount Fixture", ele: 2500, ele_ft: 8202 } }],
});
