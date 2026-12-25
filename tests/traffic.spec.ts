import { expect, test } from "@playwright/test";
import { type Car, type Gate, makeLane, signalAt, STEP, TrafficSim, wheelSpin } from "../components/world/traffic-sim";

// Pure logic: no browser, no WebGL.
const HW = 120, HD = 112, R = 24;

function ring(offset: number, reverse: boolean) {
  const hw = HW + offset, hd = HD + offset, r = R + offset;
  const pts: [number, number][] = [];
  const corners: [number, number, number][] = [[hw - r, -hd + r, -Math.PI / 2], [hw - r, hd - r, 0], [-hw + r, hd - r, Math.PI / 2], [-hw + r, -hd + r, Math.PI]];
  for (const [cx, cz, a0] of corners) for (let i = 0; i <= 12; i++) { const a = a0 + (i / 12) * (Math.PI / 2); pts.push([cx + Math.cos(a) * r, cz + Math.sin(a) * r]); }
  return makeLane(reverse ? pts.reverse() : pts);
}

function nearestS(lane: ReturnType<typeof ring>, x: number, z: number) {
  let best = Infinity, s = 0;
  for (let i = 0; i < lane.n; i++) { const d = Math.hypot(lane.x[i] - x, lane.z[i] - z); if (d < best) { best = d; s = i * lane.ds; } }
  return s;
}

function build(count = 7) {
  const lanes = [ring(3, false), ring(-3, true)];
  const gates: Gate[] = [{ lane: 0, s: nearestS(lanes[0], 6, 115) }, { lane: 1, s: nearestS(lanes[1], -6, 109) }];
  const sim = new TrafficSim(lanes, { gates, signal: { cycle: 36, green: 20, amber: 3 } });
  for (let li = 0; li < 2; li++) for (let i = 0; i < count; i++) {
    sim.spawn({ lane: li, s: (i / count) * lanes[li].length + li * 7, v: 6, v0: 9 + ((i * 5 + li * 3) % 7), length: 4 + (i % 3) * 0.4 });
  }
  return { sim, lanes, gates };
}

const gapAhead = (sim: TrafficSim, car: Car, lead: Car) => ((lead.s - car.s) % sim.lanes[car.lane].length + sim.lanes[car.lane].length) % sim.lanes[car.lane].length - (car.length + lead.length) / 2;

test("no two cars overlap or teleport over 10 simulated minutes", () => {
  const { sim } = build();
  let minGap = Infinity, maxStep = 0, negative = 0;
  const prev = new Map(sim.cars.map((c) => [c.id, [c.x, c.z]]));
  for (let t = 0; t < 600; t += STEP) {
    sim.update(STEP);
    for (const lane of [0, 1]) {
      const cars = sim.cars.filter((c) => c.lane === lane).sort((a, b) => a.s - b.s);
      cars.forEach((c, i) => { minGap = Math.min(minGap, gapAhead(sim, c, cars[(i + 1) % cars.length])); });
    }
    for (const c of sim.cars) {
      const p = prev.get(c.id)!;
      maxStep = Math.max(maxStep, Math.hypot(c.x - p[0], c.z - p[1]));
      p[0] = c.x; p[1] = c.z;
      if (c.v < 0) negative++;
    }
  }
  expect(negative).toBe(0);
  expect(minGap).toBeGreaterThan(0.3);
  expect(maxStep).toBeLessThan(25 * STEP); // no car exceeds 25 m/s in one fixed step
  expect(sim.cars.every((c) => c.distance > 500)).toBe(true); // everybody kept moving
});

