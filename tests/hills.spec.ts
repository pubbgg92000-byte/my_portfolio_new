import { expect, test } from "@playwright/test";
import { BOULDERS, GRID, hillHeight, hillSlope, LANTERNS, PINES, SUMMIT, TRAIL, trailAt } from "../components/world/hills";
import { AVENUE, groundHeight, pavedHeight, PAVEMENT_HEIGHT, pavementGaps, PLACES, resolvePosition, ringDistance, RING } from "../components/world/layout";
import { newBody, stepBody } from "../components/world/people-player";
import { stopsFor } from "../components/world/car-route";
import { HILL_PARKING } from "../components/world/hill-road";
import { DECK } from "../components/world/observatory";

/** The raised strip on both sides of the ring road, apart from the avenue and the parking bays. */
const onPavement = (x: number, z: number) => {
  const d = Math.abs(ringDistance(x, z)) - RING.roadWidth / 2;
  return d >= 0 && d <= 2.7 && !(z > 0 && Math.abs(x) < AVENUE.width / 2 + 1.5) && !pavementGaps.some((gap) => gap(x, z));
};

test("the hills start clear of the road and stay a sensible height", () => {
  for (let x = -170; x < 156; x += 4) for (let z = -248; z < -100; z += 4) {
    const h = hillHeight(x, z);
    expect(h).toBeGreaterThanOrEqual(0);
    expect(h).toBeLessThan(32);
    if (Math.abs(ringDistance(x, z)) < RING.roadWidth / 2 + 3) expect(h).toBe(0);
    // Beyond the lawn the sand slopes into the sea, except where a hill stands.
    if (h > 0 || Math.hypot(x, z) < 257) expect(groundHeight(x, z, 0)).toBe(h > 0 ? h : onPavement(x, z) ? PAVEMENT_HEIGHT : pavedHeight(x, z));
  }
  expect(GRID.y.every(Number.isFinite)).toBe(true);
});

test("the trail climbs evenly from the road to a level summit", () => {
  expect(ringDistance(TRAIL[0].x, TRAIL[0].z)).toBeLessThan(20);
  for (let i = 1; i < TRAIL.length; i++) {
    const a = TRAIL[i - 1], b = TRAIL[i];
    expect((b.y - a.y) / Math.hypot(b.x - a.x, b.z - a.z)).toBeLessThan(.42);
  }
  for (let a = 0; a < 6.3; a += .5) for (const r of [0, 4, 6]) expect(hillHeight(SUMMIT.x + Math.cos(a) * r, SUMMIT.z + Math.sin(a) * r)).toBeCloseTo(SUMMIT.y, 0);
});

test("a visitor can follow the trail to the observatory with both feet on the ground", () => {
  const env = { ground: groundHeight, resolve: resolvePosition, indoor: () => false, blocked: () => false };
  const b = newBody(TRAIL[0].x, groundHeight(TRAIL[0].x, TRAIL[0].z, 0), TRAIL[0].z);
  let i = 1, t = 0;
  for (; i < TRAIL.length && t < 90; t += 1 / 60) {
    const dx = TRAIL[i].x - b.x, dz = TRAIL[i].z - b.z, d = Math.hypot(dx, dz);
    if (d < .8) { i++; continue; }
    stepBody(b, { dx: dx / d, dz: dz / d, run: true, jump: false }, 1 / 60, env);
    expect(Math.abs(b.y - groundHeight(b.x, b.z, b.y))).toBeLessThan(.35);
  }
  expect(i).toBe(TRAIL.length);
});

test("nothing stands on the trail or in the camp, quick travel arrives at the deck and the car stops in a bay at the top", () => {
  for (const p of [...PINES, ...BOULDERS]) {
    expect(trailAt(p.x, p.z).d).toBeGreaterThan(2);
    expect(Math.hypot(p.x - SUMMIT.x, p.z - SUMMIT.z)).toBeGreaterThan(SUMMIT.flat);
  }
  for (const p of BOULDERS) expect(hillSlope(p.x, p.z)).toBeGreaterThan(.4);
  for (const l of LANTERNS) expect(trailAt(l.x, l.z).d).toBeGreaterThan(1.5);
  const place = PLACES.find((p) => p.id === "observatory")!;
  const [x, z] = resolvePosition(...place.position, .5, SUMMIT.y);
  expect(Math.hypot(x - place.position[0], z - place.position[1])).toBeLessThan(.01);
  // Quick travel arrives beside the gap in the deck's west rail, on the level top.
  expect(Math.hypot(x - DECK.minX, z - DECK.gap.z)).toBeLessThan(4);
  expect(Math.hypot(x - SUMMIT.x, z - SUMMIT.z)).toBeLessThan(SUMMIT.flat);
  // The car takes the road up and stops in one of the bays at the top.
  const stop = stopsFor("observatory")[0];
  expect(HILL_PARKING.some((b) => b.x === stop.x && b.z === stop.z)).toBe(true);
});
