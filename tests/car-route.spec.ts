import { expect, test } from "@playwright/test";
import { BAYS, HOME, newPilot, onRoad, pilot, planRoute, remaining, ROADS, routeFor, routeTo, stopsFor } from "../components/world/car-route";
import { PLACES, resolveCar } from "../components/world/layout";
import { newBody, STEP, stepDrive, worldFromLayout } from "../components/world/traffic-drive-physics";

// Pure logic: no browser, no WebGL.
type Spot = { x: number; z: number; heading: number };
const angle = (a: number, b: number) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));

function ride(from: Spot, to: (typeof BAYS)[number], hold: (t: number) => boolean = () => false) {
  const b = newBody(from.x, from.z, from.heading), p = newPilot(routeFor(from, to));
  let impact = 0, off = 0, t = 0, done = false;
  for (; t < 300 && !done; t += STEP * 2) {
    const input = pilot(p, b, STEP * 2, [], hold(t));
    if (!input) { done = true; break; }
    for (let k = 0; k < 2; k++) stepDrive(b, input, STEP, worldFromLayout);
    impact = Math.max(impact, b.impact);
    const i = Math.round(p.at);
    off = Math.max(off, Math.hypot(p.route.x[i] - b.x, p.route.z[i] - b.z));
  }
  return { b, t, done, impact, off, length: p.route.n, left: remaining(p) };
}

test("every bay is clear of walls and off the traffic lanes", () => {
  for (const s of BAYS) {
    const [x, z] = resolveCar(s.x, s.z, 1);
    expect(Math.hypot(x - s.x, z - s.z)).toBeLessThan(.02);
    for (const r of ROADS) {
      const least = Math.min(...r.x.map((rx, i) => Math.hypot(rx - s.x, r.z[i] - s.z)));
      expect(least).toBeGreaterThan(3.1); // traffic stops for a car within 3 m of its lane
    }
  }
  expect(onRoad(HOME)).toBe(true);
});

test("the car drives itself from its bay to every place and back without touching anything", () => {
  const stops = [...new Set(PLACES.flatMap((p) => stopsFor(p.id)))];
  expect(stops.length).toBeGreaterThan(8);
  for (const stop of stops) for (const [a, b] of [[HOME, stop], [stop, HOME]] as const) {
    if (a === b) continue;
    const r = ride(a, b), name = `${Math.round(a.x)},${Math.round(a.z)} to ${Math.round(b.x)},${Math.round(b.z)}`;
    expect(r.done, `${name} arrives`).toBe(true);
    expect(Math.hypot(r.b.x - b.x, r.b.z - b.z), `${name} stops in the bay`).toBeLessThan(2.2);
    expect(angle(r.b.heading, b.heading), `${name} stands straight`).toBeLessThan(.2);
    expect(r.impact, `${name} hits nothing`).toBeLessThan(.5);
    // A lane is 4.8 m wide and the car 1.9 m. The hill road has one carriageway and its car park is wider than the car.
    const hill = a.road < 0 || b.road < 0;
    expect(r.off, `${name} stays on its lane`).toBeLessThan(hill ? 2.2 : 1.45);
    expect(r.t, `${name} takes`).toBeLessThan(hill ? 200 : 120);
  }
});

test("the car waits at the crossing on red and behind whatever stands on the road", () => {
  const south = stopsFor("beach")[0];
  const free = ride(HOME, south), held = ride(HOME, south, (t) => t < 40);
  expect(held.done).toBe(true);
  expect(held.t).toBeGreaterThan(Math.max(40, free.t));

  const b = newBody(HOME.x, HOME.z, HOME.heading), p = newPilot(planRoute(HOME, stopsFor("museum")[0]));
  const i = 14, post = { x: p.route.x[i], z: p.route.z[i], radius: .5, vx: 0, vz: 0 };
  for (let t = 0; t < 4.5; t += STEP * 2) { const input = pilot(p, b, STEP * 2, [post], false)!; for (let k = 0; k < 2; k++) stepDrive(b, input, STEP, worldFromLayout); }
  expect(Math.hypot(b.x - post.x, b.z - post.z)).toBeGreaterThan(2);
  expect(b.vf).toBeLessThan(.6);
});

test("the ride picks a stop near the place and never goes further than once round the ring", () => {
  for (const place of PLACES) {
    const { stop, route } = routeTo(place.id, HOME);
    expect(stopsFor(place.id)).toContain(stop);
    expect(route.n, place.id).toBeLessThan(1000);
    expect(route.limit[route.n - 1]).toBe(0);
  }
  // From inside the mansion the car waits in front of the steps.
  const front = stopsFor("museum")[0];
  expect(Math.abs(front.x)).toBeLessThan(2);
  expect(front.z).toBeLessThan(18);
});
