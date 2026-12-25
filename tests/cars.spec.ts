import { expect, test } from "@playwright/test";
import { boardingPoints, carCircles, CAR_SPECS, doorZone, drivewayFrom, PORCH_CARS, SHAPES, SIT_HIP } from "../components/world/garage";
import { newPilot, pilot, porchBay, remaining, routeFor, stopsFor } from "../components/world/car-route";
import { CIRCLE_OBSTACLES, LOGGIA, PORTICO, resolvePosition, STEPS } from "../components/world/layout";
import { HILL_ROAD } from "../components/world/hill-road";
import { exitBeside, MAX_GRADE, newBody, STEP, stepDrive, worldFromLayout, type World } from "../components/world/traffic-drive-physics";
import { buildLuxury } from "../components/world/traffic-vehicles";

// Pure logic: no browser, no WebGL.
test.skip(({ isMobile }) => !!isMobile, "logic only");

test("seats, eyes and the wheel sit inside the cabin of every car, with room to spare", () => {
  for (const spec of CAR_SPECS) {
    const s = SHAPES[spec.id], [hx, hy, hz] = spec.seatDriver, [ex, ey, ez] = spec.eyeDriver, name = spec.id;
    expect(hx, `${name} drives on the right`).toBeLessThan(0);
    expect(spec.seatPassenger![0], name).toBeCloseTo(-hx, 5);
    expect(Math.abs(hx) + .3, `${name} seat inside the doors`).toBeLessThan(s.width / 2 - .1);
    expect(spec.roofDriver, `${name} head room`).toBeGreaterThanOrEqual(.92);
    if (!s.open) expect(hy + spec.roofDriver, name).toBeLessThanOrEqual(spec.height);
    if (!s.open) {
      expect(ey, `${name} eye below the lining`).toBeLessThan(hy + spec.roofDriver - .12);
      // Distance from the eye to the windscreen line in the side view.
      const ax = s.gFrontBase, ay = s.belt, bx = s.gFrontTop, by = s.roof, len = Math.hypot(bx - ax, by - ay);
      const d = Math.abs((bx - ax) * (ay - ey) - (ax - ez) * (by - ay)) / len;
      expect(d, `${name} eye from the windscreen`).toBeGreaterThan(.12);
    }
    expect(s.width / 2 - Math.abs(ex), `${name} eye from the side glass`).toBeGreaterThan(.12);
    // The steering wheel: in front of the driver, its lower edge above the knees, on the driver's line.
    const [wx, wy, wz] = spec.steering.at;
    expect(wz - hz).toBeGreaterThan(.5);
    expect(wy - .19 * Math.cos(spec.steering.tilt) - hy).toBeGreaterThan(.25);
    expect(wx).toBeCloseTo(hx, 5);
    // Getting in: the head passes under the side rail at the doorway.
    const bp = boardingPoints(spec);
    expect(Math.abs(bp.outside.x)).toBeGreaterThan(s.width / 2);
    if (!s.open) expect(bp.doorway.y + SIT_HIP + bp.head, `${name} doorway`).toBeLessThanOrEqual(s.roof - .1 + .02);
    const z = doorZone(s);
    expect(hz).toBeGreaterThan(z.back); expect(hz).toBeLessThan(z.front);
  }
});

test("each built car stays within its triangle share and has doors and a steering wheel of its own", () => {
  let total = 0;
  for (const spec of CAR_SPECS) {
    const { baked, triangles } = buildLuxury(spec);
    total += triangles;
    expect(triangles, spec.id).toBeLessThan(15000);
    expect(baked.doors).toHaveLength(2);
    expect(baked.steering).toBeTruthy();
    expect(baked.wheels).toHaveLength(4);
  }
  expect(total).toBeLessThan(60000);
});

const rect = (c: { x: number; z: number; heading: number }, w: number, l: number, grow = 0) => ({ x0: c.x - w / 2 - grow, x1: c.x + w / 2 + grow, z0: c.z - l / 2 - grow, z1: c.z + l / 2 + grow });
const overlap = (a: ReturnType<typeof rect>, b: ReturnType<typeof rect>) => a.x0 < b.x1 && a.x1 > b.x0 && a.z0 < b.z1 && a.z1 > b.z0;
const clearOf = (x: number, z: number, r: number) => { const [rx, rz] = resolvePosition(x, z, r); return Math.hypot(rx - x, rz - z) < .01; };