test("cars stop on red at the crossing and go again on green", () => {
  const { sim, gates } = build();
  const L = sim.lanes[0].length;
  let stopped = 0, passedOnRed = 0, wentAgain = 0;
  const wasStopped = new Set<number>();
  for (let t = 0; t < 400; t += STEP) {
    sim.update(STEP);
    const sig = signalAt({ cycle: 36, green: 20, amber: 3 }, sim.time);
    for (const car of sim.cars) {
      const gate = gates.find((g) => g.lane === car.lane)!;
      const toLine = (((gate.s - (car.s + car.length / 2)) % L) + L) % L;
      if (sig === "red" && toLine > 0.4 && toLine < 20 && car.v < 0.05) { stopped++; wasStopped.add(car.id); }
      if (sig === "red" && sim.time % 36 > 28 && toLine > L - 3) passedOnRed++; // front just crossed with 8 s of red already gone
      if (sig === "green" && wasStopped.has(car.id) && car.v > 3) { wentAgain++; wasStopped.delete(car.id); }
    }
  }
  expect(stopped).toBeGreaterThan(0);
  expect(wentAgain).toBeGreaterThan(0);
  expect(passedOnRed).toBe(0);
});

test("wheel spin equals distance rolled over radius", () => {
  const { sim } = build(3);
  const car = sim.cars[0];
  let integral = 0;
  for (let t = 0; t < 60; t += STEP) {
    const before = car.s, len = sim.lanes[car.lane].length;
    sim.update(STEP);
    integral += (((car.s - before) % len) + len) % len;
  }
  expect(car.distance).toBeCloseTo(integral, 3);
  expect(wheelSpin(car.distance, car.wheelRadius) * car.wheelRadius).toBeCloseTo(integral, 3);
});

test("a car stops short of an obstacle standing in its lane", () => {
  const lanes = [ring(3, false)];
  const sim = new TrafficSim(lanes, { gates: [] });
  const car = sim.spawn({ lane: 0, s: 100, v: 12, v0: 13 });
  const at = (s: number) => { const i = Math.round(s / lanes[0].ds) % lanes[0].n; return { x: lanes[0].x[i], z: lanes[0].z[i] }; };
  const spot = at(190);
  for (let t = 0; t < 40; t += STEP) {
    sim.setObstacles([{ x: spot.x, z: spot.z, radius: 0.5 }]);
    sim.update(STEP);
  }
  expect(car.v).toBeLessThan(0.05);
  const front = car.s + car.length / 2;
  expect(front).toBeLessThan(190 - 0.5);
  expect(front).toBeGreaterThan(190 - 12);
  // Obstacle leaves: the car drives on.
  for (let t = 0; t < 10; t += STEP) { sim.setObstacles([]); sim.update(STEP); }
  expect(car.v).toBeGreaterThan(3);
});

test("a long hidden-tab frame is clamped", () => {
  const { sim } = build(2);
  const before = sim.time;
  sim.update(60);
  expect(sim.time - before).toBeLessThanOrEqual(0.26);
});

// ---- Drivable car (pure physics) ----
import { collideCircles, exitSpot, newBody, PARKED, STEP as DRIVE_STEP, stepDrive, worldFromLayout } from "../components/world/traffic-drive-physics";
import { insideHall } from "../components/world/layout";

const open = { resolve: (x: number, z: number): [number, number] => [x, z], blocked: () => false };

test("drive: reaches a sensible top speed and stops again", () => {
  const b = newBody(0, 0, 0);
  for (let t = 0; t < 40; t += DRIVE_STEP) stepDrive(b, { throttle: 1, steer: 0, handbrake: false }, DRIVE_STEP, open);
  const top = Math.hypot(b.vx, b.vz);
  expect(top).toBeGreaterThan(25);
  expect(top).toBeLessThanOrEqual(28.01); // about 100 km/h
  for (let t = 0; t < 8; t += DRIVE_STEP) stepDrive(b, { throttle: -1, steer: 0, handbrake: false }, DRIVE_STEP, open);
  expect(Math.hypot(b.vx, b.vz)).toBeGreaterThan(0.5); // now reversing, not stopped dead
  expect(b.vf).toBeLessThan(0);
  const c = newBody(0, 0, 0);
  for (let t = 0; t < 6; t += DRIVE_STEP) stepDrive(c, { throttle: 1, steer: 0, handbrake: false }, DRIVE_STEP, open);
  for (let t = 0; t < 5; t += DRIVE_STEP) stepDrive(c, { throttle: 0, steer: 0, handbrake: true }, DRIVE_STEP, open);
  expect(Math.hypot(c.vx, c.vz)).toBeLessThan(0.2);
});

