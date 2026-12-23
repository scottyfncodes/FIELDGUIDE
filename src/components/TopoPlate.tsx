import { hash, pines, rng } from "../lib/scenery";
import type { Pt } from "../lib/scenery";

/* ---------- TOPO PLATE ----------
   A trail's "portrait" drawn as a contour summit. The shape is seeded from the
   trail id, so it is decoration, not the real terrain. The ring count is data:
   one ring per RING_FT of listed climbing, every fifth ring an index contour,
   the way a USGS quad marks them. A big climb packs the rings tight. The
   layers are tinted by height, and ReliefModel stands the same rings up as a
   stacked-paper model for the shelf and the trail sheet. */

export const RING_FT = 500;
export const ringsFor = (gain: number) => Math.max(1, Math.round((gain || 0) / RING_FT));

/* closed Catmull-Rom through the points, as cubic Béziers */
function smooth(pts: [number, number][]): string {
  const n = pts.length;
  let d = `M${pts[0][0].toFixed(1)},${pts[0][1].toFixed(1)}`;
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n], p1 = pts[i], p2 = pts[(i + 1) % n], p3 = pts[(i + 2) % n];
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += `C${c1[0].toFixed(1)},${c1[1].toFixed(1)} ${c2[0].toFixed(1)},${c2[1].toFixed(1)} ${p2[0].toFixed(1)},${p2[1].toFixed(1)}`;
  }
  return d + "Z";
}

interface Plate { rings: string[]; pts: Pt[][]; summit: Pt }
/* low ground to high, by layer number, so two hills of the same height match */
const TINT = ["#9DAF8C", "#B5BE96", "#CCC79F", "#DFCFA6", "#EBDDBB", "#F3EAD3", "#FBF6E8", "#FFFFFF"];
export const tintFor = (layer: number) => TINT[Math.min(TINT.length - 1, layer)];
const cache = new Map<string, Plate>();

