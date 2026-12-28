import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";
import { Site, nextDeploy } from "./server";
import { stubNetwork } from "./stubs";

/* "Save this area": the place has to be there when the signal isn't. Going
   offline here means every outside request fails and the app's own server
   drops the line, so nothing can be coming from anywhere but the phone. */
test.use({ serviceWorkers: "allow" });
test.describe.configure({ timeout: 60_000 });

let site: Site;
test.beforeEach(async () => { site = await new Site().start(); });
test.afterEach(() => site.stop());

const BOULDER = { key: "place", label: "Boulder, Colorado", lat: 40.0, lon: -105.28 };
const OUTSIDE = /^https:\/\//;
const dark = async (page: Page) => {
  site.drop = () => true;
  await page.context().route(OUTSIDE, (r) => r.abort());
  await page.context().setOffline(true);
};
const back = async (page: Page) => {
  site.drop = () => false;
  await page.context().unroute(OUTSIDE);
  await page.context().setOffline(false);
};
const open = async (page: Page, radius = 10, at: object = BOULDER) => {
  await stubNetwork(page, []);
  await page.addInitScript(([s, r]) => {
    if (localStorage.getItem("co-trail-start-v1")) return;
    localStorage.setItem("co-trail-start-v1", JSON.stringify(s)); localStorage.setItem("co-field-radius-v1", JSON.stringify(r));
  }, [at, radius] as const);
  await page.goto(site.url);
  await page.evaluate(() => navigator.serviceWorker.ready);
};
const panel = (page: Page) => page.locator(".savearea");
const list = (page: Page) => page.getByRole("region", { name: "Trails near you" });
const save = async (page: Page) => {
  await panel(page).getByRole("button", { name: "Save this area" }).click();
  await expect(panel(page).getByRole("heading", { name: "Boulder, Colorado is saved" })).toBeVisible({ timeout: 30_000 });
};
const squares = (page: Page) => page.evaluate(() => new Promise<string[]>((done) => {
  const req = indexedDB.open("field-guide-areas");
  req.onsuccess = () => { const k = req.result.transaction("tiles").objectStore("tiles").getAllKeys(); k.onsuccess = () => { req.result.close(); done(k.result.map(String)); }; };
}));

