import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { EntityManager } from "yuka";
import { driveState } from "@/components/world/drive-state";
import { CIRCLE_OBSTACLES, OBSTACLES, resolvePosition } from "@/components/world/layout";
import { Nav, unpackNav } from "@/components/world/nav";
import "@/components/world/car-route";
import { arrival, type Car, CarSense, CarWatch, glanceUp, segGap, senseCars, type Sensing } from "@/components/world/people-cars";
import { onRoad, ZEBRA } from "@/components/world/people-crowd";
import { RESIDENTS, Town } from "@/components/world/townsfolk";
import { driveObstacles } from "@/components/world/traffic-drive-physics";
import { treeSpots } from "@/components/world/tree-spots";
import { Walker } from "@/components/world/walker";

test.skip(({ isMobile }) => !!isMobile, "logic only");

const nav = new Nav(unpackNav(JSON.parse(readFileSync("public/models/world/navmesh-v1.json", "utf8"))));
const DT = 1 / 30;
// The trees people can bump into, as the forest adds them. Taken out again afterwards: the list is shared.
const trees = treeSpots(false).filter((t) => t.kind !== "shrub").map((t) => ({ x: t.x, z: t.z, radius: .34 * t.s }));
test.beforeAll(() => { CIRCLE_OBSTACLES.push(...trees); });
test.afterAll(() => { for (const t of trees) { const i = CIRCLE_OBSTACLES.indexOf(t); if (i >= 0) CIRCLE_OBSTACLES.splice(i, 1); } });

/** A car as three circles, going `speed` along (hx, hz), the way the real ones are drawn. */
function car(x: number, z: number, hx: number, hz: number, speed: number, still = 0): Car[] {
  return [1.35, 0, -1.35].map((o) => ({ x: x + hx * o, z: z + hz * o, radius: 1, speed, vx: hx * speed, vz: hz * speed, still }));
}
const drive = (cars: Car[], hx: number, hz: number, dt: number) => { for (const c of cars) { c.x += hx * c.speed * dt; c.z += hz * c.speed * dt; } };

/** One walker stepped the way the town steps it, with nothing else to decide for them. */
function lone(x: number, z: number, heading = 0) {
  const at = nav.nearest([x, 0, z], 2)!, w = Object.assign(new Walker(at[0], at[1], at[2], heading), { look: null as { x: number; y: number; z: number } | null }) as Sensing;
  const sense = new CarSense(), manager = new EntityManager();
  manager.add(w);
  let now = 0;
  const step = (cars: Car[]) => {
    w.rounds = cars.map((c) => ({ x: c.x, z: c.z, radius: c.radius, reach: c.radius + (c.speed > 1.5 ? 5 : 1.6), still: c.still }));
    senseCars(w, sense, now, DT, cars, nav);
    w.paused = sense.mode === "kerb" || sense.mode === "look";
    w.before(); manager.update(DT); w.after(DT, nav);
    now += DT;
  };
  return { w, sense, step, time: () => now };
}

test("a car's course: when it reaches a point, and how it is read from the circles", () => {
  const c: Car = { x: 0, z: 0, radius: 1, speed: 10, vx: 0, vz: 10 };
  expect(arrival(c, 0, 20, 1, 5)).toBeCloseTo(1.9, 1);
  expect(arrival(c, 6, 20, 1, 5)).toBe(Infinity);
  expect(arrival(c, 0, -20, 1, 5)).toBe(Infinity);
  expect(arrival(c, 0, 80, 1, 5)).toBe(Infinity);
  expect(segGap(0, 0, 10, 0, 5, -3, 5, 3)).toBe(0);
  expect(segGap(0, 0, 10, 0, 0, 3, 10, 3)).toBeCloseTo(3);
  // The circles of driveObstacles carry no speed: the watch finds it, and how long a car has stood.
  const was = driveObstacles.splice(0), drove = { ...driveState };
  try {
    const watch = new CarWatch();
    driveObstacles.push({ x: 0, z: 0, radius: 1 }, { x: 30, z: 30, radius: 1 });
    let cars = watch.update(driveObstacles, 0);
    for (let i = 1; i <= 30; i++) { driveObstacles[0].z += .15; cars = watch.update(driveObstacles, i / 30); }
    expect(cars[0].vz!).toBeGreaterThan(3.2); expect(cars[0].speed).toBeLessThan(5.2); expect(cars[0].still).toBe(0);
    expect(cars[1].speed).toBeLessThan(.2); expect(cars[1].still!).toBeGreaterThan(.8);
    // Asked twice in one frame, it answers the same.
    expect(watch.update(driveObstacles, 1)).toBe(cars);
    // The visitor's own car is known from driveState.
    Object.assign(driveState, { active: true, moving: true, x: 0, z: driveObstacles[0].z, heading: Math.PI / 2, speed: 6 });
    cars = watch.update(driveObstacles, 1.1, driveState);
    expect(cars[0].own).toBe(true); expect(cars[0].vx!).toBeCloseTo(6); expect(cars[1].own).toBe(false);
  } finally { driveObstacles.splice(0, driveObstacles.length, ...was); Object.assign(driveState, drove); }
});

