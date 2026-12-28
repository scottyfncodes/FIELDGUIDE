import { describe, expect, it, vi } from "vitest";
import { fetchHome, parseHome } from "../../src/lib/region";
import { fetchZone, standInZone } from "../../src/lib/zone";
import { fmtClock, tonightAt } from "../../src/lib/tonight";
import { inPlantKeyArea, nearCollection, placesWithin } from "../../src/lib/guideArea";
import { parseLeafPhotos, peakWeeks, photoWindow, seasonText, thin, weekOf, weekStart } from "../../src/lib/leafSeason";
import { QUESTS } from "../../src/lib/quests";
import { addObservation, getAtlas, reloadAtlas } from "../../src/lib/atlas";
import type { NewObservation } from "../../src/lib/atlas";

const PORTLAND = { lat: 45.52, lon: -122.68 }, MOAB = { lat: 38.57, lon: -109.55 }, DENVER = { lat: 39.74, lon: -104.99 };
const json = (b: unknown) => vi.fn(async (_u: string) => new Response(JSON.stringify(b)));

/* counts by week as iNaturalist returned them for 80 km around each city, Dec 2026 */
const BOSTON = [8, 8, 14, 6, 5, 6, 3, 7, 4, 3, 12, 8, 8, 14, 14, 31, 66, 52, 42, 30, 15, 30, 12, 13, 24, 20, 18, 16, 25, 29, 34, 52, 50, 68, 97, 126, 148, 223, 281, 440, 349, 480, 499, 413, 302, 180, 108, 80, 46, 24, 5, 19, 3];

describe("where the hand-made parts apply", () => {
  it("the plant key, collection and spots stay near Colorado", () => {
    expect(inPlantKeyArea(DENVER)).toBe(true);
    expect(inPlantKeyArea(PORTLAND)).toBe(false);
    expect(inPlantKeyArea(null)).toBe(false);
    expect(nearCollection(DENVER)).toBe(true);
    expect(nearCollection(PORTLAND)).toBe(false);
    expect(placesWithin("color", PORTLAND)).toEqual([]);
  });
  it("dark-sky places are found from anywhere, nearest first", () => {
    const m = placesWithin("sky", MOAB);
    expect(m.map((x) => x.p.name)).toContain("Arches National Park");
    expect(m.map((x) => x.mi)).toEqual([...m.map((x) => x.mi)].sort((a, b) => a - b));
  });
});

describe("the clock and the state at a point", () => {
  it("asks for the time zone of a rounded point, and gives up quietly", async () => {
    const f = json({ timezone: "America/Los_Angeles" });
    expect(await fetchZone(45.5234, -122.6761, f as unknown as typeof fetch)).toBe("America/Los_Angeles");
    expect(f.mock.calls[0][0]).toContain("latitude=45.52&longitude=-122.68");
    expect(await fetchZone(1, 1, json({ timezone: "Mars/Olympus" }) as unknown as typeof fetch)).toBeNull();
    expect(await fetchZone(2, 2, vi.fn(async () => { throw new Error("offline"); }) as unknown as typeof fetch)).toBeNull();
  });
  it("a stalled first answer is retried", async () => {
    let n = 0;
    const f = vi.fn(async () => { if (!n++) throw new Error("stalled"); return new Response(JSON.stringify({ timezone: "America/Boise" })); });
    expect(await fetchZone(3, 3, f as unknown as typeof fetch)).toBe("America/Boise");
  });
  it("without an answer, only a device clock that could be right there is used", () => {
    const now = new Date("2026-12-28T20:00:00Z");
    expect(standInZone(-122.68, "America/Los_Angeles", now)).toEqual({ tz: "America/Los_Angeles", basis: "device" });
    expect(standInZone(-71.06, "UTC", now)).toEqual({ tz: "Etc/GMT+5", basis: "estimate" });
    expect(standInZone(139.7, "America/Denver", now)).toEqual({ tz: "Etc/GMT-9", basis: "estimate" });
    expect(fmtClock(tonightAt(42.36, -71.06, "Etc/GMT+5", now).sunset, "Etc/GMT+5")).toMatch(/^4:1\d/);
  });
  it("sunset is told on that clock", () => {
    const now = new Date("2026-12-28T20:00:00Z");
    expect(fmtClock(tonightAt(PORTLAND.lat, PORTLAND.lon, "America/Los_Angeles", now).sunset, "America/Los_Angeles")).toMatch(/^4:3\d/);
  });
  it("reads country and state, not the county or the continent", async () => {
    const answer = { results: { standard: [{ name: "North America", admin_level: -10 }, { name: "United States", admin_level: 0 }, { name: "Oregon", admin_level: 10 }, { name: "Multnomah", admin_level: 20 }] } };
    expect(parseHome(answer)).toEqual(["United States", "Oregon"]);
    expect(await fetchHome(45.5234, -122.6761, json(answer) as unknown as typeof fetch)).toEqual(["United States", "Oregon"]);
    expect(parseHome({})).toBeNull();
  });
});

describe("when the leaves turn", () => {
  it("finds Boston's peak in October", () => {
    const s = peakWeeks(BOSTON, 42)!;
    expect(seasonText(s)).toMatch(/^(late September|early October) to (early|mid) November$/);
    expect(weekStart(2026, s.peak).getMonth()).toBe(9);
  });
  it("says nothing when there are too few photos or no autumn hump", () => {
    expect(peakWeeks(BOSTON.map((n) => Math.floor(n / 100)), 42)).toBeNull();
    expect(peakWeeks(Array(53).fill(20), 25)).toBeNull();
  });
  it("shows the last 30 days in season and the last finished peak out of it", () => {
    const s = peakWeeks(BOSTON, 42)!;
    expect(photoWindow(s, new Date(2026, 9, 20)).live).toBe(true);
    const after = photoWindow(s, new Date(2026, 11, 28));
    expect([after.live, after.from.getFullYear()]).toEqual([false, 2026]);
    expect(photoWindow(s, new Date(2027, 2, 1)).from.getFullYear()).toBe(2026);
    expect(weekOf(new Date(2026, 0, 1))).toBe(1);
    expect(weekOf(new Date(2026, 11, 31))).toBe(53);
  });
  it("drops hidden locations and keeps one photo per patch", () => {
    const o = (id: number, over = {}) => ({ id, observed_on: `2026-10-${10 + id}`, geojson: { coordinates: [-71.06, 42.36] }, taxon: { name: "Acer rubrum" }, ...over });
    const p = parseLeafPhotos({ results: [o(1), o(2), o(3, { obscured: true }), o(4, { geojson: null })] });
    expect(p.map((x) => x.id)).toEqual([1, 2]);
    expect(thin(p, 3).map((x) => x.id)).toEqual([2]);
  });
});

describe("quests that work anywhere", () => {
  const spot = (id: number, iconic: string): NewObservation => ({
    kind: "find", speciesId: null, candidates: [], idMethod: "compare", placeRef: null, note: "", photoId: null, thumb: null, coords: null,
    taxon: { id, name: `T ${id}`, common: null, iconic, sensitive: false },
  });
  const progress = (id: string) => QUESTS.find((q) => q.id === id)!.progress(getAtlas());
  it("count animals by kind and plants by name", () => {
    reloadAtlas();
    [spot(1, "Aves"), spot(2, "Aves"), spot(3, "Arachnida"), spot(4, "Plantae")].forEach((o) => addObservation(o));
    expect(progress("wild-trio")).toMatchObject({ count: 2, target: 3 });
    expect(progress("five-plants").count).toBe(1);
  });
});
