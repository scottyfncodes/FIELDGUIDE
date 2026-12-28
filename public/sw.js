/* Field Guide service worker: keeps the app usable with no signal.
   - Install: saves the whole build (page, scripts, styles, fonts, icons), so
     the app and its Safety & Survival guide open offline after one visit.
     Files an earlier version already saved are reused, and an install cut off
     by a weak signal picks up where it stopped. Until every file is here the
     previous version stays in charge: never half a new app.
   - Pages: network first (so deploys show up), with a time limit so a weak
     trailhead signal falls back to the saved copy instead of hanging. A new
     page is only shown once the files it needs are here too, and it never
     replaces the saved page: that one belongs with this version's files.
   - Built assets (hashed filenames), icons: cache first.
   - Live data (forecast, alerts, trail sources, map squares, iNaturalist) is
     never cached here; the app keeps its own dated copies. Saved areas live in
     IndexedDB (src/lib/ground/kept.ts), so no cleanup here can reach them.
   - /api/ (the identify function) always goes to the network.
   BUILD and PRECACHE are filled in by the build (vite.config.ts); in dev they
   keep these defaults. */
const BUILD = "dev";
const PRECACHE = [];
const PREFIX = "field-guide-";
const CACHE = PREFIX + BUILD;
const SHELL = ["/manifest.json", "/icon-192.png", "/icon-180.png", "/"];
const NAV_TIMEOUT_MS = 4000;
const ASSETS_TIMEOUT_MS = 8000;

/** A hashed file never changes, so a copy saved by any version will do. */
const isAsset = (path) => path.startsWith("/assets/");

async function save(cache, path) {
  const hit = isAsset(path) && (await caches.match(path));
  const res = hit || (await fetch(path, isAsset(path) ? undefined : { cache: "no-cache" }));
  if (!res.ok) throw new Error(`${path}: ${res.status}`);
  await cache.put(path, res);
}

self.addEventListener("install", (e) => {
  e.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await Promise.all(PRECACHE.map((p) => save(cache, p)));
    await Promise.all(SHELL.map((p) => save(cache, p)));
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", (e) => {
  e.waitUntil((async () => {
    /* the version before this one is kept: a page opened on it may still ask for its files */
    const ours = (await caches.keys()).filter((k) => k.startsWith(PREFIX) && k !== CACHE);
    const others = (await caches.keys()).filter((k) => !k.startsWith(PREFIX));
    await Promise.all([...others, ...ours.slice(0, -1)].map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});

function within(promise, ms) {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error("timeout")), ms);
    promise.then((v) => { clearTimeout(t); resolve(v); }, (err) => { clearTimeout(t); reject(err); });
  });
}

/** Fetches the scripts and styles a page names, unless they're saved already. */
async function assetsOf(res) {
  const html = await res.text();
  const paths = [...html.matchAll(/(?:src|href)="(\/assets\/[^"]+\.(?:js|css))"/g)].map((m) => m[1]);
  const cache = await caches.open(CACHE);
  await Promise.all(paths.map(async (p) => { if (!(await caches.match(p))) await save(cache, p); }));
}

async function page(req) {
  const saved = await (await caches.open(CACHE)).match("/");
  if (!saved) return fetch(req);
  try {
    const res = await within(fetch(req), NAV_TIMEOUT_MS);
    if (res.ok) await within(assetsOf(res.clone()), ASSETS_TIMEOUT_MS);
    return res;
  } catch {
    return saved;
  }
}

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);

  if (req.mode === "navigate") { e.respondWith(page(req)); return; }
  if (url.origin !== self.location.origin || url.pathname.startsWith("/api/")) return;

  e.respondWith(
    caches.match(req).then((hit) =>
      hit ||
      fetch(req).then((res) => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copy));
        }
        return res;
      }),
    ),
  );
});
