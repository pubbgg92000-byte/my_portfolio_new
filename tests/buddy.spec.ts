import { expect, test, type Page } from "@playwright/test";

const layer = (page: Page) => page.locator(".buddy"), figure = (page: Page) => page.locator(".buddy canvas:not([hidden])");
const toProjects = (page: Page) => page.evaluate(() => { const top = document.querySelector("#index")!.getBoundingClientRect().top + scrollY; scrollTo({ top: top - 110, behavior: "instant" }); });

test("the stickman comes through a door once the daylight page is there, and stays out of the way", async ({ page }) => {
  const errors: string[] = []; page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/");
  await expect(page.locator(".buddy canvas")).toBeAttached();
  await expect(figure(page)).toHaveCount(0);
  await toProjects(page);
  await expect(page.locator(".buddy-door").first()).toBeAttached();
  await expect(figure(page)).toBeVisible();
  await expect(page.locator(".buddy-door")).toHaveCount(0, { timeout: 15_000 });
  await expect(layer(page)).toHaveAttribute("aria-hidden", "true");
  expect(await layer(page).evaluate((el) => getComputedStyle(el).pointerEvents)).toBe("none");
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  expect(errors).toEqual([]);
});

for (const path of ["/", "/projects/apex-design-system", "/contact", "/resume"]) test(`he rests only where nothing to read or press is behind him: ${path}`, async ({ page }) => {
  test.setTimeout(60_000);
  await page.goto(path); if (path === "/") await toProjects(page);
  await expect(figure(page)).toBeVisible();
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
  await expect(page.locator(".buddy canvas")).toBeAttached();
  await page.getByRole("button", { name: "Hide the stickman" }).click();
  await expect(page.locator(".buddy canvas")).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole("button", { name: "Show the stickman" })).toBeVisible();
  await page.waitForTimeout(2500);
  await expect(page.locator(".buddy canvas")).toHaveCount(0);
  await page.getByRole("button", { name: "Show the stickman" }).click();
  await expect(page.locator(".buddy canvas")).toBeAttached();
});

test("he does not come when the visitor asked for less motion", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/"); await toProjects(page);
  await page.waitForTimeout(4500);
  await expect(page.locator(".buddy canvas")).toHaveCount(0);
  await expect(page.getByRole("button", { name: /stickman/ })).toHaveCount(0);
});