function build(id: string, n: number): Plate {
  const key = `${id}:${n}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const r = rng(hash(id));
  const harm = [2, 3, 5].map((k, i) => ({ k, a: [0.13, 0.08, 0.045][i] * (0.6 + r() * 0.8), ph: r() * Math.PI * 2 }));
  const off: [number, number] = [(r() - 0.5) * 22, (r() - 0.5) * 18];
  const STEPS = 40, R_OUT = 44, R_IN = 7;
  const rings: string[] = [], all: Pt[][] = [];
  /* even spacing, so a bigger climb is a taller, tighter hill, not just more lines */
  const gap = n > 1 ? Math.min(5.6, (R_OUT - R_IN) / (n - 1)) : 0;
  for (let k = n; k >= 1; k--) {
    const rad = R_OUT - (n - k) * gap;
    const f = (rad - R_IN) / (R_OUT - R_IN);         // 1 = outermost ring
    const cx = 50 + off[0] * (1 - f), cy = 50 + off[1] * (1 - f);
    const wob = 0.45 + 0.55 * f;                     // inner rings are rounder
    const pts: [number, number][] = [];
    for (let s = 0; s < STEPS; s++) {
      const th = (s / STEPS) * Math.PI * 2;
      const m = 1 + harm.reduce((acc, h) => acc + h.a * wob * Math.sin(h.k * th + h.ph), 0);
      pts.push([cx + Math.cos(th) * rad * m, cy + Math.sin(th) * rad * m * 0.86]);
    }
    rings.push(smooth(pts));
    all.push(pts);
  }
  const fIn = n > 1 ? (R_OUT - (n - 1) * gap - R_IN) / (R_OUT - R_IN) : 1;
  const plate = { rings, pts: all, summit: [50 + off[0] * (1 - fIn), 50 + off[1] * (1 - fIn)] as [number, number] };
  cache.set(key, plate);
  return plate;
}

export function TopoPlate({ id, gain, className }: {
  id: string; gain: number; className?: string;
}) {
  const n = ringsFor(gain);
  const p = build(id, n);
  return (
    <svg viewBox="0 0 100 100" className={"plate" + (className ? " " + className : "")}
      aria-hidden="true" focusable="false">
      {p.rings.map((d, i) => {
        const fromTop = n - i; // ring number counted from the bottom of the climb
        return <path key={i} d={d} pathLength={1} className={"plate-ring" + (fromTop % 5 === 0 ? " plate-index" : "")}
          style={{ ["--i" as string]: i, fill: tintFor(i) }} />;
      })}
      <circle cx={p.summit[0]} cy={p.summit[1]} r="2.6" className="plate-summit" />
    </svg>
  );
}

/* ---------- RELIEF MODEL ----------
   The plate's rings cut from card and stacked: one layer per RING_FT of listed
   climbing, seen from a low angle, with a flag on top. */
const STEP = 8.5, FOOT = 112;
export function ReliefModel({ id, gain, className }: { id: string; gain: number; className?: string }) {
  const n = ringsFor(gain);
  const p = build(id, n);
  const r = rng(hash(id + "trees"));
  const flat = (x: number, y: number): Pt => [100 + (x - 50) * 1.78, (y - 50) * 0.92];
  const top = flat(...p.summit);
  /* trees on the near side of a ledge stand in front of the next layer up */
  const Grove = ({ i, at }: { i: number; at: [number, number, number][] }) => {
    if (!at.length) return null;
    const s = pines(`${id}${i}`, at);
    return <><path d={s.lit} className="rl-tree" /><path d={s.shade} className="rl-tree-shade" /></>;
  };
  let waiting: [number, number, number][] = [];
  return (
    <svg viewBox="0 0 200 150" className={"relief" + (className ? " " + className : "")} aria-hidden="true" focusable="false">
      <ellipse cx="104" cy={FOOT + 7} rx="88" ry="35" className="rl-floor" />
      {p.rings.map((d, i) => {
        const at = (dy: number) => `translate(100 ${(FOOT - (i + 1) * STEP + dy).toFixed(1)}) scale(1.78 .92) translate(-50 -50)`;
        const inner = p.pts[i + 1];
        const trees: [number, number, number][] = i > 1 ? [] : Array.from({ length: i ? 4 : 7 }, () => {
          const s = Math.floor(r() * p.pts[i].length), a = p.pts[i][s], b = inner?.[s] ?? [50, 50];
          const f = inner ? 0.35 + r() * 0.3 : 0.14 + r() * 0.5;
          const [x, y] = flat(a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f);
          return [x, FOOT - (i + 1) * STEP + y, 9 + r() * 5] as [number, number, number];
        }).sort((a, b) => a[1] - b[1]);
        const mid = FOOT - (i + 1) * STEP;
        const near = waiting, behind = inner ? trees.filter((t) => t[1] < mid) : trees;
        waiting = inner ? trees.filter((t) => t[1] >= mid) : [];
        return (
          <g key={i} className="rl-layer" style={{ ["--i" as string]: i }}>
            {i > 0 && <path d={d} transform={at(STEP + 1.5) + " translate(1.6 1.2)"} className="rl-shadow" />}
            {[STEP, STEP * 0.66, STEP * 0.33].map((dy) => <path key={dy} d={d} transform={at(dy)} className="rl-wall" style={{ fill: tintFor(i), stroke: tintFor(i) }} />)}
            {[STEP, STEP * 0.66, STEP * 0.33].map((dy) => <path key={dy} d={d} transform={at(dy)} className="rl-dim" />)}
            <path d={d} transform={at(0)} className={"rl-top" + ((i + 1) % 5 === 0 ? " rl-index" : "")} style={{ fill: tintFor(i) }} />
            <Grove i={i} at={behind} /><Grove i={i + 20} at={near} />
          </g>
        );
      })}
      <g className="rl-layer" style={{ ["--i" as string]: n }} transform={`translate(${top[0].toFixed(1)} ${(FOOT - n * STEP + top[1]).toFixed(1)})`}>
        <ellipse cx="3" cy="1" rx="6" ry="1.8" className="rl-shadow" /><path d="M0,1V-20" className="rl-pole" /><path d="M0,-20L13,-15.5L0,-11Z" className="flag" />
      </g>
    </svg>
  );
}
