import { expect, test } from "@playwright/test";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { ALL_SPECS, blocksEntrance, boardingPoints, carCircles, CAR_SPECS, drivewayFrom, forecourtMesh, headroom, HOME_CAR, MODEL_URLS, OPEN_CARS, PORCH_CARS, SIT_HIP, specOf } from "../components/world/garage";
import { bayAt, HILL_STOPS, HOME, newPilot, pilot, porchBay, remaining, routeFor, stopsFor, type Stop } from "../components/world/car-route";
import { CIRCLE_OBSTACLES, LOGGIA, MARKET_WALLS, pavedHeight, PORTICO, resolvePosition, STEPS, SURFACE } from "../components/world/layout";
import { HILL_PARKING, HILL_ROAD, HILL_TURN, padCut } from "../components/world/hill-road";
import { exitBeside, MAX_GRADE, newBody, STEP, stepDrive, worldFromLayout, type World } from "../components/world/traffic-drive-physics";
import { buildLuxury } from "../components/world/traffic-vehicles";

// Pure logic: no browser, no WebGL.
test.skip(({ isMobile }) => !!isMobile, "logic only");

const dir = (name: string) => join(process.cwd(), "public/models/vehicles", name);
const json = (id: string) => JSON.parse(readFileSync(dir(`${id}-v1.json`), "utf8"));

test("every car spec equals the JSON written with its model, and the light models exist", () => {
  expect(CAR_SPECS.map((c) => c.id)).toEqual(["ev-coupe-suv", "grand-tourer", "saloon", "roadster"]);
  for (const spec of CAR_SPECS) {
    const j = json(spec.id);
    for (const k of ["id", "name", "electric", "length", "width", "height", "wheelbase", "track", "wheelRadius", "seatDriver", "seatPassenger", "eyeDriver", "steering", "roofDriver", "roofPassenger", "triangles"] as const) expect(spec[k], `${spec.id}.${k}`).toEqual(j[k]);
    expect(spec.doorFl.hinge).toEqual(j.doorFl.hinge); expect(spec.doorFr.hinge).toEqual(j.doorFr.hinge);
    expect(spec.url).toBe(MODEL_URLS[spec.id].full);
    for (const url of [MODEL_URLS[spec.id].full, MODEL_URLS[spec.id].lod, MODEL_URLS[spec.id].far!]) expect(existsSync(join(process.cwd(), "public", url)), url).toBe(true);
    expect(MODEL_URLS[spec.id].lod).toBe(j.lod.url); expect(MODEL_URLS[spec.id].far).toBe(j.far.url);
  }
  // The row in triangles: three light models and the concept car on a desktop, the far ones on a phone.
  const lod = CAR_SPECS.slice(1).reduce((n, c) => n + json(c.id).lod.triangles, 0), far = CAR_SPECS.slice(1).reduce((n, c) => n + json(c.id).far.triangles, 0);
  expect(lod).toBeLessThan(8000); expect(far).toBeLessThan(3000);
});

test("the cars have their own colours, none of them red like the concept car", () => {
  const colours = CAR_SPECS.map((c) => c.paint);
  expect(new Set(colours).size).toBe(colours.length);
  for (const c of colours) { const n = parseInt(c.slice(1), 16), r = n >> 16, g = (n >> 8) & 255, b = n & 255; expect(r > g * 1.6 && r > b * 1.6, c).toBe(false); }
});

test("no driver's head comes out through a roof, in the concept car either", () => {
  for (const spec of ALL_SPECS) {
    if (OPEN_CARS.has(spec.id)) continue;
    const seat = boardingPoints(spec).seat;
    expect(seat.y + SIT_HIP + boardingPoints(spec).head, spec.id).toBeLessThan(spec.roofDriver - .03);
    expect(spec.eyeDriver[1], `${spec.id} eyes`).toBeLessThan(spec.roofDriver - .12);
    expect(spec.roofDriver, `${spec.id} lining`).toBeLessThan(spec.height);
  }
});

