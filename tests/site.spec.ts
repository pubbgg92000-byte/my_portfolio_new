import { existsSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { casePath } from "../content/projects/catalog-types";
import { catalog } from "../content/projects/catalog";
import { hasGraphics } from "../components/site/drive/graphics";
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

test("no demo login is on a page or in a script of the site", async ({ page }) => {
  const sent: string[] = [];
  page.on("response", async (response) => { if (/javascript|html|json|x-component/.test(response.headers()["content-type"] ?? "")) sent.push(await response.text().catch(() => "")); });
  for (const path of ["/", "/projects/staffly", "/3d?fallback=1"]) await page.goto(path, { waitUntil: "networkidle" });
  expect(sent.length).toBeGreaterThan(10);
  for (const text of sent) expect(text).not.toMatch(/@acme\.demo|demoCredentials/);
});

test("filters and search narrow the list, the address remembers, and there is a way out of nothing", async ({ page }) => {
  await page.goto("/");
  await expect(rows(page)).toHaveCount(15);
  const filter = (name: RegExp) => page.getByRole("group", { name: "Filter projects" }).getByRole("button", { name });
  await until(() => filter(/^with teams/i).click(), () => expect(rows(page)).toHaveCount(4, { timeout: 800 }));
  await expect(filter(/^with teams/i)).toBeFocused();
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

test("one hoarding shows the project that is pointed at or focused", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/#index", { waitUntil: "networkidle" });
  const shown = page.locator(".project-row[data-on]"), name = (text: string) => page.locator(".row-name", { hasText: text });
  await expect(shown).toHaveCount(1);
  await expect(shown).toContainText("Meals SDK");
  await until(() => name("OpenFlow").hover(), () => expect(shown.locator("h4")).toHaveText("OpenFlow", { timeout: 800 }));
  await expect(shown.locator(".row-detail")).toHaveCSS("opacity", "1");
  await expect(shown.locator(".row-summary")).toBeInViewport();
  await name("Staffly").getByRole("link").focus();
  await expect(shown.locator("h4")).toHaveText("Staffly");
  await page.keyboard.press("Tab");
  await expect(shown.locator(".links a").first()).toBeFocused();
  // A filter leaves no empty hoarding behind.
  await page.getByRole("button", { name: /^creative/i }).click();
  await expect(shown.locator("h4")).toHaveText("Sculpt Verse");
  // The way back from a case study lands on its project.
  await page.goto("/projects/snowdesk");
  await page.getByRole("link", { name: "All projects" }).first().click();
  await expect(shown.locator("h4")).toHaveText("SnowDesk");
  await expect(shown.locator("h4")).toBeInViewport();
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

/** GitHub's machines have no graphics card and get the plain page. Anywhere else a drive that does not start is a failure. */
const live = async (page: Page) => {
  test.skip(!!process.env.CI && !await page.evaluate(hasGraphics), "The drive needs a graphics card.");
  await expect(page.locator(".drive")).toHaveAttribute("data-drive", "live", { timeout: 20_000 });
};
/** Puts a stop squarely in view. */
const stopAt = (page: Page, i: number) => page.locator("[data-stop]").nth(i).evaluate((item) => scrollTo({ top: item.getBoundingClientRect().top + scrollY + (item.clientHeight - innerHeight) * .1, behavior: "instant" }));

for (const [width, height] of [[1440, 900], [1024, 600], [390, 844], [360, 640]]) {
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
      const menu = (await page.locator(".bar").boundingBox())!, end = (await page.locator(".bar-end").boundingBox())!;
      expect(menu.x + menu.width - end.x - end.width).toBeGreaterThan(10);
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

for (const [width, height] of [[1440, 900], [390, 844]]) {
  test(`a tap anywhere on a picture bar shows that picture at ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.goto("/");
    await live(page);
    await stopAt(page, FIRST_BOARD);
    const card = page.locator("#projects .stop-text"), buttons = page.locator("#projects [data-picture]");
    await expect.poll(() => card.evaluate((item) => Number(getComputedStyle(item).opacity))).toBe(1);
    for (const i of [1, 3, 0, 2]) for (const part of [.1, .5, .9]) {
      const box = (await buttons.nth(i).boundingBox())!;
      await page.mouse.click(box.x + box.width / 2, box.y + box.height * part);
      await expect(buttons.nth(i)).toHaveAttribute("aria-pressed", "true");
    }
  });
}

test("a card fades before it reaches the header or the route bar", async ({ page }) => {
  test.slow();
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto("/");
  await live(page);
  const end = await page.locator("#index").evaluate((item) => item.getBoundingClientRect().top + scrollY - innerHeight);
  for (let y = 900; y < end; y += 230) {
    await page.evaluate((top) => scrollTo({ top, behavior: "instant" }), y);
    await page.waitForTimeout(120);
    // A busy machine may need more than 120 ms to draw the frame after a jump.
    await expect.poll(() => page.evaluate(() => {
      const low = document.querySelector(".route")!.getBoundingClientRect().top, high = document.querySelector(".bar")!.getBoundingClientRect().bottom;
      return [...document.querySelectorAll<HTMLElement>(".stop-text")].filter((text) => {
        const box = text.querySelector(".card")?.getBoundingClientRect();
        return box && Number(getComputedStyle(text).opacity) > .35 && (box.top < high - 2 || box.bottom > low + 2);
      }).map((text) => text.innerText.slice(0, 20));
    }), { message: `${y}`, timeout: 2000 }).toEqual([]);
  }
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
    await expect(page.locator(".drive").getByRole("heading", { name: "With teams" })).toBeInViewport();
  });
}

test("the play button starts again from the beginning at the end of the road", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  await live(page);
  await page.locator("[data-stop]").last().evaluate((item) => scrollTo({ top: item.getBoundingClientRect().top + scrollY + (item.clientHeight - innerHeight) * .55, behavior: "instant" }));
  await expect(page.locator(".route-now")).toContainText("Today");
  const play = page.locator(".route-play");
  // On a slow machine the bar is still moving here. A click that misses makes Playwright scroll the page to the next section.
  let top = 0;
  await expect.poll(() => play.evaluate((button, last) => { const box = button.getBoundingClientRect(), hit = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2); return { top: box.top, ready: button.contains(hit) && box.top === last }; }, top).then((now) => { top = now.top; return now.ready; }), { intervals: [200] }).toBe(true);
  await play.click();
  await expect.poll(() => page.evaluate(() => scrollY)).toBeLessThan(2000);
  await page.waitForTimeout(400);
  await expect(play).toHaveAttribute("aria-pressed", "true");
  // Any other key takes the wheel back, even while the button has the focus.
  await page.keyboard.press("ArrowDown");
  await expect(play).toHaveAttribute("aria-pressed", "false");
});

test("a machine that is too slow for the drive gets the plain page at the same stop", async ({ page }) => {
  test.setTimeout(60_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  await live(page);
  await stopAt(page, FIRST_BOARD + 4);
  await expect(page.locator(".route-now")).toContainText("Staffly");
  // From here every frame takes a quarter of a second.
  await page.evaluate(() => { window.requestAnimationFrame = (run) => window.setTimeout(() => run(performance.now()), 250); });
  await expect(page.locator(".drive")).toHaveAttribute("data-drive", "none", { timeout: 40_000 });
  await expect(page.getByRole("heading", { name: "Staffly", exact: true }).first()).toBeInViewport();
});

test("a machine without a graphics card gets the plain page at once", async ({ page }) => {
  const errors: string[] = []; page.on("pageerror", (error) => errors.push(error.message));
  await page.addInitScript(() => {
    const ask = WebGL2RenderingContext.prototype.getParameter;
    WebGL2RenderingContext.prototype.getParameter = function (name) { return name === 0x9246 || name === this.RENDERER ? "ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero)), SwiftShader driver)" : ask.call(this, name); };
  });
  await page.goto("/");
  await expect(page.locator(".drive")).toHaveAttribute("data-drive", "none");
  const staffly = page.getByRole("heading", { name: "Staffly", exact: true }).first();
  await staffly.scrollIntoViewIfNeeded(); await expect(staffly).toBeVisible();
  expect(errors).toEqual([]);
});

test("turning motion off in the middle keeps the same stop in view", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  await live(page);
  await stopAt(page, FIRST_BOARD + 4);
  await expect(page.locator(".route-now")).toContainText("Staffly");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(page.locator(".drive")).toHaveAttribute("data-drive", "none");
  await expect(page.getByRole("heading", { name: "Staffly", exact: true }).first()).toBeInViewport();
});

test("turning a phone and back keeps the reader at the same place", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await live(page);
  const turn = async (wide: boolean) => { await page.setViewportSize(wide ? { width: 844, height: 390 } : { width: 390, height: 844 }); await expect(page.locator(".drive")).toHaveAttribute("data-drive", wide ? "none" : "live"); await page.waitForTimeout(900); };
  await page.locator("#about").evaluate((item) => scrollTo({ top: item.getBoundingClientRect().top + scrollY - 80, behavior: "instant" }));
  await page.waitForTimeout(300);
  for (const wide of [true, false, true, false]) { await turn(wide); await expect(page.locator("#about > img")).toBeInViewport(); }
  await stopAt(page, FIRST_BOARD + 4);
  await expect(page.locator(".route-now")).toContainText("Staffly");
  for (const wide of [true, false]) { await turn(wide); await expect(page.getByRole("heading", { name: "Staffly", exact: true }).first()).toBeInViewport(); }
});

test("turning a tablet keeps the stop and the project in view", async ({ page }) => {
  const tall = { width: 820, height: 1180 }, flat = { width: 1180, height: 820 };
  await page.setViewportSize(tall);
  await page.goto("/");
  await live(page);
  await stopAt(page, FIRST_BOARD + 3);
  await expect(page.locator(".route-now")).toContainText("Mivi");
  await page.waitForTimeout(300);
  for (const size of [flat, tall]) { await page.setViewportSize(size); await page.waitForTimeout(900); await expect(page.locator(".route-now")).toContainText("Mivi"); }
  const project = page.locator("#index").getByRole("heading", { name: "NexaDesk" });
  await project.evaluate((item) => scrollTo({ top: item.getBoundingClientRect().top + scrollY - 300, behavior: "instant" }));
  await page.waitForTimeout(300);
  for (const size of [flat, tall]) { await page.setViewportSize(size); await page.waitForTimeout(900); await expect(project).toBeInViewport(); }
});

test("tabbing out of the open menu closes it", async ({ page }) => {
  await page.setViewportSize({ width: 720, height: 450 });
  await page.goto("/resume");
  await page.getByRole("button", { name: "Menu" }).click();
  await page.locator(".menu a, .menu button").last().focus();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("button", { name: "Menu" })).toHaveAttribute("aria-expanded", "false");
});

test("the picture of every smaller page is there, and a case study cover has no empty bars", async ({ page }) => {
  for (const path of ["/resume", "/journey", "/focus", "/certifications", "/contact"]) {
    await page.goto(path);
    const view = page.locator(".inner-view img");
    if (await view.count()) await expect.poll(() => view.evaluate((image: HTMLImageElement) => image.complete && image.naturalWidth > 0), path).toBe(true);
  }
  await page.goto("/projects/mivi-official-website");
  const cover = page.locator(".study-cover > img");
  await expect.poll(() => cover.evaluate((image: HTMLImageElement) => image.naturalWidth > 0 && Math.abs(image.clientWidth / image.clientHeight - image.naturalWidth / image.naturalHeight) < .03)).toBe(true);
});

test("Forward opens a case study at its top", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/#projects");
  await live(page);
  await page.locator("#projects").getByRole("link", { name: /Case study/ }).click();
  await expect(page).toHaveURL(/meals-sdk-monorepo$/);
  await page.goBack();
  await live(page);
  await page.goForward();
  await expect(page).toHaveURL(/meals-sdk-monorepo$/);
  await page.waitForTimeout(800);
  expect(await page.evaluate(() => scrollY)).toBeLessThan(60);
});

test("repeated visits leave no old page in memory", async ({ page }) => {
  test.slow();
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/");
  await live(page);
  const session = await page.context().newCDPSession(page), seen: number[] = [];
  // No element handles here: a handle would keep the old page itself.
  const running = () => expect.poll(() => page.evaluate(() => document.querySelector<HTMLElement>(".drive")?.dataset.drive), { timeout: 20_000 }).toBe("live");
  for (let visit = 0; visit < 4; visit++) {
    await running();
    await page.evaluate(() => { document.querySelector<HTMLElement>('.site-footer a[href="/resume"]')!.click(); });
    await page.waitForURL(/resume/);
    await page.waitForTimeout(600);
    for (let i = 0; i < 3; i++) await session.send("HeapProfiler.collectGarbage");
    seen.push((await session.send("Memory.getDOMCounters")).nodes);
    await page.evaluate(() => { history.back(); });
    await page.waitForURL((url) => url.pathname === "/");
  }
  expect(seen[3] - seen[1], seen.join(" ")).toBeLessThan(600);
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
  const link = page.locator(".project-row h4").getByRole("link", { name: "StudioFlow" });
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
  const shown = await page.locator(".study img").evaluateAll((images) => images.map((image) => image.getAttribute("src")));
  expect(new Set(shown).size, "no picture twice").toBe(shown.length);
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

test("a large monitor gets a larger page, and the large picture still fills the window", async ({ page }) => {
  await page.setViewportSize({ width: 2560, height: 1440 });
  await page.goto("/projects/apex-design-system");
  const size = () => page.evaluate(() => ({ column: Math.round(document.querySelector(".study")!.getBoundingClientRect().width), over: document.documentElement.scrollWidth - innerWidth }));
  expect(await size()).toEqual({ column: 1800, over: 0 });
  await page.locator(".study-pictures button").first().click();
  const box = await page.locator(".gallery-lightbox").boundingBox();
  expect([Math.round(box!.width), Math.round(box!.height)]).toEqual([2560, 1440]);
});

test("the smaller pages lead on, and the journey links the work it names", async ({ page }) => {
  for (const [path, ...titles] of [["/journey", "All projects", "Résumé"], ["/certifications", "All projects", "Current focus"], ["/focus", "All projects", "Contact"], ["/resume", "My journey", "Contact"]]) {
    await page.goto(path);
    await expect(page.getByRole("navigation", { name: "Where to go next" }).locator("strong"), path).toHaveText(titles);
  }
  await page.goto("/journey");
  await page.locator(".journey-steps").getByRole("link", { name: "NexaDesk" }).click();
  await expect(page).toHaveURL(/\/projects\/nexadesk$/);
});

test("in the search box Tab never lands on a result, so typing keeps working", async ({ page }) => {
  await page.goto("/journey");
  await page.keyboard.press("ControlOrMeta+k");
  const field = page.getByRole("combobox", { name: "Jump to a project, page or action" });
  await expect(field).toBeFocused();
  await page.keyboard.press("Tab");
  expect(await page.evaluate(() => document.activeElement?.getAttribute("role"))).not.toBe("option");
});

test("the contact form is on the first screen, answers without a connection and never loses the focus", async ({ page, context }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/contact", { waitUntil: "networkidle" });
  const button = page.getByRole("button", { name: "Send message" }), status = page.locator(".form-status");
  await expect(button).toBeInViewport();
  await context.setOffline(true);
  await button.click();
  await expect(page.locator(".field-error")).toHaveCount(3);
  await expect(page.getByLabel("Name", { exact: true })).toBeFocused();
  await page.getByLabel("Name", { exact: true }).fill("Test Visitor");
  await page.getByLabel("Email", { exact: true }).fill("visitor@example.com");
  await page.getByLabel("Message", { exact: true }).fill("A message that must not be lost.");
  await button.click();
  await expect(status).toContainText(/did not get through/);
  await expect(button).toBeFocused();
  await expect(status.getByRole("link")).toHaveAttribute("href", /^mailto:/);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.evaluate(() => scrollTo(0, 0));
  await button.click();
  await expect(status).toContainText(/did not get through/);
  await expect(status.getByRole("link")).toBeInViewport({ ratio: 1 });
});

test("Contact in the header leads straight to the form from every page but the home page", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/journey", { waitUntil: "networkidle" });
  const link = page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Contact" });
  await link.click();
  await expect(page).toHaveURL(/\/contact$/);
  await expect(link).toHaveAttribute("aria-current", "page");
});

test("the open menu names Contact once and holds the page still", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/journey", { waitUntil: "networkidle" });
  await page.getByRole("button", { name: "Menu" }).click();
  await expect(page.locator(".site-header").getByRole("link", { name: "Contact" })).toHaveCount(1);
  await page.mouse.move(200, 780);
  await page.mouse.wheel(0, 600);
  await page.waitForTimeout(300);
  expect(await page.evaluate(() => scrollY)).toBe(0);
  await page.setViewportSize({ width: 320, height: 700 });
  await expect(page.locator(".menu-contact")).toBeVisible();
});

test("a wrong project address offers the closest project, and /projects leads to the list", async ({ page }) => {
  expect((await page.goto("/projects/snow-desk"))?.status()).toBe(404);
  await expect(page.getByRole("link", { name: "SnowDesk" })).toHaveAttribute("href", "/projects/snowdesk");
  await page.goto("/projects/nope");
  await expect(page.getByText("Did you mean")).toHaveCount(0);
  await expect(page.getByRole("link", { name: "All projects" })).toBeVisible();
  await page.goto("/projects");
  await expect(page).toHaveURL(/\/#index$/);
});

for (const [width, height] of [[1440, 900], [360, 640]]) {
  test(`the drive can be left for the list at any point at ${width} px, also while it drives by itself`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.goto("/");
    await live(page);
    await page.getByRole("link", { name: "Drive me through" }).click();
    await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(200);
    const skip = page.locator(".route-skip"), box = (await skip.boundingBox())!;
    expect(box.height).toBeGreaterThanOrEqual(44);
    expect(box.x + box.width).toBeLessThanOrEqual(width - 12);
    await skip.click();
    await expect(page.locator("#index-title")).toBeInViewport();
    await page.waitForTimeout(500);
    await expect(page.locator("#index-title")).toBeInViewport();
  });
}

test("a phone on its side shows the main button on the first screen", async ({ page }) => {
  for (const [width, height] of [[844, 390], [667, 375]]) {
    await page.setViewportSize({ width, height });
    await page.goto("/", { waitUntil: "networkidle" });
    await expect(page.getByRole("link", { name: "See the work" })).toBeInViewport({ ratio: 1 });
    // White words need the picture behind them.
    expect(await page.evaluate(() => document.querySelector(".hero-links")!.getBoundingClientRect().bottom - document.querySelector(".drive-view")!.getBoundingClientRect().bottom)).toBeLessThanOrEqual(0);
  }
});
