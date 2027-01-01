import { expect, test } from "@playwright/test";
import { centre, CITY_END, heading, journey, onRoad, LEGS, skyAt, STOPS } from "../components/site/drive/route";

test("the car only moves forward, slows at every stop and never jumps", () => {
  let before = journey(0);
  for (let at = .01; at <= STOPS.length - 1; at += .01) {
    const now = journey(at);
    expect(now.z, at.toFixed(2)).toBeGreaterThanOrEqual(before.z);
    expect(now.z - before.z, at.toFixed(2)).toBeLessThan(5);
    expect(Math.abs(now.hold - before.hold), at.toFixed(2)).toBeLessThan(.09);
    before = now;
  }
  STOPS.forEach(({ z }, i) => { expect(journey(i).z).toBeCloseTo(z); expect(journey(i).hold).toBe(1); });
});

test("every leg has its own camera, never the same twice in a row", () => {
  expect(LEGS).toHaveLength(STOPS.length - 1);
  LEGS.slice(1).forEach((shot, i) => expect(shot, `${i}`).not.toBe(LEGS[i]));
});

test("the road bends gently and is straight on the bridge", () => {
  for (let z = -100; z < 245; z += 5) expect(centre(z)).toBeCloseTo(0);
  for (let z = 245; z < 1400; z += 2) expect(Math.abs(heading(z + 2) - heading(z)), `${z}`).toBeLessThan(.03);
  const [x, z] = onRoad(500, 7), [mx, mz] = onRoad(500, 0);
  expect(Math.hypot(x - mx, z - mz)).toBeCloseTo(7);
});

test("night falls in town and the sun is up at the last stop", () => {
  expect(skyAt(600).night).toBeGreaterThan(.7);
  expect(skyAt(STOPS.at(-1)!.z).night).toBe(0);
  for (let z = 0; z < 1300; z += 5) expect(Math.abs(skyAt(z + 5).night - skyAt(z).night), `${z}`).toBeLessThan(.08);
  expect(STOPS.filter(({ kind }) => kind === "board").every(({ z }) => z + 30 < CITY_END)).toBe(true);
});
