import { expect, test } from "@playwright/test";
import { bayAt, BAYS, freeStop, HILL_STOPS, HOME, kerbNear, nearestStop, newPilot, onRoad, pilot, planRoute, remaining, ROADS, routeFor, routeTo, SPARE, stopsFor } from "../components/world/car-route";
import { carCircles, freeRowPlace, PORCH_CARS, setWhereabouts, whereabouts } from "../components/world/garage";
import { CIRCLE_OBSTACLES, PLACES, resolveCar } from "../components/world/layout";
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

test("from the hilltop the car stands in every bay, also in the one right after the hill road joins the ring", () => {
  let reversed = 0;
  for (const from of HILL_STOPS) for (const to of BAYS) {
    const r = ride(from, to), name = `${Math.round(from.z)} to ${Math.round(to.x)},${Math.round(to.z)}`;
    expect(r.done, `${name} arrives`).toBe(true);
    expect(Math.hypot(r.b.x - to.x, r.b.z - to.z), `${name} stops in the bay`).toBeLessThan(1.5);
    expect(angle(r.b.heading, to.heading), `${name} stands straight`).toBeLessThan(.2);
    expect(r.impact, `${name} hits nothing`).toBeLessThan(.5);
    const back = routeFor(from, to).back;
    if (back?.[back.length - 1]) reversed++;
  }
  // Only that one bay is too close to pull into forwards.
  expect(reversed).toBe(HILL_STOPS.length);
});

test("called from the hilltop to a kerb near the junction, the car comes the short way wherever on the hill road it starts", () => {
  // A call puts a car that is far away on its route, 60 m before the end: here that can be the last metres of the hill road.
  for (const x of [-60, -55, -48, -44, -41, -39, -35, -30, -25]) {
    const stop = nearestStop(x, -122.6), whole = routeFor(HILL_STOPS[0], stop);
    for (const left of [70, 65, 60, 55, 50]) {
      const i = whole.n - left, from = { x: whole.x[i], z: whole.z[i], heading: Math.atan2(whole.x[i + 1] - whole.x[i], whole.z[i + 1] - whole.z[i]) };
      const r = ride(from, stop), name = `${x}, ${left} m before the end`;
      expect(r.length, `${name}: no way round the ring`).toBeLessThan(120);
      expect(r.done, `${name} arrives`).toBe(true);
      expect(Math.hypot(r.b.x - stop.x, r.b.z - stop.z), `${name} stops in the bay`).toBeLessThan(1.6);
      expect(angle(r.b.heading, stop.heading), `${name} stands straight`).toBeLessThan(.2);
      expect(r.impact, `${name} hits nothing`).toBeLessThan(.5);
    }
  }
});

test("a called car comes to the painted bay when one is a few steps away", () => {
  for (const b of BAYS.filter((s) => s !== SPARE)) for (const along of [-6, 0, 6]) {
    const x = b.x + Math.sin(b.heading) * along, z = b.z + Math.cos(b.heading) * along;
    expect(BAYS, `${Math.round(x)},${Math.round(z)}`).toContain(kerbNear(x, z));
  }
  expect(kerbNear(0, -20)).toBe(HOME);
});

test("the car waits at the crossing on red and behind whatever stands on the road", () => {
  const south = stopsFor("beach")[0];
  const free = ride(HOME, south), held = ride(HOME, south, (t) => t < 40);
  expect(held.done).toBe(true);
  expect(held.t).toBeGreaterThan(Math.max(40, free.t));

  const b = newBody(HOME.x, HOME.z, HOME.heading), p = newPilot(planRoute(HOME, south));
  const i = 40, post = { x: p.route.x[i], z: p.route.z[i], radius: .5, vx: 0, vz: 0 };
  for (let t = 0; t < 11; t += STEP * 2) { const input = pilot(p, b, STEP * 2, [post], false)!; for (let k = 0; k < 2; k++) stepDrive(b, input, STEP, worldFromLayout); }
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
  // The mansion and the plaza are served by the bay outside the gate.
  for (const id of ["museum", "library", "plaza", "rooftop"]) expect(stopsFor(id), id).toEqual([HOME]);
});

