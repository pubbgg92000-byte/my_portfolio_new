import { expect, test } from "@playwright/test";

const INNER_PAGES = ["/contact", "/resume", "/journey", "/focus", "/certifications"];
const CLASSIC_PAGES = ["/", "/projects/staffly", ...INNER_PAGES];

for (const path of CLASSIC_PAGES) {
  test(`${path} steps through its headings and has no text too small to read`, async ({ page }) => {
    await page.goto(path);
    const found = await page.evaluate(() => {
      const shown = (item: Element) => item.getBoundingClientRect().width > 0 && getComputedStyle(item).visibility !== "hidden";
      const levels = [...document.querySelectorAll("h1, h2, h3, h4, h5, h6")].filter(shown).map((item) => ({ level: Number(item.tagName[1]), text: item.textContent }));
      const small = [...document.querySelectorAll("header *, main *, footer *")]
        .filter((item) => shown(item) && !item.closest("svg, [aria-hidden=true]") && [...item.childNodes].some((node) => node.nodeType === 3 && node.textContent?.trim()))
        .filter((item) => parseFloat(getComputedStyle(item).fontSize) < 11).map((item) => item.textContent);
      return { skipped: levels.filter((item, i) => i > 0 && item.level > levels[i - 1].level + 1).map((item) => item.text), small };
    });
    expect(found).toEqual({ skipped: [], small: [] });
  });
}

test("the journey names the same college for each course as the résumé", async ({ page }) => {
  await page.goto("/journey");
  const course = (title: string) => page.locator(".node-card").filter({ has: page.getByRole("heading", { name: title, exact: true }) });
  await expect(course("Mechanical Engineering")).toContainText("St. Mary's Group of Institutions");
  await expect(course("Bachelor of Technology")).toContainText("Holy Mary Group of Institutions");
  await page.goto("/resume");
  await expect(page.locator(".resume-summary")).toContainText("B.Tech Mechanical Engineering, Holy Mary Group of Institutions. Diploma Mechanical Engineering, St. Mary's Group of Institutions.");
});

test("on a project card nothing covers the year, and no tag is cut off", async ({ page }) => {
  await page.goto("/");
  for (const width of [360, 390, 768, 781, 1000, 1440]) {
    await page.setViewportSize({ width, height: 844 });
    const wrong = await page.locator(".project-row").evaluateAll((rows) => rows.flatMap((row) => {
      const card = row.getBoundingClientRect();
      const links = [...row.querySelectorAll(".project-links a")].map((link) => link.getBoundingClientRect());
      const covered = [...row.querySelectorAll(".project-meta > *")].filter((item) => {
        const a = item.getBoundingClientRect();
        return a.width > 0 && links.some((b) => a.right > b.left && a.left < b.right && a.bottom > b.top && a.top < b.bottom);
      });
      const cut = [...row.querySelectorAll(".project-tags i")].filter((tag) => {
        const a = tag.getBoundingClientRect();
        return a.width > 0 && (a.right > card.right || a.bottom > card.bottom);
      });
      return [...covered, ...cut].map((item) => item.textContent);
    }));
    expect(wrong, `at ${width}`).toEqual([]);
  }
});

test("every inner page has one main heading and a link past the header", async ({ page }) => {
  for (const path of INNER_PAGES) {
    await page.goto(path);
    await expect(page.locator("h1"), path).toHaveCount(1);
    const box = await page.locator("h1").boundingBox();
    expect(box?.height, path).toBeGreaterThan(20);
    await page.keyboard.press("Tab");
    await expect(page.getByRole("link", { name: "Skip to content" }), path).toBeFocused();
  }
});

for (const { path, fields, send } of [
  { path: "/contact", fields: { Name: "Test Visitor", Email: "visitor@example.com", Message: "A message that must not be lost." }, send: "Send message" },
  { path: "/3d?fallback=1", fields: { "Your name": "Test Visitor", "Your note": "A note that must not be lost." }, send: "Sign the guestbook" },
]) {
  test(`${path} keeps what was typed when the connection drops`, async ({ page, context }) => {
    await page.goto(path, { waitUntil: "networkidle" });
    for (const [label, text] of Object.entries(fields)) await page.getByLabel(label, { exact: true }).fill(text as string);
    await context.setOffline(true);
    await page.getByRole("button", { name: send }).click();
    await expect(page.getByRole("status").filter({ hasText: /did not get through/ })).toBeVisible();
    for (const [label, text] of Object.entries(fields)) await expect(page.getByLabel(label, { exact: true })).toHaveValue(text as string);
  });
}