test("seats, eyes and the wheel sit inside the cabin of every car, with room to spare", () => {
  for (const spec of CAR_SPECS) {
    const [hx, hy, hz] = spec.seatDriver, [ex, ey] = spec.eyeDriver, name = spec.id, open = OPEN_CARS.has(spec.id);
    expect(hx, `${name} drives on the right`).toBeLessThan(0);
    expect(spec.seatPassenger![0], name).toBeCloseTo(-hx, 5);
    expect(Math.abs(hx) + .3, `${name} seat inside the doors`).toBeLessThan(spec.width / 2 - .1);
    if (!open) {
      expect(spec.roofDriver - hy, `${name} head room`).toBeGreaterThanOrEqual(.92);
      expect(spec.roofPassenger - spec.seatPassenger![1], `${name} passenger head room`).toBeGreaterThanOrEqual(.92);
      expect(spec.roofDriver, name).toBeLessThanOrEqual(spec.height);
      expect(ey, `${name} eye below the lining`).toBeLessThan(spec.roofDriver - .12);
    }
    expect(headroom(spec)).toBe(open ? 9 : spec.roofPassenger - spec.seatPassenger![1]);
    expect(spec.width / 2 - Math.abs(ex), `${name} eye from the side glass`).toBeGreaterThan(.12);
    // The steering wheel: in front of the driver, its lower edge above the knees, on the driver's line.
    const [wx, wy, wz] = spec.steering.at;
    expect(wz - hz).toBeGreaterThan(.45);
    expect(wy - .19 * Math.cos(spec.steering.tilt) - hy).toBeGreaterThan(.2);
    expect(wx).toBeCloseTo(hx, 5);
    // Getting in: the head passes under the side rail at the doorway.
    const bp = boardingPoints(spec);
    expect(Math.abs(bp.outside.x)).toBeGreaterThan(spec.width / 2);
    if (!open) expect(bp.doorway.y + SIT_HIP + bp.head, `${name} doorway`).toBeLessThanOrEqual(spec.roofDriver);
    // The doors hinge at the front edge on their own side.
    expect(spec.doorFr.hinge[0]).toBeLessThan(0); expect(spec.doorFl.hinge[0]).toBeGreaterThan(0);
  }
});

