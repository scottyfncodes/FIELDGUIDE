import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";
import { Site, nextDeploy } from "./server";
import { startAt, stubNetwork } from "./stubs";

/* Weak and dropped signals: the app must never show a blank page, and a new
   deploy must never cost anyone the copy already saved on their phone. */
let site: Site;
test.beforeEach(async () => { site = await new Site().start(); });
test.afterEach(() => site.stop());

const appIsUp = (page: Page) => expect(page.getByRole("navigation", { name: "Sections" })).toBeVisible();
const lostPage = (page: Page) => page.getByRole("heading", { name: /didn't finish downloading/i });

test("a single dropped download fixes itself", async ({ page }) => {
  await stubNetwork(page, []);
  let drops = 1;
  site.drop = (p) => /assets\/index.*js$/.test(p) && drops-- > 0;
  await page.goto(site.url);
  await appIsUp(page);
});

test("if the app can't download, the page says so, keeps the call button and tries again", async ({ page }) => {
  await stubNetwork(page, []);
  site.drop = (p) => /assets\/index.*js$/.test(p);
  await page.goto(site.url);
  await expect(lostPage(page)).toBeVisible();
  await expect(page.getByRole("link", { name: /call 911/i })).toHaveAttribute("href", "tel:911");
  /* no signal at all: trying again must not trade this page for the browser's error */
  site.drop = () => true;
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByRole("heading", { name: /still no connection/i })).toBeVisible();
  site.drop = () => false;
  await page.getByRole("button", { name: "Try again" }).click();
  await appIsUp(page);
  await expect(page.locator("#boot")).toHaveCount(0);
});

test("something is on screen at once, however slow the styles, scripts and outside services are", async ({ page }) => {
  await stubNetwork(page, []);
  await page.context().route((u) => u.hostname !== "localhost", () => { /* never answers */ });
  site.stall = (p) => p.startsWith("/assets/");
  await page.goto(site.url, { waitUntil: "commit" });
  await expect(page.getByText("Opening your field guide")).toBeVisible();
  await expect.poll(() => page.evaluate(() => performance.getEntriesByName("first-contentful-paint").length)).toBe(1);
  await expect(page.getByRole("heading", { name: "Still downloading" })).toBeVisible({ timeout: 15_000 });
});

test("a lost stylesheet is fetched again", async ({ page }) => {
  await stubNetwork(page, []);
  let drops = 1;
  site.drop = (p) => p.endsWith(".css") && drops-- > 0;
  await page.goto(site.url);
  await expect.poll(() => page.locator(".appbar").evaluate((e) => getComputedStyle(e).position)).toBe("sticky");
});

test("a tab whose code didn't arrive offers a retry; the rest of the app keeps working", async ({ page }) => {
  await stubNetwork(page, []);
  site.drop = (p) => /assets\/(Safety|Quests)-/.test(p);
  await page.goto(site.url);
  const nav = page.getByRole("navigation", { name: "Sections" });
  await nav.getByRole("button", { name: "Safety" }).click();
  await expect(page.getByRole("heading", { name: /safety guide hasn't downloaded yet/i })).toBeVisible();
  await expect(page.getByRole("alert").getByRole("link", { name: "Call 911" })).toBeVisible();
  await nav.getByRole("button", { name: "Journal" }).click();
  await expect(page.locator(".screen.atlas")).toBeVisible();
  await nav.getByRole("button", { name: "Safety" }).click();
  await expect(page.getByRole("heading", { name: /safety guide hasn't downloaded yet/i })).toBeVisible();
  site.drop = () => false;
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByRole("heading", { name: /safety & survival/i })).toBeVisible();
});

test("a map that didn't download leaves the trail list usable", async ({ page }) => {
  await stubNetwork(page, []);
  await startAt(page, "denver");
  site.drop = (p) => /assets\/DiscoveryMap-/.test(p);
  await page.goto(site.url);
  await expect(page.getByText("The map didn't finish downloading.")).toBeVisible();
  await expect(page.locator("li.row").first()).toBeVisible();
  site.drop = () => false;
  await page.getByRole("button", { name: "Try the map again" }).click();
  await expect(page.locator(".dm")).toBeVisible();
});

test.describe("with the app saved on the phone", () => {
  test.use({ serviceWorkers: "allow" });

  const install = async (page: Page) => {
    await page.goto(site.url);
    await page.evaluate(() => navigator.serviceWorker.ready);
    await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
  };
  const entry = (page: Page) => page.evaluate(() => document.querySelector<HTMLScriptElement>('script[type="module"]')!.src);

  test("a new deploy cut off by a lost signal opens the saved version, then and offline", async ({ page }) => {
    await stubNetwork(page, []);
    await install(page);
    site.dir = nextDeploy();
    site.drop = (p) => p.startsWith("/assets/") || p === "/sw.js";
    await page.goto(site.url);
    await appIsUp(page);
    expect(await entry(page)).not.toContain("NEXT");
    /* no signal on the next launch: this is where every start used to be blank */
    site.drop = () => true;
    await page.goto(site.url + "#safety");
    await page.reload();
    await expect(page.getByRole("heading", { name: /safety & survival/i })).toBeVisible();
    /* and back in range, the new version arrives */
    site.drop = () => false;
    await page.goto(site.url);
    await page.reload();
    await appIsUp(page);
    expect(await entry(page)).toContain("NEXT");
  });

  test("offline, every tab and the fonts are there after one visit", async ({ page }) => {
    await stubNetwork(page, []);
    await install(page);
    site.drop = () => true;
    await page.goto(site.url);
    await page.reload();
    const nav = page.getByRole("navigation", { name: "Sections" });
    for (const [tab, scene] of [["Nature ID", "identify"], ["Journal", "atlas"], ["Quests", "quests"], ["Safety", "safety"]]) {
      await nav.getByRole("button", { name: tab }).click();
      await expect(page.locator(`.app[data-scene="${scene}"] .tab-body .screen`)).toBeVisible();
      await expect(page.getByRole("alert")).toHaveCount(0);
    }
    expect(await page.evaluate(async () => { await document.fonts.load('16px "Archivo"'); return document.fonts.check('16px "Archivo"') && [...document.fonts].some((f) => f.family.includes("Archivo") && f.status === "loaded"); })).toBe(true);
  });
});
