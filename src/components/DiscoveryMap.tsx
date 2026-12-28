import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import type { FoundTrail, Origin } from "../lib/discover";
import type { GroundLabel } from "../lib/ground/features";
import { isShield, nameBox, placeNames } from "../lib/ground/names";
import type { PlacedName, SheetName } from "../lib/ground/names";
import { ringPoints, sheetAt, zoomFor } from "../lib/ground/sheet";
import type { View } from "../lib/ground/sheet";
import { MapGround, canDrawGround } from "./MapGround";
import type { GroundInfo } from "./MapGround";

/* ============================================================
   THE FIELD SHEET
   A quad sheet drawn around wherever the search started: the search point
   at the center of a compass ring, real terrain, water, parks and roads
   printed quietly underneath (MapGround), and every trail's real mapped
   geometry inked on top, longer trails in a heavier line. World units are
   miles east/south of the search point (lib/ground/sheet.ts). Strokes and
   marks stay a fixed pixel size at any zoom.

   One finger or the mouse pans; pinch or the wheel zooms; the buttons zoom
   for anyone who can't pinch. A tap picks the nearest trail line. The list
   below the map is the accessible way through the same results.
   ============================================================ */

const HIT_PX = 22;

interface Props {
  origin: Origin;
  radiusMi: number;
  trails: FoundTrail[];
  spots: MapSpot[];
  selected: string | null;
  onSelect: (id: string | null) => void;
  onSelectSpot: (id: string) => void;
  /** what the spots are, when the map is about them and not about trails */
  about?: { noun: string; listed: boolean; key: ReactNode };
  /** trails are still being looked up: the ground shows first */
  searching?: boolean;
  children?: ReactNode;
}

/** A place marked on the sheet: a hand-checked trail, a fall-color spot, a dark-sky place. */
export interface MapSpot { id: string; name: string; lat: number; lon: number; shape: "tri" | "leaf" | "moon"; cls?: string; named?: boolean }
const SPOT_SHAPE: Record<MapSpot["shape"], string> = {
  tri: "M0,-8L7.5,5.500L-7.5,5.500Z",
  leaf: "M0,-10C7.5,-4.500 7.5,3.500 0,10C-7.5,3.500 -7.5,-4.500 0,-10Z",
  moon: "M-1.5,-7.500A7.5,7.5 0 1 0 7.4,1.500A6.2,6.2 0 0 1 -1.5,-7.500Z",
};
export function SpotMark({ shape, cls, on }: { shape: MapSpot["shape"]; cls?: string; on?: boolean }) {
  return <path d={SPOT_SHAPE[shape]} className={"dm-spot dm-spot-" + shape + (cls ? " " + cls : "") + (on ? " on" : "")} />;
}

const weight = (mi: number) => (mi >= 3 ? "long" : mi >= 1 ? "mid" : "short");
const HOME = { cx: 0, cy: 0 };

