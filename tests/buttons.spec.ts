import { expect, test } from "@playwright/test";

test("gallery buttons advance, go back and close the screenshot", async ({ page }) => {
  await page.goto("/projects/staffly");
  await page.getByRole("button", { name: /^Enlarge screenshot/ }).first().click();
  const viewer = page.getByRole("dialog", { name: /screenshots/i });
  const position = viewer.locator(".gallery-lightbox-count");
  await expect(position).toHaveText(/^1 \/ /);
  await viewer.getByRole("button", { name: "Next screenshot" }).click();
  await expect(position).toHaveText(/^2 \/ /);
  await viewer.getByRole("button", { name: "Previous screenshot" }).click();
  await expect(position).toHaveText(/^1 \/ /);
  await viewer.getByRole("button", { name: "Close screenshot viewer" }).click();
  await expect(viewer).toBeHidden();
});

test("Fly remembers a second press during landing", async ({ page, isMobile }) => {
  test.setTimeout(60_000);
  const supported = await page.evaluate(() => {
    const gl = document.createElement("canvas").getContext("webgl2", { failIfMajorPerformanceCaveat: true });
    // CI draws on the processor and does not call that a caveat: the island then takes longer to load than this test may.
    const info = gl?.getExtension("WEBGL_debug_renderer_info"), renderer = gl && info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : "";
    gl?.getExtension("WEBGL_lose_context")?.loseContext();
    return !!gl && !/swiftshader|llvmpipe|software/i.test(renderer);
  });
  test.skip(!supported, "This browser has no WebGL on a graphics card");
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/3d");
  await page.getByRole("button", { name: "Explore freely" }).click({ timeout: 40_000 });
  const fly = page.locator('button[aria-keyshortcuts="F"]');
  const press = () => isMobile ? fly.tap() : fly.click();
  await expect(fly).toHaveAttribute("aria-pressed", "true");
  await press();
  await expect(fly).toHaveAttribute("aria-pressed", "false");
  await press();
  await expect(fly).toHaveAttribute("aria-pressed", "true");
});
