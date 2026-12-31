import { expect, test } from "@playwright/test";
import { projects } from "../content/projects/projects";
import { PLACES } from "../components/world/layout";
import { needsGraphicsCard } from "./webgl";

test("home renders hero, header and projects", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText(/building/i);
  await expect(page.locator("header.main-nav")).toBeVisible();
  await expect(page.locator(".project-row").first()).toBeVisible();
});

test("the hero's first frame, last frame and video are in place", async ({ page, request }) => {
  await page.goto("/");
  const first = await page.locator(".hero-poster").getAttribute("src") ?? "";
  const video = await page.locator(".hero-figure video").getAttribute("src") ?? "";
  // A preload left on an older frame would download a second large image for nothing.
  const preloads = await page.locator("link[rel=preload][as=image][fetchpriority=high]").evaluateAll((links) => links.map((link) => link.getAttribute("href")));
  expect([...new Set(preloads)]).toEqual([first]);
  for (const file of [first, first.replace("000000", "000149"), video]) {
    expect((await request.head(file)).status(), file).toBe(200);
  }
});

test("project page shows details and pagination", async ({ page }) => {
  await page.goto("/projects/staffly");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(/staffly/i);
  await expect(page.getByRole("navigation", { name: /browse other projects/i })).toBeVisible();
});

test("unknown route returns the styled 404", async ({ page }) => {
  const response = await page.goto("/this-page-does-not-exist");
  expect(response?.status()).toBe(404);
  await expect(page.getByRole("heading", { level: 1 })).toContainText(/doesn.t exist/i);
});

test("contact form rejects an empty submission", async ({ page }) => {
  await page.goto("/contact");
  await page.getByRole("button", { name: /send message/i }).click();
  await expect(page.locator(".form-status")).toContainText(/fix the highlighted/i);
  await expect(page.locator(".field-error")).toHaveCount(3);
});

test("command palette opens with the keyboard and navigates", async ({ page }) => {
  await page.goto("/resume");
  const input = page.getByRole("combobox", { name: /search pages/i });
  // The shortcut listener is attached after hydration, so retry until the dialog opens.
  await expect(async () => {
    await page.keyboard.press("ControlOrMeta+k");
    await expect(input).toBeVisible({ timeout: 1000 });
  }).toPass({ timeout: 15_000 });
  await expect(input).toBeFocused();
  await input.fill("staffly");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/projects\/staffly/);
});

test("project filters narrow the list", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: /^professional/i }).click();
  await expect(page.locator(".project-row")).toHaveCount(4);
  await page.getByRole("button", { name: /^all/i }).click();
  await expect(page.locator(".project-row")).toHaveCount(7);
});

test("open graph image renders for a project", async ({ request }) => {
  const response = await request.get("/projects/staffly/opengraph-image");
  expect(response.status()).toBe(200);
  expect(response.headers()["content-type"]).toContain("image/png");
});

const SHARED_PAGES = [
  ...["/3d", "/3d/walk"].map((path) => ({ path, image: "/images/3d/share-card" })),
  ...["/contact", "/resume", "/journey", "/focus", "/certifications"].map((path) => ({ path, image: "/og-image-v3.png" })),
  ...projects.map(({ slug }) => ({ path: `/projects/${slug}`, image: `/projects/${slug}/opengraph-image` })),
];

test("every page has its own search and link preview details", async ({ request }) => {
  const titles = new Set<string>();
  for (const { path, image } of SHARED_PAGES) {
    const html = await (await request.get(path)).text();
    const meta = (name: string) => html.match(new RegExp(`<meta (?:name|property)="${name}" content="([^"]*)"`))?.[1] ?? "";
    expect(html, path).toMatch(new RegExp(`<link rel="canonical" href="[^"]*${path}"`));
    expect(meta("og:url"), path).toMatch(new RegExp(`${path}$`));
    expect(meta("og:title"), path).toBe(html.match(/<title>([^<]*)</)?.[1]);
    expect(meta("twitter:title"), path).toBe(meta("og:title"));
    expect(meta("description"), path).not.toBe("");
    for (const name of ["og:description", "twitter:description"]) expect(meta(name), path).toBe(meta("description"));
    for (const name of ["og:image", "twitter:image"]) expect(meta(name), path).toContain(image);
    expect(html.match(/property="og:image" /g), path).toHaveLength(1);
    titles.add(meta("og:title"));
  }
  expect(titles.size).toBe(SHARED_PAGES.length);
});

test("the 3D page lists the projects as structured data, and its share image and sitemap entry exist", async ({ request }) => {
  expect((await request.get("/images/3d/share-card-v1.jpg")).headers()["content-type"]).toBe("image/jpeg");
  const html = await (await request.get("/3d")).text();
  const blocks = [...html.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/g)].map((m) => JSON.parse(m[1]));
  expect(blocks.find((b) => b["@type"] === "CollectionPage").mainEntity.itemListElement).toHaveLength(projects.length);
  expect(await (await request.get("/sitemap.xml")).text()).toContain("/3d/walk</loc>");
});

