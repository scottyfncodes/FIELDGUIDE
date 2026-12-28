# Field Guide

**The world is full of things you haven't noticed yet.**

Trails, fall color and dark skies around wherever you are, a field guide to the plants and
wildlife along the way, and your own atlas of what you find. Built for a phone at the
trailhead: it installs to the Home Screen, works offline, and keeps everything on the device.

Field Guide (formerly CO Field Atlas) is the merger of three HaveAnApp apps: **CO Trail Atlas** (this repo,
the base), **Leaf Hunter** (fall color) and **LOOKUP** (dark skies). See
[docs/CONSOLIDATION.md](docs/CONSOLIDATION.md) for the audit, what moved where, the data
model, migration, and the cutover and rollback plan. Its Safety & Survival tab carries the outdoor
material from the SOS Offline Survival Guide; see [docs/SAFETY.md](docs/SAFETY.md).

## What it does

- **Explore, location first.** Start from "Use my location" or any address, town, ZIP, park
  or trailhead (OSM Nominatim, Photon fallback). Trails within 5–50 miles come live from
  COTREX (Colorado's statewide trail map), the Forest Service (every national forest) and
  OpenStreetMap, merged into one card per trail, ranked by straight-line distance, paged,
  and drawn on a field sheet around the search point. **Fall color** shows when the leaves
  usually turn there, from iNaturalist photos marked as colored leaves; **Dark skies** works
  out tonight's sky there and lists certified dark-sky places within 150 miles. Nothing
  assumes a state or a town. Material made by hand for Colorado (the 47-trail **Colorado
  collection**, 40 fall-color spots, the plant key) appears only when you're looking near
  there. See [docs/DISCOVERY.md](docs/DISCOVERY.md). Every
  place page has directions, save, start an outing, log a find, your finds there, and plant
  species recorded nearby on iNaturalist. Dark-sky pages compute tonight's darkness and Moon
  on the phone; fall-color and trail pages take a leaf check.
- **Save this area.** Up to 25 miles around any search point, kept on the phone for places with no
  signal: the trail list and details, the real map down to contour lines, climb, and the leaf season.
  Every copy shows its date and is checked again when there's signal. See
  [docs/DISCOVERY.md](docs/DISCOVERY.md#saved-areas-no-signal).
- **Nature ID.** Plants, birds, insects and other animals: compare your photo with species
  recorded nearby on iNaturalist, or search by name. In Colorado, plants start with a
  field key instead: answer a few questions and it suggests matches as strong, possible or
  weak, without analysing the photo. Where the site has photo recognition switched on (`ANTHROPIC_API_KEY`), a vision
  model suggests candidates. They're hedged, capped by photo quality, and resolved to
  iNaturalist taxa by id.
- **Plant Guide.** 46 common Colorado trees, shrubs and wildflowers, each tied to a verified
  iNaturalist taxon: how to know it, habitat, elevation, when to look, records by
  month near you, look-alikes, cautions, and your own sightings. Reached from search, results, the
  atlas and place pages.
- **Field Journal** (the My Atlas tab). One collection: plant and wildlife cards, places
  (including saved search trails), outings and a journal by month. Location on a
  sighting is optional (none, about 1 km, or exact) and never kept for sensitive species.
  Repeat finds stack on one card. Backup export/import, and import from Leaf Hunter and LOOKUP.
- **Quests.** Optional challenges computed from what you've saved, never from taps.
- **Safety & Survival.** SOS's 23 tap-through triage flows, first aid (pressure bandaging,
  splinting), and the trail skills: weather, navigation, signaling (with a screen strobe), water,
  shelter, fire, wildlife, vehicle trouble, wildfires, earthquakes and landslides. Bundled, searchable
  and printable, so it works with no signal. Live conditions (NWS alerts, air quality, nearby help,
  USGS quakes) run only when tapped and show their source, time and staleness. Every trail and place
  page has a "Be ready" section. General reference, not medical care; not yet clinician-reviewed.

Every value says what it is: field guide, your record, suggestion, estimate, computed, or
iNaturalist. Estimates are labelled as estimates.

## Develop

```sh
npm install
npm run dev          # http://localhost:5173
```

| Script | What it runs |
| --- | --- |
| `npm run build` | Production build to `dist/` (what Vercel runs) |
| `npm run typecheck` | `tsc --noEmit`, strict mode |
| `npm test` | Vitest: data integrity, logic, and component tests of the real UI flows |
| `npm run test:e2e` | Playwright against the production build: iPhone 13, iPhone SE, desktop. Set `PW_CHROMIUM` to use a preinstalled Chromium |
| `npm run check` | All of the above |
| `npm run icons` | Re-render every app icon from `design/icon.svg` |

## Loading and weak signals

- `index.html` draws a loading page by itself, so there is something on screen before any script,
  stylesheet or font arrives. If the app's files don't come, it retries once, then says so with a
  "Try again" and the call button.
- The first download is the shell and Explore. Tabs, sheets and maps are **parts** (`src/parts.tsx`)
  fetched right after, Safety first. A part that fails shows a retry where it belongs.
- `public/sw.js` saves the whole build. After a deploy it shows the new version only once its files
  are here; until then the saved one opens. `tests/e2e/loading.spec.ts` drops and stalls requests
  to hold all of this in place, and `tests/e2e/offline-area.spec.ts` does the same for saved areas.

## Layout

```
index.html              app shell, PWA + iOS meta
public/                 manifest, icons, service worker (sw.js)
src/data/               trails, areas, geography; foliage (Leaf Hunter), darksky (LOOKUP), species (field guide)
src/lib/                pure logic: geo, season, trails, weather, storage,
                        places (one index over all three catalogs), atlas (the collection store),
                        identify (the key), quests, inat (iNaturalist client), photos (IndexedDB),
                        importers, router, tonight; astro/ (from LOOKUP), foliage/ (from Leaf Hunter)
src/screens/            Explore, Identify, Atlas, Quests
src/components/         AtlasMap, TrailDetail, PlaceDetail, Sheets (species, guide, find, outing), shared bits
src/App.tsx             shell: tabs, sheets, trail state, forecast
tests/unit/             vitest + Testing Library
tests/e2e/              Playwright
docs/CONSOLIDATION.md   the merger: audit, architecture, data, cutover, rollback
```

## Editing species

Species live in `src/data/species.ts`. Each needs a real iNaturalist taxon id (`inat`) and
traits whose values are choices the key offers; `npm test` checks both, plus cross-links
and copy rules. Keep text to well-established points and leave out anything you can't stand behind.

## Editing trails

Trails live in `src/data/trails.ts`. `lat`/`lon` are the **trailhead** (directions and the
forecast both use them). `npm test` validates every record: coordinates inside Colorado and
near their area town, known difficulty labels, a parseable season, no duplicate IDs or
names. Run it after any data change.

## Deploy

Vercel builds `main` with its Vite preset (`npm run build`, output `dist/`); pull requests
get preview deployments. `api/identify.ts` deploys as a Vercel Function. No environment
variables are required. `ANTHROPIC_API_KEY` (server-side only) switches on photo
recognition; see docs/DISCOVERY.md for cost and guard rails. iNaturalist, Open-Meteo,
Nominatim, Photon, COTREX, the Forest Service layer and Overpass are all keyless.
