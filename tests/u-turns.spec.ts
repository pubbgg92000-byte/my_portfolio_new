import { expect, test } from "@playwright/test";
import { HILL_STOPS, HOME, newPilot, pilot, planRoute, ROADS, routeFor, type Stop } from "../components/world/car-route";
import { HILL_ROAD } from "../components/world/hill-road";
import { medianOpen, resolveCar, ringMiddle, SURFACE, U_TURNS, groundHeight, MEDIAN, RING } from "../components/world/layout";
import { newBody, STEP, stepDrive, worldFromLayout } from "../components/world/traffic-drive-physics";

// Pure logic: the openings in the ring road's divider, and the ways through them. No browser.
const on = (road: number, near: { x: number; z: number }, ahead: number): Stop => {
  const r = ROADS[road];
  let i = 0;
  for (let k = 1; k < r.n; k++) if (Math.hypot(r.x[k] - near.x, r.z[k] - near.z) < Math.hypot(r.x[i] - near.x, r.z[i] - near.z)) i = k;
  i += ahead;
  return { road, i, side: 0, x: r.x[i], z: r.z[i], heading: r.heading[i] };
};
function drive(from: { x: number; z: number; heading: number }, route: ReturnType<typeof routeFor>) {
  const b = newBody(from.x, from.z, from.heading), p = newPilot(route);
  let impact = 0, off = 0, t = 0, done = false;
  for (; t < 300 && !done; t += STEP * 2) {
    const input = pilot(p, b, STEP * 2, [], false);
    if (!input) { done = true; break; }
    for (let k = 0; k < 2; k++) stepDrive(b, input, STEP, worldFromLayout);
    impact = Math.max(impact, b.impact);
    const i = Math.round(p.at);
    off = Math.max(off, Math.hypot(route.x[i] - b.x, route.z[i] - b.z));
  }
  return { b, done, impact, off, t };
}

test("the divider is open at every marked place, solid between them, and drawn at the height it is walked on", () => {
  for (const u of U_TURNS) {
    const m = ringMiddle(u.x, u.z);
    const [x, z] = resolveCar(m.x, m.z, .95);
    expect(Math.hypot(x - m.x, z - m.z), `${u.id}: a car stands in the opening`).toBeLessThan(.01);
    expect(groundHeight(m.x, m.z, 0)).toBe(SURFACE.road);
  }
  let shut = 0;
  for (let a = 0; a < 360; a += 3) {
    const x = Math.sin(a * Math.PI / 180) * 200, z = Math.cos(a * Math.PI / 180) * 200, k = Math.min(RING.halfWidth / Math.abs(x || 1e-9), RING.halfDepth / Math.abs(z || 1e-9)), m = ringMiddle(x * k, z * k);
    if (medianOpen(m.x, m.z, 2) || Math.hypot(m.x - x * k, m.z - z * k) > 2) continue;
    const [rx, rz] = resolveCar(m.x, m.z, .95);
    expect(Math.hypot(rx - m.x, rz - m.z), `${a}`).toBeGreaterThan(MEDIAN.half); shut++;
  }
  expect(shut).toBeGreaterThan(60);
});

test("the car turns round at each opening, both ways, without touching the divider", () => {
  for (const u of U_TURNS) for (const road of [0, 1]) {
    const from = on(road, u, -45), to = on(1 - road, u, 45), route = planRoute(from, to), name = `${u.id} from ${ROADS[road].id}`;
    expect(route.n, `${name} is short`).toBeLessThan(130);
    const r = drive(from, route);
    expect(r.done, `${name} arrives`).toBe(true);
    expect(r.impact, `${name} hits nothing`).toBeLessThan(.3);
    expect(r.off, `${name} keeps to its line`).toBeLessThan(1.5);
    expect(Math.hypot(r.b.x - to.x, r.b.z - to.z)).toBeLessThan(2.5);
  }
});

test("the hill road is reached from both directions, and left into both", () => {
  const foot = HILL_ROAD[0];
  for (const road of [0, 1]) {
    const from = on(road, foot, -70), up = routeFor(from, HILL_STOPS[0]), r = drive(from, up);
    const straight = 70 + HILL_ROAD.reduce((n, p, i) => n + (i ? Math.hypot(p.x - HILL_ROAD[i - 1].x, p.z - HILL_ROAD[i - 1].z) : 0), 0);
    expect(up.n, `${ROADS[road].id}: no way round the island`).toBeLessThan(straight + 40);
    expect(r.done).toBe(true); expect(r.impact, `${ROADS[road].id} up`).toBeLessThan(.4);
    const to = on(road, foot, 70), down = routeFor(HILL_STOPS[0], to), d = drive(HILL_STOPS[0], down);
    expect(down.n).toBeLessThan(straight + 60);
    expect(d.done).toBe(true); expect(d.impact, `${ROADS[road].id} down`).toBeLessThan(.4);
  }
});

test("a turn is only made when it saves a real detour", () => {
  const near = on(0, U_TURNS[0], 30);
  for (const to of [on(0, U_TURNS[0], 60), HOME]) {
    const route = planRoute(near, to);
    for (let i = 1; i < route.n; i++) expect(Math.hypot(route.x[i] - route.x[i - 1], route.z[i] - route.z[i - 1])).toBeLessThan(2.2);
  }
  expect(planRoute(near, on(0, U_TURNS[0], 60)).n).toBeLessThan(35);
});