test("somebody looks up now and then, not everybody at once", () => {
  let most = 0, seen = 0;
  for (let t = 0; t < 120; t += .5) { let n = 0; for (let i = 0; i < 12; i++) if (glanceUp(i, t, 8, 6)) n++; most = Math.max(most, n); seen += n; }
  expect(most).toBeLessThan(6); expect(seen).toBeGreaterThan(20);
  expect(glanceUp(1, 0, 8, 20)).toBe(0); expect(glanceUp(1, 0, 30, 6)).toBe(0);
  let waves = 0; for (let t = 0; t < 120; t += .5) for (let i = 0; i < 12; i++) if (glanceUp(i, t, 8, 6) === 2) waves++;
  expect(waves).toBeGreaterThan(0);
});

test("a car driven straight at somebody misses: they step aside in time and then go on", () => {
  const { w, sense, step } = lone(9, 150);
  const goal = nav.nearest([9, 0, 186], 2)!;
  expect(w.goTo(nav, goal)).toBe(true);
  const cars = car(9, 118, 0, 1, 8);
  let nearest = Infinity, aside = 0, dodged = false;
  for (let i = 0; i < 40 / DT; i++) {
    step(cars); drive(cars, 0, 1, DT);
    if (sense.mode === "dodge") dodged = true;
    for (const c of cars) nearest = Math.min(nearest, Math.hypot(w.position.x - c.x, w.position.z - c.z) - c.radius);
    if (Math.abs(w.position.z - cars[1].z) < 2) aside = Math.max(aside, Math.abs(w.position.x - cars[1].x));
  }
  expect(dodged).toBe(true);
  expect(nearest, "never inside a circle").toBeGreaterThan(0);
  expect(aside, "well to the side as it passed").toBeGreaterThan(1.6);
  expect(Math.hypot(w.position.x - goal[0], w.position.z - goal[2]), "went on to where they were going").toBeLessThan(2);
});

test("the walker looks before the carriageway and waits for a car, but not for long", () => {
  // The ring road's north–south arm, away from any marked crossing.
  const { w, sense, step } = lone(60, 103.2);
  const goal = nav.nearest([60, 0, 121], 2)!;
  expect(w.goTo(nav, goal)).toBe(true);
  const cars = car(15, 109, 1, 0, 10);
  let held = 0, onto = 0;
  for (let i = 0; i < 40 / DT; i++) {
    const was = onRoad(w.position.x, w.position.z);
    step(cars); drive(cars, 1, 0, DT);
    if (sense.mode === "kerb") held += DT;
    if (!was && onRoad(w.position.x, w.position.z)) {
      onto++;
      for (const c of cars) expect(arrival(c, w.position.x, w.position.z, c.radius + .5, 3), "no car within 3 s of the point").toBe(Infinity);
    }
  }
  expect(held).toBeGreaterThan(.5);
  expect(onto).toBeGreaterThan(0);
  expect(Math.hypot(w.position.x - goal[0], w.position.z - goal[2])).toBeLessThan(2);
  // A car that never comes to an end: they wait, then go anyway.
  const again = lone(60, 103.2);
  again.w.goTo(nav, goal);
  const steady = car(44, 109, 1, 0, 6);
  let waited = 0, crossed = false;
  for (let i = 0; i < 60 / DT; i++) {
    again.step(steady);
    if (again.sense.mode === "kerb") waited += DT;
    if (onRoad(again.w.position.x, again.w.position.z)) crossed = true;
  }
  expect(waited).toBeLessThan(13); expect(crossed).toBe(true);
});