export function DiscoveryMap({ origin, radiusMi, trails, spots, selected, onSelect, onSelectSpot, about, searching, children }: Props) {
  const frame = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 360, h: 320 });
  const sheet = useMemo(() => sheetAt(origin.lat, origin.lon), [origin.lat, origin.lon]);
  const fitK = Math.min(size.w, size.h) / (radiusMi * 2.2);
  const [view, setView] = useState<View>({ ...HOME, k: fitK });
  const fitted = useRef(true);
  const drawable = useMemo(canDrawGround, []);
  const [ground, setGround] = useState<{ labels: GroundLabel[]; info: GroundInfo; view: View; zoom: number } | null>(null);
  const viewNow = useRef(view);
  viewNow.current = view;
  const onDrawn = useCallback((labels: GroundLabel[], info: GroundInfo, zoom: number) => setGround({ labels, info, zoom, view: viewNow.current }), []);

  useEffect(() => {
    const el = frame.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(([e]) => {
      const { width, height } = e.contentRect;
      if (width > 0 && height > 0) setSize({ w: Math.round(width), h: Math.round(height) });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  /* refit when the search changes or the frame resizes (unless the person has moved the map) */
  useEffect(() => { fitted.current = true; setView({ ...HOME, k: fitK }); }, [origin.lat, origin.lon, radiusMi]);
  useEffect(() => { if (fitted.current) setView({ ...HOME, k: fitK }); }, [fitK]);

  const lines = useMemo(() => trails.map((t) => ({
    id: t.id,
    w: weight(t.mappedMi),
    d: t.paths.map((p) => p.map(([la, lo], i) => `${i ? "L" : "M"}${sheet.x(lo).toFixed(3)},${sheet.y(la).toFixed(3)}`).join("")).join(""),
    pts: t.paths.flatMap((p) => p.filter((_, i) => i % 2 === 0 || i === p.length - 1).map(([la, lo]) => [sheet.x(lo), sheet.y(la)] as [number, number])),
  })), [trails, sheet]);
  /* a paper edge under every trail, so lines stay clear of roads and contours and of each other */
  const casing = useMemo(() => lines.map((l) => l.d).join(""), [lines]);

  const zoom = (f: number, at?: { x: number; y: number }) => setView((v) => {
    fitted.current = false;
    const k = Math.max(fitK * 0.6, Math.min(fitK * 40, v.k * f));
    if (!at) return { ...v, k };
    const wx = v.cx + (at.x - size.w / 2) / v.k, wy = v.cy + (at.y - size.h / 2) / v.k;
    return { k, cx: wx - (at.x - size.w / 2) / k, cy: wy - (at.y - size.h / 2) / k };
  });

  /* a picked trail slides clear of its card, which docks over the bottom of the map */
  useEffect(() => {
    const pts = lines.find((l) => l.id === selected)?.pts;
    const card = frame.current?.querySelector<HTMLElement>(".preview");
    if (!pts?.length || !card) return;
    const v = viewNow.current, clear = card.offsetTop, wide = card.offsetWidth > size.w * 0.7;
    if (!wide) return; // on a wide map the card sits in a corner
    const ys = pts.filter(([x]) => Math.abs((x - v.cx) * v.k) < size.w / 2).map(([, y]) => size.h / 2 + (y - v.cy) * v.k).filter((y) => y > 0 && y < size.h);
    if (!ys.length) return;
    const top = Math.min(...ys), bottom = Math.max(...ys);
    if (bottom < clear - 14) return;
    const by = Math.min(bottom - clear + 26, Math.max(0, top - 44)); // but never push its top off the sheet
    if (by <= 0) return;
    fitted.current = false;
    const to = v.cy + by / v.k;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) { setView({ ...v, cy: to }); return; }
    const t0 = performance.now();
    let raf = requestAnimationFrame(function step(t) {
      const f = Math.min(1, Math.max(0, (t - t0) / 260)), e = 1 - (1 - f) ** 3;
      setView((now) => (now.k === v.k && now.cx === v.cx ? { ...now, cy: v.cy + (to - v.cy) * e } : now)); // a drag takes over
      if (f < 1) raf = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(raf);
  }, [selected]);

  /* ---- gestures ---- */
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const gesture = useRef<{ moved: number; pinch: number | null }>({ moved: 0, pinch: null });
  const local = (e: React.PointerEvent | React.WheelEvent) => {
    const r = frame.current!.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  const onDown = (e: React.PointerEvent) => {
    (e.currentTarget as Element).setPointerCapture?.(e.pointerId);
    pointers.current.set(e.pointerId, local(e));
    if (pointers.current.size === 1) gesture.current = { moved: 0, pinch: null };
    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      gesture.current.pinch = Math.hypot(a.x - b.x, a.y - b.y);
    }
  };
  const onMove = (e: React.PointerEvent) => {
    const prev = pointers.current.get(e.pointerId);
    if (!prev) return;
    const p = local(e);
    pointers.current.set(e.pointerId, p);
    if (pointers.current.size === 2 && gesture.current.pinch) {
      const [a, b] = [...pointers.current.values()];
      const dist = Math.hypot(a.x - b.x, a.y - b.y);
      zoom(dist / gesture.current.pinch, { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
      gesture.current.pinch = dist;
      gesture.current.moved += 10;
      return;
    }
    const dx = p.x - prev.x, dy = p.y - prev.y;
    gesture.current.moved += Math.abs(dx) + Math.abs(dy);
    if (gesture.current.moved > 4) {
      fitted.current = false;
      setView((v) => ({ ...v, cx: v.cx - dx / v.k, cy: v.cy - dy / v.k }));
    }
  };
  const onUp = (e: React.PointerEvent) => {
    const p = local(e);
    const wasTap = pointers.current.size === 1 && gesture.current.moved <= 6;
    pointers.current.delete(e.pointerId);
    if (!wasTap) return;
    const wx = view.cx + (p.x - size.w / 2) / view.k, wy = view.cy + (p.y - size.h / 2) / view.k;
    const hit = HIT_PX / view.k;
    let spot: { id: string; d: number } | null = null;
    for (const c of spots) {
      const d = Math.hypot(sheet.x(c.lon) - wx, sheet.y(c.lat) - wy);
      if (d <= hit && (!spot || d < spot.d)) spot = { id: c.id, d };
    }
    if (spot) { onSelectSpot(spot.id); return; }
    let best: { id: string; d: number } | null = null;
    for (const l of lines) for (const [x, y] of l.pts) {
      const d = Math.hypot(x - wx, y - wy);
      if (d <= hit && (!best || d < best.d)) best = { id: l.id, d };
    }
    onSelect(best ? best.id : null);
  };
  const onWheel = (e: React.WheelEvent) => { zoom(e.deltaY < 0 ? 1.2 : 1 / 1.2, local(e)); };

  const tx = size.w / 2 - view.cx * view.k, ty = size.h / 2 - view.cy * view.k;
  const sel = trails.find((t) => t.id === selected);
  const scr = (lat: number, lon: number) => ({ x: tx + sheet.x(lon) * view.k, y: ty + sheet.y(lat) * view.k });
  const o = scr(origin.lat, origin.lon);
  const ringLbl = (mi: number) => `${Number.isInteger(mi) ? mi : mi.toFixed(1)} MI`;
  /* scale bar: a round distance about a fifth of the frame */
  const barMi = [0.1, 0.25, 0.5, 1, 2, 5, 10, 20, 50].find((m) => m * view.k >= size.w / 6) ?? 50;

  /* ---- the search ring: a compass bezel at the full radius, a hairline part way ---- */
  const innerMi = radiusMi >= 20 ? (radiusMi * 2) / 5 : radiusMi / 2;
  const [rim, inner] = useMemo(() => [radiusMi, innerMi].map((mi) => ringPoints(origin.lat, origin.lon, mi, 360).map(([la, lo]) => ({ x: sheet.x(lo), y: sheet.y(la) }))), [sheet, radiusMi, innerMi]);
  const lblGap = (mi: number) => ringLbl(mi).length * 3.9 + 5;
  /* drawn around the search point, so a pan only has to move it */
  const bezel = useMemo(() => {
    const at = (p: { x: number; y: number }) => `${(p.x * view.k).toFixed(1)},${(p.y * view.k).toFixed(1)}`;
    /* the ring opens where its labels sit: N at the top, the distance at the bottom */
    const open = (pts: { x: number; y: number }[], top: number, bottom: number) => {
      let d = "", pen = false;
      for (let i = 0; i <= pts.length; i++) {
        const p = pts[i % pts.length], gap = Math.abs(p.x * view.k) < (p.y < 0 ? top : bottom);
        if (!gap) d += (pen ? "L" : "M") + at(p);
        pen = !gap;
      }
      return d;
    };
    return {
      veil: "M-9999,-9999H9999V9999H-9999ZM" + rim.map(at).join("L") + "Z",
      rim: open(rim, 13, lblGap(radiusMi)), inner: open(inner, 0, lblGap(innerMi)),
      ticks: rim.map((p, i) => {
        if (i % 15 || i % 180 === 0) return ""; // every 15 degrees, but not under the labels
        const f = 1 - (i % 90 === 0 ? 10 : 5) / (Math.hypot(p.x, p.y) * view.k || 1);
        return `M${at(p)}L${at({ x: p.x * f, y: p.y * f })}`;
      }).join(""),
    };
  }, [rim, inner, view.k]);
  const south = (pts: { x: number; y: number }[]) => ty + pts[pts.length / 2].y * view.k;
  const youLbl = origin.kind === "gps" ? "YOU" : origin.label.toUpperCase().slice(0, 24);

  /* ---- lettering: chosen when the ground is inked, then carried along with the view ---- */
  const names = useMemo((): PlacedName[] => {
    const v = ground?.view ?? view;
    const at = (n: { u: number; v: number }) => ({
      x: size.w / 2 + ((n.u - sheet.u0) * sheet.worldMi - v.cx) * v.k, y: size.h / 2 + ((n.v - sheet.v0) * sheet.worldMi - v.cy) * v.k,
    });
    const c = { x: size.w / 2 - v.cx * v.k, y: size.h / 2 - v.cy * v.k };
    /* the longest trails carry their names, at the visible point nearest the middle of the sheet */
    const own: SheetName[] = trails.slice().sort((a, b) => b.mappedMi - a.mappedMi).slice(0, 6).flatMap((t, i): SheetName[] => {
      let best: SheetName | null = null, d = Infinity;
      for (const [la, lo] of t.paths.flat()) {
        const n = { kind: "trail" as const, text: t.name, u: sheet.u0 + sheet.x(lo) / sheet.worldMi, v: sheet.v0 + sheet.y(la) / sheet.worldMi, rank: 22 + i };
        const p = at(n), q = Math.abs(Math.hypot(p.x - c.x, p.y - c.y) - Math.min(size.w, size.h) * 0.3);
        if (p.x > 60 && p.x < size.w - 60 && p.y > 24 && p.y < size.h - 24 && q < d) { d = q; best = n; }
      }
      return best ? [best] : [];
    });
    const spotNames = spots.filter((s) => s.named).map((s, i): SheetName =>
      ({ kind: "spot", text: s.name, u: sheet.u0 + sheet.x(s.lon) / sheet.worldMi, v: sheet.v0 + sheet.y(s.lat) / sheet.worldMi, rank: i / 10 }));
    const star = { x: c.x - 12, y: c.y - 12, w: 30 + youLbl.length * 7.8, h: 24 };
    const taken = [star, { x: size.w - 66, y: 0, w: 66, h: 166 }, { x: 0, y: size.h - 44, w: size.w / 3, h: 44 },
      ...[rim, inner].map((r) => ({ x: c.x - 30, y: c.y + r[r.length / 2].y * v.k - 9, w: 60, h: 18 })), { x: c.x - 10, y: c.y + rim[0].y * v.k - 10, w: 20, h: 20 },
      ...spots.map((k) => ({ x: c.x + sheet.x(k.lon) * v.k - 8, y: c.y + sheet.y(k.lat) * v.k - 8, w: 16, h: 14 }))];
    return placeNames([...(ground?.labels ?? []), ...own, ...spotNames], at, size.w, size.h, ground?.zoom ?? zoomFor(sheet, v.k, 512), taken);
  }, [ground, trails, spots, sheet, size, radiusMi]);

  /* ---- trailheads: a square where there's room, a dot where they crowd or a name is printed ---- */
  const heads = useMemo(() => {
    const seen = new Set<string>(), out: { id: string; tid: string; lat: number; lon: number }[] = [];
    for (const t of trails) if (t.trailhead && !seen.has(t.trailhead.sourceId)) { seen.add(t.trailhead.sourceId); out.push({ id: t.trailhead.sourceId, tid: t.id, lat: t.trailhead.lat, lon: t.trailhead.lon }); }
    return out;
  }, [trails]);
  /* the picked trail's name goes above it, and any name in its way steps aside */
  const selLbl = (() => {
    if (!sel) return null;
    const p = scr(sel.nearest.lat, sel.nearest.lon), half = (sel.name.length * 7) / 2 + 4;
    const x = half * 2 > size.w - 24 ? size.w / 2 : Math.min(size.w - 12 - half, Math.max(12 + half, p.x)), y = Math.max(24, p.y - 12);
    return { x, y, box: { x: x - half, y: y - 14, w: half * 2, h: 20 } };
  })();
  const nameAt = (n: PlacedName) => ({ x: tx + (n.u - sheet.u0) * sheet.worldMi * view.k, y: ty + (n.v - sheet.v0) * sheet.worldMi * view.k });
  const shownNames = !selLbl ? names : names.filter((n) => {
    const p = nameAt(n), a = nameBox(n, p.x, p.y), b = selLbl.box;
    return !(n.kind === "trail" && n.text === sel!.name) && (a.x > b.x + b.w + 3 || b.x > a.x + a.w + 3 || a.y > b.y + b.h + 3 || b.y > a.y + a.h + 3);
  });
  /* what's printed on top of the trailheads: names, the ring's labels, the search point */
  const printed = [
    ...shownNames.map((n) => { const p = nameAt(n); return nameBox(n, p.x, p.y); }),
    ...[south(inner), south(rim), ty + rim[0].y * view.k].map((y) => ({ x: o.x - 28, y: y - 9, w: 56, h: 18 })),
    { x: o.x - 11, y: o.y - 11, w: 26 + youLbl.length * 8.6, h: 22 },
  ];
  const squares: { x: number; y: number }[] = [];
  const headMarks = heads.map((h) => {
    const p = scr(h.lat, h.lon);
    const roomy = squares.every((q) => Math.abs(q.x - p.x) > 20 || Math.abs(q.y - p.y) > 20)
      && printed.every((b) => p.x < b.x - 5 || p.x > b.x + b.w + 5 || p.y < b.y - 5 || p.y > b.y + b.h + 5);
    if (roomy) squares.push(p);
    return { ...h, ...p, roomy };
  });
  /* lines thin out as the view widens, so a county of trails stays readable */
  const ink = Math.max(0.55, Math.min(1.35, (view.k / 36) ** 0.38));

  const info = ground?.info;
  const lost = !drawable || info?.terrain === "fail" && info?.features === "fail";

  return (
    <>
    <div className={"dm-frame" + (searching ? " dm-searching" : "")} ref={frame}>
      {drawable && <MapGround sheet={sheet} view={view} size={size} onDrawn={onDrawn} />}
      <svg className={"dm" + (sel ? " dm-picked" : "")} width={size.w} height={size.h} viewBox={`0 0 ${size.w} ${size.h}`} style={{ ["--ink-w" as string]: ink.toFixed(3) }}
        role="img" aria-label={about ? `Map of ${spots.length} ${about.noun} within ${radiusMi} miles of ${origin.label}.${about.listed ? " The list has the same places." : ""}` : searching ? `Map around ${origin.label}. Looking for trails.` : `Map of ${trails.length} trails within ${radiusMi} miles of ${origin.label}. The list below has the same trails.`}
        onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={(e) => pointers.current.delete(e.pointerId)} onWheel={onWheel}>
        <rect className="dm-hit" x="0" y="0" width={size.w} height={size.h} />
        {/* outside the search ring the sheet fades back */}
        <g transform={`translate(${tx} ${ty})`}>
          <path className="dm-veil" fillRule="evenodd" d={bezel.veil} />
          <path d={bezel.inner} className="dm-ring-in" />
          <path d={bezel.rim} className="dm-ring" />
          <path d={bezel.ticks} className="dm-tick" />
        </g>
        <g transform={`translate(${tx} ${ty}) scale(${view.k})`}>
          <path d={casing} className="dm-case" vectorEffect="non-scaling-stroke" />
          {lines.map((l) => (
            <path key={l.id} d={l.d} className={`dm-trail dm-${l.w}` + (l.id === selected ? " on" : "")} vectorEffect="non-scaling-stroke" />
          ))}
          {sel && <>
            <path d={lines.find((l) => l.id === sel.id)?.d} className="dm-case on" vectorEffect="non-scaling-stroke" />
            <path d={lines.find((l) => l.id === sel.id)?.d} className="dm-trail on" vectorEffect="non-scaling-stroke" />
          </>}
        </g>
        {headMarks.map((h) => (h.roomy
          ? <TrailheadMark key={h.id} x={h.x} y={h.y} on={!!selected && sel?.trailhead?.sourceId === h.id} />
          : <circle key={h.id} cx={h.x} cy={h.y} r="2" className="dm-th-dot" />))}
        <RingLabel x={o.x} y={ty + rim[0].y * view.k} text="N" north />
        <RingLabel x={o.x} y={south(inner)} text={ringLbl(innerMi)} />
        <RingLabel x={o.x} y={south(rim)} text={ringLbl(radiusMi)} />
        {shownNames.map((n) => { const p = nameAt(n); return <Name key={n.kind + n.text + n.u} n={n} x={p.x} y={p.y} />; })}
        {spots.slice().sort((a, b) => Number(a.id === selected) - Number(b.id === selected)).map((c) => {
          const p = scr(c.lat, c.lon);
          return <g key={c.id} transform={`translate(${p.x.toFixed(1)} ${p.y.toFixed(1)})`}><SpotMark shape={c.shape} cls={c.cls} on={c.id === selected} /></g>;
        })}
        {sel && selLbl && <text x={selLbl.x} y={selLbl.y} className="dm-sel-lbl" textAnchor="middle">{sel.name}</text>}
        <g transform={`translate(${o.x} ${o.y})`}>
          <path d="M0,-11 L3.2,-3.5 L11,-3.2 L4.8,2 L6.8,9.8 L0,5.4 L-6.8,9.8 L-4.8,2 L-11,-3.2 L-3.2,-3.5 Z" className="start-star" />
          <text x="14" y="4.5" className="dm-origin-lbl">{youLbl}</text>
        </g>
        <g transform={`translate(14 ${size.h - 15})`} aria-hidden="true">
          <path d={`M0,-5V0H${barMi * view.k}V-5`} className="dm-bar dm-bar-edge" />
          <path d={`M0,-5V0H${barMi * view.k}V-5`} className="dm-bar" />
          <text x="0" y="-9" className="dm-bar-lbl">{barMi} MI</text>
        </g>
      </svg>
      <div className="zoom-ui dm-zoom">
        <button type="button" className="zbtn" onClick={() => zoom(1.5)} aria-label="Zoom in">+</button>
        <button type="button" className="zbtn" onClick={() => zoom(1 / 1.5)} aria-label="Zoom out">−</button>
        <button type="button" className="zbtn" onClick={() => { fitted.current = true; setView({ ...HOME, k: fitK }); }} aria-label="Fit the search area">
          <svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true">
            <circle cx="10" cy="10" r="8" fill="none" stroke="currentColor" strokeWidth="1.6" />
            <path d="M10,5.6 L11.2,8.7 L14.5,8.8 L11.9,10.8 L12.8,14 L10,12.1 L7.2,14 L8.1,10.8 L5.5,8.8 L8.8,8.7 Z" fill="currentColor" />
          </svg>
        </button>
      </div>
      {children}
    </div>
    <div className="dm-key">
      <ul aria-label="Map key">
        {about ? about.key : <>
        <li><svg viewBox="0 0 26 14" width="26" height="14" aria-hidden="true"><path d="M1,10 C7,1 13,14 25,4" className="dm-case" /><path d="M1,10 C7,1 13,14 25,4" className="dm-trail dm-long" /></svg>Trail, heavier if longer</li>
        <li><svg viewBox="0 0 14 14" width="14" height="14" aria-hidden="true"><TrailheadMark x={7} y={7} /></svg>Trailhead</li>
        {!!spots.length && <li><SpotKey shape="tri" />Hand-checked trail</li>}
        </>}
        {info?.interval && <li><svg viewBox="0 0 26 14" width="26" height="14" aria-hidden="true"><path d="M1,5 C9,0 15,9 25,4 M1,11 C9,6 15,14 25,10" className="dm-key-contour" /></svg>Contour every {info.interval.toLocaleString("en-US")} ft</li>}
      </ul>
      <p>{lost ? "The map background didn't load, so this sheet is plain paper. What's marked on it is still in the right place. "
        : info?.features === "fail" ? "Roads, water and names didn't load. " : info?.terrain === "fail" ? "Terrain didn't load. " : ""}
        Rings are straight-line miles. {!lost && <>Map: © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a>, <a href="https://openmaptiles.org/" target="_blank" rel="noopener noreferrer">OpenMapTiles</a>, <a href="https://openfreemap.org/" target="_blank" rel="noopener noreferrer">OpenFreeMap</a>. Terrain: <a href="https://github.com/tilezen/joerd/blob/master/docs/attribution.md" target="_blank" rel="noopener noreferrer">USGS and others</a>.</>}
      </p>
    </div>
    </>
  );
}

export const SpotKey = ({ shape, cls }: { shape: MapSpot["shape"]; cls?: string }) =>
  <svg viewBox="-10 -11 20 22" width="17" height="18" aria-hidden="true"><SpotMark shape={shape} cls={cls} /></svg>;

/* sits in the ring's gap on its own slip of paper, so no trail runs through the number */
function RingLabel({ x, y, text, north }: { x: number; y: number; text: string; north?: boolean }) {
  const w = north ? 20 : text.length * 7.7 + 8;
  return (
    <g className={"dm-ring-lbl" + (north ? " dm-north" : "")} transform={`translate(${x.toFixed(1)} ${y.toFixed(1)})`}>
      <rect x={-w / 2} y="-9" width={w} height="18" />
      <text y={north ? 6 : 4.2} textAnchor="middle">{text}</text>
    </g>
  );
}

/* an ink square with a paper center */
function TrailheadMark({ x, y, on }: { x: number; y: number; on?: boolean }) {
  return <rect x={x - 4} y={y - 4} width="8" height="8" className={"dm-th" + (on ? " on" : "")} />;
}

function Name({ n, x, y }: { n: PlacedName; x: number; y: number }) {
  if (isShield(n.kind)) {
    const w = n.text.length * 7.4 + 10;
    return (
      <g className={"gn-shield gn-" + n.kind} transform={`translate(${x.toFixed(1)} ${y.toFixed(1)})`}>
        <rect x={-w / 2} y="-8.5" width={w} height="17" rx={n.kind === "interstate" ? 5 : 2} />
        <text y="4.2" textAnchor="middle">{n.text}</text>
      </g>
    );
  }
  const lh = n.kind === "city" ? 16 : n.kind === "town" ? 14.5 : 13.4;
  const top = n.kind === "peak" ? 16 : n.kind === "spot" ? 21 : -((n.lines.length - 1) * lh) / 2 + 4;
  return (
    <g className={"gn gn-" + n.kind} transform={`translate(${x.toFixed(1)} ${y.toFixed(1)})`}>
      {n.kind === "peak" && <path d="M-3.6,-3.6 L3.6,3.6 M3.6,-3.6 L-3.6,3.6" />}
      <text textAnchor="middle">
        {n.lines.map((l, i) => <tspan key={i} x="0" y={top + i * lh}>{l}</tspan>)}
        {n.sub && <tspan x="0" y={top + n.lines.length * lh} className="gn-sub">{n.sub}</tspan>}
      </text>
    </g>
  );
}

/* A trail's own shape, tiny: the row plate for a search result. Real geometry, nothing drawn in. */
export function RouteGlyph({ paths, className }: { paths: [number, number][][]; className?: string }) {
  const d = useMemo(() => {
    const pts = paths.flat();
    if (!pts.length) return "";
    const lat0 = pts.reduce((s, p) => s + p[0], 0) / pts.length;
    const c = Math.cos((lat0 * Math.PI) / 180);
    const xs = pts.map((p) => p[1] * c), ys = pts.map((p) => -p[0]);
    const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
    const span = Math.max(maxX - minX, maxY - minY) || 1;
    const sx = (x: number) => 6 + ((x - minX) / span) * 36 + (36 - ((maxX - minX) / span) * 36) / 2;
    const sy = (y: number) => 6 + ((y - minY) / span) * 36 + (36 - ((maxY - minY) / span) * 36) / 2;
    return paths.map((p) => p.map(([la, lo], i) => `${i ? "L" : "M"}${sx(lo * c).toFixed(1)},${sy(-la).toFixed(1)}`).join("")).join("");
  }, [paths]);
  return (
    <svg className={"route-glyph " + (className ?? "")} viewBox="0 0 48 48" aria-hidden="true">
      <rect x="1" y="1" width="46" height="46" className="rg-frame" />
      <path d={d} className="rg-line" />
    </svg>
  );
}
