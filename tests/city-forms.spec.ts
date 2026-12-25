import { expect, test } from "@playwright/test";
import { CITY, DRESS } from "../components/world/city-forms";
import { BUILDINGS } from "../components/world/layout";

test.beforeEach(({}, info) => test.skip(info.project.name === "mobile", "Logic only"));

test("city blocks differ from their neighbours, and both sides of town have their own look", () => {
  expect(CITY.length).toBe(BUILDINGS.length);
  expect(new Set(CITY.map((c) => c.form)).size).toBeGreaterThanOrEqual(5);
  expect(new Set(CITY.map((c) => c.dress)).size).toBe(DRESS.length);
  let twins = 0;
  CITY.forEach((a, i) => CITY.slice(i + 1).forEach((b, k) => {
    const p = BUILDINGS[i], q = BUILDINGS[i + 1 + k];
    if (Math.hypot(p.x - q.x, p.z - q.z) < 30 && a.form === b.form && a.dress === b.dress) twins++;
  }));
  expect(twins).toBeLessThan(3);
  const share = (west: boolean, dress: number) => { const side = CITY.filter((_, i) => BUILDINGS[i].x < 0 === west); return side.filter((c) => c.dress === dress).length / side.length; };
  expect(share(true, 2), "brick in the west").toBeGreaterThan(.4);
  expect(share(false, 1), "glass in the east").toBeGreaterThan(.3);
});

test("blocks stay on their lots, on the ground and under the height the flights keep to", () => {
  CITY.forEach(({ parts }, i) => {
    const b = BUILDINGS[i];
    for (const p of parts) {
      const w = Math.abs(p.w) / 2, reach = p.shape === "awning" ? 1.6 : .5;
      expect(Math.abs(p.x - b.x) + w).toBeLessThanOrEqual(b.width / 2 + reach);
      expect(Math.abs(p.z - b.z) + p.d / 2).toBeLessThanOrEqual(b.depth / 2 + .5);
      expect(p.y + (p.shape === "roof" ? p.h : p.h / 2)).toBeLessThan(b.height + 8);
    }
    expect(Math.min(...parts.filter((p) => p.wall).map((p) => p.y - p.h / 2))).toBe(0);
  });
});
