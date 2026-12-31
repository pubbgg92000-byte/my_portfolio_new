import { expect, type Page, test } from "@playwright/test";

const enter = async (page: Page) => {
  const supported = await page.evaluate(() => {
    const gl = document.createElement("canvas").getContext("webgl2", { failIfMajorPerformanceCaveat: true });
    const info = gl?.getExtension("WEBGL_debug_renderer_info"), renderer = gl && info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : "";
    gl?.getExtension("WEBGL_lose_context")?.loseContext();
    return !!gl && !/swiftshader|llvmpipe|software/i.test(renderer);
  });
  test.skip(!supported, "This browser has no WebGL on a graphics card");
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await watch(page);
  await page.goto("/3d?hour=13");
  await page.getByRole("button", { name: "Explore freely" }).click({ timeout: 40_000 });
  // On foot, so that the joystick walks.
  await page.getByRole("button", { name: "Settings" }).click();
  await page.getByRole("dialog", { name: "Settings" }).getByRole("button", { name: "Walk", exact: true }).click();
  await page.getByRole("button", { name: "Close settings" }).click();
};
type Lens = { isPerspectiveCamera?: boolean; fov: number; matrixWorld: { elements: number[] } };
/** Three.js announces every renderer to its developer tools. This listens in, and keeps the camera of the last picture. */
const watch = (page: Page) => page.addInitScript(() => {
  const tools = new EventTarget();
  tools.addEventListener("observe", (event) => {
    const renderer = (event as CustomEvent<{ render?: (scene: unknown, camera: Lens) => void }>).detail;
    const render = renderer.render;
    if (!render) return;
    renderer.render = (scene, camera) => { if (camera.isPerspectiveCamera) (window as unknown as { lens: Lens }).lens = camera; render.call(renderer, scene, camera); };
  });
  (window as unknown as { __THREE_DEVTOOLS__: EventTarget }).__THREE_DEVTOOLS__ = tools;
});
const view = (page: Page) => page.evaluate(() => {
  const e = (window as unknown as { lens: Lens }).lens.matrixWorld.elements;
  return { yaw: Math.atan2(e[8], e[10]), x: e[12], z: e[14] };
});

test("phone: one thumb walks while the other looks around, and two fingers pinch", async ({ page, isMobile }) => {
  test.skip(!isMobile, "Touch controls");
  test.setTimeout(75_000);
  await enter(page);
  await page.waitForTimeout(3500);
  const client = await page.context().newCDPSession(page);
  const touch = (type: string, ...points: [id: number, x: number, y: number][]) =>
    client.send("Input.dispatchTouchEvent", { type: type as "touchStart", touchPoints: points.map(([id, x, y]) => ({ id, x: Math.round(x), y: Math.round(y) })) });
  const stick = (await page.getByRole("application", { name: /joystick/ }).boundingBox())!, sx = stick.x + stick.width / 2, sy = stick.y + stick.height / 2;
  const { width, height } = page.viewportSize()!, lx = width * .6, ly = height * .42;

  const before = await view(page);
  await touch("touchStart", [1, sx, sy]);
  await touch("touchMove", [1, sx, sy - 40]);
  await page.waitForTimeout(500);
  await touch("touchStart", [1, sx, sy - 40], [2, lx, ly]);
  for (let i = 1; i <= 8; i++) { await touch("touchMove", [1, sx, sy - 40], [2, lx - i * 18, ly]); await page.waitForTimeout(40); }
  await page.waitForTimeout(500);
  const both = await view(page);
  expect(Math.abs(Math.sin(both.yaw - before.yaw)), "the view turned").toBeGreaterThan(.25);
  // The looking finger lifts: the other thumb goes on walking.
  await touch("touchEnd", [1, sx, sy - 40]);
  await page.waitForTimeout(700);
  const after = await view(page);
  expect(Math.hypot(after.x - both.x, after.z - both.z), "still walking").toBeGreaterThan(.5);
  await touch("touchEnd");
  await page.waitForTimeout(1200);
  const still = await view(page);
  await page.waitForTimeout(500);
  const later = await view(page);
  expect(Math.hypot(later.x - still.x, later.z - still.z), "standing").toBeLessThan(.1);

  // Two fingers on the view, together: the camera steps back, the view does not turn.
  await touch("touchStart", [1, lx - 60, ly], [2, lx + 60, ly]);
  for (let i = 1; i <= 6; i++) { await touch("touchMove", [1, lx - 60 + i * 7, ly], [2, lx + 60 - i * 7, ly]); await page.waitForTimeout(40); }
  await touch("touchEnd");
  await page.waitForTimeout(1200);
  const pinched = await view(page);
  expect(Math.hypot(pinched.x - later.x, pinched.z - later.z), "further back").toBeGreaterThan(.5);
  expect(Math.abs(Math.sin(pinched.yaw - later.yaw))).toBeLessThan(.05);
});