test("drive: steering turns, handbrake slides, no spinning out at speed", () => {
  const b = newBody(0, 0, 0);
  for (let t = 0; t < 5; t += DRIVE_STEP) stepDrive(b, { throttle: 1, steer: 0, handbrake: false }, DRIVE_STEP, open);
  const h0 = b.heading;
  for (let t = 0; t < 1; t += DRIVE_STEP) stepDrive(b, { throttle: 1, steer: 1, handbrake: false }, DRIVE_STEP, open);
  expect(b.heading).toBeLessThan(h0 - 0.1); // right turn lowers the heading
  expect(Math.abs(b.yawRate)).toBeLessThan(2.2);
  expect(Math.abs(b.vl)).toBeLessThan(3);
  for (let t = 0; t < 0.6; t += DRIVE_STEP) stepDrive(b, { throttle: 0, steer: 1, handbrake: true }, DRIVE_STEP, open);
  expect(b.slip).toBeGreaterThan(1);
});

test("drive: cannot pass through the building or leave the island", () => {
  const b = newBody(20, 60, Math.PI); // facing north towards the hall
  let inside = 0, jump = 0;
  for (let t = 0; t < 60; t += DRIVE_STEP) {
    const px = b.x, pz = b.z;
    stepDrive(b, { throttle: 1, steer: 0, handbrake: false }, DRIVE_STEP, worldFromLayout);
    if (insideHall(b.x, b.z)) inside++;
    jump = Math.max(jump, Math.hypot(b.x - px, b.z - pz));
  }
  expect(inside).toBe(0);
  expect(jump).toBeLessThan(0.5);
  const s = newBody(0, 150, 0); // drive south off the pier end and past the shore
  for (let t = 0; t < 90; t += DRIVE_STEP) stepDrive(s, { throttle: 1, steer: 0, handbrake: false }, DRIVE_STEP, worldFromLayout);
  expect(Math.hypot(s.x, s.z)).toBeLessThan(320);
  const c = [10, 0, 1];
  const d = newBody(10, 0.5, 0);
  expect(collideCircles(d, c, 1)).toBeGreaterThanOrEqual(0);
});

test("drive: the exit spot beside the parked car is clear", () => {
  const spot = exitSpot({ x: PARKED.x, z: PARKED.z, heading: PARKED.heading });
  const [rx, rz] = worldFromLayout.resolve(spot.x, spot.z, 0.6);
  expect(Math.hypot(rx - spot.x, rz - spot.z)).toBeLessThan(0.01);
  expect(worldFromLayout.blocked(spot.x, spot.z)).toBe(false);
  // The parked car itself must not sit inside an obstacle.
  const [px, pz] = worldFromLayout.resolve(PARKED.x, PARKED.z, 1.2);
  expect(Math.hypot(px - PARKED.x, pz - PARKED.z)).toBeLessThan(0.01);
});

const carCircles = (b: { x: number; z: number; heading: number }) => [1.35, 0, -1.35].map((o) => [b.x + Math.sin(b.heading) * o, b.z + Math.cos(b.heading) * o] as const);

