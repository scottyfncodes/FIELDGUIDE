import { useLayoutEffect, useRef } from "react";
import { fetchFeatures } from "../lib/ground/features";
import type { GroundLabel } from "../lib/ground/features";
import type { Detail } from "../lib/ground/plan";
import type { LandAnswer, LandAsk } from "../lib/ground/terrain.worker";
import { drawGround, inkLand, inkTile } from "../lib/ground/draw";
import type { TerrainInk, VecInk } from "../lib/ground/draw";
import { TileShelf } from "../lib/ground/tiles";
import { FEATURES_MAX_Z, TERRAIN_MAX_Z, tileKeys, tilesFor, zoomFor } from "../lib/ground/sheet";
import type { Sheet, View } from "../lib/ground/sheet";

/* ============================================================
   THE GROUND UNDER THE TRAILS
   One canvas behind the map's marks: real terrain, water, parks, roads.
   While a finger is down the finished drawing just moves with it; the ink is
   redone once the map settles, so panning stays smooth. If the tiles don't
   come (no signal, a source down), the sheet is plain paper and the map says so.
   ============================================================ */

const MARGIN = 80; // drawn past the frame on every side, so a pan has paper to show
const SETTLE_MS = 110;
const SLOW_MS = 4000; // with a saved map to hand, a weak signal gets this long

const features = new TileShelf(
  (z, x, y) => fetchFeatures(z, x, y).then((s): { ink: VecInk; labels: GroundLabel[] } => ({ ink: inkTile(s), labels: s.labels })), 60);

export interface GroundInfo {
  /** feet between contour lines, once they're drawn */
  interval: number | null;
  terrain: "wait" | "ok" | "fail";
  features: "wait" | "ok" | "fail";
}

/** This browser can draw the ground. (Old Safari and the unit-test DOM can't.) */
export const canDrawGround = () => typeof Path2D !== "undefined" && typeof Worker !== "undefined" && typeof DecompressionStream !== "undefined";

interface Props {
  sheet: Sheet; view: View; size: { w: number; h: number };
  /** the closest map levels saved on the device here, if any: what to fall back on when closer ones don't come */
  saved: Detail | null;
  onDrawn: (labels: GroundLabel[], info: GroundInfo, zoom: number) => void;
}