test("each built fallback car stays within its triangle share and has doors and a steering wheel of its own", () => {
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

test("the visitor's car waits in its marked bay beside the road, and the concept car takes its place in the row", () => {
  const suv = specOf(HOME_CAR);
  expect(HOME_CAR).toBe("ev-coupe-suv");
  expect(bayAt(HOME.x, HOME.z), "HOME is a marked bay").toBeTruthy();
  expect(Math.abs(HOME.x) - suv.width / 2, "clear of the 10 m carriageway").toBeGreaterThanOrEqual(5);
  expect(blocksEntrance(HOME.x, HOME.z)).toBe(false);
  expect(PORCH_CARS.map((c) => c.id)).toEqual(["concept", "grand-tourer", "saloon", "roadster"]);
  for (const c of PORCH_CARS) expect(blocksEntrance(c.x, c.z), c.id).toBe(false);
  // What does block it: the middle of the avenue, the plaza drive and the front of the steps.
  expect(blocksEntrance(0, 90)).toBe(true); expect(blocksEntrance(0, 16)).toBe(true); expect(blocksEntrance(-8, 12)).toBe(true);
});

const rect = (c: { x: number; z: number; heading: number }, w: number, l: number, grow = 0) => ({ x0: c.x - w / 2 - grow, x1: c.x + w / 2 + grow, z0: c.z - l / 2 - grow, z1: c.z + l / 2 + grow });
const overlap = (a: ReturnType<typeof rect>, b: ReturnType<typeof rect>) => a.x0 < b.x1 && a.x1 > b.x0 && a.z0 < b.z1 && a.z1 > b.z0;
const clearOf = (x: number, z: number, r: number) => { const [rx, rz] = resolvePosition(x, z, r); return Math.hypot(rx - x, rz - z) < .01; };

test("the four cars stand apart, clear of the steps, doors and columns, with room to walk between them", () => {
  const rects = PORCH_CARS.map((c) => rect(c, specOf(c.id).width, specOf(c.id).length));
  for (let i = 0; i < rects.length; i++) for (let j = i + 1; j < rects.length; j++) expect(overlap(rect(PORCH_CARS[i], specOf(PORCH_CARS[i].id).width, specOf(PORCH_CARS[i].id).length, 1.1), rects[j])).toBe(false);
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
      const half = specOf(c.id).width / 2;
      expect(clearOf(c.x - half - .7, c.z, .45), `${c.id} driver's door`).toBe(true);
    }
    for (let i = 0; i < PORCH_CARS.length - 1; i++) expect(clearOf((PORCH_CARS[i].x + PORCH_CARS[i + 1].x) / 2, 6.8, .45)).toBe(true);
    let at = [PORCH_CARS[0].x - 2.3, 6.8], reached = false;
    for (let k = 0; k < 400 && !reached; k++) {
      const goal = at[1] < 13.5 ? [at[0], 13.5] : [4, 13.5];
      const d = Math.hypot(goal[0] - at[0], goal[1] - at[1]);
      const next = d < .2 ? goal : [at[0] + (goal[0] - at[0]) / d * .2, at[1] + (goal[1] - at[1]) / d * .2];
      const [rx, rz] = resolvePosition(next[0], next[1], .45);
      // A lamp post may push the visitor aside by a hair: walking on from where they ended up still has to arrive.
      expect(Math.hypot(rx - next[0], rz - next[1]), `walking to the steps at ${at}`).toBeLessThan(.1);
      at = [rx, rz]; reached = Math.hypot(4 - at[0], 13.5 - at[1]) < .3;
    }
    expect(reached).toBe(true);
  } finally { for (const o of mine) CIRCLE_OBSTACLES.splice(CIRCLE_OBSTACLES.indexOf(o), 1); }
});

test("the forecourt paving faces up everywhere, and the driveway is one strip without notches", () => {
  const { position, color, way } = forecourtMesh();
  expect(position.length % 9).toBe(0);
  expect(color.length).toBe(position.length);
  let up = 0;
  const strip: { ax: number; az: number; bx: number; bz: number; cx: number; cz: number }[] = [];
  for (let i = 0; i < position.length; i += 9) {
    const [ax, ay, az, bx, by, bz, cx, cy, cz] = position.slice(i, i + 9);
    // Nearly flat, a few centimetres over the ground, and above whatever pavers it covers: at the same height the two flicker through each other.
    expect(Math.min(ay, by, cy) > 0 && Math.max(ay, by, cy) < .09 && Math.max(ay, by, cy) - Math.min(ay, by, cy) < .04, `triangle ${i / 9} at heights ${ay} ${by} ${cy}`).toBe(true);
    for (let u = 0; u <= 1; u += .1) for (let v = 0; u + v <= 1; v += .1) {
      const x = ax + (bx - ax) * u + (cx - ax) * v, y = ay + (by - ay) * u + (cy - ay) * v, z = az + (bz - az) * u + (cz - az) * v, ground = pavedHeight(x, z);
      if (ground < SURFACE.road / 1.5) expect(y - ground, `paving at ${x.toFixed(1)},${z.toFixed(1)}`).toBeGreaterThan(.004);
    }
    // The y of the normal: a triangle that faces down is drawn from behind, lit from below and nearly black.
    const ny = (bz - az) * (cx - ax) - (bx - ax) * (cz - az);
    expect(ny, `triangle ${i / 9} near ${ax.toFixed(1)},${az.toFixed(1)} faces down`).toBeGreaterThan(0);
    up++;
    if (color[i] < .5 && i >= 36) strip.push({ ax, az, bx, bz, cx, cz });
  }
  expect(up).toBeGreaterThan(40);
  // The driveway: two triangles to a step, each quad starting on the edge the one before ended on.
  expect(strip.length).toBe((way.length - 1) * 2);
  for (let k = 2; k < strip.length; k += 2) {
    const before = strip[k - 1], now = strip[k];
    // Quad k: a = left of the point before, b = its right. The one before ended on c (right) and e (left) of the same point.
    expect(Math.hypot(now.ax - before.cx, now.az - before.cz), `left edge at step ${k / 2}`).toBeLessThan(1e-9);
    expect(Math.hypot(now.bx - before.bx, now.bz - before.bz), `right edge at step ${k / 2}`).toBeLessThan(1e-9);
  }
  // It starts under the apron and ends where the avenue's own paving begins, 8 m east of its middle.
  expect(way[0][1]).toBeLessThan(PORCH_CARS[0].z + 8.3);
  const [x, z] = way[way.length - 1];
  expect(x).toBeGreaterThan(8);
  expect(x).toBeLessThan(10.5);
  expect(z).toBeGreaterThan(53);
});