test("drive: walls, median, steps, posts and rails stop the car from every angle", () => {
  // Solid outlines, slightly shrunk so that touching them is fine: [name, minX, maxX, minZ, maxZ].
  const solids: [string, number, number, number, number][] = [
    ["wall", 7.2, 7.5, 60.2, 96.8], ["wall", -7.5, -7.2, 60.2, 96.8], ["wall north of Maker Street", 7.2, 7.5, 120.2, 186.4], ["wall south of Maker Street", 7.2, 7.5, 197.6, 237.8], ["wall north of Lantern Street", -7.5, -7.2, 120.2, 167.2], ["wall south of Lantern Street", -7.5, -7.2, 176.8, 237.8],
    ["front steps", -14.8, 14.8, 2, 5.1], ["median east", 119.5, 120.5, -80, 80], ["median north", -90, 90, -112.5, -111.5], ["median south", 9, 90, 111.5, 112.5],
    ["rail", 2.85, 2.95, 232, 290], ["signal", 6.05, 6.15, 98.05, 98.15],
  ];
  for (const [name, x0, x1, z0, z1] of solids) for (let i = 0; i < 16; i++) {
    const angle = (i / 16) * Math.PI * 2, mx = (x0 + x1) / 2, mz = (z0 + z1) / 2;
    const start = worldFromLayout.resolve(mx - Math.sin(angle) * 9, mz - Math.cos(angle) * 9, 1);
    const b = newBody(start[0], start[1], angle);
    // Let a start that touches something settle before it counts.
    for (let t = 0; t < 0.5; t += DRIVE_STEP) stepDrive(b, { throttle: 0, steer: 0, handbrake: true }, DRIVE_STEP, worldFromLayout);
    b.vx = Math.sin(b.heading) * 25; b.vz = Math.cos(b.heading) * 25;
    let deepest = Infinity;
    for (let t = 0; t < 4; t += DRIVE_STEP) {
      stepDrive(b, { throttle: 1, steer: Math.sin(t * 3 + i), handbrake: false }, DRIVE_STEP, worldFromLayout);
      for (const [x, z] of carCircles(b)) deepest = Math.min(deepest, Math.hypot(Math.max(x0 - x, 0, x - x1), Math.max(z0 - z, 0, z - z1)));
    }
    expect(deepest, `${name} from ${Math.round((angle * 180) / Math.PI)} degrees`).toBeGreaterThan(0.7);
  }
});

test("drive: a glancing hit slides along the wall, and a head-on hit can be reversed out of", () => {
  const b = newBody(4, 130, 0.35);
  b.vx = Math.sin(0.35) * 15; b.vz = Math.cos(0.35) * 15;
  for (let t = 0; t < 3; t += DRIVE_STEP) stepDrive(b, { throttle: 1, steer: 0, handbrake: false }, DRIVE_STEP, worldFromLayout);
  expect(b.z).toBeGreaterThan(155);
  expect(Math.abs(b.heading)).toBeLessThan(0.1);
  const h = newBody(0, 150, Math.PI / 2);
  for (let t = 0; t < 3; t += DRIVE_STEP) stepDrive(h, { throttle: 1, steer: 0, handbrake: false }, DRIVE_STEP, worldFromLayout);
  expect(h.x).toBeLessThan(5);
  const stopped = h.x;
  for (let t = 0; t < 1.5; t += DRIVE_STEP) stepDrive(h, { throttle: -1, steer: 0, handbrake: false }, DRIVE_STEP, worldFromLayout);
  expect(h.x).toBeLessThan(stopped - 2);
});

test("drive: avenue, ring junction, both ring carriageways and pier stay open", () => {
  const legs: [string, number, number, number, number][] = [["avenue", 0, 64, 0, 228], ["junction west", -20, 109, 20, 109], ["outer lane", -20, 115, 20, 115], ["inner east", 117, -80, 117, 80], ["outer east", 123, -80, 123, 80], ["pier", 0, 228, 0, 288], ["plaza to avenue", 0, 47, 0, 70]];
  for (const [name, x0, z0, x1, z1] of legs) for (let i = 0; i <= 200; i++) {
    const x = x0 + ((x1 - x0) * i) / 200, z = z0 + ((z1 - z0) * i) / 200;
    const [rx, rz] = worldFromLayout.resolve(x, z, 1);
    expect(Math.hypot(rx - x, rz - z), `${name} at ${x.toFixed(1)},${z.toFixed(1)}`).toBeLessThan(0.01);
  }
});