test("on the zebra they have the right of way: a car waiting 4 m away does not stop them", () => {
  const { w, sense, step } = lone(-4.6, ZEBRA.z);
  const goal = nav.nearest([4.6, 0, ZEBRA.z], 1.5)!;
  expect(w.goTo(nav, goal)).toBe(true);
  const waiting = car(2.4, ZEBRA.z - 6.3, 0, 1, 0, 30);
  let held = 0, time = 0;
  for (; time < 12 && Math.hypot(w.position.x - goal[0], w.position.z - goal[2]) > .6; time += DT) { step(waiting); if (sense.mode !== "none") held += DT; }
  expect(held).toBe(0);
  expect(time).toBeLessThan(11);
  // One right on them and still going fast: they stop, for no more than four seconds.
  const near = lone(-4.6, ZEBRA.z), hurrying: Car[] = [{ x: -2.6, z: ZEBRA.z + 3.4, radius: 1, speed: 5, vx: 0, vz: 0 }];
  near.w.goTo(nav, goal);
  let waited = 0, arrived = 0;
  for (let t = 0; t < 16; t += DT) { near.step(hurrying); if (near.sense.mode === "kerb") waited += DT; if (!arrived && Math.hypot(near.w.position.x - goal[0], near.w.position.z - goal[2]) < .8) arrived = t; }
  expect(waited).toBeGreaterThan(.3); expect(waited).toBeLessThanOrEqual(4.2);
  expect(arrived).toBeGreaterThan(0);
});

test("a stopped car in the way means another way round, not pushing", () => {
  const { w, step } = lone(8.4, 70);
  const goal = nav.nearest([8.4, 0, 110], 2)!;
  expect(w.goTo(nav, goal)).toBe(true);
  const parked = car(8.4, 90, 0, 1, 0, 60);
  let nearest = Infinity;
  for (let i = 0; i < 70 / DT; i++) { step(parked); for (const c of parked) nearest = Math.min(nearest, Math.hypot(w.position.x - c.x, w.position.z - c.z) - c.radius); }
  expect(nearest).toBeGreaterThan(0);
  expect(Math.hypot(w.position.x - goal[0], w.position.z - goal[2]), "got past").toBeLessThan(2.5);
});

/** Four residents set down where it matters, nothing else for them to do for the first moments. */
function few(ids: string[]) {
  const town = new Town(nav, RESIDENTS.filter((r) => ids.includes(r.id)));
  town.settle(12);
  return town;
}

test("a horn turns heads within 25 m and nobody beyond; those in front of the car hurry off the road", () => {
  const town = few(["bala", "marco", "hana", "dev"]);
  const [front, beside, far, between] = town.people;
  const put = (p: typeof front, x: number, z: number) => { p.place(...nav.nearest([x, 0, z], 3)!); p.brain.clearSubgoals(); p.reflexUntil = town.time + 3; p.faceTo = null; };
  put(front, -2.4, 157); put(beside, 9, 152); put(far, 9, 190); put(between, 9, 168);
  const where = { x: -2.4, z: 150 };
  town.step(DT, 12, null, car(where.x, where.z, 0, 1, 0));
  town.horn(where.x, where.z, 0);
  let dodged = false;
  for (let i = 0; i < 20; i++) { town.step(DT, 12, null, []); if (front.sense.mode === "dodge") dodged = true; }
  const looking = (p: typeof front) => !!p.look && Math.hypot(p.look.x - where.x, p.look.z - where.z) < .5;
  expect(dodged, "in front, on the road: out of the way").toBe(true);
  expect(looking(beside) || beside.sense.glanceUntil > 0).toBe(true);
  expect(looking(between) || between.sense.glanceUntil > 0, "18 m away still looks").toBe(true);
  expect(far.sense.glanceUntil, "40 m away does not").toBe(0);
  expect(beside.sense.mode, "beside the car, on the pavement, stays put").not.toBe("dodge");
});

