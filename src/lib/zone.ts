import { useEffect, useState } from "react";
import { cached, store } from "./inat";

/* ---------- A PLACE'S CLOCK ----------
   Sunset and full dark mean the clock where the place is, which may not be the
   clock on this phone. Open-Meteo answers "which time zone is this point in";
   the point is rounded to about 1 km first, like every other lookup. Until it
   answers, or if it can't, the device's own zone stands in, as long as it could be
   right for that longitude; if it couldn't (planning a trip across the country),
   the hour is estimated from the longitude. The screen says which. */
export const deviceZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";

const valid = (tz: unknown): tz is string => {
  if (typeof tz !== "string" || !tz) return false;
  try { new Intl.DateTimeFormat("en-US", { timeZone: tz }); return true; } catch { return false; }
};

export async function fetchZone(lat: number, lon: number, fetchImpl: typeof fetch = fetch): Promise<string | null> {
  const at = `${lat.toFixed(2)},${lon.toFixed(2)}`;
  const hit = cached<string>(`zone:${at}`, 180 * 86_400_000);
  if (valid(hit)) return hit;
  const ask = async (): Promise<string | null> => {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), 4000);
    try {
      const res = await fetchImpl(`https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(2)}&longitude=${lon.toFixed(2)}&timezone=auto&forecast_days=1`, { signal: ctl.signal });
      const tz = res.ok ? (await res.json())?.timezone : null;
      return valid(tz) ? tz : null;
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
    }
  };
  const tz = (await ask()) ?? (await ask()); // it stalls now and then; a second try usually lands
  if (tz) store(`zone:${at}`, tz);
  return tz;
}

/** Hours a zone is ahead of UTC at a moment. */
const offsetH = (tz: string, now: Date) => {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric" }).formatToParts(now).map((x) => [x.type, +x.value]));
  return Math.round((Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute) - now.getTime()) / 900_000) / 4;
};

export type ZoneBasis = "known" | "device" | "estimate";
export interface Zone { tz: string; basis: ZoneBasis }

/** The best clock without asking: the device's if it's within two hours of the Sun there, else whole hours by longitude. */
export function standInZone(lon: number, device = deviceZone(), now = new Date()): Zone {
  const sun = lon / 15;
  if (Math.abs(offsetH(device, now) - sun) <= 2) return { tz: device, basis: "device" };
  const h = Math.round(sun); // "Etc/GMT+5" is five hours behind UTC
  return { tz: h === 0 ? "UTC" : `Etc/GMT${h < 0 ? "+" : "-"}${Math.abs(h)}`, basis: "estimate" };
}

/** The clock at a point. */
export function useZone(lat: number, lon: number, enabled = true): Zone {
  const [z, setZ] = useState<Zone>(() => standInZone(lon));
  useEffect(() => {
    if (!enabled) return;
    let live = true;
    setZ(standInZone(lon));
    fetchZone(lat, lon).then((tz) => { if (live && tz) setZ({ tz, basis: "known" }); });
    return () => { live = false; };
  }, [lat, lon, enabled]);
  return z;
}
