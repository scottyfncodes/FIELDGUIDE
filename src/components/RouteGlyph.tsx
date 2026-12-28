import { useMemo } from "react";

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