test("3D portfolio exposes accessible navigation and existing project content", async ({ page }) => {
  await page.goto("/3d?fallback=1");
  await expect(page.getByRole("heading", { level: 1 })).toContainText(/building interfaces/i);
  await expect(page.getByRole("link", { name: /explore my work/i })).toHaveAttribute("href", "#work");
  await expect(page.getByRole("heading", { name: /staffly/i })).toBeVisible();
  await expect(page.locator('a[href="/projects/staffly"]')).toBeVisible();
});

test("3D portfolio fallback retains content, contact and classic portfolio link", async ({ page }) => {
  await page.goto("/3d?fallback=1");
  await expect(page.getByRole("link", { name: /classic portfolio/i })).toHaveAttribute("href", "/");
  await expect(page.getByRole("heading", { name: /tools arranged/i })).toBeVisible();
  await expect(page.getByRole("link", { name: /mangalarapuarvind@gmail\.com/i })).toBeVisible();
});

// Only invalid notes are submitted here: a valid one would send a real email when a key is configured.
test("guestbook in the 3D directory rejects empty notes and links, and keeps what was typed", async ({ page }) => {
  await page.goto("/3d?fallback=1");
  const book = page.locator("#guestbook");
  await book.getByRole("button", { name: "Sign the guestbook" }).click();
  await expect(book.getByRole("status")).toContainText(/fix the highlighted/i);
  await expect(book.getByLabel("Your name")).toHaveAttribute("aria-invalid", "true");
  await book.getByLabel("Your name").fill("Test Visitor");
  await book.getByLabel("Your note").fill("See https://example.com");
  await book.getByRole("button", { name: "Sign the guestbook" }).click();
  await expect(book.getByText(/leave links out/i)).toBeVisible();
  await expect(book.getByLabel("Your name")).toHaveValue("Test Visitor");
  await expect(book.getByLabel("Your note")).toHaveValue("See https://example.com");
});

// Next's image resizer can lock up for a picture when a visitor leaves while it loads, so pages ship pictures already sized.
test("no page asks the server to resize a picture", async ({ request }) => {
  for (const path of ["/", "/3d", "/projects/staffly", "/certifications", "/resume"]) expect(await (await request.get(path)).text(), path).not.toContain("/_next/image");
});

test.describe("Museum directory without JavaScript", () => {
  test.use({ javaScriptEnabled: false });

  test("the server delivers the collection, résumé and contact routes", async ({ page }) => {
    await page.goto("/3d");
    await expect(page.getByRole("navigation", { name: "Museum directory" })).toBeVisible();
    await expect(page.locator('#work a[href="/projects/staffly"]')).toBeVisible();
    await expect(page.locator("#experiments li").first()).toBeVisible();
    await expect(page.getByRole("link", { name: "Download résumé" })).toHaveAttribute("href", "/resume.pdf");
    await expect(page.getByRole("link", { name: "Contact", exact: true })).toHaveAttribute("href", "/contact");
  });
});

test("reduced motion keeps a keyboard-accessible collection at 360px", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/3d");
  const link = page.getByRole("link", { name: "Explore my work" });
  await link.focus();
  await link.press("Enter");
  await expect(page).toHaveURL(/#work$/);
  await expect(page.locator("canvas")).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
});

test("scrolling, clicking or typing while the 3D world opens does not call it off", async ({ page }) => {
  await page.goto("/");
  await needsGraphicsCard(page);
  // A list of graphics cards comes from another site; without it the world opens all the same.
  await page.route("https://unpkg.com/**", (route) => route.abort());
  await page.goto("/3d", { waitUntil: "commit" });
  const opening = page.getByText("Opening the 3D world");
  await expect(opening).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Museum directory" })).toBeHidden();
  await page.mouse.wheel(0, 60);
  await page.mouse.click(5, 5);
  await page.keyboard.press("ArrowDown");
  await expect(page.locator("canvas").first()).toBeVisible({ timeout: 25_000 });
});

test("the plain page leads into the 3D world, also with reduced motion", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  for (const path of ["/3d", "/3d?fallback=1"]) {
    await page.goto(path);
    await expect(page.getByRole("navigation", { name: "Museum directory" })).toBeVisible();
    await expect(page.locator("canvas")).toHaveCount(0);
  }
  await needsGraphicsCard(page);
  await page.getByRole("button", { name: "Open the 3D world" }).click();
  await expect(page.locator("canvas").first()).toBeVisible({ timeout: 25_000 });
  await expect(page).toHaveURL(/\/3d$/);
});

test("the home page shows the 3D world, and each picture opens it at a real place", async ({ page, request }) => {
  await page.goto("/");
  const world = page.locator("#world");
  await expect(world.getByRole("link", { name: "Enter the 3D world" })).toHaveAttribute("href", "/3d");
  const links = await world.locator('a[href*="place="]').evaluateAll((all) => all.map((a) => new URL((a as HTMLAnchorElement).href).searchParams.get("place")));
  expect(links).toHaveLength(4);
  for (const id of links) expect(PLACES.map((place) => place.id), id ?? "").toContain(id);
  for (const file of ["/videos/world-v1.mp4", "/videos/world-phone-v1.mp4", "/images/3d/world-film-v1.webp", "/images/3d/opening-v1.webp", "/images/3d/opening-winter-v1.webp"]) expect((await request.get(file)).status(), file).toBe(200);
  await world.scrollIntoViewIfNeeded();
  await world.getByRole("button", { name: /(Pause|Play) the film/ }).click();
});
