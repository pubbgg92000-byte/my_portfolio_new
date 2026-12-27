import { expect, test } from "@playwright/test";
import { computeSky } from "../components/world/env-state";
import { remember, type Trail, TRAIL } from "../components/world/traffic-trail";

test.beforeEach(({}, info) => { test.skip(info.project.name !== "desktop", "Pure maths; once is enough."); });

const at = (hour: number) => { const s = computeSky(hour, "clear"); return { blue: s.blue, golden: s.golden, night: s.night, horizon: s.horizon.clone(), zenith: s.zenith.clone() }; };

test("the blue hour follows the sunset and is over by night", () => {
  const sunset = at(17.7), blue = at(18.5), night = at(20.5), noon = at(12);
  expect(sunset.golden).toBeGreaterThan(.8);
  expect(sunset.blue).toBeLessThan(.05);
  expect(sunset.horizon.r).toBeGreaterThan(sunset.horizon.b);
  expect(blue.blue).toBeGreaterThan(.95);
  expect(blue.golden).toBeLessThan(.05);
  // Blue, not mauve: more blue than green, and more green than red, overhead and along the horizon.
  for (const c of [blue.horizon, blue.zenith]) { expect(c.b).toBeGreaterThan(c.g * 1.3); expect(c.g).toBeGreaterThan(c.r); }
  expect(blue.night).toBeGreaterThan(.5); // lamps and offices are lit
  expect(night.blue).toBeLessThan(.01);
  expect(noon.blue).toBeLessThan(.001);
});

test("dawn has its blue hour too", () => { expect(at(5.5).blue).toBeGreaterThan(.95); });

test("a light trail follows the car and starts again after a jump", () => {
  const trail: Trail = { x: new Float32Array(TRAIL.pieces), z: new Float32Array(TRAIL.pieces), n: 0 };
  for (let d = 0; d <= 100; d += .15) remember(trail, d, 0);
  expect(trail.n).toBe(TRAIL.pieces);
  for (let i = 1; i < trail.n; i++) {
    const gap = trail.x[i - 1] - trail.x[i];
    expect(gap).toBeGreaterThanOrEqual(TRAIL.step - .001);
    expect(gap).toBeLessThan(TRAIL.step + .2);
  }
  remember(trail, trail.x[0] + 1, 0);
  expect(100 - trail.x[0]).toBeLessThan(TRAIL.step + .2); // a small move adds nothing
  remember(trail, -80, 40);
  expect(trail.n).toBe(1);
  expect(trail.x[0]).toBe(-80);
});
