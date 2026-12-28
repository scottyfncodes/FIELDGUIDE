/* ---------- INKING THE GROUND ----------
   Paper first, then land cover, light and shade, contours, water, roads.
   Everything is quiet on purpose: the trails are printed on top of it. */
import type { Fill, Line, Sorted } from "./features";
import type { Contour, ContourLabel } from "./terrain";
import type { TileRange } from "./sheet";

export const PAPER = "#F3EDDB";
const FILL_INK: Record<Fill, string> = {
  town: "#ECE2CC", wood: "#D3DBBF", grass: "#E6E8D0", sand: "#EFE1BD", ice: "#F4F7F5", wetland: "#D5E0D2",
  reserve: "#DDE4C9", park: "#CFDCBC", field: "#DCE2C6", water: "#B4CFDD",
};
const WATER_EDGE = "#6F9BB4", STREAM = "#7FA8BE";
const CONTOUR = "168, 126, 66";

export interface VecInk { fills: [Fill, Path2D][]; lines: Partial<Record<Line, Path2D>>; extent: number }

/** Builds each kind's shape once; redraws then only move and scale it. */
export function inkTile(s: Sorted): VecInk {
  const path = (geoms: { x: number; y: number }[][][], close: boolean) => {
    const p = new Path2D();
    for (const g of geoms) for (const ring of g) {
      ring.forEach((q, i) => (i ? p.lineTo(q.x, q.y) : p.moveTo(q.x, q.y)));
      if (close) p.closePath();
    }
    return p;
  };
  const order: Fill[] = ["town", "grass", "sand", "ice", "reserve", "wood", "park", "field", "wetland", "water"];
  return {
    extent: s.extent,
    fills: order.flatMap((k): [Fill, Path2D][] => (s.fills[k] ? [[k, path(s.fills[k]!, true)]] : [])),
    lines: Object.fromEntries(Object.entries(s.lines).map(([k, g]) => [k, path(g!, false)])),
  };
}

export interface TerrainInk {
  range: TileRange; w: number; h: number; interval: number;
  shade: HTMLCanvasElement | null; thin: Path2D; index: Path2D; labels: ContourLabel[];
}

/** The worker's answer, turned into things a canvas can draw. */
export function inkLand(a: { range: TileRange; w: number; h: number; interval: number; shade: Uint8ClampedArray; lines: Contour[]; labels: ContourLabel[] }): TerrainInk {
  const c = document.createElement("canvas");
  c.width = a.w; c.height = a.h;
  const ctx = c.getContext("2d");
  if (ctx) { const img = ctx.createImageData(a.w, a.h); img.data.set(a.shade); ctx.putImageData(img, 0, 0); }
  const thin = new Path2D(), index = new Path2D();
  for (const l of a.lines) {
    const p = l.index ? index : thin;
    for (let i = 0; i < l.pts.length; i += 2) (i ? p.lineTo(l.pts[i], l.pts[i + 1]) : p.moveTo(l.pts[i], l.pts[i + 1]));
    if (l.closed) p.closePath();
  }
  return { range: a.range, w: a.w, h: a.h, interval: a.interval, shade: ctx ? c : null, thin, index, labels: a.labels };
}

/* line widths in pixels by zoom level (512 px tiles): roads thicken as you come closer */
const grow = (z: number, at10: number, at14: number) =>
  (at10 + (at14 - at10) * Math.max(0, Math.min(1, (z - 10) / 4))) * (z < 10 ? Math.max(0.5, 1 - (10 - z) * 0.22) : 1);

export interface Placed { ox: number; oy: number; size: number }

/**
 * Draws the ground into a w by h pixel window. `vec` tiles and the terrain carry
 * their own placement (top-left corner and size, in pixels of this window).
 */
