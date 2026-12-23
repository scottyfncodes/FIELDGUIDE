import { moonPosition } from "./astro/moon";
import { toJD } from "./astro/julian";
import { sunAltAz } from "./astro/sun";

/* ---------- SCENERY ----------
   The cut-paper sets behind the title cards are drawn here as SVG path data:
   ridges with a lit and a shaded side, snow, and stands of pine. Seeded, so a
   set is the same every time. They are scenery, not a picture of a real place;
   the light on them is real (see lightAt). */

export const hash = (s: string) => {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
};
export const rng = (seed: number) => () => {
  seed = (seed + 0x6D2B79F5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

export type Pt = [number, number];
const n1 = (v: number) => (Math.round(v * 10) / 10).toString();
export const poly = (pts: Pt[]) => "M" + pts.map(([x, y]) => `${n1(x)},${n1(y)}`).join("L") + "Z";

/* ---- light ---- */
export type Light = "dawn" | "day" | "dusk" | "night";

/** Sun and Moon over a place at a moment: the scene's light, how high the sun stands (0 horizon, 1 near overhead), and the Moon's phase angle. */
export function lightAt(date: Date, lat: number, lon: number): { light: Light; sun: number; phase: number } {
  const jd = toJD(date);
  const { alt, az } = sunAltAz(jd, lat, lon);
  const light: Light = alt > 7 ? "day" : alt < -7 ? "night" : az < 180 ? "dawn" : "dusk";
  return { light, sun: Math.max(0, Math.min(1, alt / 60)), phase: moonPosition(jd).phaseAngle };
}

/** Roughly where a phone is from its clock alone: the time zone's own meridian, ignoring daylight saving. */
export function clockLon(date: Date): number {
  const y = date.getFullYear();
  return -Math.max(new Date(y, 0, 1).getTimezoneOffset(), new Date(y, 6, 1).getTimezoneOffset()) / 4;
}

/** The lit part of the Moon's disk as the northern hemisphere sees it: waxing lit on the right. */
export function moonPath(phaseAngle: number, r: number): string {
  const c = Math.cos((phaseAngle * Math.PI) / 180);
  const waxing = phaseAngle < 180;
  const outer = waxing ? 1 : 0;
  const inner = c > 0 ? 1 - outer : outer; // a crescent's inner edge curves back the way it came
  return `M0,${-r}A${r},${r} 0 0 ${outer} 0,${r}A${n1(Math.abs(c) * r)},${r} 0 0 ${inner} 0,${-r}Z`;
}

/* ---- ridges ---- */
export interface Range { sky: string; shade: string; snow: string; top: Pt[] }

/** A mountain range from its skeleton of summits and saddles (alternating, left to right). Light falls from the left. */
export function range(id: string, bones: Pt[], base: number, opts: { rough?: number; snow?: number } = {}): Range {
  const r = rng(hash(id)), rough = opts.rough ?? 1, snowDepth = opts.snow ?? 0;
  const top: Pt[] = [];
  const summits: number[] = [];
  bones.forEach((b, i) => {
    if (i && i < bones.length - 1 && b[1] < bones[i - 1][1] && b[1] < bones[i + 1][1]) summits.push(top.length);
    top.push(b);
    const nx = bones[i + 1];
    if (!nx) return;
    const steps = Math.max(1, Math.round((nx[0] - b[0]) / 13));
    for (let s = 1; s < steps; s++) {
      const f = s / steps;
      const jag = (r() - 0.5) * 9 * rough + (s % 2 ? -1.6 : 1.6) * rough;
      top.push([b[0] + (nx[0] - b[0]) * (f + (r() - 0.5) * 0.35 / steps), b[1] + (nx[1] - b[1]) * f + jag * Math.sin(Math.PI * f)]);
    }
  });
  let shade = "", snow = "";
  summits.forEach((i) => {
    const [px, py] = top[i];
    /* the shaded face: down the skyline to the next saddle, then back up a wandering spur */
    let j = i;
    while (j < top.length - 1 && !(bones.some((b) => b === top[j]) && j > i)) j++;
    const drop = base - py;
    const spur: Pt[] = [];
    const steps = Math.max(3, Math.round(drop / 11));
    for (let s = 1; s <= steps; s++) spur.push([px + drop * 0.12 * (s / steps) + (s % 2 ? 1 : -1) * (2 + r() * 5) * rough * Math.min(1, s / 2), py + (drop * s) / steps]);
    shade += poly([top[i], ...top.slice(i + 1, j + 1), [top[j][0] - (top[j][0] - px) * 0.16, (base + top[j][1]) / 2 + 3], [top[j][0] - (top[j][0] - px) * 0.3, base], ...spur.reverse()]);
    if (!snowDepth) return;
    const line = py + snowDepth * (0.8 + r() * 0.4);
    let a = i, b = i;
    while (a > 0 && top[a - 1][1] < line && top[a - 1][1] >= top[a][1] - 5) a--;
    while (b < top.length - 1 && top[b + 1][1] < line && top[b + 1][1] >= top[b][1] - 5) b++;
    const x0 = top[a][0], x1 = top[b][0];
    const teeth: Pt[] = [];
    const n = Math.max(3, Math.round((x1 - x0) / 7));
    for (let s = 0; s <= n; s++) {
      const f = s / n;
      const edge = top[a][1] * f + top[b][1] * (1 - f); // right edge to left edge
      teeth.push([x1 + (x0 - x1) * f, s === 0 || s === n ? edge : edge + (s % 2 ? 1 : -0.25) * (4 + r() * snowDepth * 0.42)]);
    }
    snow += poly([...top.slice(a, b + 1), ...teeth.slice(1, -1)]);
  });
  return { sky: poly([[top[0][0], base], ...top, [top[top.length - 1][0], base]]), shade, snow, top };
}

/* ---- pines ---- */
export interface Stand { lit: string; shade: string; snow: string }

/** Conifers standing at the given points: [x, foot, height]. One path each for the lit side, shaded side and snow on the boughs. */
export function pines(id: string, at: [number, number, number][]): Stand {
  const r = rng(hash(id));
  let lit = "", shade = "", snow = "";
  at.forEach(([x, foot, h]) => {
    const tiers = h > 60 ? 6 : h > 32 ? 5 : 4;
    const half = h * (0.2 + r() * 0.05), lean = (r() - 0.5) * h * 0.03;
    const side = (dir: 1 | -1): Pt[] => {
      const out: Pt[] = [];
      for (let t = 1; t <= tiers; t++) {
        const f = t / tiers, w = half * (0.22 + 0.78 * f) * (0.88 + r() * 0.24), y = foot - h + h * 0.92 * f;
        out.push([x + dir * w, y + h * 0.012], [x + dir * w * (t === tiers ? 0.12 : 0.42), y - h * 0.03]);
      }
      return out;
    };
    const L = side(-1), R = side(1);
    const tip: Pt = [x + lean, foot - h];
    const trunk = Math.max(0.7, h * 0.022);
    lit += poly([tip, ...R, [x + trunk, foot], [x - trunk, foot], ...L.slice().reverse()]);
    shade += poly([tip, ...R, [x + trunk, foot], [x, foot]]);
    for (let t = 0; t < tiers; t++) {
      const [bx, by] = L[t * 2], y0 = by - h * 0.1;
      snow += poly([[bx, by], [x - (x - bx) * 0.35, y0], [x + (x - bx) * 0.1, y0 + h * 0.02], [x - (x - bx) * 0.3, by - h * 0.028]]);
    }
  });
  return { lit, shade, snow };
}

/** A ragged row of small trees along a line, for the middle distance. */
export function treeline(id: string, x0: number, x1: number, y: (x: number) => number, h: number, gap: number): Stand {
  const r = rng(hash(id));
  const at: [number, number, number][] = [];
  for (let x = x0; x < x1; x += gap * (0.55 + r() * 0.9)) at.push([x, y(x), h * (0.6 + r() * 0.6)]);
  return pines(id, at);
}