test("the four cars stand apart, clear of the steps, doors and columns, with room to walk between them", () => {
  const rects = PORCH_CARS.map((c) => rect(c, SHAPES[c.id].width, SHAPES[c.id].length));
  for (let i = 0; i < rects.length; i++) for (let j = i + 1; j < rects.length; j++) expect(overlap(rect(PORCH_CARS[i], SHAPES[PORCH_CARS[i].id].width, SHAPES[PORCH_CARS[i].id].length, 1.1), rects[j])).toBe(false);
  const fixed = [
    { x0: -STEPS.front.half - 1.5, x1: STEPS.front.half + 1.5, z0: 0, z1: STEPS.front.run + 3 },
    ...PORTICO.map((x) => ({ x0: x - 1, x1: x + 1, z0: -3, z1: -.8 })),
    ...LOGGIA.x.flatMap((x) => [-x, x].map((a) => ({ x0: a - 1, x1: a + 1, z0: -4.3, z1: -2.5 }))),
  ];
  for (const r of rects) for (const f of fixed) expect(overlap(r, f)).toBe(false);
  // With the cars as obstacles, a body still gets between them, beside each driver's door, and from the row to the steps.
  const mine = PORCH_CARS.flatMap((c) => carCircles(c));
  CIRCLE_OBSTACLES.push(...mine);
  try {
    for (const c of PORCH_CARS) {
      const half = SHAPES[c.id].width / 2;
      expect(clearOf(c.x - half - .7, c.z, .45), `${c.id} driver's door`).toBe(true);
    }
    for (let i = 0; i < PORCH_CARS.length - 1; i++) expect(clearOf((PORCH_CARS[i].x + PORCH_CARS[i + 1].x) / 2, 6.8, .45)).toBe(true);
    let at = [PORCH_CARS[0].x - 2.3, 6.8], reached = false;
    for (let k = 0; k < 400 && !reached; k++) {
      const goal = at[1] < 13.5 ? [at[0], 13.5] : [4, 13.5];
      const d = Math.hypot(goal[0] - at[0], goal[1] - at[1]);
      const next = d < .2 ? goal : [at[0] + (goal[0] - at[0]) / d * .2, at[1] + (goal[1] - at[1]) / d * .2];
      const [rx, rz] = resolvePosition(next[0], next[1], .45);
      expect(Math.hypot(rx - next[0], rz - next[1]), `walking to the steps at ${at}`).toBeLessThan(.01);
      at = next; reached = Math.hypot(4 - at[0], 13.5 - at[1]) < .3;
    }
    expect(reached).toBe(true);
  } finally { for (const o of mine) CIRCLE_OBSTACLES.splice(CIRCLE_OBSTACLES.indexOf(o), 1); }
});

test("the driveway keeps off the plaza and every car drives out of its bay to the ring road without touching anything", () => {
  const stop = stopsFor("beach")[0];
  for (const bay of PORCH_CARS) {
    for (const [x, z] of drivewayFrom(bay)) {
      if (x > 12) expect(Math.hypot(x, z - 30), "plaza").toBeGreaterThan(27); // the last metres are the avenue carriageway itself
      expect(Math.abs(x) <= 30 && z >= 6 && z <= 22, `forecourt crowd at ${x},${z}`).toBe(false);
    }
    expect(porchBay(bay)).toBeTruthy();
    const others = PORCH_CARS.filter((c) => c !== bay).flatMap((c) => carCircles(c));
    CIRCLE_OBSTACLES.push(...others);
    try {
      const route = routeFor(bay, stop), b = newBody(bay.x, bay.z, bay.heading), p = newPilot(route);
      let impact = 0, t = 0, done = false, hitAt = "";
      for (; t < 400 && !done; t += STEP * 2) {
        const input = pilot(p, b, STEP * 2, [], false);
        if (!input) { done = true; break; }
        for (let k = 0; k < 2; k++) stepDrive(b, input, STEP, worldFromLayout);
        if (b.impact > .5 && impact <= .5) hitAt = `${b.x.toFixed(1)},${b.z.toFixed(1)} at ${p.at}`;
        impact = Math.max(impact, b.impact);
      }
      expect(done, `${bay.id} arrives; stuck at ${b.x.toFixed(1)},${b.z.toFixed(1)} v ${b.vf.toFixed(1)} at ${p.at} of ${route.n}`).toBe(true);
      expect(impact, `${bay.id} hits nothing (first at ${hitAt})`).toBeLessThan(.5);
      expect(Math.hypot(b.x - stop.x, b.z - stop.z), bay.id).toBeLessThan(2.5);
      expect(remaining(p)).toBeLessThan(2);
    } finally { for (const o of others) CIRCLE_OBSTACLES.splice(CIRCLE_OBSTACLES.indexOf(o), 1); }
  }
});

