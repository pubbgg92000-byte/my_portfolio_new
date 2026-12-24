import { expect, test } from "@playwright/test";
import { openings, shadowOfHouse } from "../components/world/outdoors";
import { FLOOR_BASE } from "../components/world/mansion-rooms";

const EYE = FLOOR_BASE + 1.7;

test("outside the mansion nothing is limited to doorways", () => {
  expect(openings(0, 3, 40)).toBeNull();
});

test("the entrance hall sees out through the front door; a windowed inner room only through windows", () => {
  const hall = openings(0, EYE, -12)!;
  expect(hall.some((g) => Math.abs(g.angle) < 0.05)).toBe(true); // due south, the front door
  expect(openings(-18, EYE, -24, true)!.length).toBeGreaterThanOrEqual(openings(-18, EYE, -24)!.length);
});

test("the house hides what is behind it only from ground level", () => {
  const shade = shadowOfHouse(0, 3, 40)!;
  expect(Math.abs(Math.abs(shade.angle) - Math.PI)).toBeLessThan(0.05); // due north
  expect(shade.half).toBeGreaterThan(0.5);
  expect(shadowOfHouse(0, 60, 40)).toBeNull();
});