test("the first wrong field gets the focus", async ({ page }) => {
  await page.goto("/contact", { waitUntil: "networkidle" });
  await page.getByLabel("Name", { exact: true }).fill("Test Visitor");
  await page.getByRole("button", { name: "Send message" }).click();
  await expect(page.getByLabel("Email", { exact: true })).toBeFocused();
});

test.describe("without JavaScript", () => {
  test.use({ javaScriptEnabled: false });

  test("the contact form still answers, and no loading screen stays", async ({ page }) => {
    await page.goto("/contact");
    await page.getByRole("button", { name: "Send message" }).click();
    await expect(page.locator(".form-status")).toContainText(/fix the highlighted/i);
    await page.goto("/");
    await expect(page.locator(".hero-loader")).toBeHidden();
  });
});

test("Back returns to the same spot on the home page, a normal visit starts at the top", async ({ page }) => {
  await page.goto("/", { waitUntil: "networkidle" });
  const link = page.locator('footer a[href="/journey"], .footer-links a[href="/journey"]').first();
  await link.scrollIntoViewIfNeeded();
  // The page is settled when it no longer grows.
  await page.waitForTimeout(1500);
  await link.scrollIntoViewIfNeeded();
  const before = await page.evaluate(() => scrollY);
  expect(before).toBeGreaterThan(2000);
  await link.click();
  await expect(page).toHaveURL(/\/journey$/);
  await page.goBack();
  await expect(page).toHaveURL(/\/$/);
  await expect.poll(async () => Math.abs((await page.evaluate(() => scrollY)) - before)).toBeLessThan(200);
  await page.goto("/contact");
  await page.goto("/");
  await page.waitForTimeout(800);
  expect(await page.evaluate(() => scrollY)).toBeLessThan(50);
});

test("nothing in the header touches its neighbour at any width", async ({ page }) => {
  await page.goto("/contact");
  for (const width of [360, 780, 781, 861, 900, 1024, 1100, 1180, 1280, 1281, 1380, 1381, 1440]) {
    await page.setViewportSize({ width, height: 800 });
    const boxes = await page.locator(".main-nav > .wordmark, .main-nav nav a, .main-nav .nav-actions > *, .main-nav > .mobile-menu-toggle").evaluateAll((items) =>
      items.map((item) => ({ name: item.textContent || item.className, box: item.getBoundingClientRect() }))
        .filter(({ box }) => box.width > 0).sort((a, b) => a.box.left - b.box.left)
        .map(({ name, box }) => ({ name, left: box.left, right: box.right, height: box.height })));
    boxes.forEach((item, i) => {
      if (i) expect(item.left - boxes[i - 1].right, `${boxes[i - 1].name} / ${item.name} at ${width}`).toBeGreaterThanOrEqual(8);
      expect(item.right, `${item.name} at ${width}`).toBeLessThanOrEqual(width);
      expect(item.height, `${item.name} at ${width}`).toBeGreaterThanOrEqual(24);
    });
  }
});

test("a link to the projects leaves their heading below the header", async ({ page }) => {
  await page.goto("/#projects");
  await page.waitForTimeout(1500);
  const heading = await page.locator("#projects h2").first().boundingBox();
  const header = await page.locator(".main-nav").boundingBox();
  expect(heading!.y).toBeGreaterThanOrEqual(header!.y + header!.height);
});

test("files with a version in their name are kept for a year, the walking map never", async ({ request }) => {
  const cache = async (path: string) => {
    const answer = await request.head(path);
    expect(answer.status(), path).toBe(200);
    return answer.headers()["cache-control"];
  };
  expect(await cache("/models/people/aria-v4.glb")).toContain("immutable");
  expect(await cache("/videos/hero-v2.mp4")).toContain("immutable");
  expect(await cache("/models/world/navmesh-v1.json")).toContain("must-revalidate");
  expect(await cache("/models/world/retro-car.glb")).toContain("max-age=86400");
});
