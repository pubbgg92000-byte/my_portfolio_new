import { existsSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { casePath } from "../content/projects/catalog-types";
import { catalog } from "../content/projects/catalog";
import { FIRST_BOARD, STOPS } from "../components/site/drive/route";
import { hoardings, skills } from "../content/site";
import { experiments, projects } from "../content/projects/projects";

/** A press before the page has started does nothing, so press until it answers. */
const until = (action: () => Promise<unknown>, check: () => Promise<unknown>) => expect(async () => { await action(); await check(); }).toPass({ timeout: 15_000 });
const rows = (page: Page) => page.locator(".project-row");

test("the catalog holds every project once, with a case study that is complete and honest about its pictures", () => {
  expect(catalog.map(({ slug }) => slug).sort()).toEqual([...projects, ...experiments].map(({ slug }) => slug).sort());
  const count = (category: string) => catalog.filter((item) => item.category === category).length;
  expect([count("professional"), count("independent"), count("creative")]).toEqual([4, 8, 3]);
  for (const item of catalog) {
    expect(item.overview.length, item.slug).toBeGreaterThan(60);
    expect(item.contributions.length, item.slug).toBeGreaterThan(1);
    expect(item.limits.length, item.slug).toBeGreaterThan(0);
    // Team work must say so, and must not claim the whole project.
    if (item.category === "professional") expect(item.teamContext, item.slug).toMatch(/team/i);
    for (const { src, alt } of [...(item.cover ? [item.cover] : []), ...item.assets]) {
      expect(existsSync(`public${src}`), src).toBe(true);
      expect(alt.length, src).toBeGreaterThan(10);
    }
  }
  for (const { slug } of skills.flatMap(({ work }) => work)) if (slug) expect(catalog.some((item) => item.slug === slug), slug).toBe(true);
  // Every hoarding names each of its pictures, and stands on the road in this order.
  for (const { slug, pictures, captions } of hoardings) {
    const item = catalog.find((project) => project.slug === slug)!;
    expect(captions.length, slug).toBe(pictures.length + 1);
    expect(item.cover && pictures.every((n) => item.assets[n]), slug).toBeTruthy();
  }
  expect(STOPS.flatMap(({ slug }) => slug ?? [])).toEqual(hoardings.map(({ slug }) => slug));
});

test("every case study opens with its title, role, status and links", async ({ request }) => {
  for (const { slug, title, role, status, links } of catalog) {
    const answer = await request.get(casePath(slug));
    expect(answer.status(), slug).toBe(200);
    const html = (await answer.text()).replaceAll("&amp;", "&");
    for (const text of [`<h1>${title}</h1>`, role, status, ...links.map(({ url }) => url)]) expect(html, `${slug}: ${text}`).toContain(text);
  }
});

test("private accounts are never on a page of the site", async ({ request }) => {
  const admin = projects.flatMap(({ demoCredentials = [] }) => demoCredentials).filter(({ role }) => role !== "Employee");
  for (const path of ["/", "/projects/staffly"]) {
    const html = await (await request.get(path)).text();
    for (const { email, password } of admin) { expect(html, path).not.toContain(password); expect(html, path).not.toContain(email); }
  }
});

test("filters and search narrow the list, the address remembers, and there is a way out of nothing", async ({ page }) => {
  await page.goto("/");
  await expect(rows(page)).toHaveCount(15);
  const filter = (name: RegExp) => page.getByRole("group", { name: "Filter projects" }).getByRole("button", { name });
  await until(() => filter(/^professional/i).click(), () => expect(rows(page)).toHaveCount(4, { timeout: 800 }));
  await expect(filter(/^professional/i)).toBeFocused();
  await expect(page).toHaveURL(/type=professional/);
  await filter(/^creative/i).click();
  await expect(rows(page)).toHaveCount(3);
  await filter(/^all/i).click();
  const search = page.getByRole("searchbox");
  await search.fill("swift");
  await expect(rows(page)).toHaveCount(2);
  await expect(page.locator(".index-count")).toContainText("2 of 15");
  await search.fill("cobol");
  await expect(rows(page)).toHaveCount(0);
  await expect(page.locator(".index-empty")).toContainText("cobol");
  await page.getByRole("button", { name: "Show all 15 projects" }).click();
  await expect(rows(page)).toHaveCount(15);
  await expect(search).toBeFocused();
  await expect(page).not.toHaveURL(/find=|type=/);
  await page.goto("/?type=independent&find=swift#index");
  await expect(rows(page)).toHaveCount(2);
  await expect(search).toHaveValue("swift");
});

test("the menu on a phone closes by choice, Escape and a touch outside, and gives the focus back", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  const button = page.locator(".bar-menu"), menu = page.getByRole("navigation", { name: "Menu" });
  await until(() => button.click(), () => expect(menu).toBeVisible({ timeout: 800 }));
  await page.keyboard.press("Escape");
  await expect(menu).toBeHidden();
  await expect(button).toBeFocused();
  await button.click();
  await page.mouse.click(200, 800);
  await expect(menu).toBeHidden();
  await button.click();
  await menu.getByRole("link", { name: "Skills" }).click();
  await expect(menu).toBeHidden();
  await expect(page).toHaveURL(/#skills$/);
  await expect.poll(async () => (await page.locator("#skills-title").boundingBox())!.y).toBeLessThan(400);
  expect((await page.locator("#skills-title").boundingBox())!.y).toBeGreaterThan(56);
});

test("the header names the section on screen, and Back returns to the one before", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/", { waitUntil: "networkidle" });
  const nav = page.getByRole("navigation", { name: "Main" });
  for (const name of ["Skills", "Work", "About", "Contact"]) {
    await nav.getByRole("link", { name }).click();
    await expect(nav.locator("[aria-current]")).toHaveText(name);
  }
  await page.goBack();
  await expect(page).toHaveURL(/#about$/);
  await expect(nav.locator("[aria-current]")).toHaveText("About");
});

const live = (page: Page) => expect(page.locator(".drive")).toHaveAttribute("data-drive", "live", { timeout: 20_000 });
/** Puts a stop squarely in view. */
const stopAt = (page: Page, i: number) => page.locator("[data-stop]").nth(i).evaluate((item) => scrollTo({ top: item.getBoundingClientRect().top + scrollY + (item.clientHeight - innerHeight) * .1, behavior: "instant" }));

for (const [width, height] of [[1440, 900], [390, 844]]) {
  test(`the drive stops at every project at ${width} px, with readable words and nothing covered`, async ({ page }) => {
    test.slow(); // twelve stops, and each waits for the car to arrive
    await page.setViewportSize({ width, height });
    await page.goto("/");
    await live(page);
    for (let i = 0; i < STOPS.length; i++) {
      await stopAt(page, i);
      const text = page.locator("[data-stop]").nth(i).locator(".stop-text");
      await expect.poll(() => text.evaluate((item) => Number(getComputedStyle(item).opacity))).toBe(1);
      await expect(page.locator(".route a[aria-current]")).toHaveCount(1);
      // First and last words stay between the header and the route bar.
      const [first, last] = await text.evaluate((item) => { const shown = [...item.children].filter((child) => child.getClientRects().length); return [shown[0].getBoundingClientRect().top, shown.at(-1)!.getBoundingClientRect().bottom]; });
      expect(first, `stop ${i}`).toBeGreaterThan(width > 860 ? 60 : 52);
      expect(last, `stop ${i}`).toBeLessThan(height - 50);
    }
  });
}

test("a hoarding turns to the picture that is asked for, by scrolling and by choice", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  await live(page);
  const stop = page.locator("#projects"), on = stop.locator('[aria-pressed="true"]');
  await stopAt(page, FIRST_BOARD);
  await expect(on).toHaveText("Phone screens and plan pages");
  await stop.evaluate((item) => scrollTo({ top: item.getBoundingClientRect().top + scrollY + (item.clientHeight - innerHeight) * .6, behavior: "instant" }));
  await expect(on).toHaveText("The same flows, a second brand");
  await stop.getByRole("button", { name: "And a third, from client settings" }).click();
  await expect(on).toHaveText("And a third, from client settings");
});

