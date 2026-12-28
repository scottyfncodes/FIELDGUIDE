import { useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import { COLORADO_LOCATIONS } from "../data/foliage";
import { SITES } from "../data/darksky";
import { DARK_PLACES } from "../data/darkPlaces";
import { STATUS_META, deriveCondition } from "../lib/foliage/foliage";
import type { Condition } from "../lib/foliage/foliage";
import { useAtlas } from "../lib/atlas";
import { fmtMi } from "../lib/discover";
import type { Origin } from "../lib/discover";
import { DAY_TRIP_MI, placesWithin } from "../lib/guideArea";
import type { NearPlace } from "../lib/guideArea";
import { DARK_LABEL } from "../lib/places";
import { LEAF_RADIUS_MI, autumnWeeks, fetchLeafPhotos, fetchLeafSpecies, fetchLeafWeeks, peakWeeks, photoWindow, seasonText, thin, weekOf, weekStart } from "../lib/leafSeason";
import type { LeafPhoto, LeafSeason } from "../lib/leafSeason";
import type { WildSpecies } from "../lib/wildlife";
import { DiscoveryMap, SpotKey } from "./DiscoveryMap";
import type { MapSpot } from "./DiscoveryMap";
import { DARKSKY_URL, leafReports } from "./PlaceDetail";
import { useActions } from "./PlaceSections";
import { TonightSky } from "./TonightSky";
import { Tag } from "./atlasBits";
import type { Loadable } from "./atlasBits";

/* Fall color and Dark skies, built around the search point like the trail search:
   first what's true right where the person is, then places worth driving to. */

const FOL_KEYS = ["early", "turning", "peak", "past"] as const;
/** the smallest ring that holds every place on the list */
const ringFor = (list: NearPlace[]) => [25, 50, 100].find((r) => list.every((x) => x.mi <= r)) ?? DAY_TRIP_MI;

export function SpotLayer({ kind, origin }: { kind: "color" | "sky"; origin: Origin }) {
  return kind === "color" ? <FallColor origin={origin} /> : <DarkSkies origin={origin} />;
}

/* ================= DARK SKIES ================= */
const SITE_BY_ID = new Map(SITES.map((s) => [s.id, s]));
const DARK_BY_ID = new Map(DARK_PLACES.map((d) => [d[0], d]));
const skyLabel = (id: string) => {
  const s = SITE_BY_ID.get(id);
  return s ? (s.designation === "none" ? "Popular spot" : s.designation) : DARK_LABEL[DARK_BY_ID.get(id)![3]];
};

function DarkSkies({ origin }: { origin: Origin }) {
  const list = useMemo(() => placesWithin("sky", origin), [origin.lat, origin.lon]);
  const nearest = useMemo(() => (list.length ? null : placesWithin("sky", origin, 13000)[0]), [list, origin.lat, origin.lon]);
  const spots = useMemo(() => list.map(({ p }, i): MapSpot => ({ id: p.id, name: p.name, lat: p.lat, lon: p.lon, shape: "moon", named: i < 8 })), [list]);
  const chip = (x: NearPlace) => <span className="chip chip-na">{skyLabel(x.p.id)}</span>;
  return (
    <Sheet
      map={!!list.length && <PlaceMap origin={origin} list={list} spots={spots} noun="dark-sky places" chip={chip}
        keyRow={<li><SpotKey shape="moon" />Dark-sky place</li>} />}
      label="Dark skies">
      <TonightSky lat={origin.lat} lon={origin.lon} over={origin.label} />
      {list.length ? <PlaceList title="Darker places within reach" list={list} chip={chip} /> : (
        <section className="det-sec">
          <h3>Darker places within reach</h3>
          <p>None of the dark-sky places we have on file are within {DAY_TRIP_MI} miles of {origin.label}.</p>
          {nearest && <Nearest x={nearest} />}
        </section>
      )}
      <p className="layer-note">Certified places come from <a href="https://www.wikidata.org/" target="_blank" rel="noreferrer">Wikidata</a>, which doesn't have all of them; <a href={DARKSKY_URL} target="_blank" rel="noreferrer">DarkSky International</a> keeps the full list. Distances are straight lines.</p>
    </Sheet>
  );
}

function Nearest({ x }: { x: NearPlace }) {
  const act = useActions();
  return <p>The nearest is <button type="button" className="linkish" onClick={() => act.openPlace(x.p.ref)}>{x.p.name}</button>, about {Math.round(x.mi).toLocaleString()} miles away in a straight line.</p>;
}

/* ================= FALL COLOR ================= */
function useLoad<T>(load: () => Promise<T | null>, deps: unknown[]): Loadable<T> {
  const [v, setV] = useState<Loadable<T>>({ state: "loading" });
  useEffect(() => {
    let live = true;
    setV({ state: "loading" });
    load().then((x) => { if (live) setV(x == null ? { state: "failed" } : { state: "ok", value: x }); });
    return () => { live = false; };
  }, deps);
  return v;
}

const day = (iso: string) => new Date(iso + "T12:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });

function FallColor({ origin }: { origin: Origin }) {
  const atlas = useAtlas();
  const now = useMemo(() => new Date(), []);
  const list = useMemo(() => placesWithin("color", origin), [origin.lat, origin.lon]);
  const conditions = useMemo(() => {
    const reports = leafReports(atlas);
    return new Map<string, Condition>(COLORADO_LOCATIONS.map((l) => [l.id, deriveCondition(l, reports, now)]));
  }, [atlas, now]);
  const spots = useMemo(() => list.map(({ p }, i): MapSpot => ({ id: p.id, name: p.name, lat: p.lat, lon: p.lon, shape: "leaf", cls: "fol-" + conditions.get(p.id)!.status, named: i < 8 })), [list, conditions]);
  const chip = (x: NearPlace) => {
    const c = conditions.get(x.p.id)!;
    return <span className={"chip chip-fol chip-" + c.status}>{STATUS_META[c.status].label} · {c.colorPercent}%</span>;
  };

  const weeks = useLoad(() => fetchLeafWeeks(origin.lat, origin.lon), [origin.lat, origin.lon]);
  const species = useLoad(() => fetchLeafSpecies(origin.lat, origin.lon), [origin.lat, origin.lon]);
  const season = weeks.state === "ok" ? peakWeeks(weeks.value, origin.lat) : null;

  return (
    <Sheet
      map={list.length
        ? <PlaceMap origin={origin} list={list} spots={spots} noun="fall-color spots" chip={chip}
            keyRow={FOL_KEYS.map((k) => <li key={k}><SpotKey shape="leaf" cls={"fol-" + k} />{STATUS_META[k].label}</li>)} />
        : season && <LeafMap origin={origin} season={season} now={now} />}
      label="Fall color">
      <SeasonCard origin={origin} weeks={weeks} season={season} now={now} />
      <WhatTurns species={species} origin={origin} />
      {!!list.length && <>
        <PlaceList title="Fall-color spots within reach" list={list} chip={chip} />
        <p className="layer-note">Color at these spots is Leaf Hunter's estimate from each one's typical peak, replaced by your own leaf checks when you log them. Distances are straight lines.</p>
      </>}
    </Sheet>
  );
}

function SeasonCard({ origin, weeks, season, now }: { origin: Origin; weeks: Loadable<number[]>; season: LeafSeason | null; now: Date }) {
  const w = weekOf(now), away = season ? season.from - w : 0;
  return (
    <section className="det-sec leaf-season" aria-label="When the leaves turn">
      <h3>When the leaves turn <Tag p="inat" /></h3>
      {weeks.state === "loading" && <p className="quiet">Counting years of leaf photos around {origin.label}…</p>}
      {weeks.state === "failed" && <p className="quiet">Couldn't reach iNaturalist. This fills in when you're online.</p>}
      {weeks.state === "ok" && (season ? <>
        <p className="leaf-when">{seasonText(season, now.getFullYear())}</p>
        <p className="leaf-now">
          {w >= season.from && w <= season.to ? "That's now. This is usually the best of it."
            : away > 0 && away <= 10 ? `About ${away} week${away === 1 ? "" : "s"} away.`
            : away > 0 ? "Still a way off." : "It's over for this year."}
        </p>
        <LeafCurve weeks={weeks.value} season={season} now={now} lat={origin.lat} />
        <p className="quiet small">Photos marked as colored leaves on iNaturalist within {LEAF_RADIUS_MI} miles, all years together. They follow people as well as trees, and higher ground turns first, so read it as a guide.</p>
      </> : (
        <p>There aren't enough photos of colored leaves within {LEAF_RADIUS_MI} miles of {origin.label} to say when they turn.</p>
      ))}
    </section>
  );
}

/* one bar a week through autumn; the usual peak is solid, this week is marked */
function LeafCurve({ weeks, season, now, lat }: { weeks: number[]; season: LeafSeason; now: Date; lat: number }) {
  const [a, b] = autumnWeeks(lat), y = now.getFullYear(), w = weekOf(now);
  const bars = Array.from({ length: b - a + 1 }, (_, i) => a + i);
  const max = Math.max(...bars.map((k) => weeks[k - 1]), 1);
  const month = (k: number) => weekStart(y, k).getMonth();
  return (
    <div className="leaf-curve" role="img" aria-label={`Colored-leaf photos by week. Busiest in the week of ${weekStart(y, season.peak).toLocaleDateString("en-US", { month: "long", day: "numeric" })}.`}>
      {bars.map((k) => (
        <span key={k} className={"lc-col" + (k >= season.from && k <= season.to ? " in" : "") + (k === w ? " now" : "")}>
          <span className="lc-bar" style={{ height: `${(weeks[k - 1] / max) * 100}%` }} />
          {(k === a || month(k) !== month(k - 1)) && k < b - 1 && <span className="lc-m">{weekStart(y, k).toLocaleDateString("en-US", { month: "short" })}</span>}
        </span>
      ))}
    </div>
  );
}

function WhatTurns({ species, origin }: { species: Loadable<WildSpecies[]>; origin: Origin }) {
  const act = useActions();
  const list = species.state === "ok" ? species.value.filter((n) => n.count >= 3) : []; // one or two photos say nothing about a place
  if (list.length < 3) return null;
  return (
    <section className="det-sec" aria-label="What turns here">
      <h3>What turns around {origin.label} <Tag p="inat" /></h3>
      <ul className="near-list">
        {list.map((n) => (
          <li key={n.taxonId}>
            <button type="button" className="near-row" onClick={() => act.openTaxon(n.taxonId)}>
              <span className="near-text"><b>{n.common ?? n.name}</b><i>{n.name}</i></span>
              <span className="near-n">{n.count}<small>{n.count === 1 ? "photo" : "photos"}</small></span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

/* where people photographed colored leaves this season, or last time around */
function LeafMap({ origin, season, now }: { origin: Origin; season: LeafSeason; now: Date }) {
  const win = useMemo(() => photoWindow(season, now), [season.from, season.to, now]);
  const photos = useLoad(() => fetchLeafPhotos(origin.lat, origin.lon, win.from, win.to), [origin.lat, origin.lon, win]);
  const [sel, setSel] = useState<string | null>(null);
  const shown = useMemo((): LeafPhoto[] => (photos.state === "ok" ? thin(photos.value, 3) : []), [photos]);
  const spots = useMemo(() => shown.map((p): MapSpot => ({ id: String(p.id), name: p.name, lat: p.lat, lon: p.lon, shape: "leaf" })), [shown]);
  const picked = shown.find((p) => String(p.id) === sel);
  const when = win.live ? "in the last 30 days" : `last season, ${win.from.toLocaleDateString("en-US", { month: "short", day: "numeric" })} to ${win.to.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}`;
  return (
    <DiscoveryMap origin={origin} radiusMi={LEAF_RADIUS_MI} trails={NONE} spots={spots} selected={sel} onSelect={setSel} onSelectSpot={setSel}
      searching={photos.state === "loading"}
      about={{ noun: `places where colored leaves were photographed ${when}`, listed: false, key: <li><SpotKey shape="leaf" />{photos.state === "failed" ? "Leaf photos didn't load" : `Colored leaves ${when}`}</li> }}>
      {picked && (
        <div className="preview" role="group" aria-label={`Selected: ${picked.name}`}>
          <div className="preview-main">
            <span className="preview-eyebrow">Photographed {day(picked.on)}</span>
            <span className="preview-name">{picked.name}</span>
            <span className="preview-meta">iNaturalist</span>
          </div>
          <button type="button" className="preview-x" onClick={() => setSel(null)} aria-label="Dismiss">✕</button>
          <a className="preview-go" href={`https://www.inaturalist.org/observations/${picked.id}`} target="_blank" rel="noreferrer">See the photo</a>
        </div>
      )}
    </DiscoveryMap>
  );
}

/* ================= SHARED ================= */
const NONE: never[] = [];

function Sheet({ map, label, children }: { map: ReactNode; label: string; children: ReactNode }) {
  return (
    <div className={map ? "layout" : "layout layout-solo"}>
      {map && <section className="map-col" aria-label={`${label} map`}>{map}</section>}
      <section className="list-col" aria-label={label}>{children}</section>
    </div>
  );
}

function PlaceMap({ origin, list, spots, noun, chip, keyRow }: { origin: Origin; list: NearPlace[]; spots: MapSpot[]; noun: string; chip: (x: NearPlace) => ReactNode; keyRow: ReactNode }) {
  const act = useActions();
  const [sel, setSel] = useState<string | null>(null);
  const picked = list.find((x) => x.p.id === sel);
  return (
    <DiscoveryMap origin={origin} radiusMi={ringFor(list)} trails={NONE} spots={spots} selected={sel} onSelect={setSel} onSelectSpot={setSel} about={{ noun, listed: true, key: keyRow }}>
      {picked && (
        <div className="preview" role="group" aria-label={`Selected: ${picked.p.name}`}>
          <button type="button" className="preview-main" onClick={() => act.openPlace(picked.p.ref)}>
            <span className="preview-eyebrow">{fmtMi(picked.mi)} straight line</span>
            <span className="preview-name">{picked.p.name}</span>
            <span className="preview-meta">{chip(picked)}</span>
          </button>
          <button type="button" className="preview-x" onClick={() => setSel(null)} aria-label="Dismiss">✕</button>
          <button type="button" className="preview-go" onClick={() => act.openPlace(picked.p.ref)} aria-label={`Open details for ${picked.p.name}`}>
            Details <span aria-hidden="true">→</span>
          </button>
        </div>
      )}
    </DiscoveryMap>
  );
}

function PlaceList({ title, list, chip }: { title: string; list: NearPlace[]; chip: (x: NearPlace) => ReactNode }) {
  const act = useActions();
  return (
    <section className="det-sec" aria-label={title}>
      <h3>{title}</h3>
      <ul className="rows rows-flat">
        {list.map((x) => (
          <li key={x.p.ref} className="row">
            <button type="button" className="row-main" onClick={() => act.openPlace(x.p.ref)}>
              <span className="row-body">
                <span className="row-top"><span className="row-name">{x.p.name}</span>{chip(x)}</span>
                <span className="row-where">{x.p.sub} · {fmtMi(x.mi)} away</span>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
