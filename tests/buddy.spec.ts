import { expect, test, type Page } from "@playwright/test";

const layer = (page: Page) => page.locator(".buddy"), figure = (page: Page) => page.locator(".buddy canvas:not([hidden])");
const toProjects = (page: Page) => page.evaluate(() => { const top = document.querySelector("#index")!.getBoundingClientRect().top + scrollY; scrollTo({ top: top - 110, behavior: "instant" }); });

test("the stickman comes through a door once the daylight page is there, and stays out of the way", async ({ page }) => {
  const errors: string[] = []; page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/");
  await expect(page.locator(".buddy canvas")).toBeAttached({ timeout: 15_000 });
  await expect(figure(page)).toHaveCount(0);
  await toProjects(page);
  await expect(page.locator(".buddy-door").first()).toBeAttached();
  await expect(figure(page)).toBeVisible({ timeout: 15_000 });
  await expect(page.locator(".buddy-door")).toHaveCount(0, { timeout: 15_000 });
  await expect(layer(page)).toHaveAttribute("aria-hidden", "true");
  expect(await layer(page).evaluate((el) => getComputedStyle(el).pointerEvents)).toBe("none");
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  expect(errors).toEqual([]);
});

for (const path of ["/", "/projects/apex-design-system", "/contact", "/resume"]) test(`he rests only where nothing to read or press is behind him: ${path}`, async ({ page }) => {
  test.setTimeout(60_000);
  await page.goto(path); if (path === "/") await toProjects(page);
  await expect(figure(page)).toBeVisible({ timeout: 15_000 });
  for (let i = 0; i < 3; i++) {
    await expect(async () => { await layer(page).evaluate((el) => el.dispatchEvent(new CustomEvent("act", { detail: "read" }))); await expect(layer(page)).toHaveAttribute("data-act", "read", { timeout: 100 }); }).toPass({ timeout: 20_000 });
    await page.waitForTimeout(700);
    const covered = await page.evaluate(() => {
      const box = document.querySelector(".buddy canvas")!.getBoundingClientRect(), k = box.width / 240, x = box.left + 120 * k, foot = box.top + 195 * k, words: string[] = [];
      const walker = document.createTreeWalker(document.querySelector("#content")!, NodeFilter.SHOW_TEXT);
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        const el = node.parentElement!;
        if (!node.nodeValue!.trim() || el.closest(".drive, .sr-only, script, style") || !el.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
        // Letters begin below the top of their line; on a heading he stands on the letters.
        const range = document.createRange(), capitals = parseFloat(getComputedStyle(el).fontSize) * .19; range.selectNodeContents(node);
        for (const r of range.getClientRects()) if (r.right > x - 9 * k && r.left < x + 9 * k && r.bottom > foot - 88 * k && r.top + capitals < foot - 12 * k) words.push(node.nodeValue!.trim());
      }
      return words;
    });
    expect(covered).toEqual([]);
    await layer(page).evaluate((el) => el.dispatchEvent(new CustomEvent("act", { detail: "hop" })));
    await page.waitForTimeout(2500);
  }
});

test("the footer button sends him away for good and brings him back", async ({ page }) => {
  await page.goto("/contact");
  await expect(page.locator(".buddy canvas")).toBeAttached({ timeout: 15_000 });
  await page.getByRole("button", { name: "Hide the stickman" }).click();
  await expect(page.locator(".buddy canvas")).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole("button", { name: "Show the stickman" })).toBeVisible();
  await page.waitForTimeout(2500);
  await expect(page.locator(".buddy canvas")).toHaveCount(0);
  await page.getByRole("button", { name: "Show the stickman" }).click();
  await expect(page.locator(".buddy canvas")).toBeAttached({ timeout: 15_000 });
});

test("he does not come when the visitor asked for less motion", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/"); await toProjects(page);
  await page.waitForTimeout(4500);
  await expect(page.locator(".buddy canvas")).toHaveCount(0);
  await expect(page.getByRole("button", { name: /stickman/ })).toHaveCount(0);
});