test("getting out puts the visitor on clear ground beside the driver's door", () => {
  for (const bay of PORCH_CARS) {
    const spot = exitBeside(bay, -1), s = SHAPES[bay.id];
    expect(clearOf(spot.x, spot.z, .45)).toBe(true);
    const dx = spot.x - bay.x;
    expect(dx).toBeLessThan(-s.width / 2); // the right-hand side of a car that faces +Z is -X
    expect(dx).toBeGreaterThan(-s.width / 2 - 1.2);
    expect(Math.abs(spot.z - bay.z)).toBeLessThan(.5);
  }
});

const slope = (grade: number): World => ({ resolve: (x, z) => [x, z], blocked: () => false, grade: () => grade });
function climb(world: World, seconds = 25) {
  const b = newBody(0, 0, 0);
  for (let i = 0; i < seconds / STEP; i++) stepDrive(b, { throttle: 1, steer: 0, handbrake: false }, STEP, world);
  return b;
}
test("the car climbs a 12 % slope in a straight line, and stalls on a 40 % one", () => {
  const up = climb(slope(.12)), flat = climb(slope(0)), steep = climb(slope(.4));
  expect(up.vf).toBeGreaterThan(8);
  expect(up.vf).toBeLessThan(flat.vf);
  expect(Math.abs(up.x)).toBeLessThan(.01);
  expect(MAX_GRADE).toBeGreaterThan(.3);
  expect(steep.vf).toBeLessThan(1);
});

test("on flat ground a run gives exactly the numbers it gave before the hills", () => {
  const b = newBody(0, 100, 0);
  for (let i = 0; i < 120 * 14; i++) {
    const t = i / 120;
    stepDrive(b, { throttle: t < 8 ? 1 : -.5, steer: t > 3 && t < 6 ? .6 : t > 6 && t < 7 ? -.5 : 0, handbrake: t > 9 && t < 9.5 }, STEP, worldFromLayout);
  }
  expect(b.x).toBeCloseTo(-10.725040904777737, 9);
  expect(b.z).toBeCloseTo(167.76905974417969, 9);
  expect(b.heading).toBeCloseTo(-0.684080895156503, 9);
  expect(b.vf).toBeCloseTo(-7.313348834997763, 9);
});

test("a road up a hill is driven to its bay, and with no road nothing is offered", () => {
  expect(HILL_ROAD.length).toBe(0);
  expect(stopsFor("observatory")).toBeTruthy();
  const road = HILL_ROAD as unknown as { x: number; y: number; z: number }[];
  // A made-up road leaving the west side of the ring and climbing 8 m over 60 m.
  for (let i = 0; i <= 30; i++) road.push({ x: -126 - i * 2, y: i * .27, z: 0 });
  try {
    const stop = { road: -1, i: 0, side: 0, x: -186, z: 6, heading: 0 };
    const route = routeFor(newBody(0, 100, 0), stop);
    expect(route.n).toBeGreaterThan(100);
    expect(Math.hypot(route.x[route.n - 1] - stop.x, route.z[route.n - 1] - stop.z)).toBeLessThan(.5);
    const idx = route.x.findIndex((x) => x < -140);
    expect(idx).toBeGreaterThan(0);
  } finally { road.length = 0; }
});
