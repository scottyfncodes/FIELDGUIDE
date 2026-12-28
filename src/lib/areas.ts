import { useSyncExternalStore } from "react";
import { TRAILS } from "../data/trails";
import { discover, rerank, roundForQuery } from "./discover";
import type { DiscoveryResult, FoundTrail, Origin } from "./discover";
import { haversineMi } from "./geo";
import { MAX_AT_ONCE, MAX_FEATURE_BYTES, MAX_SAVE_MI, heldOf, planFor } from "./ground/plan";
import type { Detail, Plan, PlanTile } from "./ground/plan";
import { canKeep, erase, keysIn, read, readAll, write } from "./ground/kept";
import { keepAnswer } from "./inat";
import { fetchZone } from "./zone";

/* ---------- SAVED AREAS ----------
   "Save this area": the trails around a point, the map under them and the leaf
   season there, kept on this device so the place works with no signal.
   - Everything saved is a dated copy. The screens say so, and check for a newer
     answer whenever there's signal.
   - A save is only called done once every square is on the device. It can stop
     at any point (lost signal, closed app) and picks up where it left off.
   - What's here is counted from storage at every start, never assumed. */

export type Pause = "signal" | "busy" | "full" | "stopped" | "closed" | "limit";
/** What's written down about an area. */
interface AreaRecord {
  id: string; label: string; kind: Origin["kind"]; lat: number; lon: number; radiusMi: number;
  /** when its trails were last checked against the sources, and how many there are */
  trailsAt: number; trails: number;
  /** sources that didn't answer when they were */
  silent: Source[];
  /** when its map was last fetched whole; null until then */
  mapAt: number | null;
  bytes: number;
}
export interface SavedArea extends AreaRecord {
  state: "saving" | "paused" | "ready";
  why: Pause | null;
  tiles: number; held: number;
  /** how full each index square is, 0 to 1 */
  squares: number[];
  /** the closest map levels held across the whole area */
  detail: Detail | null;
}
type Source = keyof DiscoveryResult["status"];
interface TrailCopy { trails: FoundTrail[]; status: DiscoveryResult["status"]; at: number; answers: Record<string, unknown> }

const FRESH_MAP_MS = 30 * 86_400_000;
const offline = () => typeof navigator !== "undefined" && navigator.onLine === false;

/* ---- the list, as the screens see it ---- */
let areas: SavedArea[] = [];
let possible = false;
/** the point whose trails are being gathered, before there's anything to list */
let starting: string | null = null;
let trouble: { id: string; what: "trails" | "full" } | null = null;
const shot = () => ({ areas, possible, starting, trouble });
let snap = shot();
const listeners = new Set<() => void>();
const tell = () => { snap = shot(); listeners.forEach((l) => l()); };
const patch = (id: string, p: Partial<SavedArea>) => { areas = areas.map((a) => (a.id === id ? { ...a, ...p } : a)); tell(); };
const byId = (id: string) => areas.find((a) => a.id === id);
const subscribe = (l: () => void) => { listeners.add(l); void areasReady(); return () => { listeners.delete(l); }; };
export const useAreas = () => useSyncExternalStore(subscribe, () => snap, () => snap);
export const getAreas = () => areas;

const plans = new Map<string, Plan>();
export function planOf(a: Pick<AreaRecord, "id" | "lat" | "lon" | "radiusMi">): Plan {
  let p = plans.get(a.id);
  if (!p) plans.set(a.id, (p = planFor(a.lat, a.lon, a.radiusMi)));
  return p;
}
const recordOf = ({ id, label, kind, lat, lon, radiusMi, trailsAt, trails, silent, mapAt, bytes }: SavedArea): AreaRecord =>
  ({ id, label, kind, lat, lon, radiusMi, trailsAt, trails, silent, mapAt, bytes });
const note = (id: string) => { const a = byId(id); return a ? write("areas", id, recordOf(a)) : Promise.resolve(); };

let loading: Promise<void> | null = null;
/** Reads what's saved, once. */
export function areasReady(): Promise<void> {
  return (loading ??= (async () => {
    possible = await canKeep();
    const list = possible ? await readAll<AreaRecord>("areas") : [];
    if (list.length) {
      const keys = await keysIn("tiles");
      areas = list.sort((a, b) => b.trailsAt - a.trailsAt).map((r) => {
        const plan = planOf(r), h = heldOf(plan, (k) => keys.has(k)), whole = h.held === plan.tiles.length;
        return { ...r, ...h, tiles: plan.tiles.length, state: whole ? "ready" : "paused", why: whole ? null : "closed" };
      });
      for (const a of areas) read<TrailCopy>("trails", a.id).then((c) => { for (const [k, v] of Object.entries(c?.answers ?? {})) keepAnswer(k, v); });
    }
    tell();
  })());
}

