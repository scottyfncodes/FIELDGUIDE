import { useEffect, useState } from "react";
import type { ReactNode } from "react";
import { MAX_SAVE_MI } from "../lib/ground/plan";
import { areaAt, areaId, finishArea, planOf, promised, removeArea, saveArea, saveRadius, stopSaving, updateArea, useAreas } from "../lib/areas";
import type { SavedArea } from "../lib/areas";
import type { Origin } from "../lib/discover";
import { SOURCE_META } from "../lib/trailSources";
import { useActions } from "./PlaceSections";
import { Tag } from "./atlasBits";

/* ---------- SAVE THIS AREA ----------
   A place to take along: its trails and its map, kept on the phone. The picture
   is an index map, as on the back of a quad sheet: one square for each square
   of the real map, inked in as it reaches the device. */

export const dayOf = (t: number) => new Date(t).toLocaleDateString("en-US", { month: "short", day: "numeric", ...(new Date(t).getFullYear() === new Date().getFullYear() ? {} : { year: "numeric" }) });
export const sizeOf = (bytes: number) => (bytes < 1e6 ? "under 1 MB" : `${bytes < 1e7 ? (bytes / 1e6).toFixed(1) : Math.round(bytes / 1e6)} MB`);
/* measured over eight places, city and backcountry, December 2026 */
const USUAL_MB: Record<number, string> = { 5: "15 to 45", 10: "15 to 30", 25: "45 to 70" };
const andList = (xs: string[]) => (xs.length < 3 ? xs.join(" and ") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`);

function IndexMap({ area }: { area: Pick<SavedArea, "id" | "lat" | "lon" | "radiusMi" | "squares"> }) {
  const { x0, x1, y0, y1 } = planOf(area).index, w = x1 - x0 + 1, h = y1 - y0 + 1, n = Math.max(w, h), s = 100 / n;
  const ox = (100 - w * s) / 2, oy = (100 - h * s) / 2, gap = Math.min(1.2, s * 0.09);
  return (
    <svg className="sv-index" viewBox="-2 -2 104 104" aria-hidden="true">
      {Array.from({ length: w * h }, (_, i) => (
        <g key={i} transform={`translate(${ox + (i % w) * s + gap / 2} ${oy + Math.floor(i / w) * s + gap / 2})`}>
          <rect width={s - gap} height={s - gap} />
          {!!area.squares[i] && <rect className="in" width={s - gap} height={s - gap} opacity={area.squares[i] === 1 ? 1 : 0.15 + area.squares[i] * 0.55} />}
        </g>
      ))}
      <circle cx="50" cy="50" r={Math.min(w, h) * s * 0.455} />
      <path d="M50,42.5 L52.2,47.6 L57.6,47.8 L53.3,51.3 L54.7,56.6 L50,53.6 L45.3,56.6 L46.7,51.3 L42.4,47.8 L47.8,47.6 Z" />
    </svg>
  );
}

const STOPPED: Record<string, string> = {
  signal: "The map stopped coming down. The signal may have dropped. It tries again by itself while Field Guide is open.",
  busy: "The map service stopped answering. Give it a few minutes, then carry on.",
  full: "This device is out of room. Free some up, or remove another saved area, then carry on.",
  stopped: "Stopped. What came down is kept.",
  closed: "It didn't finish last time.",
  limit: "That's as much as the map service allows in one go. Tap to fetch the rest.",
};

/** The panel under the trail map. */
export function SaveArea({ origin, radiusMi }: { origin: Origin; radiusMi: number }) {
  const { areas, possible, starting, trouble } = useAreas();
  const r = saveRadius(radiusMi), hit = areaAt(areas, origin, r);
  if (!possible) return null;
  if (hit?.whole) return <section className="savearea" aria-label="Saved area"><AreaCard area={hit.area} /></section>;

  const place = origin.label.replace(/^near /i, ""), busy = areas.find((a) => a.state === "saving"), mine = starting === areaId(origin, radiusMi);
  const preview = { id: areaId(origin, radiusMi), lat: origin.lat, lon: origin.lon, radiusMi: r, squares: [] };
  const offline = navigator.onLine === false;
  return (
    <section className="savearea" aria-label="Save this area">
      <div className="sv">
        <IndexMap area={preview} />
        <div className="sv-text">
          <h2>Going where there's no signal?</h2>
          <p>Save {origin.kind === "gps" && place === "Your location" ? "the area around you" : `the ${r} miles around ${place}`} to this device: the trails listed here, and the map under them.{radiusMi > MAX_SAVE_MI && ` ${MAX_SAVE_MI} miles is the most one copy holds.`}</p>
          <p className="sv-meta">Usually {USUAL_MB[r]} MB <Tag p="estimate" /></p>
        </div>
      </div>
      {trouble?.id === preview.id && <p className="sv-warn" role="alert">{trouble.what === "full" ? "There isn't room on this device to save it." : "The trail sources didn't answer, so there was nothing to save. Try again in a moment."}</p>}
      <button type="button" className="pa-btn pa-primary sv-go" onClick={() => void saveArea(origin, radiusMi)} disabled={mine || !!busy || !!starting || offline}>
        {mine ? "Gathering the trails…" : "Save this area"}
      </button>
      {offline ? <p className="sv-note">Saving needs a connection.</p> : busy && <p className="sv-note">One at a time: {busy.label} is still saving.</p>}
    </section>
  );
}

/** One saved area: how it's doing and what can be done with it. */
export function AreaCard({ area: a, onOpen }: { area: SavedArea; onOpen?: () => void }) {
  const act = useActions();
  const { areas, starting, trouble } = useAreas();
  const [asking, setAsking] = useState(false);
  /* the place is no use offline unless the app is on the device as well (public/sw.js) */
  const [appKept, setAppKept] = useState(() => !!navigator.serviceWorker?.controller);
  useEffect(() => { let on = true; void navigator.serviceWorker?.ready.then(() => { if (on) setAppKept(true); }); return () => { on = false; }; }, []);
  const saving = a.state === "saving", checking = starting === a.id, elsewhere = !saving && areas.some((x) => x.state === "saving");
  const pct = a.tiles ? Math.floor((a.held / a.tiles) * 100) : 0;
  const Name = onOpen ? "h4" : "h2", offline = navigator.onLine === false;
  /* a finished copy with nothing to say keeps its buttons out of the way of the trail list */
  const tucked = !onOpen && a.state === "ready" && !a.silent.length && !a.why;
  const actions = asking ? (
    <div className="sv-actions" role="group" aria-label={`Remove ${a.label}?`}>
      <p>Remove the saved copy of {a.label}? Trails you saved to your journal stay.</p>
      <button type="button" className="pa-btn" autoFocus onClick={() => setAsking(false)}>Keep it</button>
      <button type="button" className="pa-btn" onClick={() => { void removeArea(a.id); act.toast(`Removed ${a.label}`); }}>Remove</button>
    </div>
  ) : (
    <div className="sv-actions">
      {onOpen && <button type="button" className="pa-btn pa-primary" onClick={onOpen}>Open</button>}
      {saving ? <button type="button" className="pa-btn" onClick={stopSaving}>Stop</button>
        : a.state === "paused" ? <button type="button" className={"pa-btn" + (onOpen ? "" : " pa-primary")} disabled={elsewhere || offline} onClick={() => void finishArea(a.id)}>Finish saving</button>
          : <button type="button" className="pa-btn" disabled={checking || elsewhere || offline} onClick={() => void updateArea(a.id)}>{checking ? "Checking…" : "Update"}</button>}
      {!saving && <button type="button" className="pa-btn" onClick={() => setAsking(true)}>Remove</button>}
    </div>
  );
  return (
    <>
      <div className={"sv sv-" + a.state}>
        <IndexMap area={a} />
        <div className="sv-text">
          <Name>{saving ? `Saving ${a.label}` : a.state === "paused" ? `${a.label} is part saved` : onOpen ? a.label : `${a.label} is saved`}</Name>
          {saving ? <>
            <div className="progress" role="progressbar" aria-label={`Saving ${a.label}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}><span style={{ width: `${pct}%` }} /></div>
            <p className="sv-meta">{a.held.toLocaleString()} of {a.tiles.toLocaleString()} map squares · {sizeOf(a.bytes)}</p>
            <p>The trails are in. Keep Field Guide open while the map comes down.</p>
          </> : a.state === "paused" ? <>
            <p className="sv-meta">{pct}% of the map · trails from {dayOf(a.trailsAt)}</p>
            <p>{STOPPED[a.why ?? "closed"]}</p>
          </> : <>
            <p className="sv-meta">{a.trails.toLocaleString()} trails · {a.radiusMi} mi · {sizeOf(a.bytes)}</p>
            <p>Trails checked {dayOf(a.trailsAt)}.{!onOpen && (appKept ? " They and the map open here with no signal." : " Field Guide itself is still being saved, so keep it open a moment longer.")}</p>
          </>}
        </div>
      </div>
      {!saving && !!a.silent.length && <p className="sv-warn">{andList(a.silent.map((k) => SOURCE_META[k].label))} didn't answer when this was saved, so some trails may be missing. Update to ask again.</p>}
      {a.state === "ready" && a.why && <p className="sv-warn">The map didn't finish updating. The one you had is still here.</p>}
      {trouble?.id === a.id && <p className="sv-warn" role="alert">{trouble.what === "full" ? "There isn't room for a newer copy, so this one stays as it was." : `Not every trail source answered, so your copy from ${dayOf(a.trailsAt)} stays as it was.`}</p>}
      {tucked ? <WhatWorks>{actions}</WhatWorks> : actions}
    </>
  );
}

