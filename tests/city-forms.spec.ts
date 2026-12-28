import { expect, test } from "@playwright/test";
import { CITY, DRESS } from "../components/world/city-forms";
import { BUILDINGS } from "../components/world/layout";
import { YARD } from "../components/world/terrace";

test.beforeEach(({}, info) => test.skip(info.project.name === "mobile", "Logic only"));

test("city blocks differ from their neighbours, and both sides of town have their own look", () => {
  expect(CITY.length).toBe(BUILDINGS.length);
  expect(new Set(CITY.map((c) => c.form)).size).toBeGreaterThanOrEqual(5);
  expect(new Set(CITY.map((c) => c.dress)).size).toBe(DRESS.length);
  let twins = 0; // a row of town houses is meant to run on from lot to lot; its fronts differ house by house (terrace.spec.ts)
  CITY.forEach((a, i) => CITY.slice(i + 1).forEach((b, k) => {
    const p = BUILDINGS[i], q = BUILDINGS[i + 1 + k];
    if (Math.hypot(p.x - q.x, p.z - q.z) < 30 && a.form !== "terrace" && a.form === b.form && a.dress === b.dress) twins++;
  }));
  expect(twins).toBeLessThan(3);
  const share = (west: boolean, dress: number) => { const side = CITY.filter((_, i) => BUILDINGS[i].x < 0 === west); return side.filter((c) => c.dress === dress).length / side.length; };
  expect(share(true, 2), "brick in the west").toBeGreaterThan(.4);
  expect(share(false, 1), "glass in the east").toBeGreaterThan(.3);
});

test("blocks stay on their lots, on the ground and under the height the flights keep to", () => {
  CITY.forEach(({ form, parts }, i) => {
    const b = BUILDINGS[i];
    for (const p of parts) {
      const w = (p.swap ? p.d : Math.abs(p.w)) / 2, d = (p.swap ? Math.abs(p.w) : p.d) / 2, reach = form === "terrace" ? YARD + .1 : p.shape === "awning" ? 1.6 : .5; // the steps and yards of the town houses
      expect(Math.abs(p.x - b.x) + w).toBeLessThanOrEqual(b.width / 2 + reach);
      expect(Math.abs(p.z - b.z) + d).toBeLessThanOrEqual(b.depth / 2 + (form === "terrace" && b.z > 130 ? YARD + .1 : .5));
      expect(p.y + (p.shape === "roof" ? p.h : p.h / 2)).toBeLessThan(b.height + 8);
    }
    expect(Math.min(...parts.filter((p) => p.wall).map((p) => p.y - p.h / 2))).toBe(0);
  });
});

test("the flower boxes of the town houses hold flowers that a winter can take away", () => {
  const rows = CITY.filter((c) => c.form === "terrace"), blooms = rows.flatMap((c) => c.parts.filter((p) => p.bloom));
  expect(blooms.length).toBeGreaterThan(50);
  expect(CITY.filter((c) => c.form !== "terrace").some((c) => c.parts.some((p) => p.bloom))).toBe(false);
  for (const p of blooms) { expect(p.wall).toBe(false); expect(Math.max(p.w, p.h, p.d)).toBeLessThan(.2); }
});

test("tall stepped towers end in a spire, and every flat top has a stone ledge", () => {
  let spires = 0;
  CITY.forEach(({ form, parts }, i) => {
    const b = BUILDINGS[i], top = Math.max(...parts.map((p) => p.y + p.h / 2)), walls = parts.filter((p) => p.wall);
    if (form === "stepped" && b.height > 34) { spires++; expect(top).toBeGreaterThan(b.height + 7); expect(parts.some((p) => p.shape === "tank")).toBe(false); }
    if (form !== "house") for (const w of walls) expect(parts.some((p) => p.trim && p.x === w.x && p.z === w.z && p.y > w.y + w.h / 2 - .01)).toBe(true);
  });
  expect(spires).toBeGreaterThanOrEqual(2);
});
