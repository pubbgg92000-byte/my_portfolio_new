import { expect, test } from "@playwright/test";
import { BUILDINGS, MUSEUM, POND } from "../components/world/layout";
import { column, row, shoreThings, STRIP } from "../components/world/shore-panorama";

test.beforeEach(({}, info) => { test.skip(info.project.name !== "desktop", "Pure maths; once is enough."); });

test("the strip and the water shader agree on where a direction lies", () => {
  // The shader reads u = atan(dir.z, dir.x) / 2pi + 1 and v = slope / (1 + slope), with v = 0 at the bottom edge.
  for (let a = -3.1; a < 3.14; a += .37) for (const slope of [0, .05, .4, 1, 3]) {
    const u = (Math.atan2(Math.sin(a), Math.cos(a)) / (2 * Math.PI) + 1) % 1, v = slope / (1 + slope);
    expect(column(Math.cos(a), Math.sin(a)) / STRIP.width).toBeCloseTo(u, 6);
    expect(1 - row(slope) / STRIP.height).toBeCloseTo(v, 6);
  }
  expect(row(-.2)).toBe(STRIP.height); // below the horizon nothing is painted
});

test("every city block, the mansion and the trees round the pond are in the reflection", () => {
  const { solids, plants } = shoreThings(false);
  for (const b of BUILDINGS) {
    const own = solids.filter((s) => Math.abs(s.x - b.x) <= b.width / 2 && Math.abs(s.z - b.z) <= b.depth / 2);
    expect(own.length, `block at ${b.x}, ${b.z}`).toBeGreaterThan(0);
    expect(Math.max(...own.map((s) => s.to))).toBeGreaterThan(8);
  }
  expect(solids.some((s) => s.x === MUSEUM.x && s.w === MUSEUM.width)).toBe(true);
  expect(plants.filter((t) => Math.hypot(t.x - POND.x, t.z - POND.z) < POND.radius + 16).length).toBeGreaterThan(8);
  for (const s of solids) { expect(s.to).toBeGreaterThan(s.from); expect(s.w).toBeGreaterThan(0); expect(s.d).toBeGreaterThan(0); }
});

test("a phone paints fewer trees and the same city", () => {
  const desktop = shoreThings(false), phone = shoreThings(true);
  expect(phone.solids.length).toBe(desktop.solids.length);
  expect(phone.plants.length).toBeLessThan(desktop.plants.length);
});
