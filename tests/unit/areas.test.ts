import { describe, expect, it } from "vitest";
import { areaAt, areaId, asComplete } from "../../src/lib/areas";
import type { SavedArea } from "../../src/lib/areas";
import type { DiscoveryResult } from "../../src/lib/discover";

const area = (label: string, lat: number, lon: number, radiusMi: number): SavedArea => ({
  id: label, label, kind: "place", lat, lon, radiusMi, trailsAt: 1, trails: 3, silent: [], mapAt: 1, bytes: 1,
  state: "ready", why: null, tiles: 1, held: 1, squares: [1], detail: { vec: 13, land: 12 },
});
const status = (over: Partial<Record<keyof DiscoveryResult["status"], "ok" | "error" | "skipped">>) =>
  Object.fromEntries((["cotrex", "nps", "usfs", "blm", "osm"] as const).map((k) => [k, { status: over[k] ?? "ok", count: 0 }])) as DiscoveryResult["status"];

describe("which saved area answers for a point", () => {
  const moab = area("Moab", 38.57, -109.55, 10), wide = area("Canyon country", 38.4, -109.6, 25);
  it("only when the point is inside one", () => {
    expect(areaAt([moab], { lat: 38.6, lon: -109.6 }, 10)?.area.label).toBe("Moab");
    expect(areaAt([moab], { lat: 39.5, lon: -109.55 }, 10)).toBeNull();
    expect(areaAt([], { lat: 38.57, lon: -109.55 }, 10)).toBeNull();
  });
  it("says whether it holds the whole search, and prefers one that does", () => {
    expect(areaAt([moab], moab, 10)!.whole).toBe(true);
    expect(areaAt([moab], moab, 25)!.whole).toBe(false);
    expect(areaAt([moab], { lat: 38.65, lon: -109.55 }, 10)!.whole).toBe(false);
    const both = areaAt([moab, wide], { lat: 38.5, lon: -109.57 }, 10)!;
    expect([both.area.label, both.whole]).toEqual(["Canyon country", true]);
  });
  it("files a place under its rounded point, and never saves wider than 25 miles", () => {
    expect(areaId({ lat: 38.5712, lon: -109.5512 }, 50)).toBe("38.57,-109.55,25");
  });
});

describe("whether a live answer may replace a saved one", () => {
  it("not when a source that answered before is missing now", () => {
    expect(asComplete(status({}), status({}))).toBe(true);
    expect(asComplete(status({ osm: "error" }), status({}))).toBe(false);
    expect(asComplete(status({ osm: "error" }), status({ osm: "error" }))).toBe(true);
    expect(asComplete(status({}), status({ nps: "error", cotrex: "skipped" }))).toBe(true);
  });
});