export function drawGround(
  ctx: CanvasRenderingContext2D, w: number, h: number, dpr: number, z: number,
  vec: { ink: VecInk; at: Placed }[], terrain: { ink: TerrainInk; at: Placed } | null,
) {
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = PAPER;
  ctx.fillRect(0, 0, w, h);
  ctx.lineJoin = "round"; ctx.lineCap = "round";
  const px = (v: number) => Math.round(v * dpr);

  /* each tile draws inside its own square, cut on whole device pixels so no seam shows */
  const perTile = (draw: (ink: VecInk, unit: number) => void) => {
    for (const { ink, at } of vec) {
      const x0 = px(at.ox), y0 = px(at.oy), x1 = px(at.ox + at.size), y1 = px(at.oy + at.size);
      if (x1 < 0 || y1 < 0 || x0 > w * dpr || y0 > h * dpr) continue;
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.beginPath(); ctx.rect(x0, y0, x1 - x0, y1 - y0); ctx.clip();
      const s = (at.size * dpr) / ink.extent;
      ctx.setTransform(s, 0, 0, s, at.ox * dpr, at.oy * dpr);
      draw(ink, ink.extent / at.size); // one css pixel, in tile units
      ctx.restore();
    }
  };
  const line = (ink: VecInk, unit: number, k: Line, color: string, width: number, dash?: number[]) => {
    const p = ink.lines[k];
    if (!p) return;
    ctx.strokeStyle = color; ctx.lineWidth = width * unit;
    ctx.setLineDash(dash ? dash.map((d) => d * unit) : []);
    ctx.lineCap = dash ? "butt" : "round";
    ctx.stroke(p);
  };

  perTile((ink) => {
    for (const [k, p] of ink.fills) if (k !== "water") { ctx.fillStyle = FILL_INK[k]; ctx.fill(p, "evenodd"); }
  });

  if (terrain) {
    const { ink, at } = terrain;
    if (ink.shade) { ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = "high"; ctx.drawImage(ink.shade, at.ox, at.oy, at.size * ink.w, at.size * ink.h); }
    ctx.save();
    ctx.setTransform(at.size * dpr, 0, 0, at.size * dpr, (at.ox + at.size / 2) * dpr, (at.oy + at.size / 2) * dpr);
    ctx.setLineDash([]);
    ctx.strokeStyle = `rgba(${CONTOUR}, 0.5)`; ctx.lineWidth = 0.7 / at.size; ctx.stroke(ink.thin);
    ctx.strokeStyle = `rgba(${CONTOUR}, 0.85)`; ctx.lineWidth = 1.2 / at.size; ctx.stroke(ink.index);
    ctx.restore();
  }

  perTile((ink, unit) => {
    const water = ink.fills.find(([k]) => k === "water");
    line(ink, unit, "stream", STREAM, grow(z, 0.6, 1.3));
    line(ink, unit, "river", STREAM, grow(z, 1.6, 3));
    if (water) {
      ctx.fillStyle = FILL_INK.water; ctx.fill(water[1], "evenodd");
      ctx.setLineDash([]); ctx.strokeStyle = WATER_EDGE; ctx.lineWidth = 0.8 * unit; ctx.stroke(water[1]);
    }
    line(ink, unit, "county", "rgba(74, 66, 50, 0.4)", 0.9, [7, 3, 1.5, 3]);
    line(ink, unit, "state", "rgba(36, 30, 18, 0.65)", 1.6, [9, 4, 2, 4]);
    /* roads: ivory ribbons with a tan edge, so they give way to the trails */
    if (z >= 12.2) line(ink, unit, "lane", "#DCCFB0", grow(z, 0.4, 1));
    if (z >= 11.6) { line(ink, unit, "minor", "#D9CAA8", grow(z, 0.5, 3.2)); if (z >= 13) line(ink, unit, "minor", "#FBF6E8", grow(z, 0, 2)); }
    line(ink, unit, "rail", "rgba(74, 66, 50, 0.5)", 0.8);
    if (z >= 11) line(ink, unit, "rail", "rgba(74, 66, 50, 0.5)", 3, [0.8, 7]);
    const ribbon = (k: Line, edge: string, body: string, width: number, rim: number) => {
      line(ink, unit, k, edge, width + rim * (z < 9.5 ? 0.6 : 1)); line(ink, unit, k, body, width);
    };
    ribbon("tertiary", "#D6C6A2", "#FBF6E8", grow(z, 0.4, 3), 0.9);
    ribbon("secondary", "#CDB88C", "#FBF6E8", grow(z, 0.9, 4), 1.1);
    ribbon("primary", "#BFA36C", "#F7E7BF", grow(z, 1.5, 4.6), 1.3);
    ribbon("motorway", "#A8834C", "#EFCF8B", grow(z, 2.2, 5.6), 1.5);
  });

  if (terrain) {
    const { ink, at } = terrain;
    ctx.font = '600 10px "IBM Plex Mono", monospace';
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    const put: { x: number; y: number }[] = [];
    for (const l of ink.labels) {
      const x = at.ox + (l.x + 0.5) * at.size, y = at.oy + (l.y + 0.5) * at.size;
      if (x < 0 || y < 0 || x > w || y > h || put.some((q) => Math.hypot(q.x - x, q.y - y) < 130)) continue;
      put.push({ x, y });
      ctx.save(); ctx.translate(x, y); ctx.rotate(l.a);
      ctx.lineWidth = 3; ctx.strokeStyle = "rgba(243, 237, 219, 0.9)"; ctx.setLineDash([]);
      ctx.strokeText(String(l.ft), 0, 0); ctx.fillStyle = "#7D5C2A"; ctx.fillText(String(l.ft), 0, 0);
      ctx.restore();
    }
  }
}