/* ---- which saved area answers for a point ---- */
const SLACK_MI = 0.7; // map services only ever hear the point to the nearest 0.01 degrees
export const saveRadius = (radiusMi: number) => Math.min(radiusMi, MAX_SAVE_MI);
const reaches = (a: AreaRecord, p: { lat: number; lon: number }, radiusMi: number) => haversineMi(a.lat, a.lon, p.lat, p.lon) + radiusMi <= a.radiusMi + SLACK_MI;

/** The saved area to use at a point: one that holds the whole search if there is one, else the one whose middle is nearest. */
export function areaAt(list: SavedArea[], p: { lat: number; lon: number }, radiusMi: number): { area: SavedArea; whole: boolean } | null {
  const here = list.map((area) => ({ area, mi: haversineMi(area.lat, area.lon, p.lat, p.lon), whole: reaches(area, p, radiusMi) }))
    .filter((x) => x.mi <= x.area.radiusMi)
    .sort((a, b) => Number(b.whole) - Number(a.whole) || a.mi - b.mi);
  return here[0] ? { area: here[0].area, whole: here[0].whole } : null;
}

export interface KeptTrails { result: DiscoveryResult; area: SavedArea; whole: boolean }
export async function keptTrails(origin: Origin, radiusMi: number): Promise<KeptTrails | null> {
  await areasReady();
  const hit = areaAt(areas, origin, radiusMi);
  const copy = hit && (await read<TrailCopy>("trails", hit.area.id));
  return copy ? { ...hit, result: rerank(copy.trails, origin, radiusMi, TRAILS, copy.status, copy.at) } : null;
}

/** A live answer beats the saved one only if every source that answered then answers now. */
export const asComplete = (live: DiscoveryResult["status"], saved: DiscoveryResult["status"]) =>
  (Object.keys(saved) as Source[]).every((k) => saved[k].status !== "ok" || live[k].status === "ok");

/** A live search of exactly this area came back whole: keep it, so the copy is as new as the last look. */
export async function freshen(id: string, live: DiscoveryResult): Promise<void> {
  const a = byId(id), old = await read<TrailCopy>("trails", id);
  if (!a || !old || live.radiusMi !== a.radiusMi || roundForQuery(live.origin.lat) !== roundForQuery(a.lat) || roundForQuery(live.origin.lon) !== roundForQuery(a.lon)) return;
  await keepTrails(id, live, old.answers).catch(() => { /* out of room: the older copy still stands */ });
}

async function keepTrails(id: string, r: DiscoveryResult, answers: Record<string, unknown>) {
  const copy: TrailCopy = { trails: r.trails, status: r.status, at: r.at, answers };
  await write("trails", id, copy);
  patch(id, { trailsAt: r.at, trails: r.trails.length + r.atlas.length, silent: (Object.keys(r.status) as Source[]).filter((k) => r.status[k].status === "error") });
  await note(id);
}

/* ---- the leaf season and the clock there: nice to have, so a miss doesn't hold up the save ---- */
async function gatherAnswers(lat: number, lon: number): Promise<Record<string, unknown>> {
  const { fetchLeafPhotos, fetchLeafSpecies, fetchLeafWeeks, leafKey, peakWeeks, photoWindow } = await import("./leafSeason");
  const out: Record<string, unknown> = {};
  const keep = (k: string, v: unknown) => { if (v != null) { out[k] = v; keepAnswer(k, v); } };
  const [weeks, species] = await Promise.all([fetchLeafWeeks(lat, lon), fetchLeafSpecies(lat, lon), fetchZone(lat, lon)]);
  keep(leafKey.weeks(lat, lon), weeks); keep(leafKey.species(lat, lon), species);
  const season = weeks && peakWeeks(weeks, lat);
  if (season) {
    const w = photoWindow(season, new Date());
    keep(leafKey.photos(lat, lon, w.from, w.to), await fetchLeafPhotos(lat, lon, w.from, w.to));
  }
  return out;
}

/* ---- saving ---- */
interface Job { id: string; stop: AbortController; why: Pause | null }
let job: Job | null = null;
/** areas cut off while the app was open: they carry on when the signal returns. A phone with one bar
    still calls itself online, so they also try on a timer, less and less often: the map service may be the one saying no. */