test("no car that drives itself goes through the gate: only the way out of the row runs behind it", () => {
  const starts: Spot[] = [...BAYS, ...HILL_STOPS, ...PORCH_CARS];
  for (const a of starts) for (const b of [...BAYS, ...HILL_STOPS]) {
    if (Math.hypot(a.x - b.x, a.z - b.z) < 1) continue;
    const r = routeFor(a, b), row = PORCH_CARS.some((c) => c === a);
    for (let i = 0; i < r.n; i++) {
      const x = r.x[i], z = r.z[i];
      if (Math.abs(x) < 100 && Math.abs(z) < 65 && !row) throw new Error(`route from ${a.x},${a.z} is at ${x.toFixed(1)},${z.toFixed(1)}`);
      if (row && Math.abs(x) < 100 && z < 53 && Math.abs(z) < 65 && x < 24) throw new Error(`way out of the row is on the plaza at ${x.toFixed(1)},${z.toFixed(1)}`);
    }
  }
});

test("the turning circle and the turn out of both bays keep every wheel on the asphalt", () => {
  const beach = stopsFor("beach")[0];
  for (const from of [{ x: -2.4, z: 98, heading: Math.PI }, HOME, SPARE]) {
    const b = newBody(from.x, from.z, from.heading), p = newPilot(routeFor(from, beach));
    // A car that leaves the second place finds the first one taken.
    const parked = from === SPARE ? carCircles(HOME) : [];
    CIRCLE_OBSTACLES.push(...parked);
    try {
      let impact = 0;
      for (let t = 0; t < 40 && !(t > 4 && b.z > 97); t += STEP * 2) {
        const input = pilot(p, b, STEP * 2, [], false)!;
        for (let k = 0; k < 2; k++) stepDrive(b, input, STEP, worldFromLayout);
        impact = Math.max(impact, b.impact);
        const s = Math.sin(b.heading), c = Math.cos(b.heading);
        for (const side of [.85, -.85]) for (const along of [1.35, -1.35]) {
          const x = b.x + s * along + c * side, z = b.z + c * along - s * side;
          expect(Math.abs(x) < 5 || !!bayAt(x, z), `wheel at ${x.toFixed(2)},${z.toFixed(2)}`).toBe(true);
          expect(z).toBeGreaterThan(65);
        }
      }
      expect(b.z).toBeGreaterThan(95);
      expect(impact).toBeLessThan(.3);
    } finally { for (const o of parked) CIRCLE_OBSTACLES.splice(CIRCLE_OBSTACLES.indexOf(o), 1); }
  }
});

test("two of the visitor's cars never share a place", () => {
  expect(freeStop(HOME, [])).toBe(HOME);
  expect(freeStop(HOME, [HOME])).toBe(SPARE);
  const third = freeStop(HOME, [HOME, SPARE]);
  expect(Math.min(...[HOME, SPARE].map((s) => Math.hypot(third.x - s.x, third.z - s.z)))).toBeGreaterThan(5.5);
  expect(ride(HOME, third).done).toBe(true);
  const r = ride(stopsFor("beach")[0], SPARE);
  expect(r.done).toBe(true);
  expect(Math.hypot(r.b.x - SPARE.x, r.b.z - SPARE.z)).toBeLessThan(2.2);
  // Left on the plaza, a car goes back to its own place in the row, or to an empty one if that is taken.
  const own = PORCH_CARS[1], was = { ...whereabouts(own.id)! };
  setWhereabouts(own.id, { x: 0, z: 40, heading: 0 });
  expect(freeRowPlace(own.id)).toMatchObject({ x: own.x, z: own.z });
  expect(freeRowPlace("ev-coupe-suv")).toMatchObject({ x: own.x, z: own.z });
  setWhereabouts(own.id, was);
  expect(freeRowPlace("ev-coupe-suv")).toBeNull();
});