test("a saved area opens with no signal: trails, map, climb, leaf season, and distances from where you stand", async ({ page, context }) => {
  await open(page);
  await save(page);
  const live = await list(page).locator(".results-hd").innerText();

  await dark(page);
  await page.reload();
  await expect(page.locator(".copy-note")).toContainText(/Your copy from .+ There's no signal/);
  await expect(list(page).locator(".results-hd")).toHaveText(live);
  await expect(list(page).locator("footer")).toContainText(/Sources, as saved/);

  /* the real ground is drawn, close up too, past the levels that were saved */
  const ground = page.locator(".dm-ground");
  await expect(ground).toHaveAttribute("data-ready", "true");
  await expect(page.locator(".dm-key")).toContainText(/Contour every \d+ ft/);
  await expect(page.locator(".dm-key")).toContainText("OpenFreeMap"); // the credit stays with the map
  for (let i = 0; i < 7; i++) await page.getByRole("button", { name: "Zoom in" }).click();
  await page.waitForTimeout(400);
  await expect(ground).toHaveAttribute("data-ready", "true");
  await expect(page.locator(".dm-key")).toContainText(/Contour every \d+ ft/);
  await expect(page.locator(".dm-key")).not.toContainText(/didn't load/);

  await list(page).getByRole("button", { name: /^Mesa Trail/ }).click();
  const d = page.getByRole("dialog");
  await expect(d.getByText(/the uphill way along/)).toBeVisible();
  await expect(d.locator(".stats-note")).toContainText("your saved map's terrain");
  await page.keyboard.press("Escape");

  await page.getByRole("tab", { name: "Fall color" }).click();
  await expect(page.locator(".leaf-when")).toBeVisible();
  await page.getByRole("tab", { name: "Trails" }).click();

  /* GPS works without signal: the same trails, measured from the trailhead */
  await context.grantPermissions(["geolocation"]);
  await context.setGeolocation({ latitude: 40.046, longitude: -105.332, accuracy: 10 });
  await page.getByRole("button", { name: "Use my location" }).click();
  await expect(page.locator(".copy-note")).toContainText("It covers the 10 miles around Boulder, Colorado, not everything in your search.");
  await expect(list(page).locator(".row-name").first()).toHaveText(/Fixture Path 0[5-9]/);
});

test("a save cut off by a lost signal keeps what came down and picks up from there", async ({ page, context }) => {
  await open(page);
  let asked: string[] = [], cut = 60;
  await context.route(/openfreemap\.org\/planet\/test|elevation-tiles-prod/, async (r) => {
    if (cut-- <= 0) return r.abort();
    asked.push(r.request().url());
    return r.fallback();
  });
  await page.waitForTimeout(500);
  await panel(page).getByRole("button", { name: "Save this area" }).click();
  await expect(panel(page).getByRole("heading", { name: "Boulder, Colorado is part saved" })).toBeVisible({ timeout: 30_000 });
  await expect(panel(page)).toContainText("The signal may have dropped");

  /* closed and opened again: still there, still honest about it */
  await page.reload();
  await expect(panel(page)).toContainText("It didn't finish last time.");
  const had = new Set(await squares(page));
  expect(had.size).toBeGreaterThan(20);
  asked = []; cut = Infinity;
  await panel(page).getByRole("button", { name: "Finish saving" }).click();
  await expect(panel(page).getByRole("heading", { name: "Boulder, Colorado is saved" })).toBeVisible({ timeout: 30_000 });
  const again = asked.map((u) => (u.includes("terrarium") ? "t" : "f") + u.match(/(\/\d+\/\d+\/\d+)\.(?:png|pbf)/)![1]).filter((k) => had.has(k));
  expect(again).toEqual([]);
});

test("asks the map service for no more than it allows: 4 squares at a time, only after a tap", async ({ page, context }) => {
  await open(page, 25);
  await expect(page.locator(".dm-ground")).toHaveAttribute("data-ready", "true");
  let now = 0, most = 0, total = 0;
  await context.route(/openfreemap\.org\/planet\/test/, async (r) => {
    most = Math.max(most, ++now); total++;
    await new Promise((f) => setTimeout(f, 8));
    now--;
    return r.fallback();
  });
  await page.waitForTimeout(800);
  expect(total).toBe(0);
  await save(page);
  expect(most).toBeLessThanOrEqual(4);
  expect(total).toBeGreaterThan(500);
  expect(total).toBeLessThan(3000);
});

test("a worse live answer never replaces the copy; a full one refreshes it", async ({ page, context }) => {
  await open(page);
  await save(page);
  const all = await list(page).locator(".results-hd").innerText();
  let down = true;
  await context.route("https://gis.colorado.gov/**", (r) => (down ? r.abort() : r.fallback()));
  await page.reload();
  await expect(page.locator(".copy-note")).toContainText("Not every trail source answered just now", { timeout: 20_000 });
  await expect(list(page).locator(".results-hd")).toHaveText(all);
  down = false;
  await page.locator(".copy-note").getByRole("button", { name: "Try again" }).click();
  await expect(page.locator(".copy-note")).toHaveCount(0);
  await expect(list(page).locator(".results-hd")).toHaveText(all);
});

test("an app update leaves saved areas alone, and the Journal opens and removes them", async ({ page }) => {
  await open(page);
  await save(page);
  site.dir = nextDeploy();
  await page.reload();
  await expect.poll(() => page.evaluate(async () => (await caches.keys()).includes("field-guide-next")), { timeout: 15_000 }).toBe(true);
  await page.reload();
  await expect.poll(() => page.evaluate(() => document.querySelector<HTMLScriptElement>('script[type="module"]')!.src)).toContain("NEXT");
  await dark(page);
  await page.reload();

  await page.getByRole("button", { name: "Change" }).click();
  await expect(page.getByText("Saved on this device")).toBeVisible();
  await page.getByRole("navigation", { name: "Sections" }).getByRole("button", { name: "Journal" }).click();
  const mine = page.getByRole("region", { name: "Saved areas" });
  await mine.getByRole("button", { name: "Open" }).click();
  await expect(page.locator(".copy-note")).toBeVisible();
  await back(page);

  await page.getByRole("navigation", { name: "Sections" }).getByRole("button", { name: "Journal" }).click();
  await mine.getByRole("button", { name: "Remove" }).click();
  await mine.getByRole("button", { name: "Keep it" }).click();
  await mine.getByRole("button", { name: "Remove" }).click();
  await mine.getByRole("button", { name: "Remove", exact: true }).click();
  await expect(mine).toHaveCount(0);
  await expect.poll(() => squares(page)).toEqual([]);
});

test("with no saved area, no signal says so and offers nothing it can't do", async ({ page }) => {
  await open(page, 10, { key: "place", label: "Portland, Oregon", lat: 45.52, lon: -122.68 });
  await dark(page);
  await page.reload();
  await expect(page.getByText(/You're offline/)).toBeVisible();
  await expect(panel(page)).toHaveCount(0);
});
