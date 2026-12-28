import { cached, getJson, keptAnswer, store } from "./inat";
import { parseWildSpecies } from "./wildlife";
import type { WildSpecies } from "./wildlife";

/* ---------- WHEN THE LEAVES TURN HERE ----------
   iNaturalist people can mark a plant photo "Colored Leaves" (term 36, value
   39; checked against /controlled_terms). Around any point that gives:
     weeks     how many such photos were taken in each week of the year, all years
     season    the weeks that usually hold the peak, or null when there are too few
     species   which plants they were
     photos    where, this season (or last season, when this one hasn't started)
   Points are rounded to about 1 km. Counts follow people as well as leaves, and
   the screen says so. */
const TERM = "term_id=36&term_value_id=39&verifiable=true";
export const LEAF_RADIUS_MI = 50;
const at = (lat: number, lon: number) => `lat=${lat.toFixed(2)}&lng=${lon.toFixed(2)}&radius=80`;
const DAY = 86_400_000;
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

export interface LeafSeason { from: number; to: number; peak: number }

/** Weeks to look for autumn in: leaves also color in a drought or a hard spring. */
export const autumnWeeks = (lat: number): [number, number] => (lat >= 0 ? [32, 52] : [6, 26]);

/** The run of weeks around the busiest one that stay above 60% of it, on a three-week average. */
export function peakWeeks(weeks: number[], lat: number): LeafSeason | null {
  const [a, b] = autumnWeeks(lat);
  const avg = (w: number) => (weeks[w - 2] + weeks[w - 1] + (weeks[w] ?? 0)) / 3;
  const run = Array.from({ length: b - a + 1 }, (_, i) => ({ w: a + i, v: avg(a + i) }));
  if (weeks.slice(a - 1, b).reduce((x, y) => x + y, 0) < 60) return null;
  const top = run.reduce((m, x) => (x.v > m.v ? x : m));
  let from = top.w, to = top.w;
  while (from > a && avg(from - 1) >= top.v * 0.6) from--;
  while (to < b && avg(to + 1) >= top.v * 0.6) to++;
  /* no autumn hump: evergreen country, or color all year */
  const elsewhere = weeks.filter((_, i) => i + 1 < a || i + 1 > b).reduce((x, y) => x + y, 0) / (53 - (b - a + 1));
  return top.v >= elsewhere * 2 ? { from, to, peak: top.w } : null;
}

/** The first day of a week of the year. */
export const weekStart = (year: number, week: number) => new Date(year, 0, 1 + (week - 1) * 7);
export const weekOf = (d: Date) => Math.min(53, Math.floor((new Date(d.getFullYear(), d.getMonth(), d.getDate(), 12).getTime() - new Date(d.getFullYear(), 0, 1).getTime()) / (7 * DAY)) + 1);
const part = (d: Date) => `${d.getDate() <= 10 ? "early" : d.getDate() <= 20 ? "mid" : "late"} ${d.toLocaleDateString("en-US", { month: "long" })}`;
/** "mid October to early November" */
export function seasonText(s: LeafSeason, year = 2026): string {
  const end = weekStart(year, s.to); end.setDate(end.getDate() + 6);
  const a = part(weekStart(year, s.from)), b = part(end);
  return a === b ? a : `${a} to ${b}`;
}

/** What each answer is filed under, here and in a saved area. */
export const leafKey = {
  weeks: (lat: number, lon: number) => `leafwk:${lat.toFixed(2)},${lon.toFixed(2)}`,
  species: (lat: number, lon: number) => `leafsp:${lat.toFixed(2)},${lon.toFixed(2)}`,
  photos: (lat: number, lon: number, from: Date, to: Date) => `leafph:${lat.toFixed(2)},${lon.toFixed(2)}:${iso(from)}:${iso(to)}`,
};

export async function fetchLeafWeeks(lat: number, lon: number, fetchImpl?: typeof fetch): Promise<number[] | null> {
  const key = leafKey.weeks(lat, lon);
  const hit = cached<number[]>(key, 14 * DAY);
  if (hit) return hit;
  try {
    const w = (await getJson(`/observations/histogram?${at(lat, lon)}&${TERM}&date_field=observed&interval=week_of_year`, fetchImpl))?.results?.week_of_year;
    if (!w || typeof w !== "object") return null;
    const out = Array.from({ length: 53 }, (_, i) => (typeof w[i + 1] === "number" ? w[i + 1] : 0));
    store(key, out);
    return out;
  } catch { return keptAnswer(key); }
}

export async function fetchLeafSpecies(lat: number, lon: number, fetchImpl?: typeof fetch): Promise<WildSpecies[] | null> {
  const key = leafKey.species(lat, lon);
  const hit = cached<WildSpecies[]>(key, 14 * DAY);
  if (hit) return hit;
  try {
    const months = lat >= 0 ? "9,10,11" : "3,4,5";
    const out = parseWildSpecies(await getJson(`/observations/species_counts?${at(lat, lon)}&${TERM}&month=${months}&per_page=8`, fetchImpl));
    store(key, out);
    return out;
  } catch { return keptAnswer(key); }
}

export interface LeafPhoto { id: number; name: string; lat: number; lon: number; on: string }

export function parseLeafPhotos(j: any): LeafPhoto[] {
  return (Array.isArray(j?.results) ? j.results : []).flatMap((o: any): LeafPhoto[] => {
    const [lon, lat] = o?.geojson?.coordinates ?? [];
    if (typeof o?.id !== "number" || typeof lat !== "number" || typeof lon !== "number" || o.obscured || typeof o.observed_on !== "string") return [];
    return [{ id: o.id, name: o.taxon?.preferred_common_name ?? o.taxon?.name ?? "Unnamed plant", lat, lon, on: o.observed_on }];
  });
}

/** Which stretch of time the map should show: the last 30 days in season, otherwise the last peak that finished. */
export function photoWindow(s: LeafSeason, now: Date): { from: Date; to: Date; live: boolean } {
  const w = weekOf(now), y = now.getFullYear();
  if (w >= s.from && w <= s.to + 1) return { from: new Date(now.getTime() - 30 * DAY), to: now, live: true };
  const year = w > s.to ? y : y - 1, to = weekStart(year, s.to);
  to.setDate(to.getDate() + 6);
  return { from: weekStart(year, s.from), to, live: false };
}

export async function fetchLeafPhotos(lat: number, lon: number, from: Date, to: Date, fetchImpl?: typeof fetch): Promise<LeafPhoto[] | null> {
  const key = leafKey.photos(lat, lon, from, to);
  const hit = cached<LeafPhoto[]>(key, 2 * DAY);
  if (hit) return hit;
  try {
    const out = parseLeafPhotos(await getJson(`/observations?${at(lat, lon)}&${TERM}&d1=${iso(from)}&d2=${iso(to)}&geoprivacy=open&taxon_geoprivacy=open&order_by=observed_on&per_page=200`, fetchImpl));
    store(key, out);
    return out;
  } catch { return keptAnswer(key); }
}

/** One photo per patch of ground (the newest), so a city park doesn't bury the map. */
export function thin(photos: LeafPhoto[], miles: number): LeafPhoto[] {
  const seen = new Set<string>();
  return photos.slice().sort((a, b) => b.on.localeCompare(a.on)).filter((p) => {
    const k = `${Math.round((p.lat * 69) / miles)}:${Math.round((p.lon * 69 * Math.cos((p.lat * Math.PI) / 180)) / miles)}`;
    return seen.has(k) ? false : !!seen.add(k);
  });
}
