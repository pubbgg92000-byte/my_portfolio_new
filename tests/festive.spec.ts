import { expect, test } from "@playwright/test";
import { bulbs } from "../components/world/festive";
import { isFestive } from "../components/world/themes";
import { FESTIVE_TREE, groundHeight, PLANTERS, resolvePosition, SURFACE } from "../components/world/layout";

test("decorations follow the calendar", () => {
  for (const [m, d, on] of [[10, 30, false], [11, 1, true], [11, 25, true], [0, 6, true], [0, 7, false], [6, 1, false]] as const) expect(isFestive(new Date(2026, m, d)), `${m + 1}/${d}`).toBe(on);
});

test("the fir and planters stop a visitor and stand on level ground", () => {
  for (const p of [FESTIVE_TREE, ...PLANTERS]) {
    const [x, z] = resolvePosition(p.x + 0.1, p.z, 0.3, 0);
    expect(Math.hypot(x - p.x, z - p.z)).toBeGreaterThan(p.radius);
    expect(groundHeight(p.x, p.z, 0)).toBe(SURFACE.plaza);
  }
});

test("light strings stay within budget and above head height outdoors", () => {
  expect(bulbs(false).length).toBeLessThan(2600);
  expect(bulbs(true).length).toBeLessThan(1400);
  for (const { p: [x, y, z] } of bulbs(false)) if (z > 60 && Math.abs(x) < 8) expect(y).toBeGreaterThan(4.5);
});
