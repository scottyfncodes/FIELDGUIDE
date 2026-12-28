import { useMemo } from "react";
import { fmtClock, tonightAt } from "../lib/tonight";
import { useZone } from "../lib/zone";
import { Tag } from "./atlasBits";

const LOOKUP_URL = "https://scottyfncodes.github.io/LOOKUP/";

/* Tonight's darkness and Moon over any point on the map, worked out on the
   device. Times are on the clock at that point; `zone` skips the lookup when
   the place's time zone is already on record. */
export function TonightSky({ lat, lon, zone, over }: { lat: number; lon: number; zone?: string; over?: string }) {
  const looked = useZone(lat, lon, !zone);
  const tz = zone ?? looked.tz;
  const t = useMemo(() => tonightAt(lat, lon, tz), [lat, lon, tz]);
  const at = (ms: number | null) => fmtClock(ms, tz);
  const dark = t.darkStart != null && t.darkEnd != null;
  const free = t.moonFreeMinutes;
  return (
    <section className="det-sec tonight" aria-label="Tonight's sky">
      <h3>{over ? <>Tonight over {over}</> : "Tonight's sky"} <Tag p="computed" /></h3>
      <div className="kv">
        <div><span>Sunset</span><b>{t.sunset == null ? "The Sun doesn't set tonight" : at(t.sunset)}</b></div>
        <div><span>Full dark</span><b>{dark ? `${at(t.darkStart)} to ${at(t.darkEnd)}` : "No full darkness tonight"}</b></div>
        <div><span>Moon</span><b>{Math.round(t.illumination * 100)}% lit{t.moonRise ? `, rises ${at(t.moonRise)}` : ""}{t.moonSet ? `, sets ${at(t.moonSet)}` : ""}{!t.moonRise && !t.moonSet ? ", no rise or set during the night" : ""}</b></div>
        <div><span>Moon-free dark</span><b>{dark ? `${Math.floor(free / 60)} hr ${free % 60} min` : "none"}</b></div>
      </div>
      <p className="quiet small">
        {!zone && looked.basis === "device" && "Times are on this device's clock. "}
        {!zone && looked.basis === "estimate" && "Times are estimated from the longitude and may be an hour off. "}
        Worked out on your device from the Sun and Moon. It doesn't know about clouds{zone === "America/Denver" ? <>: <a href={LOOKUP_URL} target="_blank" rel="noreferrer">LOOKUP</a> adds the cloud forecast and the drive to make the go or no-go call.</> : ", so check a forecast before you drive."}
      </p>
    </section>
  );
}
