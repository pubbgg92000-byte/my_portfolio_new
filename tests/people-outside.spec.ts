import { expect, test } from "@playwright/test";
import { CIRCLE_OBSTACLES, groundHeight, PAVEMENT_HEIGHT, SEA_LEVEL, SURFACE } from "../components/world/layout";
import "../components/world/car-route";
import { createCrowd, onRoad, stepCrowd, walkable } from "../components/world/people-crowd";
import { CAROLERS, clearOf, createWalk, LOUNGERS, OUTINGS, OUTSIDE_SITES, POSED_SITES, stepWalk } from "../components/world/people-outside";
import { PARKED } from "../components/world/traffic-drive-physics";
import { treeSpots } from "../components/world/tree-spots";

// The trees people can bump into, as the forest adds them.
CIRCLE_OBSTACLES.push(...treeSpots(false).filter((t) => t.kind !== "shrub").map((t) => ({ x: t.x, z: t.z, radius: .34 * t.s })));

test.beforeEach(({}, info) => test.skip(info.project.name === "mobile", "Logic only"));

for (const site of OUTSIDE_SITES) test(`${site.id}: people walk about without sliding, sinking or touching anything`, () => {
  const crowd = createCrowd(site.people, site.seed, [], site), world = crowd.world;
  expect(crowd.graph.nodes.length).toBeGreaterThan(5);
  expect(site.looks.filter((s) => walkable(world, s.x, s.z)).length, "usable viewpoints").toBeGreaterThan(site.looks.length * .6);
  const moved = crowd.agents.map(() => 0);
  let sideways = 0, steps = 0;
  const bad = new Set<string>();
  for (let t = 0; t < 240; t += 1 / 30) {
    const from = crowd.agents.map((a) => [a.x, a.z]);
    stepCrowd(crowd, 1 / 30);
    crowd.agents.forEach((a, i) => {
      const dx = a.x - from[i][0], dz = a.z - from[i][1], d = Math.hypot(dx, dz);
      moved[i] += d;
      if (onRoad(a.x, a.z)) bad.add(`road ${a.x.toFixed(0)},${a.z.toFixed(0)}`);
      if (d > .02) { steps++; if ((dx * Math.sin(a.heading) + dz * Math.cos(a.heading)) / d < .6) sideways++; }
      if (groundHeight(a.x, a.z, 0) < SEA_LEVEL - .1) bad.add(`deep water ${a.x.toFixed(0)},${a.z.toFixed(0)}`);
    });
  }
  expect([...bad]).toEqual([]);
  expect(sideways / steps).toBeLessThan(.02);
  expect(Math.min(...moved), "everyone goes somewhere").toBeGreaterThan(8);
  // Neighbours in the cast differ.
  expect(new Set(site.cast!.map((c) => `${c.person}${c.outfit}`)).size).toBe(site.cast!.length);
});

for (const outing of OUTINGS) test(`${outing.id}: the way is clear, smooth and off the road`, () => {
  const walk = createWalk(outing);
  const bad = new Set<string>(), lap = walk.route.total / outing.speed;
  let last = walk.bodies.map((b) => b.heading);
  for (let t = 0; t < lap + 4; t += 1 / 30) {
    const from = walk.bodies.map((b) => [b.x, b.z]);
    stepWalk(walk, 1 / 30, null);
    walk.bodies.forEach((b, i) => {
      const here = `${b.person} at ${b.x.toFixed(0)},${b.z.toFixed(0)}`;
      if (!clearOf(b.x, b.z)) bad.add(`touching something: ${here}`);
      if (onRoad(b.x, b.z)) bad.add(`on the road: ${here}`);
      if (Math.hypot(b.x - from[i][0], b.z - from[i][1]) > outing.speed / 30 * 2.6) bad.add(`jump: ${here}`);
      if (Math.abs(Math.atan2(Math.sin(b.heading - last[i]), Math.cos(b.heading - last[i]))) > .35) bad.add(`spin: ${here}`);
    });
    last = walk.bodies.map((b) => b.heading);
  }
  expect([...bad]).toEqual([]);
});

test("walkers stop for the visitor and go on again", () => {
  const walk = createWalk(OUTINGS[0]);
  for (let i = 0; i < 90; i++) stepWalk(walk, 1 / 30, null);
  const b = walk.bodies[0], me = { x: b.x + Math.sin(b.heading) * 6, z: b.z + Math.cos(b.heading) * 6 };
  let nearest = Infinity;
  for (let i = 0; i < 300; i++) { stepWalk(walk, 1 / 30, me); nearest = Math.min(nearest, Math.hypot(b.x - me.x, b.z - me.z)); }
  expect(nearest).toBeGreaterThan(.7);
  expect(walk.speed).toBe(0);
  for (let i = 0; i < 90; i++) stepWalk(walk, 1 / 30, null);
  expect(walk.speed).toBeGreaterThan(2);
});

test("people who stay put have room and stand on the ground", () => {
  for (const site of [...POSED_SITES, CAROLERS]) site.people.forEach((p, i) => {
    if (!p.sit) expect(clearOf(p.x, p.z, .25), `${site.id} ${p.person}`).toBe(true);
    site.people.slice(i + 1).forEach((q) => { expect(Math.hypot(p.x - q.x, p.z - q.z), `${site.id} ${p.person} and ${q.person}`).toBeGreaterThan(.6); expect(`${p.person}${p.outfit}`).not.toBe(`${q.person}${q.outfit}`); });
  });
});

test("feet meet the raised pavement along the ring road, and its gaps", () => {
  expect(groundHeight(36, 121.3)).toBe(PAVEMENT_HEIGHT);
  expect(groundHeight(36, 102.6)).toBe(PAVEMENT_HEIGHT);
  expect(groundHeight(36, 107)).toBe(SURFACE.road);
  expect(groundHeight(0, 121.3)).toBe(SURFACE.road);
});

test("nobody walks through a parked car, and a visitor in flight stops nobody", () => {
  // The visitor's car in its bay beside the avenue, as three circles.
  for (const outing of OUTINGS) for (const [x, z] of outing.path) for (const o of [1.35, 0, -1.35]) expect(Math.hypot(x - PARKED.x, z - (PARKED.z + o)), `${outing.id} passes the parked car`).toBeGreaterThan(1.3);
  const walk = createWalk(OUTINGS[0]);
  for (let i = 0; i < 90; i++) stepWalk(walk, 1 / 30, null);
  const b = walk.bodies[0], above = { x: b.x + Math.sin(b.heading) * 3, z: b.z + Math.cos(b.heading) * 3, y: 12, height: 9 };
  for (let i = 0; i < 300; i++) stepWalk(walk, 1 / 30, above);
  expect(walk.speed).toBeGreaterThan(2);
});

test("every seat and lounger has room, and the people on them sit on clear ground", () => {
  for (const l of LOUNGERS) expect(groundHeight(l.x, l.z, 0), `lounger at ${l.x.toFixed(0)}`).toBeGreaterThan(SEA_LEVEL);
  for (const site of POSED_SITES) for (const p of site.people) expect(groundHeight(p.x, p.z, 0), `${site.id} ${p.person}`).toBeGreaterThan(SEA_LEVEL);
});