test("it drives by itself when asked, and any scroll takes the wheel back", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  await live(page);
  await page.getByRole("link", { name: "Drive me through" }).click();
  await expect(page.locator(".route-play")).toHaveAttribute("aria-pressed", "true");
  await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(300);
  await page.mouse.move(700, 300);
  await page.mouse.wheel(0, 40);
  await expect(page.locator(".route-play")).toHaveAttribute("aria-pressed", "false");
  await page.waitForTimeout(400);
  const before = await page.evaluate(() => scrollY);
  await page.waitForTimeout(500);
  expect(Math.abs(await page.evaluate(() => scrollY) - before)).toBeLessThan(3);
});

test("the route bar and links go to a stop, and the keyboard never rests on hidden words", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/#independent");
  await live(page);
  const shown = (name: string) => expect.poll(() => page.locator(".stop-text", { has: page.getByRole("heading", { name, exact: true }) }).evaluate((item) => Number(getComputedStyle(item).opacity))).toBeGreaterThan(.95);
  await shown("Staffly");
  await page.getByRole("navigation", { name: "Stops on the drive" }).getByRole("link", { name: "Mivi Official Website" }).click();
  await shown("Mivi Official Website");
  await page.locator("#projects a").first().focus();
  for (let press = 0; press < 9; press++) {
    await page.keyboard.press("Tab");
    const text = page.locator(".stop-text:has(:focus)");
    expect(await text.count(), `press ${press}`).toBe(1);
    await expect.poll(() => text.evaluate((item) => Number(getComputedStyle(item).opacity))).toBeGreaterThan(.9);
  }
});

