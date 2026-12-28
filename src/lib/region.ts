import { useEffect, useState } from "react";
import type { Home } from "./wildlife";
import { cached, getJson, store } from "./inat";

/* ---------- WHICH STATE AM I IN ----------
   Conservation status is set state by state, so the "is this species at risk
   here" safeguard needs to know where here is. iNaturalist answers with its own
   standard places (country, state, county) for a point rounded to about 1 km.
   Null when it can't be asked: then every status is treated as if it applied. */
export function parseHome(j: any): Home {
  const std = Array.isArray(j?.results?.standard) ? j.results.standard : [];
  const names = std.filter((p: any) => typeof p?.name === "string" && (p.admin_level === 0 || p.admin_level === 10)).map((p: any) => p.name as string);
  return names.length ? names : null;
}

export async function fetchHome(lat: number, lon: number, fetchImpl?: typeof fetch): Promise<Home> {
  const la = lat.toFixed(2), lo = lon.toFixed(2), key = `home:${la},${lo}`;
  const hit = cached<string[]>(key, 180 * 86_400_000);
  if (hit) return hit;
  try {
    const home = parseHome(await getJson(`/places/nearby?nelat=${la}&nelng=${lo}&swlat=${la}&swlng=${lo}`, fetchImpl));
    if (home) store(key, home);
    return home;
  } catch {
    return null;
  }
}

/** The person's country and state; `undefined` while it's being looked up. */
export function useHome(at: { lat: number; lon: number } | null): Home | undefined {
  const [h, setH] = useState<Home | undefined>(at ? undefined : null);
  useEffect(() => {
    if (!at) { setH(null); return; }
    let live = true;
    setH(undefined);
    fetchHome(at.lat, at.lon).then((x) => { if (live) setH(x); });
    return () => { live = false; };
  }, [at?.lat, at?.lon]);
  return h;
}
