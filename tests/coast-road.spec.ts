import { expect, test } from "@playwright/test";
import { COAST, coastDistance, COAST_GAP, coastLine, onCoastRoad } from "../components/world/coast-road";
import { hillHeight } from "../components/world/hills";
import { AVENUE, resolveCar, RING, RING_LANES } from "../components/world/layout";
import { newBody, STEP, stepDrive, worldFromLayout } from "../components/world/traffic-drive-physics";
import { treeColliders } from "../components/world/tree-spots";

test.skip(({ isMobile }) => !!isMobile, "logic only");

test("the coast road goes round the island without a step and nothing stands on it", () => {
  // Failures are collected and asserted once: an expect() for every tree at every point takes minutes.
  const line = coastLine(.5), trees = treeColliders(false), bad: string[] = [];
  line.forEach(([x, z], i) => {
    const [nx, nz] = line[(i + 1) % line.length], r = Math.hypot(x, z), check = (ok: boolean, what: string) => { if (!ok) bad.push(`${Math.round(x)},${Math.round(z)} ${what}`); };
    check(Math.hypot(nx - x, nz - z) < 3.4, "joins the next point");
    check(Math.abs(coastDistance(x, z)) < .01, "lies on the middle of the road");
    for (const side of [-2, 0, 2]) {
      const k = 1 + side / r, [rx, rz] = resolveCar(x * k, z * k, 1);
      check(Math.hypot(rx - x * k, rz - z * k) < .02, `${side} m out, is free for a car`);
    }
    for (const side of [-3.2, 0, 3.2]) { const k = 1 + side / r; check(hillHeight(x * k, z * k) < COAST.y, "lies above the hills' feet"); }
    for (const t of trees) check(Math.hypot(t.x - x, t.z - z) > COAST.width / 2 + t.radius, "is clear of trees");
  });
  expect(line.length).toBeGreaterThan(100); expect(trees.length).toBeGreaterThan(100);
  expect(bad).toEqual([]);
  expect(onCoastRoad(0, (COAST_GAP.from + COAST_GAP.to) / 2)).toBe(true);
});

test("a car drives the whole coast road by following its line", () => {
  const line = coastLine(1), n = line.length, first = 184; // just east of the avenue
  const [x0, z0] = line[first], [x1, z1] = line[first + 1], b = newBody(x0, z0, Math.atan2(x1 - x0, z1 - z0));
  let at = first, impact = 0, off = 0, top = 0, t = 0;
  for (; t < 400 && at < first + n; t += STEP) {
    while (at < first + n && Math.hypot(line[(at + 1) % n][0] - b.x, line[(at + 1) % n][1] - b.z) < 9) at++;
    const [tx, tz] = line[(at + 1) % n], a = Math.atan2(tx - b.x, tz - b.z) - b.heading, turn = Math.atan2(Math.sin(a), Math.cos(a));
    stepDrive(b, { steer: Math.max(-1, Math.min(1, -turn * 2.2)), throttle: b.vf < 11 ? .6 : 0, handbrake: false }, STEP, worldFromLayout);
    impact = Math.max(impact, b.impact); off = Math.max(off, Math.abs(coastDistance(b.x, b.z))); top = Math.max(top, b.vf);
  }
  expect(t, "gets round").toBeLessThan(300);
  expect(impact).toBeLessThan(.5);
  expect(top, "the bends do not speed it up: the gas is let go at 11 m/s").toBeLessThan(11.5);
  expect(off).toBeLessThan(COAST.width / 2);
});

test("the ring road has two lanes each way, each wide enough for a car", () => {
  const edge = RING.roadWidth / 2 - .5, inner = [.95, RING_LANES.split], outer = [RING_LANES.split, edge];
  for (const [a, b] of [inner, outer]) expect(b - a).toBeGreaterThan(3);
  expect(RING_LANES.outer - RING_LANES.split).toBeGreaterThan(1.3);
  expect(edge - RING_LANES.outer).toBeGreaterThan(1.3);
  expect(AVENUE.width).toBeGreaterThan(9);
});