function WhatWorks({ children }: { children: ReactNode }) {
  return (
    <details className="sv-more">
      <summary>What works with no signal, update or remove</summary>
      <dl>
        <div><dt>Saved</dt><dd>The trail list and each trail's details, climb and time. The map, down to back roads and contour lines. When the leaves turn, and tonight's sky. Your location still works: GPS doesn't need signal.</dd></div>
        <div><dt>Needs signal</dt><dd>Weather and alerts, wildlife seen nearby, place search and driving directions. Closures are never in Field Guide, so check with the land manager before you go.</dd></div>
      </dl>
      <Lasting />
      {children}
    </details>
  );
}

/** Says so when the browser may clear saved data on its own. */
export function Lasting(): ReactNode {
  const [sure, setSure] = useState<boolean | null>(true);
  useEffect(() => { let on = true; void promised().then((p) => { if (on) setSure(p); }); return () => { on = false; }; }, []);
  if (sure || window.matchMedia?.("(display-mode: standalone)").matches) return null;
  return <p className="sv-note">Browsers can clear what a site saved if you haven't opened it lately. Adding Field Guide to your Home Screen makes that less likely. Open your area once before you leave to be sure it's there.</p>;
}

/** Every saved area, in the Journal. */
export function SavedAreas({ onOpen }: { onOpen: (a: SavedArea) => void }) {
  const { areas } = useAreas();
  if (!areas.length) return null;
  return (
    <section className="saved-areas" aria-label="Saved areas">
      <h3 className="group-hd"><span className="group-name">Saved areas</span><span className="group-drive">{sizeOf(areas.reduce((n, a) => n + a.bytes, 0))}</span></h3>
      <ul>{areas.map((a) => <li key={a.id}><AreaCard area={a} onOpen={() => onOpen(a)} /></li>)}</ul>
      <Lasting />
    </section>
  );
}