test("the first visit glides in from the lake, a later one starts at the car", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  await live(page);
  const drive = page.locator(".drive");
  await expect(drive).toHaveAttribute("data-entry", "");
  // The words and the ways on are there from the first moment.
  await expect(page.getByRole("heading", { level: 1 })).toBeInViewport();
  await expect(page.getByRole("link", { name: "Drive me through" })).toBeInViewport();
  await expect(drive).not.toHaveAttribute("data-entry", "", { timeout: 15_000 });
  await expect(page.locator(".route")).toHaveCSS("opacity", "1");
  await page.reload();
  await live(page);
  await expect(drive).not.toHaveAttribute("data-entry", "");
});

test("a new chapter is named on the road, and a jump cuts instead of rushing", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  await live(page);
  await page.evaluate((i) => { const [a, b] = [i - 1, i].map((k) => { const box = document.querySelectorAll("[data-stop]")[k].getBoundingClientRect(); return box.top + scrollY + (box.height - innerHeight) / 2; }); scrollTo({ top: (a + b) / 2, behavior: "instant" }); }, FIRST_BOARD);
  await expect(page.locator(".wipe")).toHaveClass(/on/);
  await expect(page.locator(".chapter")).toHaveText("With teams");
  await expect.poll(() => page.locator(".chapter").evaluate((item) => Number(getComputedStyle(item).opacity))).toBeGreaterThan(.9);
  await stopAt(page, FIRST_BOARD);
  await expect.poll(() => page.locator(".chapter").evaluate((item) => Number(getComputedStyle(item).opacity))).toBe(0);
  await expect(page.locator(".route-now")).toContainText("Meals SDK & Monorepo");
});

test("a case study opens through its hoarding, and Back returns to that stop", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  await live(page);
  await stopAt(page, FIRST_BOARD + 1);
  const card = page.locator("[data-stop]").nth(FIRST_BOARD + 1).locator(".stop-text");
  await expect.poll(() => card.evaluate((item) => Number(getComputedStyle(item).opacity))).toBe(1);
  await card.getByRole("link", { name: /Case study/ }).click();
  await expect(page.locator(".drive")).toHaveAttribute("data-into", "");
  await expect(page).toHaveURL(/\/projects\/apex-admin-panels$/);
  await page.goBack();
  await live(page);
  await expect(page.locator(".route-now")).toContainText("Apex Admin Panels");
  await expect.poll(() => card.evaluate((item) => Number(getComputedStyle(item).opacity))).toBe(1);
});

test("links still open when motion is turned off after the scene has started", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  await live(page);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(page.locator(".drive")).toHaveAttribute("data-drive", "none");
  await page.locator("#projects").getByRole("link", { name: /Case study/ }).click();
  await expect(page).toHaveURL(/\/projects\/meals-sdk-monorepo$/);
});