const waiting = new Set<string>();
const AGAIN_MS = 30_000, SLOWEST_MS = 16 * 60_000;
let nap = AGAIN_MS, alarm: ReturnType<typeof setTimeout> | undefined;
const carryOn = () => { const id = [...waiting][0]; if (id && !job && !offline()) void finishArea(id); };
const tryLater = (id: string) => { waiting.add(id); clearTimeout(alarm); alarm = setTimeout(carryOn, nap); nap = Math.min(nap * 2, SLOWEST_MS); };
if (typeof window !== "undefined") window.addEventListener("online", () => { nap = AGAIN_MS; carryOn(); });

export const areaId = (o: { lat: number; lon: number }, radiusMi: number) => `${roundForQuery(o.lat)},${roundForQuery(o.lon)},${saveRadius(radiusMi)}`;

export async function saveArea(origin: Origin, radiusMi: number): Promise<void> {
  await areasReady();
  const id = areaId(origin, radiusMi), r = saveRadius(radiusMi);
  if (job || starting) return;
  trouble = null; starting = id; tell();
  try {
    /* saved data outlives a cleanup only if the browser agrees; it may say no, and the screen says which */
    void navigator.storage?.persist?.().catch(() => false);
    const live = await discover(origin, r, TRAILS);
    if (!Object.values(live.status).some((s) => s.status === "ok")) { trouble = { id, what: "trails" }; return; }
    const plan = planFor(origin.lat, origin.lon, r);
    const rec: SavedArea = {
      id, label: origin.label.replace(/^near /i, ""), kind: origin.kind, lat: origin.lat, lon: origin.lon, radiusMi: r,
      trailsAt: live.at, trails: 0, silent: [], mapAt: null, bytes: 0,
      state: "saving", why: null, tiles: plan.tiles.length, held: 0, squares: [], detail: null,
    };
    plans.set(id, plan);
    const before = areas;
    areas = [rec, ...areas.filter((a) => a.id !== id)];
    try { await keepTrails(id, live, {}); } catch { areas = before; trouble = { id, what: "full" }; return; }
  } finally { starting = null; tell(); }
  await finishArea(id);
}

/** Checks the trails again, and the map if it's more than a month old. The old copy stands until the new one is in. */
export async function updateArea(id: string): Promise<void> {
  const a = byId(id);
  if (!a || job || starting) return;
  trouble = null; starting = id; tell();
  let ok = false;
  try {
    const live = await discover({ kind: a.kind, label: a.label, lat: a.lat, lon: a.lon }, a.radiusMi, TRAILS);
    const old = await read<TrailCopy>("trails", id);
    ok = Object.values(live.status).some((s) => s.status === "ok") && (!old || asComplete(live.status, old.status));
    if (ok) await keepTrails(id, live, old?.answers ?? {}).catch(() => { ok = false; trouble = { id, what: "full" }; });
    else trouble = { id, what: "trails" };
  } finally { starting = null; tell(); }
  if (ok) await finishArea(id, a.mapAt != null && Date.now() - a.mapAt > FRESH_MAP_MS);
}

const pause = (ms: number, stop: AbortSignal) => new Promise<void>((r) => { const t = setTimeout(r, ms); stop.addEventListener("abort", () => { clearTimeout(t); r(); }, { once: true }); });

/** One square, tried three times. */
async function fetchTile(t: PlanTile, stop: AbortSignal): Promise<ArrayBuffer | "signal" | "busy"> {
  const load = t.kind === "f" ? (await import("./ground/features")).loadFeatures : (await import("./ground/terrain")).loadTerrain;
  let why: "signal" | "busy" = "signal";
  for (let i = 0; i < 3 && !stop.aborted; i++) {
    if (offline()) return "signal";
    try { return await load(t.z, t.x, t.y, stop); } catch (e) {
      const http = (e as { status?: number })?.status;
      if (http === 404) return new ArrayBuffer(0); // nothing is mapped there
      why = http ? "busy" : "signal";
      if (i < 2) await pause(http ? 2000 * 3 ** i : 1000 * 3 ** i, stop);
    }
  }
  return why;
}

