// @vitest-environment node
import { describe, expect, it } from "vitest";
import { haversineMi } from "../../src/lib/geo";
import { sortTile } from "../../src/lib/ground/features";
import { breakName, nameBox, placeNames } from "../../src/lib/ground/names";
import type { SheetName } from "../../src/lib/ground/names";
import { ringPoints, sheetAt, tilesFor } from "../../src/lib/ground/sheet";
import { contours, decodePng, intervalFor, shade, smooth, stitch } from "../../src/lib/ground/terrain";
import { TileShelf } from "../../src/lib/ground/tiles";
import { groundTile, terrainPng } from "../fixtures/ground";

describe("the sheet", () => {
  it("rings are true straight-line distances, starting north and turning clockwise", () => {
    const pts = ringPoints(39.9, -105, 25, 360);
    for (const [la, lo] of pts) expect(haversineMi(39.9, -105, la, lo)).toBeCloseTo(25, 6);
    expect(pts[0][0]).toBeGreaterThan(39.9);
    expect(pts[90][1]).toBeGreaterThan(-105);
  });
  it("one unit is one mile at the search point", () => {
    const s = sheetAt(40, -105.28);
    expect(s.x(-105.28)).toBeCloseTo(0, 9);
    const d = Math.hypot(s.x(-105.27) - s.x(-105.28), s.y(40.01) - s.y(40));
    expect(d).toBeCloseTo(haversineMi(40, -105.28, 40.01, -105.27), 2);
    expect(s.y(40.01)).toBeLessThan(0); // north is up
  });
  it("asks for the same tiles from anywhere inside one rounded search point", () => {
    const ask = (lat: number, lon: number) => { const s = sheetAt(lat, lon); return tilesFor(s, { cx: 0, cy: 0, k: 300 }, 390, 470, 14); };
    const u = Math.round((-105.28 + 180) / 0.01) * 0.01 - 180; // a grid point
    expect(ask(40.0001, u + 0.0045)).toEqual(ask(40.0001, u - 0.0045));
  });
  it("covers the whole window", () => {
    const s = sheetAt(40, -105.28), n = 2 ** 11, r = tilesFor(s, { cx: 0, cy: 0, k: 36 }, 390, 470, 11);
    expect(r.x0 / n).toBeLessThanOrEqual(s.u0 - 195 / 36 / s.worldMi);
    expect((r.x1 + 1) / n).toBeGreaterThanOrEqual(s.u0 + 195 / 36 / s.worldMi);
    expect((r.y1 + 1) / n).toBeGreaterThanOrEqual(s.v0 + 235 / 36 / s.worldMi);
  });
});

describe("terrain", () => {
  const cone = (x: number, y: number) => 2000 - 5 * Math.hypot(x - 128, y - 128);
  it.each([0, 1, 2, 3, 4] as const)("decodes elevation PNGs written with row filter %i", async (filter) => {
    const { w, h, rgb } = await decodePng(new Uint8Array(terrainPng(cone, filter)).buffer);
    expect([w, h]).toEqual([256, 256]);
    for (const [x, y] of [[0, 0], [128, 128], [200, 31], [255, 255]]) {
      const o = (y * 256 + x) * 3;
      expect(rgb[o] * 256 + rgb[o + 1] + rgb[o + 2] / 256 - 32768).toBeCloseTo(cone(x, y), 1);
    }
  });
  it("refuses anything that isn't the PNG it expects", async () => {
    await expect(decodePng(new TextEncoder().encode("<html>busy</html>").buffer as ArrayBuffer)).rejects.toThrow();
  });
  const grid = { w: 101, h: 101, ft: Float32Array.from({ length: 101 * 101 }, (_, i) => 1000 - 10 * Math.hypot((i % 101) - 50, Math.floor(i / 101) - 50)) };
  it("contours close around a hill at the right height, every fifth one an index line", () => {
    const cs = contours(grid, 100).filter((c) => c.closed);
    expect(cs.map((c) => c.ft).sort((a, b) => b - a)).toEqual([900, 800, 700, 600].filter((f) => cs.some((c) => c.ft === f)));
    const c700 = cs.find((c) => c.ft === 700)!;
    for (let i = 0; i < c700.pts.length; i += 2) expect(Math.hypot(c700.pts[i] - 50, c700.pts[i + 1] - 50)).toBeCloseTo(30, 0);
    expect(contours(grid, 100).filter((c) => c.index).every((c) => c.ft % 500 === 0)).toBe(true);
  });
  it("lights the northwest side and shades the southeast", () => {
    const s = shade(grid, 100, 2);
    expect(s[30 * 101 + 30]).toBeGreaterThan(0.05);
    expect(s[70 * 101 + 70]).toBeLessThan(-0.05);
  });
  it("picks the interval from the land on show, and keeps it for a small pan", () => {
    const all = { x0: 0, y0: 0, x1: 101, y1: 101 };
    const wide = intervalFor(grid, all), near = intervalFor(grid, { x0: 45, y0: 45, x1: 55, y1: 55 });
    expect(near).toBeLessThan(wide);
    expect(intervalFor(grid, all, wide)).toBe(wide);
    expect(intervalFor({ w: 2, h: 2, ft: new Float32Array(4).fill(NaN) }, all)).toBe(0);
  });
  it("a missing tile leaves a gap, never a cliff", () => {
    const g = smooth(stitch({ z: 1, x0: 0, x1: 1, y0: 0, y1: 0 }, new Map([["1/0/0", new Float32Array(256 * 256).fill(5000)]])));
    expect(g.ft[0]).toBe(5000);
    expect(g.ft[300]).toBeNaN();
    expect(contours(g, 100)).toEqual([]);
    expect([...shade(g, 100, 2)].every((v) => v === 0)).toBe(true);
  });
});