export function MapGround({ sheet, view, size, saved, onDrawn }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const now = useRef({ sheet, view, size, saved, onDrawn });
  now.current = { sheet, view, size, saved, onDrawn };
  /* closer squares than the saved ones: how long to wait for them, and when to ask again after giving up */
  const reach = useRef({ since: 0, giveUpUntil: 0 });
  const drawn = useRef<{ sheet: Sheet; view: View; z: number; size: { w: number; h: number } } | null>(null);
  const land = useRef<{ key: string; ink: TerrainInk } | null>(null);
  const surveyor = useRef<{ worker: Worker; asked: number; answered: number; lost: boolean } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>();
  const alive = useRef<boolean>(true);

  const later = (ms: number) => { clearTimeout(timer.current); timer.current = setTimeout(() => redraw(), ms); };

  /* the finished drawing follows the view until it's redone */
  const follow = () => {
    const c = canvas.current, d = drawn.current, { view: v, size: s } = now.current;
    if (!c || !d) return;
    const r = v.k / d.view.k;
    c.style.transform = `translate(${(d.view.cx - v.cx) * v.k + s.w / 2 - (d.size.w / 2 + MARGIN) * r}px, ${(d.view.cy - v.cy) * v.k + s.h / 2 - (d.size.h / 2 + MARGIN) * r}px) scale(${r})`;
  };

  /* `ask`: the view may have changed, so check the land too. Off when the redraw is itself the answer. */
  function redraw(ask = true) {
    const c = canvas.current, { sheet: sh, view: v, size: s, saved: own } = now.current;
    if (!alive.current || !c) return;
    const w = s.w + MARGIN * 2, h = s.h + MARGIN * 2;
    const arrived = () => { if (alive.current) later(60); };

    const z = zoomFor(sh, v.k, 512);
    const far = own && (navigator.onLine === false || Date.now() < reach.current.giveUpUntil);
    const vr = tilesFor(sh, v, w, h, Math.max(0, Math.min(far ? own.vec : FEATURES_MAX_Z, Math.round(z + 0.3))));
    const tr = tilesFor(sh, v, w, h, Math.max(0, Math.min(far ? own.land : TERRAIN_MAX_Z, Math.round(z + 0.6))));
    const vecKeys = tileKeys(vr);
    for (const t of vecKeys) features.want(vr.z, t.x, t.y, arrived);

    const vec = vecKeys.map((t) => ({ ...t, tile: features.get(`${vr.z}/${t.x}/${t.y}`), failed: features.failed(`${vr.z}/${t.x}/${t.y}`) }));
    const waiting = vec.some((t) => !t.tile && !t.failed);
    if (own && !far && (vr.z > own.vec || tr.z > own.land)) {
      const r = reach.current, late = waiting || (surveyor.current && surveyor.current.answered !== surveyor.current.asked);
      if (!late) r.since = 0;
      else if (!r.since) { r.since = Date.now(); later(SLOW_MS + 50); }
      if (vec.some((t) => t.failed) || surveyor.current?.lost || (late && Date.now() - r.since > SLOW_MS)) {
        reach.current = { since: 0, giveUpUntil: Date.now() + 30_000 };
        redraw();
        return;
      }
    }
    /* zooming to a new level: keep the old drawing up until the new one is ready */
    if (waiting && drawn.current?.sheet === sh && drawn.current.z !== vr.z && drawn.current.z >= 0) return;

    const place = (tz: number, x: number, y: number, tilePx: number) => {
      const n = 2 ** tz;
      return {
        ox: w / 2 + ((x / n - sh.u0) * sh.worldMi - v.cx) * v.k,
        oy: h / 2 + ((y / n - sh.v0) * sh.worldMi - v.cy) * v.k,
        size: (sh.worldMi * v.k) / n / tilePx,
      };
    };

    /* ask for the land under this view; the answer redraws it */
    const sv = surveyor.current;
    if (ask && sv) {
      const at = place(tr.z, tr.x0, tr.y0, 256);
      const q: LandAsk = {
        id: ++sv.asked, range: tr, cellFt: (sh.worldMi * 5280) / 2 ** tr.z / 256,
        win: { x0: (MARGIN - at.ox) / at.size, y0: (MARGIN - at.oy) / at.size, x1: (w - MARGIN - at.ox) / at.size, y1: (h - MARGIN - at.oy) / at.size },
        inUse: land.current?.ink.interval ?? 0, maxLines: z >= 10 ? 22 : z >= 9.3 ? 14 : 9, // a wide view of mountains needs far fewer lines
        have: land.current?.key ?? null,
      };
      sv.worker.postMessage(q);
    }
    const landDone = !sv || sv.answered === sv.asked;
    const ink = land.current?.ink ?? null;

    const dpr = Math.min(2, window.devicePixelRatio || 1); // soft ground; the trails and names above are full sharpness
    c.width = Math.round(w * dpr); c.height = Math.round(h * dpr);
    c.style.width = `${w}px`; c.style.height = `${h}px`;
    const ctx = c.getContext("2d");
    if (!ctx) return;
    drawGround(ctx, w, h, dpr, z,
      vec.flatMap((t) => (t.tile ? [{ ink: t.tile.ink, at: place(vr.z, t.x, t.y, 1) }] : [])),
      ink && { ink, at: place(ink.range.z, ink.range.x0, ink.range.y0, 256) });
    drawn.current = { sheet: sh, view: v, size: s, z: vec.some((t) => t.tile) ? vr.z : -1 };
    c.dataset.ready = String(!waiting && landDone);
    follow();
    now.current.onDrawn(vec.flatMap((t) => t.tile?.labels ?? []), {
      interval: ink?.interval || null,
      terrain: ink ? "ok" : landDone && (!sv || sv.lost) ? "fail" : "wait",
      features: vec.some((t) => t.tile) ? "ok" : waiting ? "wait" : "fail",
    }, z);
  }

  useLayoutEffect(() => {
    alive.current = true;
    const worker = new Worker(new URL("../lib/ground/terrain.worker.ts", import.meta.url), { type: "module" });
    const sv = (surveyor.current = { worker, asked: 0, answered: 0, lost: false as boolean });
    worker.onmessage = ({ data: a }: MessageEvent<LandAnswer>) => {
      if (a.id !== sv.asked) return; // the view has moved on
      sv.answered = a.id; sv.lost = a.state === "none";
      if (a.state === "ok") land.current = { key: a.key, ink: inkLand(a) };
      redraw(false);
    };
    worker.onerror = () => { sv.answered = sv.asked; sv.lost = true; redraw(false); };
    return () => { alive.current = false; clearTimeout(timer.current); worker.terminate(); surveyor.current = null; };
  }, []);
  useLayoutEffect(() => {
    const d = drawn.current;
    if (d && d.sheet === sheet) {
      follow();
      const drift = Math.max(Math.abs(d.view.cx - view.cx), Math.abs(d.view.cy - view.cy)) * view.k;
      const r = view.k / d.view.k;
      /* about to run off the drawn paper: don't wait for the finger to lift */
      if (r === 1 && drift > MARGIN * 0.8) { clearTimeout(timer.current); redraw(); return; }
      later(SETTLE_MS);
    } else { drawn.current = null; land.current = null; later(0); }
  }, [sheet, view, size.w, size.h, saved?.vec, saved?.land]);
  return <canvas ref={canvas} className="dm-ground" aria-hidden="true" />;
}
