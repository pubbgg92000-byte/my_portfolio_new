import { expect, test } from "@playwright/test";

/** Every control a thumb can reach, at rest and with a festival's or the night's glass. */
for (const { name, width, height } of [{ name: "upright", width: 390, height: 844 }, { name: "on its side", width: 844, height: 390 }]) {
  test(`phone ${name}: the controls are small, apart from each other and easy to hit`, async ({ page, isMobile }) => {
    test.skip(!isMobile, "Touch controls");
    test.setTimeout(60_000);
    const supported = await page.evaluate(() => {
      const gl = document.createElement("canvas").getContext("webgl2", { failIfMajorPerformanceCaveat: true });
      const info = gl?.getExtension("WEBGL_debug_renderer_info"), renderer = gl && info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : "";
      gl?.getExtension("WEBGL_lose_context")?.loseContext();
      return !!gl && !/swiftshader|llvmpipe|software/i.test(renderer);
    });
    test.skip(!supported, "This browser has no WebGL on a graphics card");
    await page.setViewportSize({ width, height });
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await page.goto("/3d?hour=21");
    await page.getByRole("button", { name: "Explore freely" }).click({ timeout: 40_000 });
    await expect(page.locator("main")).toHaveAttribute("data-tone", "night");
    const names = ["Tour", "Places", "Settings", "Fly", "Fly up", "Fly down", "Actions, car and photo", "Open map"];
    const controls = [...names.map((n) => page.getByRole("button", { name: n, exact: true })), page.getByRole("application", { name: /joystick/ })];
    await expect(controls[0]).toBeVisible();
    const boxes = await Promise.all(controls.map(async (c) => (await c.boundingBox())!));
    boxes.forEach((a, i) => boxes.slice(i + 1).forEach((b, j) => {
      const apart = a.x + a.width <= b.x + .5 || b.x + b.width <= a.x + .5 || a.y + a.height <= b.y + .5 || b.y + b.height <= a.y + .5;
      expect(apart, `${i} and ${i + 1 + j}`).toBe(true);
    }));
    const covered = boxes.reduce((sum, b) => sum + b.width * b.height, 0) / (width * height);
    expect(covered).toBeLessThan(.09);
    // A finger 4 px above or below the drawn button still presses it.
    for (let i = 0; i < names.length; i++) {
      const b = boxes[i];
      expect(Math.min(b.width, b.height), names[i]).toBeGreaterThanOrEqual(36);
      if (names[i] !== "Open map") for (const y of [names[i] === "Fly down" ? b.y + 4 : b.y - 4, names[i] === "Fly up" ? b.y + b.height - 4 : b.y + b.height + 4]) {
        const hit = await page.evaluate(([x, y]) => { const e = document.elementFromPoint(x, y)?.closest("button"); return e?.getAttribute("aria-label") ?? e?.textContent; }, [b.x + b.width / 2, y]);
        expect(hit ?? "", `${names[i]} at ${Math.round(y)}`).toContain(names[i]);
      }
    }
  });
}

test("phone: while the car drives, nothing lies on top of anything else", async ({ page, isMobile }) => {
  test.skip(!isMobile, "Touch controls");
  test.setTimeout(75_000);
  const supported = await page.evaluate(() => {
    const gl = document.createElement("canvas").getContext("webgl2", { failIfMajorPerformanceCaveat: true });
    const info = gl?.getExtension("WEBGL_debug_renderer_info"), renderer = gl && info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : "";
    gl?.getExtension("WEBGL_lose_context")?.loseContext();
    return !!gl && !/swiftshader|llvmpipe|software/i.test(renderer);
  });
  test.skip(!supported, "This browser has no WebGL on a graphics card");
  await page.setViewportSize({ width: 844, height: 390 });
  await page.goto("/3d?hour=13");
  await page.getByRole("button", { name: "Explore freely" }).click({ timeout: 40_000 });
  const skip = page.getByRole("button", { name: "Skip the ride" });
  // The car takes a moment to load; asking again while it does changes nothing.
  await expect(async () => { await page.evaluate(() => window.dispatchEvent(new CustomEvent("world:car-ride", { detail: "observatory" }))); await expect(skip).toBeVisible({ timeout: 4_000 }); }).toPass({ timeout: 30_000 });
  const goal = page.getByRole("region", { name: "Car" }).filter({ hasText: "the car drives itself" });
  for (const [width, height] of [[844, 390], [932, 430], [740, 360], [667, 375], [390, 844], [360, 640], [820, 1180]]) {
    await page.setViewportSize({ width, height });
    await expect(goal).toBeVisible();
    const boxes = await Promise.all([goal, ...["Skip the ride", "Take the wheel", "Seat view", "Sound off", "Left indicator", "Right indicator", "Tour", "Places", "Settings"].map((name) => page.getByRole("button", { name, exact: true })), page.getByText("ARVIND M").first()].map(async (c) => (await c.boundingBox())!));
    for (const b of boxes.slice(1, 5)) expect(b.height, `${width}x${height}: a button keeps to one line`).toBeLessThan(40);
    // ARIA says something now and then: a line or two, not a box over the road.
    const aria = page.getByRole("region", { name: "ARIA, your guide" });
    if (await aria.isVisible()) { const b = await aria.boundingBox({ timeout: 1_000 }).catch(() => null); if (b) { expect(b.height, `${width}x${height}: ARIA`).toBeLessThan(90); boxes.push(b); } }
    boxes.forEach((a, i) => {
      expect(a.x >= 0 && a.y >= 0 && a.x + a.width <= width && a.y + a.height <= height, `${width}x${height}: ${i} is on the screen`).toBe(true);
      boxes.slice(i + 1).forEach((b, j) => {
        const apart = a.x + a.width <= b.x + .5 || b.x + b.width <= a.x + .5 || a.y + a.height <= b.y + .5 || b.y + b.height <= a.y + .5;
        expect(apart, `${width}x${height}: ${i} and ${i + 1 + j}`).toBe(true);
      });
    });
  }
});
