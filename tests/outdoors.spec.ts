import { expect, test } from "@playwright/test";
import { EVERYWHERE, openings, seen, shadowOfHouse } from "../components/world/outdoors";
import { Mesh, PlaneGeometry } from "three";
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

test("in the front doorway the whole street is in sight, but not the garden behind the walls", () => {
  const sees = (gaps: { angle: number; half: number }[], a: number) => gaps.some((g) => Math.abs(Math.atan2(Math.sin(a - g.angle), Math.cos(a - g.angle))) < g.half);
  for (const z of [-6.6, -7.1, -7.6]) {
    const gaps = openings(-1, EYE, z)!;
    expect(gaps, `standing at ${z}`).not.toBeNull();
    for (const a of z > -7 ? [-1.5, -.7, 0, .8, 1.5] : [-.7, 0, .8]) expect(sees(gaps, a), `towards ${a} from ${z}`).toBe(true);
    expect(sees(gaps, Math.atan2(63 + 1, -87 - z)), "the pavilion").toBe(false);
  }
});

test("rain and lamp light show behind the house, where a small thing in front of it does not", () => {
  const thing = new Mesh(new PlaneGeometry(1, 1)), at = [-60, 1.8, -112] as const, house = shadowOfHouse(...at);
  thing.geometry.computeBoundingSphere();
  expect(seen(thing, [], house, ...at)).toBe(false);
  thing.userData = EVERYWHERE;
  expect(seen(thing, [], house, ...at)).toBe(true);
});
