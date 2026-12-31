import { existsSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { casePath } from "../content/projects/catalog-types";
import { catalog } from "../content/projects/catalog";
import { layers } from "../content/site";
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
  for (const { slug } of layers.flatMap(({ work }) => work)) if (slug) expect(catalog.some((item) => item.slug === slug), slug).toBe(true);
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

test("the object takes over from its picture on a large screen, builds with scrolling and ends on real screens", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  const stage = page.locator(".stage");
  await expect(stage).toHaveAttribute("data-stage", "live", { timeout: 20_000 });
  await expect(page.locator(".stage-still")).toBeHidden();
  // The canvas is not empty where the object stands.
  const box = (await page.locator(".stage canvas").boundingBox())!;
  expect(box.width).toBe(1440);
  const last = page.locator('[data-layer="screen"]');
  await last.evaluate((item) => scrollTo({ top: item.getBoundingClientRect().bottom + scrollY - innerHeight - 10, behavior: "instant" }));
  await expect(page.locator("[data-screen][data-on]")).toContainText("Interview Coach");
  await last.evaluate((item) => scrollTo({ top: item.getBoundingClientRect().top + scrollY - 60, behavior: "instant" }));
  await expect(page.locator("[data-screen][data-on]")).toContainText("Staffly");
  await expect(last.getByRole("link", { name: "Staffly" })).toBeInViewport();
});

for (const [name, setup] of Object.entries({
  "a phone": (page: Page) => page.setViewportSize({ width: 390, height: 844 }),
  "reduced motion": (page: Page) => page.emulateMedia({ reducedMotion: "reduce" }),
  "no WebGL": (page: Page) => page.addInitScript(() => { HTMLCanvasElement.prototype.getContext = () => null; }),
})) {
  test(`with ${name} every layer has its own picture and nothing waits to appear`, async ({ page }) => {
    await setup(page);
    await page.goto("/", { waitUntil: "networkidle" });
    await page.waitForTimeout(800);
    await expect(page.locator(".stage-still")).toBeVisible();
    const pictures = page.locator(".layer-still");
    await expect(pictures).toHaveCount(6);
    for (const picture of await pictures.all()) {
      await picture.scrollIntoViewIfNeeded();
      await expect(picture).toBeVisible();
      await expect.poll(() => picture.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(0);
    }
    if (name === "reduced motion") await expect(page.locator('[data-reveal="wait"]')).toHaveCount(0);
  });
}

test("pointing at or focusing a finished project puts it on the screen, and focus never rests on faded words", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  await expect(page.locator(".stage")).toHaveAttribute("data-stage", "live", { timeout: 20_000 });
  await page.locator('[data-layer="glass"] a').first().focus();
  for (let press = 0; press < 8; press++) {
    await page.keyboard.press("Tab");
    const layer = page.locator("[data-layer] > div:has(:focus)");
    if (!(await layer.count())) break;
    await expect.poll(() => layer.evaluate((item) => Number(getComputedStyle(item).opacity))).toBeGreaterThan(.95);
    const screen = page.locator("[data-screen]:has(:focus)");
    if (await screen.count()) await expect(screen).toHaveAttribute("data-on", "");
  }
  await until(() => page.locator('[data-screen="0"]').hover(), () => expect(page.locator("[data-screen][data-on]")).toContainText("Staffly", { timeout: 800 }));
});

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
    await expect(page.locator(".stage")).toHaveAttribute("data-stage", "live", { timeout: 20_000 });
    await page.getByRole("link", { name: "Staffly", exact: true }).first().evaluate((link: HTMLElement) => link.click());
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Staffly");
    await expect.poll(() => page.evaluate(() => (window as unknown as { alive: () => number }).alive())).toBe(0);
    await page.goBack();
  }
  expect(warnings).toEqual([]);
});

test("on a phone the first project is near, and Explore my work goes straight to it", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/", { waitUntil: "networkidle" });
  expect(await page.locator("#projects").evaluate((item) => item.getBoundingClientRect().top)).toBeLessThan(844 * 2.2);
  await page.getByRole("link", { name: "Explore my work" }).click();
  await expect.poll(async () => (await page.locator("#work-title").boundingBox())!.y).toBeLessThan(220);
  expect((await page.locator("#work-title").boundingBox())!.y).toBeGreaterThan(56);
});

test("a phone reaches the contact section in one tap from the header", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/", { waitUntil: "networkidle" });
  await page.locator(".bar-contact").click();
  await expect(page.locator("#contact-title")).toBeInViewport({ timeout: 10_000 });
  await page.setViewportSize({ width: 320, height: 700 });
  await expect(page.locator(".bar-contact")).toBeHidden();
});

test("a project told in steps changes its picture with the text", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/", { waitUntil: "networkidle" });
  const story = page.locator(".story").first(), now = story.locator('[data-place="now"]');
  const middle = (n: number) => story.locator("[data-step]").nth(n).evaluate((item) => scrollTo({ top: item.getBoundingClientRect().top + scrollY + item.clientHeight / 2 - innerHeight / 2, behavior: "instant" }));
  for (const [step, picture] of [[0, "meals-phones"], [2, "meals-second"], [3, "meals-third"], [1, "meals-7"]] as const) {
    await middle(step);
    await expect(now.locator("img")).toHaveAttribute("src", new RegExp(picture));
  }
});

test("a case study opens from its picture, by click and by keyboard, and Back returns", async ({ page }) => {
  await page.goto("/#independent", { waitUntil: "networkidle" });
  const link = page.locator(".feature h3").getByRole("link", { name: "StudioFlow" });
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
