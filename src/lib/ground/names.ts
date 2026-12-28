/* ---------- LETTERING ----------
   Chooses which names fit on the sheet: the ones that matter most first, none
   overlapping another or anything already printed there. */
import type { GroundLabel, LabelKind } from "./features";

export type NameKind = LabelKind | "trail" | "spot";
export interface SheetName extends Omit<GroundLabel, "kind"> { kind: NameKind }
export interface PlacedName extends SheetName { lines: string[] }
export interface Box { x: number; y: number; w: number; h: number }

/** font size and rough letter width, matching the .gn-* styles */
const TYPE: Record<NameKind, { px: number; ch: number; minZ: number }> = {
  city: { px: 15, ch: 8.6, minZ: 0 }, town: { px: 13, ch: 7.4, minZ: 8 }, village: { px: 12, ch: 6.2, minZ: 9.5 }, hamlet: { px: 12, ch: 6.2, minZ: 11.4 },
  water: { px: 12, ch: 6.2, minZ: 9.5 }, park: { px: 12, ch: 6, minZ: 9.5 }, peak: { px: 12, ch: 6, minZ: 9 },
  interstate: { px: 12, ch: 7.4, minZ: 6 }, highway: { px: 12, ch: 7.4, minZ: 9 }, trail: { px: 12, ch: 6.2, minZ: 0 }, spot: { px: 12.5, ch: 6.4, minZ: 0 },
};
export const isShield = (k: NameKind) => k === "interstate" || k === "highway";

/** Long names break into two even lines. */
export function breakName(s: string): string[] {
  if (s.length <= 15 || !s.includes(" ")) return [s];
  const words = s.split(" ");
  let best = [s], score = Infinity;
  for (let i = 1; i < words.length; i++) {
    const a = words.slice(0, i).join(" "), b = words.slice(i).join(" ");
    const m = Math.max(a.length, b.length);
    if (m < score) { score = m; best = [a, b]; }
  }
  return best;
}

export function nameBox(n: { kind: NameKind; lines: string[]; sub?: string }, x: number, y: number): Box {
  const t = TYPE[n.kind];
  if (isShield(n.kind)) { const w = n.lines[0].length * t.ch + 10; return { x: x - w / 2, y: y - 9, w, h: 18 }; }
  const w = Math.max(...n.lines.map((l) => l.length), n.sub?.length ?? 0) * t.ch, rows = n.lines.length + (n.sub ? 1 : 0);
  const lh = t.px * 1.12;
  /* a summit's or a spot's name hangs under its mark; the rest sit on their point */
  if (n.kind === "spot") return { x: x - w / 2, y: y + 9, w, h: rows * lh + 3 };
  return { x: x - w / 2, y: n.kind === "peak" ? y - 5 : y - (rows * lh) / 2, w, h: rows * lh + (n.kind === "peak" ? 12 : 0) };
}

const hits = (a: Box, b: Box, pad: number) => a.x < b.x + b.w + pad && b.x < a.x + a.w + pad && a.y < b.y + b.h + pad && b.y < a.y + a.h + pad;

export function placeNames(
  names: SheetName[], at: (n: SheetName) => { x: number; y: number }, w: number, h: number, zoom: number, taken: Box[],
): PlacedName[] {
  const boxes = taken.slice(), out: PlacedName[] = [];
  const said = new Map<string, { x: number; y: number }[]>();
  /* room to breathe: about one name for every 100 by 100 pixels */
  const max = Math.round((w * h) / 10_000);
  for (const n of names.slice().sort((a, b) => a.rank - b.rank || a.text.localeCompare(b.text))) {
    if (out.length >= max) break;
    if (zoom < TYPE[n.kind].minZ) continue;
    const p = at(n), lines = isShield(n.kind) ? [n.text] : breakName(n.text);
    const b = nameBox({ ...n, lines }, p.x, p.y);
    if (b.x < 10 || b.y < 10 || b.x + b.w > w - 10 || b.y + b.h > h - 10) continue;
    const key = n.kind + n.text, before = said.get(key) ?? [];
    /* the same name again only when it's well away (a long river, a highway) */
    if (before.some((q) => Math.hypot(q.x - p.x, q.y - p.y) < 220)) continue;
    if (boxes.some((o) => hits(b, o, 5))) continue;
    boxes.push(b); out.push({ ...n, lines }); said.set(key, [...before, p]);
  }
  return out;
}
