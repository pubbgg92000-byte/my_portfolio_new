import { expect, test } from "@playwright/test";
import { HILL_STOPS, HOME, routeFor } from "../components/world/car-route";
import { BLINK, newLever, routeSignal } from "../components/world/indicators";

test.beforeEach(({}, info) => { test.skip(info.project.name === "mobile", "logic only"); });

test("the lamps blink, slower than three times a second, and stop with the lever", () => {
  const lever = newLever();
  lever.press(1);
  let switches = 0;
  for (let t = 0; t < 6; t += 1 / 60) if (lever.step(1 / 60, 0, true)) switches++;
  expect(switches).toBeGreaterThan(12); expect(switches / 2 / 6).toBeLessThan(3); expect(BLINK * 2).toBeGreaterThan(1 / 3);
  lever.press(1); lever.step(1 / 60, 0, true);
  expect(lever.side).toBe(0); expect(lever.lit).toBe(false);
});

test("the lever goes back once the turn it was set for is over, and only then", () => {
  const lever = newLever();
  lever.press(-1);
  for (let t = 0; t < 1.5; t += 1 / 60) lever.step(1 / 60, -.6, true); // the wrong way
  expect(lever.side).toBe(-1);
  for (let t = 0; t < 1.5; t += 1 / 60) { lever.step(1 / 60, .6, true); expect(lever.side).toBe(-1); }
  lever.step(1 / 60, 0, true);
  expect(lever.side).toBe(0);
});

test("the autopilot signals before it turns off, and not along the road", () => {
  const route = routeFor(HOME, HILL_STOPS[0]), sides = Array.from({ length: route.n }, (_, i) => routeSignal(route, i));
  expect(sides).toContain(1); expect(sides).toContain(-1);
  expect(sides.filter(Boolean).length / route.n).toBeLessThan(.35);
});
