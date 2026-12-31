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
import { insideHall, MEDIAN, medianOpen, ringDistance, ringMiddle, U_TURNS } from "../components/world/layout";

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

test("drive: steering never adds speed, and a bend does not scrub much of it", () => {
  for (const start of [6, 14, 24]) for (const steer of [-1, -.4, .4, 1, "weave"] as const) {
    const b = newBody(0, 0, 0); b.vz = b.vf = start;
    let last = start;
    for (let t = 0; t < 2; t += DRIVE_STEP) {
      stepDrive(b, { throttle: 0, steer: steer === "weave" ? Math.sign(Math.sin(t * 9)) : steer, handbrake: false }, DRIVE_STEP, open);
      const now = Math.hypot(b.vx, b.vz);
      expect(now, `${start} m/s, steer ${steer}, after ${t.toFixed(2)} s`).toBeLessThanOrEqual(last + 1e-6);
      last = now;
    }
    expect(last, `${start} m/s, steer ${steer}`).toBeGreaterThan(start * .5);
  }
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

test("drive: walls, steps, posts and rails stop the car from every angle", () => {
  // Solid outlines, slightly shrunk so that touching them is fine: [name, minX, maxX, minZ, maxZ].
  const solids: [string, number, number, number, number][] = [
    ["wall", 7.2, 7.5, 60.2, 93], ["wall", -7.5, -7.2, 60.2, 93], ["wall north of Maker Street", 7.2, 7.5, 123.2, 186.4], ["wall south of Maker Street", 7.2, 7.5, 197.6, 223.4], ["wall north of Lantern Street", -7.5, -7.2, 123.2, 167.2], ["wall south of Lantern Street", -7.5, -7.2, 176.8, 223.4],
    ["front steps", -14.8, 14.8, 2, 5.1], 
    ["rail", 2.85, 2.95, 240, 290], ["signal", 7.55, 7.65, 94.05, 94.15],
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

test("drive: the ring road's divider stops the car from every angle, except at its openings", () => {
  for (const [x, z] of [[120, 40], [120, -60], [-120, -30], [-120, 70], [0, -112], [60, -112], [-90, -112], [60, 112], [-60, 112]]) for (let i = 0; i < 16; i++) {
    const angle = (i / 16) * Math.PI * 2, m = ringMiddle(x, z), start = worldFromLayout.resolve(m.x - Math.sin(angle) * 9, m.z - Math.cos(angle) * 9, 1);
    const b = newBody(start[0], start[1], angle);
    for (let t = 0; t < 0.5; t += DRIVE_STEP) stepDrive(b, { throttle: 0, steer: 0, handbrake: true }, DRIVE_STEP, worldFromLayout);
    b.vx = Math.sin(b.heading) * 25; b.vz = Math.cos(b.heading) * 25;
    let least = Infinity;
    for (let t = 0; t < 4; t += DRIVE_STEP) {
      stepDrive(b, { throttle: 1, steer: Math.sin(t * 3 + i), handbrake: false }, DRIVE_STEP, worldFromLayout);
      for (const [cx, cz] of carCircles(b)) if (!medianOpen(cx, cz, 2)) least = Math.min(least, Math.abs(ringDistance(cx, cz)));
    }
    expect(least, `${x},${z} from ${Math.round((angle * 180) / Math.PI)} degrees`).toBeGreaterThan(MEDIAN.half + .5);
  }
});

test("drive: a glancing hit slides along the wall, and a head-on hit can be reversed out of", () => {
  // Stretches of the avenue without parked cars.
  const b = newBody(-4, 180, -0.35);
  b.vx = Math.sin(-0.35) * 15; b.vz = Math.cos(0.35) * 15;
  for (let t = 0; t < 3; t += DRIVE_STEP) stepDrive(b, { throttle: 1, steer: 0, handbrake: false }, DRIVE_STEP, worldFromLayout);
  expect(b.z).toBeGreaterThan(205);
  expect(Math.abs(b.heading)).toBeLessThan(0.1);
  const h = newBody(0, 168, Math.PI / 2);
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

// ---- Ambient traffic with destinations (AmbientTraffic) ----
import { AmbientTraffic, type AmbientSpec, type Crossing, inJunction, ZEBRA_CROSSINGS } from "../components/world/traffic-sim";
import { bayAt, BAYS, HOME, ROADS } from "../components/world/car-route";

const SPECS: AmbientSpec[] = Array.from({ length: 12 }, (_, k) => ({
  tag: (k % 5) * 100 + k, length: 3.95 + (k % 4) * 0.35, width: 1.8, wheelbase: 2.6, wheelRadius: 0.33, accel: 1.6 + (k % 4) * 0.25, headway: 0.9 + (k % 3) * 0.2, v0: 9 + ((k * 5) % 4) * 1.2,
}));
const crossingOn = (road: number, at: number): Crossing => {
  const r = ROADS[road], i = Math.floor(r.n * at), h = r.heading[i];
  return { x: r.x[i], z: r.z[i], dx: Math.sin(h), dz: Math.cos(h), half: 6, depth: 4 };
};
const wrapPi = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const insidePlaza = (x: number, z: number) => Math.hypot(x, z - 30) < 30 || (Math.abs(x) < 18 && z > -8 && z < 10) || (Math.abs(x) < 6 && z > 10 && z < 100.5);

for (const seed of [3, 8, 21, 5, 13]) test(`ambient traffic keeps to the roads, obeys lights and people, parks in bays and comes and goes (20 minutes, seed ${seed})`, () => {
  const horns: number[] = [];
  let now = 0;
  (globalThis as unknown as { window: unknown }).window = { dispatchEvent: () => { horns.push(now); return true; } };
  // Two extra marked crossings with a light on the ring road, where cars really drive.
  const crossings = [...ZEBRA_CROSSINGS, crossingOn(0, 0.3), crossingOn(1, 0.5)];
  const sim = new AmbientTraffic({ cars: SPECS, crossings, seed });
  const N = SPECS.length;
  const walkAt = [crossings[2], crossings[3]];
  const people: { x: number; z: number }[] = [];
  const bad: string[] = [];
  let maxStill = 0, present = [N, N], minPerson = Infinity, parks = 0, arrivals = 0, departures = 0, passedRed = 0, stoppedAtLine = 0, crossedGreen = 0, yielded = 0;
  const was = new Map(sim.cars.map((c) => [c.id, { phase: sim.state(c), still: 0, idle: 0, along: [0, 0, 0, 0], x: c.x, z: c.z }]));
  let redSince = -1;
  const total = 20 * 60;
  for (now = 0; now < total; now += STEP) {
    // Somebody steps onto each ring crossing for half a minute, every two minutes.
    const cycle = now % 120;
    people.length = 0;
    if (cycle > 50 && cycle < 80) {
      // Walks in from the pavement at walking pace, then stands on the crossing.
      const c = walkAt[Math.floor(now / 120) % 2], off = Math.max(0, c.half + 6 - (cycle - 50) * 1.4);
      // From the pavement, not from the divider: that way they would appear in the middle of the other carriageway.
      const out = Math.abs(ringDistance(c.x - c.dz * 4, c.z + c.dx * 4)) > Math.abs(ringDistance(c.x + c.dz * 4, c.z - c.dx * 4)) ? 1 : -1;
      people.push({ x: c.x + c.dx * 2 - c.dz * off * out, z: c.z + c.dz * 2 + c.dx * off * out });
    }
    sim.setPeople(people);
    sim.update(STEP);
    const light = sim.signal();
    if (light === "red") { if (redSince < 0) redSince = sim.time; } else redSince = -1;
    let here = 0;
    for (const car of sim.cars) {
      const st = sim.state(car), mem = was.get(car.id)!;
      if (st !== "away") here++;
      if (mem.phase === "away" && st === "drive") arrivals++;
      if (mem.phase === "drive" && st === "away") departures++;
      if (mem.phase === "drive" && st === "parked") {
        parks++;
        const stop = sim.bayOf(car)!;
        if (!bayAt(car.x, car.z)) bad.push(`parked outside a bay at ${car.x.toFixed(1)},${car.z.toFixed(1)}`);
        if (Math.abs(wrapPi(car.heading - stop.heading)) > 0.06) bad.push("parked crooked");
        if (Math.hypot(car.x - HOME.x, car.z - HOME.z) < 6) bad.push("parked on the visitor's bay");
        if (sim.cars.some((o) => o !== car && sim.state(o) === "parked" && Math.hypot(o.x - car.x, o.z - car.z) < 6)) bad.push("parked overlapping another car");
      }
      mem.phase = st;
      if (st === "away") continue;
      if (insidePlaza(car.x, car.z)) bad.push(`car at the plaza ${car.x.toFixed(1)},${car.z.toFixed(1)}`);
      // Standing still on the carriageway for more than 8 s needs a reason. A car whose reason has just gone gets a second to move off.
      mem.still = st === "drive" && car.v < 0.1 ? mem.still + STEP : 0;
      maxStill = Math.max(maxStill, mem.still);
      if (mem.still <= 8) mem.idle = 0;
      else {
        const sx = Math.sin(car.heading), cz = Math.cos(car.heading);
        const ahead = (x: number, z: number, reach: number) => { const dx = x - car.x, dz = z - car.z; return dx * sx + dz * cz > 0 && dx * sx + dz * cz < reach && Math.abs(dx * cz - dz * sx) < 6; };
        const reason = sim.cars.some((o) => o !== car && sim.state(o) !== "away" && ahead(o.x, o.z, 20)) || people.some((p) => ahead(p.x, p.z, 20))
          || (light !== "green" && crossings.some((c) => ahead(c.x, c.z, 25))) || (sim.cars.some((o) => o !== car && sim.state(o) !== "away" && (inJunction(o.x, o.z) || (Math.abs(o.x) < 30 && o.z > 95 && o.z < 150))) && Math.hypot(car.x, car.z - 118) < 60);
        const idle = mem.idle;
        mem.idle = reason ? 0 : idle + STEP;
        if (idle <= 1 && mem.idle > 1) bad.push(`stood still with nothing in the way at ${car.x.toFixed(0)},${car.z.toFixed(0)} t=${now.toFixed(0)}`);
      }
      // Stop lines.
      crossings.forEach((c, k) => {
        const fx = car.x + Math.sin(car.heading) * car.length / 2, fz = car.z + Math.cos(car.heading) * car.length / 2;
        const along = (fx - c.x) * c.dx + (fz - c.z) * c.dz, side = Math.abs((fx - c.x) * c.dz - (fz - c.z) * c.dx);
        const before = mem.along[k];
        mem.along[k] = along;
        if (before < 0 && along >= 0 && side < c.half && Math.sin(car.heading) * c.dx + Math.cos(car.heading) * c.dz > 0.5) {
          if (light === "red" && redSince >= 0 && sim.time - redSince > 0.5) passedRed++;
          if (light === "green") crossedGreen++;
          if (people.length && k >= 2 && walkAt.includes(c)) yielded--; // a car entered an occupied crossing
        }
        if (k >= 2 && light === "red" && along < -0.3 && along > -8 && car.v < 0.05 && side < c.half) stoppedAtLine++;
        if (k >= 2 && walkAt.includes(c) && people.length && along < -0.3 && along > -8 && car.v < 0.05 && side < c.half) yielded++;
      });
      // Nobody gets within a metre of a person.
      for (const p of st === "drive" ? people : []) {
        for (const o of [-1.25, 0, 1.25]) minPerson = Math.min(minPerson, Math.hypot(car.x + Math.sin(car.heading) * o - p.x, car.z + Math.cos(car.heading) * o - p.z) - 0.95);
      }
    }
    if (now > 180) present = [Math.min(present[0], here), Math.max(present[1], here)];
  }
  delete (globalThis as unknown as { window?: unknown }).window;
  expect(bad.slice(0, 5)).toEqual([]);
  expect(passedRed).toBe(0);
  expect(minPerson).toBeGreaterThanOrEqual(1);
  expect(stoppedAtLine).toBeGreaterThan(0);
  expect(crossedGreen).toBeGreaterThan(0);
  expect(yielded).toBeGreaterThan(0);
  expect(parks).toBeGreaterThan(10);
  expect(arrivals).toBeGreaterThan(N);
  expect(departures).toBeGreaterThan(5);
  expect(maxStill).toBeLessThan(60); // nobody needed the jam breaker
  expect(present[0]).toBeGreaterThanOrEqual(Math.floor(N * 0.4));
  expect(present[1]).toBeLessThanOrEqual(N);
  // One horn every 20 s at most over the whole island.
  horns.slice(1).forEach((t, i) => expect(t - horns[i]).toBeGreaterThanOrEqual(20));
  console.log(JSON.stringify({ seed, maxStill: +maxStill.toFixed(0), parks, arrivals, departures, passedRed, stoppedAtLine, crossedGreen, yielded, minPerson: +minPerson.toFixed(2), present, horns: horns.length }));
});

test("a car waits behind something on the road and sounds its horn no more than once in 20 seconds", () => {
  const horns: number[] = [];
  let now = 0;
  (globalThis as unknown as { window: unknown }).window = { dispatchEvent: () => { horns.push(now); return true; } };
  const sim = new AmbientTraffic({ cars: SPECS, seed: 5 });
  // Wait for a car on a straight stretch of the ring and park "the visitor's car" in its lane ahead.
  let spot: { x: number; z: number } | null = null, victim = -1;
  for (; now < 600 && !spot; now += STEP) {
    sim.update(STEP);
    for (const c of sim.cars) {
      if (sim.state(c) === "drive" && c.v > 8 && Math.abs(c.curvature) < 5e-4 && Math.abs(c.x) > 100 && Math.abs(c.z) < 90 && !!sim.bayOf(c) && Math.hypot(c.x - sim.bayOf(c)!.x, c.z - sim.bayOf(c)!.z) > 60) {
        spot = { x: c.x + Math.sin(c.heading) * 24, z: c.z + Math.cos(c.heading) * 24 }; victim = c.id;
        break;
      }
    }
  }
  expect(spot).not.toBeNull();
  const car = sim.cars.find((c) => c.id === victim)!;
  const stopAt = now;
  // Across both lanes, or it would go round.
  const h = car.heading, both = [-4, -2, 0, 2, 4].map((o) => ({ x: spot!.x + Math.cos(h) * o, z: spot!.z - Math.sin(h) * o, radius: 1.3 }));
  for (; now < stopAt + 70; now += STEP) { sim.setObstacles(both); sim.update(STEP); }
  expect(car.v).toBeLessThan(0.1);
  expect(Math.hypot(car.x - spot!.x, car.z - spot!.z)).toBeGreaterThan(1.3 + 0.95 + 1);
  delete (globalThis as unknown as { window?: unknown }).window;
  expect(horns.length).toBeGreaterThanOrEqual(1);
  expect(horns.length).toBeLessThanOrEqual(4);
  horns.slice(1).forEach((t, i) => expect(t - horns[i]).toBeGreaterThanOrEqual(20));
  // The way clears and the car drives on.
  sim.setObstacles([]);
  for (let t = 0; t < 8; t += STEP) sim.update(STEP);
  expect(car.v).toBeGreaterThan(2);
});

test("ambient routes and parking spots never touch the plaza, the forecourt or the visitor's bay", () => {
  const sim = new AmbientTraffic({ cars: SPECS, seed: 1 });
  for (const c of sim.cars) expect(insidePlaza(c.x, c.z) && sim.state(c) !== "away").toBe(false);
  expect(BAYS.filter((b) => b.road < 3 && b !== HOME).every((b) => !insidePlaza(b.x, b.z))).toBe(true);
  expect(sim.cars.length).toBe(SPECS.length);
});

// Two cars that turned back through the same opening from both sides once met head-on in it and stood there until they were taken away.
test("cars take turns through the openings in the divider, and nobody gets stuck (20 minutes, 8 seeds)", () => {
  type Inside = { still: number; phase: string; car: { x: number; z: number } };
  const fleet = Array.from({ length: 12 }, (_, k) => ({ tag: k, length: 4.4 + (k % 4) * .2, width: 1.9, wheelbase: 2.8, wheelRadius: .35, accel: 1.6 + (k % 4) * .25, headway: .9 + (k % 3) * .2, v0: 9 + ((k * 5) % 4) * 1.2 }));
  const stuck: string[] = [];
  let turned = 0;
  for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
    const sim = new AmbientTraffic({ cars: fleet, seed }), agents = (sim as unknown as { agents: Inside[] }).agents, inside = agents.map(() => false);
    for (let t = 0; t < 1200; t += .1) {
      sim.update(.1);
      agents.forEach((a, i) => {
        if (a.phase === "drive" && a.still > 60 && a.still < 60.11) stuck.push(`seed ${seed}, ${Math.round(t)} s: a car stands at ${a.car.x.toFixed(0)}, ${a.car.z.toFixed(0)}`);
        const now = a.phase === "drive" && U_TURNS.some((u) => Math.hypot(a.car.x - u.x, a.car.z - u.z) < 2);
        if (now && !inside[i]) turned++;
        inside[i] = now;
      });
    }
  }
  expect(stuck).toEqual([]);
  // Or it would prove nothing.
  expect(turned).toBeGreaterThan(20);
});

// The visitor's car left standing on the road once held up everybody behind it, until each was taken away after 90 seconds.
type Seen = { still: number; phase: string; round: number; back: boolean; s: number; path: { len: number } | null; car: Car };
const ROUND_FLEET = Array.from({ length: 12 }, (_, k) => ({ tag: k, length: 4.4 + (k % 4) * .2, width: 1.9, wheelbase: 2.8, wheelRadius: .35, accel: 1.6 + (k % 4) * .25, headway: .9 + (k % 3) * .2, v0: 9 + ((k * 5) % 4) * 1.2 }));
const three = (c: { x: number; z: number; heading: number; length: number }) => [-1, 0, 1].map((k) => ({ x: c.x + Math.sin(c.heading) * k * (c.length / 2 - .95), z: c.z + Math.cos(c.heading) * k * (c.length / 2 - .95) }));
const left = (x: number, z: number, heading: number) => [1.3, -1.3].map((o) => ({ x: x + Math.sin(heading) * o, z: z + Math.cos(heading) * o, radius: 1.3 }));
for (const [name, x, z, heading] of [["across the avenue", -1.7, 184, 1.6], ["in one lane of the avenue", -2.4, 150, 0], ["in the other lane", 2.4, 160, 0], ["on the ring road", 125.7, 20, 0]] as const) test(`cars go round a car left ${name}, without touching it or each other`, () => {
  const off: string[] = [];
  let rounds = 0;
  for (const seed of [11, 1, 7, 12]) {
    const sim = new AmbientTraffic({ cars: ROUND_FLEET, seed }), agents = (sim as unknown as { agents: Seen[] }).agents, own = left(x, z, heading), was = agents.map(() => 0);
    for (let t = 0; t < 600; t += .1) {
      sim.setObstacles(own); sim.update(.1);
      const now = agents.filter((a) => a.phase === "drive").map((a) => three(a.car));
      agents.forEach((a, i) => {
        if (a.phase !== "drive") return;
        if (a.still > 80 && a.still < 80.11) off.push(`seed ${seed}, ${Math.round(t)} s: a car stands at ${a.car.x.toFixed(0)}, ${a.car.z.toFixed(0)}`);
        if (a.round && !was[i]) rounds++;
        was[i] = a.round;
        if (three(a.car).some((p) => own.some((o) => Math.hypot(p.x - o.x, p.z - o.z) < 1.3 + .95))) off.push(`seed ${seed}, ${Math.round(t)} s: touches it`);
      });
      now.forEach((a, i) => now.slice(i + 1).forEach((b) => { if (a.some((p) => b.some((q) => Math.hypot(p.x - q.x, p.z - q.z) < 1.8))) off.push(`seed ${seed}, ${Math.round(t)} s: two cars touch at ${a[1].x.toFixed(0)}, ${a[1].z.toFixed(0)}`); }));
    }
  }
  expect(off.slice(0, 8)).toEqual([]);
  expect(rounds).toBeGreaterThan(5);
});

test("a car that had to stop right behind another one backs up a little and goes round it", () => {
  const sim = new AmbientTraffic({ cars: ROUND_FLEET, seed: 5 }), agents = (sim as unknown as { agents: Seen[] }).agents;
  let who: Seen | undefined;
  for (let t = 0; t < 600 && !who; t += .1) {
    sim.update(.1);
    who = agents.find((a) => a.phase === "drive" && a.car.v > 8 && Math.abs(a.car.curvature) < 5e-4 && Math.abs(a.car.x) > 100 && Math.abs(a.car.z) < 60 && a.path!.len - a.s > 120);
  }
  const c = who!.car, sin = Math.sin(c.heading), cos = Math.cos(c.heading), at = { x: c.x, z: c.z };
  // The visitor drives ahead of it and brakes to a stand.
  let d = 14, v = 8, far = 0, backed = 0, last = c.heading, turn = 0;
  for (let t = 0; t < 60; t += .1) {
    v = Math.max(0, v - .35); d += v * .1;
    sim.setObstacles(left(at.x + sin * d, at.z + cos * d, Math.atan2(sin, cos))); sim.update(.1);
    if (who!.back) backed += .1;
    far = Math.max(far, (c.x - at.x) * sin + (c.z - at.z) * cos);
    turn = Math.max(turn, Math.abs(Math.sin(c.heading - last))); last = c.heading;
  }
  expect(backed).toBeGreaterThan(1);
  expect(far).toBeGreaterThan(d + 8);
  // It steers round, it does not jump.
  expect(turn).toBeLessThan(.12);
});