test("the driveway keeps off the plaza and every car drives out of its bay to the ring road without touching anything", () => {
  const stop = stopsFor("beach")[0];
  // The Christmas market huts are colliders while they are drawn (in season): drive with them in, and take them out afterwards.
  const huts = MARKET_WALLS.map((w) => ({ ...w }));
  CIRCLE_OBSTACLES.push(...huts);
  try {
  for (const bay of PORCH_CARS) {
    for (const [x, z] of drivewayFrom(bay)) {
      // A car's half-width and 0.6 m more clear of every hut and of the clock tower's box (42, 30, 6.4 by 6.4).
      for (const h of huts) expect(Math.hypot(x - h.x, z - h.z), `hut at ${h.x.toFixed(1)},${h.z.toFixed(1)} from ${x.toFixed(1)},${z.toFixed(1)}`).toBeGreaterThan(h.radius + .95 + .6);
      if (z > 20) expect(Math.max(38.8 - x, x - 45.2, 26.8 - z, z - 33.2), `clock tower from ${x.toFixed(1)},${z.toFixed(1)}`).toBeGreaterThan(.95 + .6);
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
  } finally { for (const o of huts) CIRCLE_OBSTACLES.splice(CIRCLE_OBSTACLES.indexOf(o), 1); }
});

test("getting out puts the visitor on clear ground beside the driver's door", () => {
  for (const bay of PORCH_CARS) {
    const spot = exitBeside(bay, -1), s = specOf(bay.id);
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

test("on flat ground the hills change nothing about a run", () => {
  const run = (world: World) => {
    const b = newBody(0, 100, 0);
    for (let i = 0; i < 120 * 14; i++) {
      const t = i / 120;
      stepDrive(b, { throttle: t < 8 ? 1 : -.5, steer: t > 3 && t < 6 ? .6 : t > 6 && t < 7 ? -.5 : 0, handbrake: t > 9 && t < 9.5 }, STEP, world);
    }
    return b;
  };
  expect(run(worldFromLayout)).toEqual(run({ ...worldFromLayout, grade: undefined }));
});

/** Drive a route with the autopilot and the real physics; report the time, the worst knock and the worst distance off the line. */
function drive(from: { x: number; z: number; heading: number }, to: Stop, seconds = 300) {
  const b = newBody(from.x, from.z, from.heading), p = newPilot(routeFor(from, to));
  let impact = 0, off = 0, t = 0, done = false, reversed = 0;
  for (; t < seconds; t += STEP * 2) {
    const input = pilot(p, b, STEP * 2, [], false);
    if (!input) { done = true; break; }
    for (let k = 0; k < 2; k++) stepDrive(b, input, STEP, worldFromLayout);
    impact = Math.max(impact, b.impact);
    if (b.vf < -.3) reversed += STEP * 2;
    const i = Math.round(p.at);
    off = Math.max(off, Math.hypot(p.route.x[i] - b.x, p.route.z[i] - b.z));
  }
  return { b, t, done, impact, off, reversed, route: p.route };
}
const angleOf = (a: number, b: number) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));

test("the car park at the top is ground a car can drive on, and the posts at its edge stop one", () => {
  expect(HILL_PARKING.length).toBe(4);
  for (const bay of HILL_PARKING) expect(worldFromLayout.blocked(bay.x, bay.z), "bay").toBe(false);
  expect(worldFromLayout.blocked(HILL_TURN.x, HILL_TURN.z)).toBe(false);
  // Rolling forwards out of a bay across the level ground, flat out, the car stays on the ground.
  for (const bay of HILL_PARKING) {
    const b = newBody(bay.x, bay.z, bay.heading);
    for (let i = 0; i < 120 * 12; i++) { stepDrive(b, { throttle: 1, steer: 0, handbrake: false }, STEP, worldFromLayout); expect(worldFromLayout.blocked(b.x, b.z)).toBe(false); }
    expect(padCut(b.x, b.z).d, "stays near the level ground").toBeLessThan(2);
  }
});

test("a car goes up to each bay at the top in one arc and back down to its bay, nose first", () => {
  expect(stopsFor("observatory")).toBe(HILL_STOPS);
  const report: string[] = [];
  for (const stop of HILL_STOPS) {
    const up = drive(HOME, stop);
    expect(up.done, "up arrives").toBe(true);
    expect(Math.hypot(up.b.x - stop.x, up.b.z - stop.z), "up stops in the bay").toBeLessThan(2.2);
    expect(angleOf(up.b.heading, stop.heading), "up stands straight").toBeLessThan(.2);
    expect(up.impact, "up hits nothing").toBeLessThan(.5);
    expect(up.reversed, "up never reverses").toBe(0);
    expect(up.t, "up takes").toBeLessThan(100);
    console.log("up", up.t.toFixed(0), up.off.toFixed(2), up.impact.toFixed(2), up.b.x.toFixed(1), up.b.z.toFixed(1), up.b.heading.toFixed(2));
    expect(up.off, "up stays on its line").toBeLessThan(2.2);

    const down = drive(stop, HOME);
    expect(down.done, "down arrives").toBe(true);
    expect(Math.hypot(down.b.x - HOME.x, down.b.z - HOME.z), "down stops in the home bay").toBeLessThan(2.2);
    expect(angleOf(down.b.heading, HOME.heading), "down stands straight").toBeLessThan(.2);
    expect(down.impact, "down hits nothing").toBeLessThan(.5);
    expect(down.reversed, "down reverses out of the bay").toBeGreaterThan(1);
    expect(down.t, "down takes").toBeLessThan(100);
    expect(down.off, "down stays on its line").toBeLessThan(2.2);
    report.push(`${stop.x.toFixed(1)},${stop.z.toFixed(1)} up ${up.t.toFixed(0)}s off ${up.off.toFixed(2)} hit ${up.impact.toFixed(2)}; down ${down.t.toFixed(0)}s off ${down.off.toFixed(2)} hit ${down.impact.toFixed(2)} back ${down.reversed.toFixed(1)}s`);
  }
  console.log(report.join("\n"));
});

test("a car stood on the road halfway up comes down to the ring road", () => {
  const i = Math.floor(HILL_ROAD.length / 2), half = HILL_ROAD[i], before = HILL_ROAD[i - 1];
  const r = drive({ x: half.x, z: half.z, heading: Math.atan2(before.x - half.x, before.z - half.z) }, HOME);
  expect(r.done).toBe(true);
  expect(r.impact).toBeLessThan(.5);
});
