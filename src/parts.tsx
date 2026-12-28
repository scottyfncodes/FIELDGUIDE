import type { ReactNode } from "react";
import { part } from "./lib/part";

/* Everything past the first screen, in the order it's fetched once that screen
   is up. Safety comes first: it's the part someone may need when the signal
   goes. The service worker also saves all of them for offline use. */

const Dots = () => <span className="lc-dots" aria-hidden="true"><i /><i /><i /></span>;
const screen = () => <div className="screen part-wait" role="status"><Dots /><p>Loading…</p></div>;
const sheet = ({ onClose }: { onClose: () => void }) => (
  <div className="part-sheet">
    <div className="det-bar"><button type="button" className="det-close" onClick={onClose}><span aria-hidden="true">←</span> Back</button></div>
    <div className="part-wait" role="status"><Dots /><p>Loading…</p></div>
  </div>
);
/** a map-sized sheet of plain paper, so the page doesn't jump when the map arrives */
const mapSheet = (frame: string) => ({
  waiting: (): ReactNode => <div className={frame + " part-map"} role="status"><Dots /><p>Loading the map…</p></div>,
  missing: (retry: () => void, trying: boolean): ReactNode => (
    <div className={frame + " part-map"} role="alert">
      <p>The map didn't finish downloading.</p>
      <button type="button" className="pa-btn" onClick={retry} disabled={trying}>{trying ? "Trying…" : "Try the map again"}</button>
    </div>
  ),
});

export const Safety = part(() => import("./screens/Safety").then((m) => m.Safety), { waiting: screen });
export const DiscoveryMap = part(() => import("./components/DiscoveryMap").then((m) => m.DiscoveryMap), mapSheet("dm-frame"));
export const Identify = part(() => import("./screens/Identify").then((m) => m.Identify), { waiting: screen });
export const Atlas = part(() => import("./screens/Atlas").then((m) => m.Atlas), { waiting: screen });
export const Quests = part(() => import("./screens/Quests").then((m) => m.Quests), { waiting: screen });
export const SpotLayer = part(() => import("./components/SpotLayer").then((m) => m.SpotLayer), { waiting: screen });
export const AtlasMap = part(() => import("./components/AtlasMap").then((m) => m.AtlasMap), mapSheet("map-frame"));

const sheets = () => import("./components/allSheets");
export const TrailDetail = part(() => sheets().then((m) => m.TrailDetail), { waiting: sheet });
export const PlaceDetail = part(() => sheets().then((m) => m.PlaceDetail), { waiting: sheet });
export const FoundTrailDetail = part(() => sheets().then((m) => m.FoundTrailDetail), { waiting: sheet });
export const TaxonPage = part(() => sheets().then((m) => m.TaxonPage), { waiting: sheet });
export const SpeciesPage = part(() => sheets().then((m) => m.SpeciesPage), { waiting: sheet });
export const GuideIndex = part(() => sheets().then((m) => m.GuideIndex), { waiting: sheet });
export const ObservationSheet = part(() => sheets().then((m) => m.ObservationSheet), { waiting: sheet });
export const OutingSheet = part(() => sheets().then((m) => m.OutingSheet), { waiting: sheet });

const ALL = [Safety, DiscoveryMap, TrailDetail, PlaceDetail, FoundTrailDetail, TaxonPage, SpeciesPage, GuideIndex, ObservationSheet, OutingSheet, Identify, Atlas, Quests, SpotLayer, AtlasMap];

/** Fetches the parts one after another, so they never crowd out what's on screen. A failure is left for the part itself to report. */
export async function preloadParts() {
  for (const p of ALL) await p.preload().catch(() => {});
}