/** Fetches whatever an area is still missing. */
export async function finishArea(id: string, again = false): Promise<void> {
  const a = byId(id);
  if (!a || job) return;
  const stop = new AbortController(), run: Job = { id, stop, why: null };
  job = run; waiting.delete(id);
  patch(id, { state: "saving", why: null });
  /* a phone that sleeps stops downloading */
  const awake = (navigator as { wakeLock?: { request(k: "screen"): Promise<{ release(): Promise<void> }> } }).wakeLock?.request("screen").catch(() => null);

  const plan = planOf(a), here = await keysIn("tiles");
  let bytes = 0, featureBytes = 0, drawnAt = 0;
  const show = () => { drawnAt = Date.now(); patch(id, { ...heldOf(plan, (k) => here.has(k)), bytes }); };
  const extras = (async () => {
    const had = (await read<TrailCopy>("trails", id))?.answers ?? {};
    if (!again && Object.keys(had).length) return;
    const answers = await gatherAnswers(a.lat, a.lon), copy = await read<TrailCopy>("trails", id); // read again: the trails may have been checked meanwhile
    if (copy && byId(id) && Object.keys(answers).length) await write("trails", id, { ...copy, answers: { ...copy.answers, ...answers } });
  })().catch(() => {});
  for (const t of plan.tiles) if (here.has(t.key)) bytes += (await read<ArrayBuffer>("tiles", t.key))?.byteLength ?? 0;
  show();

  /* water, roads and names again when asked; the hills don't change */
  const todo = plan.tiles.filter((t) => !here.has(t.key) || (again && t.kind === "f"));
  const line = (kind: PlanTile["kind"]) => {
    let misses = 0;
    const q = todo.filter((t) => t.kind === kind);
    return Array.from({ length: MAX_AT_ONCE }, async () => {
      for (let t = q.shift(); t && !stop.signal.aborted; t = q.shift()) {
        if (t.kind === "f" && featureBytes >= MAX_FEATURE_BYTES) { run.why = "limit"; return; }
        const got = await fetchTile(t, stop.signal);
        if (stop.signal.aborted) return;
        if (typeof got === "string") {
          run.why = got;
          /* a stray miss is skipped; a run of them means this source is out of reach. The other may still answer. */
          if (++misses >= 4 || offline()) q.length = 0;
          continue;
        }
        misses = 0;
        try { await write("tiles", t.key, got); } catch { run.why = "full"; stop.abort(); return; }
        if (!here.has(t.key)) { here.add(t.key); bytes += got.byteLength; }
        if (t.kind === "f") featureBytes += got.byteLength;
        if (Date.now() - drawnAt > 120) show();
      }
    });
  };
  await Promise.all([...line("f"), ...line("t")]);
  if (!stop.signal.aborted) await Promise.race([extras, pause(12_000, stop.signal)]); // the map is what matters: don't hold it up for long
  void awake?.then((w) => w?.release()).catch(() => {});
  job = null;
  if (!byId(id)) { await eraseTiles(plan); return; } // removed while it was saving
  show();
  const all = byId(id)!.held === plan.tiles.length, why = all && !again ? null : run.why;
  patch(id, { state: all ? "ready" : "paused", why: all ? why : why ?? "signal", mapAt: all && !why && (again || !a.mapAt) ? Date.now() : a.mapAt });
  if (all) nap = AGAIN_MS; else if (why === "signal" || !why) tryLater(id);
  await note(id).catch(() => {});
  /* a wider copy of the same place takes over from a narrower one */
  if (all) for (const x of areas.filter((x) => x.radiusMi < a.radiusMi && roundForQuery(x.lat) === roundForQuery(a.lat) && roundForQuery(x.lon) === roundForQuery(a.lon))) await removeArea(x.id);
}

export function stopSaving() { if (job) { job.why = "stopped"; job.stop.abort(); } }

/** Squares shared with another saved area stay. */
function eraseTiles(plan: Plan) {
  const shared = new Set(areas.flatMap((x) => planOf(x).tiles.map((t) => t.key)));
  return erase("tiles", plan.tiles.map((t) => t.key).filter((k) => !shared.has(k))).catch(() => {});
}

export async function removeArea(id: string): Promise<void> {
  const a = byId(id);
  if (!a) return;
  areas = areas.filter((x) => x.id !== id);
  waiting.delete(id);
  if (job?.id === id) job.stop.abort();
  tell();
  await Promise.all([erase("areas", [id]), erase("trails", [id]), eraseTiles(planOf(a))]).catch(() => {});
}

/** Whether the browser has promised not to clear this by itself. Null when it won't say. */
export const promised = async (): Promise<boolean | null> => { try { return (await navigator.storage?.persisted?.()) ?? null; } catch { return null; } };
