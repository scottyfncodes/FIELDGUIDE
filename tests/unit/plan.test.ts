import { describe, expect, it } from "vitest";
import { MAX_FEATURE_TILES, heldOf, planFor } from "../../src/lib/ground/plan";
import { FEATURES_MAX_Z, TERRAIN_MAX_Z, sheetAt, tileKeys, tilesFor, zoomFor } from "../../src/lib/ground/sheet";

const PLACES = [[38.5749, -109.5451], [45.5151, -122.6849], [25.76, -80.19], [64.84, -147.72], [0.2, 0.1]] as const;

describe("the squares a saved area needs", () => {
  it("stays inside OpenFreeMap's offline-download limit, anywhere", () => {
    for (const [la, lo] of PLACES) for (const r of [5, 10, 25]) {
      const { tiles } = planFor(la, lo, r);
      expect(tiles.filter((t) => t.kind === "f").length).toBeLessThan(MAX_FEATURE_TILES);
      expect(new Set(tiles.map((t) => t.key)).size).toBe(tiles.length);
    }
  });

  it("covers every square a phone's map asks for as it opens and as it zooms in", () => {
    for (const [la, lo] of PLACES) for (const r of [5, 10, 25]) {
      const plan = planFor(la, lo, r), keys = new Set(plan.tiles.map((t) => t.key)), sheet = sheetAt(la, lo);
      const w = 390, h = 440, fit = w / (r * 2.2);
      for (const f of [0.8, 1, 1.5, 2.3, 4, 9, 20, 40]) {
        const k = fit * f, z = zoomFor(sheet, k, 512);
        const vz = Math.min(plan.detail.vec, FEATURES_MAX_Z, Math.round(z + 0.3)), tz = Math.min(plan.detail.land, TERRAIN_MAX_Z, Math.round(z + 0.6));
        for (const t of tileKeys(tilesFor(sheet, { cx: 0, cy: 0, k }, w + 160, h + 160, vz))) expect(keys, `${la} ${r} x${f}`).toContain(`f/${vz}/${t.x}/${t.y}`);
        for (const t of tileKeys(tilesFor(sheet, { cx: 0, cy: 0, k }, w + 160, h + 160, tz))) expect(keys, `${la} ${r} x${f}`).toContain(`t/${tz}/${t.x}/${t.y}`);
      }
    }
  });

  it("asks for nothing finer than the point rounded to 0.01 degrees would", () => {
    const a = planFor(38.5712, -109.5512, 10), b = planFor(38.5688, -109.5488, 10);
    expect(a.tiles.map((t) => t.key)).toEqual(b.tiles.map((t) => t.key));
  });

  it("starts with the wide view, then works outward from the middle", () => {
    const { tiles, index } = planFor(38.57, -109.55, 10), across = index.x1 - index.x0 + 1;
    const first = tiles.findIndex((t) => t.sq >= 0);
    expect(tiles.slice(first).every((t) => t.sq >= 0)).toBe(true);
    const at = (sq: number) => Math.hypot((sq % across) - (across - 1) / 2, Math.floor(sq / across) - (index.y1 - index.y0) / 2);
    expect(at(tiles[first].sq)).toBeLessThan(1);
    expect(at(tiles[tiles.length - 1].sq)).toBeGreaterThan(2);
  });

  it("counts only what's really here", () => {
    const plan = planFor(38.57, -109.55, 10), keys = new Set(plan.tiles.map((t) => t.key));
    const whole = heldOf(plan, (k) => keys.has(k));
    expect(whole.held).toBe(plan.tiles.length);
    expect(whole.detail).toEqual({ vec: 13, land: 12 });
    expect(whole.squares.every((s) => s === 1)).toBe(true);
    expect(whole.squares.length).toBe((plan.index.x1 - plan.index.x0 + 1) * (plan.index.y1 - plan.index.y0 + 1));
    const lost = plan.tiles.find((t) => t.kind === "f" && t.z === 13)!;
    keys.delete(lost.key);
    const part = heldOf(plan, (k) => keys.has(k));
    expect(part.held).toBe(plan.tiles.length - 1);
    expect(part.squares[lost.sq]).toBeCloseTo(5 / 6); // one of terrain, one feature square and the four inside it
    expect(part.detail).toEqual({ vec: 12, land: 12 }); // the map falls back to the closest level it has all of
    expect(heldOf(plan, () => false)).toMatchObject({ held: 0, detail: null });
  });
});