describe("ground features", () => {
  const t = sortTile(groundTile(), 11, 425, 776);
  it("keeps land, water and roads, and leaves footpaths to the trail sources", () => {
    expect(Object.keys(t.fills).sort()).toEqual(["park", "water", "wood"]);
    expect(t.fills.water).toHaveLength(1); // no swimming pools
    expect(Object.keys(t.lines).sort()).toEqual(["motorway", "river", "secondary"]);
  });
  it("names each thing once, inside its own tile, with real highway numbers only", () => {
    expect(t.labels.map((l) => `${l.kind}:${l.text}`).sort()).toEqual(["city:Fixtureville", "interstate:25", "peak:Mount Fixture", "town:Town 1", "town:Town 2", "town:Town 3", "town:Town 4", "town:Town 5", "water:Test Lake"]);
    expect(t.labels.find((l) => l.kind === "peak")!.sub).toBe("8,202");
    const c = t.labels.find((l) => l.kind === "city")!;
    expect(c.u * 2 ** 11).toBeCloseTo(425 + 3000 / 4096, 6);
  });
});

describe("lettering", () => {
  const n = (text: string, x: number, y: number, rank: number, kind: SheetName["kind"] = "town"): SheetName => ({ kind, text, u: x, v: y, rank });
  const at = (s: { u: number; v: number }) => ({ x: s.u, y: s.v });
  it("the more important name wins a crowded spot, and nothing overlaps", () => {
    const got = placeNames([n("Minor", 200, 200, 30), n("Major", 205, 204, 1), n("Clear", 200, 300, 40), n("Under The Star", 100, 100, 0)], at, 390, 470, 11, [{ x: 90, y: 90, w: 40, h: 24 }]);
    expect(got.map((g) => g.text)).toEqual(["Major", "Clear"]);
    const b = got.map((g) => nameBox(g, g.u, g.v));
    expect(b[0].y + b[0].h).toBeLessThan(b[1].y);
  });
  it("never prints a name off the edge", () => {
    expect(placeNames([n("Edge Town", 4, 200, 1)], at, 390, 470, 11, [])).toEqual([]);
  });
  it("breaks long names evenly", () => {
    expect(breakName("Rocky Mountain Arsenal National Wildlife Refuge")).toEqual(["Rocky Mountain Arsenal", "National Wildlife Refuge"]);
    expect(breakName("Boulder")).toEqual(["Boulder"]);
  });
});

describe("the tile shelf", () => {
  it("asks once, reports failures, and drops the oldest", async () => {
    let asked = 0;
    const shelf = new TileShelf(async (_z, x) => { asked++; if (x === 9) throw new Error("no"); return x; }, 2);
    await new Promise<void>((done) => { shelf.want(1, 1, 0, done); shelf.want(1, 1, 0, () => {}); });
    expect([asked, shelf.get("1/1/0")]).toEqual([1, 1]);
    await new Promise<void>((done) => shelf.want(1, 9, 0, done));
    expect([shelf.failed("1/9/0"), shelf.get("1/9/0")]).toEqual([true, undefined]);
    await new Promise<void>((done) => shelf.want(1, 2, 0, done));
    await new Promise<void>((done) => shelf.want(1, 3, 0, done));
    expect(shelf.get("1/1/0")).toBeUndefined();
    expect(shelf.get("1/3/0")).toBe(3);
  });
});