/** Words of the page under the speech bubble, now. */
const hidden = (page: Page) => page.evaluate(() => {
  const box = document.querySelector(".buddy-say")?.getBoundingClientRect(), words: string[] = []; if (!box) return words;
  const walker = document.createTreeWalker(document.querySelector("#content")!, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const el = node.parentElement!; if (!node.nodeValue!.trim() || el.closest(".buddy, .drive, .sr-only, script, style") || !el.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
    const range = document.createRange(); range.selectNodeContents(node);
    for (const r of range.getClientRects()) if (r.width > 2 && r.right > box.left + 1 && r.left < box.right - 1 && r.bottom > box.top + 2 && r.top < box.bottom - 2) words.push(node.nodeValue!.trim());
  }
  return words;
});

test("he says what the search found, beside the words of the page", async ({ page }) => {
  test.setTimeout(60_000);
  // A damaged memory must not stop him.
  await page.addInitScript(() => { if (!sessionStorage.getItem("stickman-story")) sessionStorage.setItem("stickman-story", '{"told":null}'); });
  await page.goto("/"); await toProjects(page);
  const say = page.locator(".buddy-say");
  await expect(say).toContainText("Thanks for the ride.", { timeout: 20_000 });
  expect(await hidden(page)).toEqual([]);
  await page.locator(".index-search input").fill("zzzz");
  await expect(say).toContainText("Nothing by that name.", { timeout: 20_000 });
  expect(await hidden(page)).toEqual([]);
  // The opening lines belong to the first visit in a tab.
  await page.reload(); await toProjects(page); await expect(figure(page)).toBeVisible({ timeout: 15_000 });
  for (let i = 0; i < 12; i++) { expect((await say.allTextContents()).join()).not.toContain("Thanks for the ride."); await page.waitForTimeout(500); }
});

test("a remark that is cut short by a jump of the page is still said", async ({ page }) => {
  test.setTimeout(60_000);
  await page.goto("/"); await toProjects(page); await expect(figure(page)).toBeVisible({ timeout: 15_000 }); await expect(page.locator(".buddy-door")).toHaveCount(0, { timeout: 15_000 });
  // The moment they turn to the remark, the page moves on by more than a screen.
  await page.evaluate(() => { const layer = document.querySelector<HTMLElement>(".buddy")!, seen = new MutationObserver(() => { if (layer.dataset.act !== "news") return; seen.disconnect(); layer.dataset.cut = ""; scrollBy({ top: -1500, behavior: "instant" }); }); seen.observe(layer, { attributeFilter: ["data-act"] }); });
  await page.locator(".index-search input").fill("zzzz");
  // They leave with the list, and come back with it.
  await expect(layer(page)).toHaveAttribute("data-cut", "", { timeout: 20_000 }); await expect(layer(page)).toHaveAttribute("data-act", "away"); await toProjects(page);
  await expect(page.locator(".buddy-say")).toContainText("Nothing by that name.", { timeout: 15_000 });
});

test("every tool and project scene runs, and the tools are put away again", async ({ page }) => {
  test.setTimeout(120_000);
  const errors: string[] = []; page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/"); await toProjects(page); await expect(figure(page)).toBeVisible({ timeout: 15_000 });
  for (const act of ["chai", "laptop", "inspect", "hammer", "measure", "paint", "sweep", "photo", "lantern", "snowdesk", "openflow", "mivi-official-website", "sculpt-verse", "forest-life", "3d-animal-world", "mood-clock", "interview-coach", "meals-sdk-monorepo", "staffly", "nexadesk", "studioflow"]) {
    await expect(async () => { await layer(page).evaluate((el, detail) => el.dispatchEvent(new CustomEvent("act", { detail })), act); await expect(layer(page)).toHaveAttribute("data-act", act, { timeout: 100 }); }).toPass({ timeout: 20_000 });
    await page.waitForTimeout(1300);
  }
  await layer(page).evaluate((el) => el.dispatchEvent(new CustomEvent("act", { detail: "around" })));
  await expect(page.locator(".buddy-tape, .buddy-paint")).toHaveCount(0);
  // A name that is no act changes nothing.
  await layer(page).evaluate((el) => el.dispatchEvent(new CustomEvent("act", { detail: "constructor" })));
  await page.waitForTimeout(300); await expect(layer(page)).not.toHaveAttribute("data-act", "constructor");
  expect(errors).toEqual([]);
});

test("a chosen project gets its remark and its scene", async ({ page, isMobile }) => {
  test.skip(isMobile, "On a phone every project shows its own picture, so there is no choice to answer.");
  test.setTimeout(60_000);
  await page.goto("/"); await toProjects(page); await expect(figure(page)).toBeVisible({ timeout: 15_000 }); await expect(page.locator(".buddy-door")).toHaveCount(0, { timeout: 15_000 });
  await page.locator("#project-snowdesk").scrollIntoViewIfNeeded(); await page.locator("#project-snowdesk").hover();
  await expect(page.locator(".buddy-say")).toContainText("It snows on the Mac desktop.", { timeout: 15_000 });
  await expect(layer(page)).toHaveAttribute("data-scene", "snowdesk", { timeout: 15_000 });
});

/** Where he stands on the screen. */
const place = (page: Page) => page.evaluate(() => { const box = document.querySelector(".buddy canvas")!.getBoundingClientRect(), k = box.width / 240; return { x: box.left + 120 * k, y: box.top + 195 * k, k }; });
const ask = (page: Page, name: string) => expect(async () => { await layer(page).evaluate((el, detail) => el.dispatchEvent(new CustomEvent("act", { detail })), name); await expect(layer(page)).toHaveAttribute("data-act", name, { timeout: 100 }); }).toPass({ timeout: 20_000 });

test("a click and a push throw him off his edge", async ({ page, isMobile }) => {
  test.skip(isMobile, "needs a mouse");
  test.setTimeout(60_000);
  await page.setViewportSize({ width: 1440, height: 900 }); await page.goto("/journey", { waitUntil: "networkidle" });
  await expect(figure(page)).toBeVisible({ timeout: 15_000 });
  await layer(page).evaluate((el: HTMLElement) => new MutationObserver(() => { if (/knock|shove/.test(el.dataset.act ?? "")) el.dataset.knocked = ""; }).observe(el, { attributeFilter: ["data-act"] }));
  for (const way of ["click", "push"]) {
    await ask(page, "read"); const at = await place(page);
    if (way === "click") await page.mouse.click(at.x, at.y - 50 * at.k);
    else { await page.mouse.move(at.x - 130, at.y - 45); for (let i = 1; i < 36; i++) { await page.mouse.move(at.x - 130 + i * 11, at.y - 45); await page.waitForTimeout(16); } }
    // Down to the next edge, or off the screen when there is none.
    await expect.poll(async () => await figure(page).count() ? (await place(page)).y - at.y : 999, { timeout: 5000 }).toBeGreaterThan(20);
    expect(await layer(page).getAttribute("data-knocked"), way).toBe(""); await layer(page).evaluate((el) => el.removeAttribute("data-knocked"));
    await expect(figure(page)).toBeVisible({ timeout: 15_000 });
  }
});

test("when his edge is scrolled away he flies along and lands on the screen", async ({ page }) => {
  test.setTimeout(60_000);
  await page.goto("/journey", { waitUntil: "networkidle" });
  await expect(figure(page)).toBeVisible({ timeout: 15_000 });
  await ask(page, "read");
  const seen = new Set<string>();
  for (let i = 0; i < 40; i++) { await page.evaluate(() => scrollBy({ top: 28, behavior: "instant" })); await page.waitForTimeout(25); seen.add(await layer(page).getAttribute("data-act") ?? ""); }
  expect([...seen].join(" ")).toMatch(/surf|rocket/);
  await expect(figure(page)).toBeVisible({ timeout: 15_000 });
  await expect.poll(() => layer(page).getAttribute("data-act"), { timeout: 8000 }).not.toBe("rocket");
  const { y } = await place(page); expect(y).toBeGreaterThan(60); expect(y).toBeLessThan(await page.evaluate(() => innerHeight) + 5);
});

test("games put everything away again", async ({ page }) => {
  test.setTimeout(120_000);
  const errors: string[] = []; page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/journey", { waitUntil: "networkidle" });
  await expect(figure(page)).toBeVisible({ timeout: 15_000 });
  for (const game of ["bow", "cowboy", "trip", "rocket"]) { await ask(page, game); await expect.poll(() => layer(page).getAttribute("data-act"), { timeout: 20_000 }).not.toBe(game); }
  // Cut short at any moment, a game leaves nothing either. A calm act at the end, so that no new game starts by itself.
  for (const game of ["bow", "cowboy"]) for (const after of [150, 700, 1800, 3200]) { await ask(page, game); await page.waitForTimeout(after); await ask(page, "read"); }
  await ask(page, "read"); await expect(page.locator(".buddy-range")).toHaveCount(0, { timeout: 2000 });
  expect(errors).toEqual([]);
});
