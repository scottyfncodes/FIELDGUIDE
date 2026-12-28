import { TRAILS } from "../data/trails";
import { PLACES } from "./places";
import type { Place, PlaceKind } from "./places";
import { haversineMi } from "./geo";
import { COLORADO, bboxAround, intersects } from "./trailSources";

/* ---------- WHERE THE HAND-MADE PARTS APPLY ----------
   The app works from wherever the person is. Three things in it were made by
   hand for one part of the world: the Colorado trail collection, the fall-color
   spots and the plant key. They show up when someone is looking there, and stay
   out of the way when they aren't. Nothing here is a default. */
type Point = { lat: number; lon: number } | null | undefined;

/** How far a listed place can be and still be worth a drive: about three hours. */
export const DAY_TRIP_MI = 150;

/** The plant key covers Colorado and the country just over its border. */
export const inPlantKeyArea = (p: Point) => !!p && intersects(bboxAround(p.lat, p.lon, 40), COLORADO);

export interface NearPlace { p: Place; mi: number }

/** Listed places of one kind within `mi` of a point, nearest first. */
export function placesWithin(kind: PlaceKind, at: { lat: number; lon: number }, mi = DAY_TRIP_MI): NearPlace[] {
  return PLACES.filter((p) => p.kind === kind)
    .map((p) => ({ p, mi: haversineMi(at.lat, at.lon, p.lat, p.lon) }))
    .filter((x) => x.mi <= mi)
    .sort((a, b) => a.mi - b.mi);
}

/** Is the hand-checked trail collection a day trip from here? */
export const nearCollection = (p: Point) => !!p && TRAILS.some((t) => haversineMi(p.lat, p.lon, t.lat, t.lon) <= DAY_TRIP_MI);

