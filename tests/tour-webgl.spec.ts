import { expect, type Page, test } from "@playwright/test";
import { cameraBlocked } from "../components/world/camera-walls";
import { groundHeight } from "../components/world/layout";
import { FRAMES } from "../components/world/mansion-derive";
import { framedStop, TOUR } from "../components/world/tour";
import { needsGraphicsCard } from "./webgl";

type Matrix = { elements: number[] };
type World = (() => { camera: { matrixWorld: Matrix; matrixWorldInverse: Matrix; projectionMatrix: Matrix } }) & { player: { x: number; y: number; z: number } };
/** Where the visitor and the camera are. `?probe` in the address puts the world on `window`. */
const look = (page: Page) => page.evaluate(() => {
  const world = (window as unknown as { __world: World }).__world, { camera } = world(), { x, y, z } = world.player;
  return { feet: [x, y, z], eye: camera.matrixWorld.elements.slice(12, 15), view: [...camera.matrixWorldInverse.elements], lens: [...camera.projectionMatrix.elements] };
});
const times = (m: number[], v: number[]) => [0, 1, 2, 3].map((row) => v.reduce((sum, value, column) => sum + m[column * 4 + row] * value, 0));

test("the guided tour in the running world: every stop forward and back, details, leaving and finishing", async ({ page, isMobile }) => {
  test.skip(isMobile, "One screen shape is enough for the walk; museum.spec.ts checks both");
  test.setTimeout(150_000);
  const problems: string[] = [], off: string[] = [];
  page.on("pageerror", (error) => problems.push(error.message));
  page.on("console", (message) => { if (message.type() === "error") problems.push(message.text()); });
  await needsGraphicsCard(page);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/3d?probe&hour=12");
  await page.getByRole("button", { name: "Guided tour" }).click({ timeout: 40_000 });
  const card = page.getByRole("region", { name: "Guided tour" });

  const arrive = async (step: number) => {
    const { view } = framedStop(step, false), [x, z] = view.position, stop = TOUR[step];
    await expect(card).toContainText(`STOP ${step + 1} OF ${TOUR.length}`);
    await expect(card.getByRole("heading")).toHaveText(stop.title);
    await expect.poll(async () => { const { eye } = await look(page); return Math.hypot(eye[0] - x, eye[2] - z); }, { message: `${stop.title}: the camera arrives`, timeout: 20_000 }).toBeLessThan(.15);
    return look(page);
  };
  const forward: number[][] = [];
  for (let step = 0; step < TOUR.length; step++) {
    const stop = TOUR[step], { feet, eye, view, lens } = await arrive(step), floor = stop.view.floor ?? groundHeight(eye[0], eye[2], 0);
    forward.push(eye);
    expect(await card.locator("details p").textContent()).toBe(stop.text);
    if (Math.abs(eye[1] - floor - 1.7) > .25) off.push(`${stop.title}: eyes ${eye[1].toFixed(2)} above a floor at ${floor}`);
    if (Math.hypot(feet[0] - eye[0], feet[2] - eye[2]) > .5) off.push(`${stop.title}: the visitor stands elsewhere`);
    if (cameraBlocked(eye[0], eye[1], eye[2], .2, floor)) off.push(`${stop.title}: the camera is in something`);
    // The picture this stop is about is wholly on the screen.
    if (stop.panel?.kind === "project") {
      const slug = stop.panel.slug, f = FRAMES.find((frame) => frame.exhibit.kind === "project" && frame.exhibit.slug === slug)!;
      for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
        const p = times(lens, times(view, [f.x + Math.cos(f.rotY) * a * f.w / 2, f.y + b * f.h / 2, f.z - Math.sin(f.rotY) * a * f.w / 2, 1]));
        if (p[3] <= 0 || Math.abs(p[0] / p[3]) > 1 || Math.abs(p[1] / p[3]) > 1) off.push(`${stop.title}: a corner of ${slug} is off the screen`);
      }
    }
    if (step === 5) {
      await card.getByRole("button", { name: "Open details" }).click();
      const details = page.getByRole("dialog");
      await expect(details).toHaveCount(1);
      await expect(details).toBeFocused();
      for (let i = 0; i < 3; i++) await page.keyboard.press("e");
      await expect(details).toHaveCount(1);
      await page.keyboard.press("Escape");
      await expect(details).toHaveCount(0);
      await expect.poll(() => page.evaluate(() => document.activeElement !== document.body)).toBe(true);
    }
    if (step < TOUR.length - 1) await card.getByRole("button", { name: /Next stop/ }).click();
  }
  for (let step = TOUR.length - 2; step >= 0; step--) {
    await card.getByRole("button", { name: "Back" }).click();
    const { eye } = await arrive(step);
    if (Math.hypot(eye[0] - forward[step][0], eye[2] - forward[step][2]) > .2) off.push(`${TOUR[step].title}: another spot on the way back`);
  }
  expect(off).toEqual([]);

  await page.getByRole("button", { name: "End tour" }).click();
  await expect(card).toHaveCount(0);
  const before = (await look(page)).feet;
  await page.keyboard.down("w"); await page.waitForTimeout(900); await page.keyboard.up("w");
  const after = (await look(page)).feet;
  expect(Math.hypot(after[0] - before[0], after[2] - before[2]), "the keys walk again").toBeGreaterThan(.3);
  expect(problems).toEqual([]);
});