for (const [name, setup] of Object.entries({
  "reduced motion": (page: Page) => page.emulateMedia({ reducedMotion: "reduce" }),
  "no WebGL": (page: Page) => page.addInitScript(() => { HTMLCanvasElement.prototype.getContext = () => null; }),
})) {
  test(`with ${name} every stop is a normal section with its own pictures`, async ({ page }) => {
    await setup(page);
    await page.goto("/", { waitUntil: "networkidle" });
    await expect(page.locator(".drive")).toHaveAttribute("data-drive", "none");
    await expect(page.locator(".route")).toBeHidden();
    const pictures = page.locator(".stop-own img");
    await expect(pictures).toHaveCount(hoardings.reduce((sum, { captions }) => sum + captions.length, 0));
    for (const picture of await pictures.all()) {
      await picture.scrollIntoViewIfNeeded();
      await expect(picture).toBeVisible();
      await expect.poll(() => picture.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(0);
    }
    await page.evaluate(() => scrollTo(0, 0));
    await page.getByRole("link", { name: "See the work" }).click();
    await expect(page.getByRole("heading", { name: "With teams" })).toBeInViewport();
  });
}

test("leaving and returning gives the graphics context back", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const warnings: string[] = [];
  page.on("console", (message) => { if (/too many active webgl/i.test(message.text())) warnings.push(message.text()); });
  await page.addInitScript(() => {
    const made: WebGL2RenderingContext[] = [], original = HTMLCanvasElement.prototype.getContext;
    Object.assign(window, { alive: () => made.filter((context) => !context.isContextLost()).length });
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, ...args: unknown[]) {
      const context = (original as (...a: unknown[]) => unknown).apply(this, args);
      if (context instanceof WebGL2RenderingContext && !made.includes(context)) made.push(context);
      return context;
    } as typeof original;
  });
  await page.goto("/");
  for (let visit = 0; visit < 3; visit++) {
    await live(page);
    await page.locator("#independent").getByRole("link", { name: /Case study/ }).evaluate((link: HTMLElement) => link.click());
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Staffly");
    await expect.poll(() => page.evaluate(() => (window as unknown as { alive: () => number }).alive())).toBe(0);
    await page.goBack();
  }
  expect(warnings).toEqual([]);
});

test("a phone reaches the contact section in one tap from the header", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/", { waitUntil: "networkidle" });
  await page.locator(".bar-contact").click();
  await expect(page.locator("#contact-title")).toBeInViewport({ timeout: 10_000 });
  await page.setViewportSize({ width: 320, height: 700 });
  await expect(page.locator(".bar-contact")).toBeHidden();
});

test("a case study opens from its picture, by click and by keyboard, and Back returns", async ({ page }) => {
  await page.goto("/#index", { waitUntil: "networkidle" });
  const link = page.locator(".project-row h3").getByRole("link", { name: "StudioFlow" });
  await link.scrollIntoViewIfNeeded();
  await link.click();
  await expect(page).toHaveURL(/\/projects\/studioflow$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("StudioFlow");
  await page.goBack();
  await expect(page).not.toHaveURL(/projects/);
  await link.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("StudioFlow");
  await expect(page.locator("html")).not.toHaveAttribute("style", /view-transition/);
});

test("nothing stays hidden after a jump to the end of the page", async ({ page }) => {
  await page.goto("/", { waitUntil: "networkidle" });
  await page.evaluate(() => scrollTo({ top: document.documentElement.scrollHeight, behavior: "instant" }));
  await expect(page.locator('[data-reveal="wait"]')).toHaveCount(0);
});

test("no page scrolls sideways or logs an error, from the smallest phone to a wide screen", async ({ page }) => {
  const errors: string[] = [];
  page.on("console", (message) => { if (message.type() === "error") errors.push(message.text()); });
  page.on("pageerror", (error) => errors.push(String(error)));
  for (const path of ["/", "/projects/meals-sdk-monorepo", "/projects/snowdesk", "/contact", "/journey"]) {
    await page.goto(path);
    for (const width of [320, 375, 390, 430, 768, 1024, 1280, 1440, 1920]) {
      await page.setViewportSize({ width, height: 844 });
      expect(await page.evaluate(() => document.documentElement.scrollWidth), `${path} at ${width}`).toBeLessThanOrEqual(width);
    }
  }
  expect(errors).toEqual([]);
});

test("a picture that does not arrive is replaced by a labelled cover", async ({ page }) => {
  await page.route("**/images/experiments/studioflow*", (route) => route.abort());
  await page.goto("/projects/studioflow");
  await expect(page.getByRole("img", { name: "Typographic cover for StudioFlow. No screenshot." })).toBeVisible();
});

test("pictures of a case study open large, step with the arrow keys and close with Escape", async ({ page }) => {
  await page.goto("/projects/staffly");
  const first = page.getByRole("button", { name: /^Enlarge picture/ }).first(), viewer = page.getByRole("dialog", { name: "Staffly screenshots" });
  await until(() => first.click(), () => expect(viewer).toBeVisible({ timeout: 800 }));
  await page.keyboard.press("ArrowRight");
  await expect(viewer.locator(".gallery-lightbox-count")).toHaveText(/^2 \//);
  await page.keyboard.press("Escape");
  await expect(viewer).toBeHidden();
  await expect(first).toBeFocused();
});

test("older addresses still land on something", async ({ page }) => {
  await page.goto("/");
  for (const id of ["home", "projects", "about", "skills", "contact", "world", "resume", "certifications", "github", "project-staffly", "experiment-studioflow", "project-mivi-official-website"]) await expect(page.locator(`[id="${id}"]`), id).toHaveCount(1);
});