test("a visitor in flight is nobody's neighbour: no room made, no hello, and now and then a look up", () => {
  const ground = nav.nearest([9, 0, 140], 2)!;
  const run = (height: number | undefined, seconds: number) => {
    const town = few(RESIDENTS.slice(0, 4).map((r) => r.id));
    town.people.forEach((p, i) => { p.place(...nav.nearest([6 + i * 1.6, 0, 140 + i], 3)!); p.brain.clearSubgoals(); });
    let up = 0, stepped = 0, said = 0;
    const fly = height !== undefined, cam = { x: ground[0], y: ground[1] + (fly ? height : 1.6), z: ground[2], away: fly, height };
    for (let i = 0; i < seconds / DT; i++) {
      town.step(DT, 12, cam, []);
      for (const p of town.people) {
        if (p.rounds.some((r) => Math.hypot(r.x - cam.x, r.z - cam.z) < 1)) stepped++;
        if (p.look && Math.abs(p.look.y - cam.y) < .01 && Math.hypot(p.look.x - cam.x, p.look.z - cam.z) < .01) up++;
        if (p.line && /Good|Hello|again|meeting/.test(p.line.text)) said++;
      }
    }
    return { up, stepped, said };
  };
  const low = run(8, 60), high = run(30, 60), onFoot = run(undefined, 20);
  expect(low.stepped, "nobody makes room for the camera").toBe(0);
  expect(low.said, "nobody says hello to it").toBe(0);
  expect(low.up, "somebody looks up within a minute").toBeGreaterThan(0);
  expect(high.up, "30 m is too high to notice").toBe(0);
  expect(onFoot.stepped, "on the ground they do make room").toBeGreaterThan(0);
});

test("ten minutes of town among moving and parked cars: nobody in a car, in a wall or off the mesh, and nobody stuck", () => {
  const town = new Town(nav, RESIDENTS);
  town.settle(16);
  const parked = [...car(9, 90, 0, 1, 0, 100), ...car(-9.4, 125, 0, 1, 0, 100)];
  const lane = car(-2.4, 62, 0, 1, 9), back = car(2.4, 236, 0, -1, 9), ring = car(-110, 109, 1, 0, 9), ringBack = car(110, 115, -1, 0, 9);
  const wrap = (cs: Car[], axis: "x" | "z", from: number, to: number, dir: 1 | -1) => { for (const c of cs) if ((c[axis] - to) * dir > 0) c[axis] = from + (c[axis] - to); };
  let inCar = 0, inside = 0, off = 0, longest = 0;
  const still = town.people.map(() => 0), seen = new Set<string>();
  for (let i = 0; i < 10 * 60 / DT; i++) {
    for (const [cs, hx, hz] of [[lane, 0, 1], [back, 0, -1], [ring, 1, 0], [ringBack, -1, 0]] as const) drive(cs, hx, hz, DT);
    wrap(lane, "z", 62, 236, 1); wrap(back, "z", 236, 62, -1); wrap(ring, "x", -110, 110, 1); wrap(ringBack, "x", 110, -110, -1);
    const cars = [...parked, ...lane, ...back, ...ring, ...ringBack];
    const was = town.people.map((p) => [p.position.x, p.position.z]);
    town.step(DT, 16, { x: -20, y: 0, z: 172 }, cars);
    town.people.forEach((p, k) => {
      if (p.indoors) return;
      for (const c of cars) if (Math.hypot(p.position.x - c.x, p.position.z - c.z) < c.radius) inCar++;
      if (p.sense.mode !== "none") seen.add(p.sense.mode);
      const moved = Math.hypot(p.position.x - was[k][0], p.position.z - was[k][1]) / DT;
      if (p.route.length && !p.sitting && !p.settled && !p.partner && moved < .1) still[k] += DT; else still[k] = 0;
      longest = Math.max(longest, still[k]);
      if (p.settled || p.slide) return;
      const [rx, rz] = resolvePosition(p.position.x, p.position.z, .25, p.position.y);
      if (Math.hypot(rx - p.position.x, rz - p.position.z) > .03) inside++;
      if (i % 6 === 0 && !nav.nearest(p.at, .6)) off++;
    });
  }
  expect({ inCar, inside, off }).toEqual({ inCar: 0, inside: 0, off: 0 });
  expect(longest, "nobody stands still for 20 s meaning to walk").toBeLessThan(20);
  expect(OBSTACLES.length).toBeGreaterThan(0);
  expect(seen.size, "the cars were noticed at all").toBeGreaterThan(0);
});
