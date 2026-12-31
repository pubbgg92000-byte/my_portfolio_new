import { expect, test, type Page } from "@playwright/test";
import { STALE_PAGE_SCRIPT } from "@/lib/stale-page";

/** Right after a deploy the old page can still be served while its hashed scripts are already gone. */
const RUNTIME = "**/_next/static/chunks/webpack-*.js";
const started = (page: Page) => page.waitForFunction(() => document.querySelector("main") && Object.keys(document.querySelector("main")!).some((key) => key.startsWith("__react")));

/** Counts the page loads of `path`, and answers the page's own checks for a newer version with `newer()`. */
async function watch(page: Page, path: string, newer: () => boolean) {
  const seen = { loads: 0, checks: 0 };
  await page.route((url) => url.pathname === path, async (route) => {
    if (route.request().isNavigationRequest()) { seen.loads += 1; return route.continue(); }
    seen.checks += 1;
    const response = await route.fetch();
    const html = await response.text();
    return route.fulfill({ response, body: newer() ? html.replace(/webpack-[\w-]+\.js/g, "webpack-newer.js") : html });
  });
  return seen;
}

for (const path of ["/3d", "/contact"]) {
  test(`${path} starts by itself once the new version is served`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    let deployed = false;
    await page.route(RUNTIME, (route) => deployed ? route.continue() : route.fulfill({ status: 404, contentType: "text/plain", body: "Not found" }));
    const seen = await watch(page, path, () => deployed);
    await page.goto(path);
    // The old page is still being served, so loading it again would not help.
    await expect.poll(() => seen.checks).toBeGreaterThan(0);
    expect(seen.loads).toBe(1);
    deployed = true;
    await started(page);
    expect(seen.loads).toBe(2);
  });
}

test("a missing stylesheet is noticed too", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  let deployed = false;
  await page.route("**/_next/static/css/*.css", (route) => deployed ? route.continue() : route.fulfill({ status: 404, contentType: "text/plain", body: "Not found" }));
  const seen = await watch(page, "/3d", () => false);
  await page.goto("/3d");
  await expect.poll(() => seen.checks).toBeGreaterThan(0);
  expect(seen.loads).toBe(1);
  deployed = true;
  await expect.poll(() => seen.loads, { timeout: 10_000 }).toBe(2);
});

test("someone writing a message is not interrupted", async ({ page }) => {
  // The script is found missing once the message is there, however slow the machine is.
  let written = () => {};
  const writing = new Promise<void>((resolve) => { written = resolve; });
  await page.route(RUNTIME, async (route) => { await writing; await route.fulfill({ status: 404, contentType: "text/plain", body: "Not found" }); });
  const seen = await watch(page, "/contact", () => true);
  await page.goto("/contact", { waitUntil: "domcontentloaded" });
  const message = page.locator("textarea").first();
  await message.fill("Hello");
  written();
  await page.waitForTimeout(5_000);
  await expect(message).toHaveValue("Hello");
  expect(seen).toEqual({ loads: 1, checks: 0 });
});

test("someone who begins to write while the page asks for a newer version keeps the text", async ({ page }) => {
  await page.route(RUNTIME, (route) => route.fulfill({ status: 404, contentType: "text/plain", body: "Not found" }));
  let loads = 0, asked = () => {}, answer = () => {};
  const asking = new Promise<void>((resolve) => { asked = resolve; }), answered = new Promise<void>((resolve) => { answer = resolve; });
  await page.route((url) => url.pathname === "/contact", async (route) => {
    if (route.request().isNavigationRequest()) { loads += 1; return route.continue(); }
    asked(); await answered;
    return route.fulfill({ status: 200, contentType: "text/html", body: "<html>another version</html>" });
  });
  await page.goto("/contact");
  await asking;
  const message = page.locator("textarea").first();
  await message.fill("Hello");
  answer();
  await page.waitForTimeout(2_000);
  await expect(message).toHaveValue("Hello");
  expect(loads).toBe(1);
});

test("a script that never comes back does not reload the page for ever", async ({ page }) => {
  await page.clock.install();
  await page.route(RUNTIME, (route) => route.fulfill({ status: 404, contentType: "text/plain", body: "Not found" }));
  const seen = await watch(page, "/contact", () => true);
  await page.goto("/contact");
  // The clock of the page is ours, but its requests take real time: give each check a moment to be answered.
  const later = async () => { await page.clock.runFor(10_000); await page.waitForTimeout(300); await page.waitForLoadState(); };
  for (let i = 0; i < 14 && seen.loads < 3; i += 1) await later();
  expect(seen.loads).toBe(3);
  for (let i = 0; i < 8; i += 1) await later();
  expect(seen.loads).toBe(3);
  await expect(page.getByRole("heading", { level: 1, name: "Contact" })).toBeVisible();
});

test("a page that starts normally never checks or reloads", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const seen = await watch(page, "/3d", () => true);
  await page.goto("/3d");
  await started(page);
  await page.waitForTimeout(1_500);
  expect(seen).toEqual({ loads: 1, checks: 0 });
});

test("the recovery script is in the page before anything it watches can fail", async ({ request }) => {
  for (const path of ["/", "/3d", "/projects/staffly"]) {
    const html = await (await request.get(path)).text();
    const at = html.indexOf(STALE_PAGE_SCRIPT);
    expect(at, path).toBeGreaterThan(0);
    expect(at, path).toBeLessThan(html.indexOf("<main"));
  }
});
