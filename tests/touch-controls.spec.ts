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
