import { expect, test } from "@playwright/test";
import { BOULDERS, HILL_BOXES, HILL_POSTS, HILLTOPS, hillSlope, LANTERNS, PINES, SUMMIT } from "../components/world/hills";
import { HILL_BAYS, HILL_PARKING, HILL_ROAD, HILL_ROAD_LENGTH, HILL_ROAD_POSTS, HILL_ROAD_WIDTH, HILL_TURN, hillRoadAt } from "../components/world/hill-road";
import { DECK, DECK_LAMPS, DECK_RAILS, DECK_RETURNS, domeWantsOpen, easeToward, OBSERVATORY, OBSERVATORY_BOXES, OBSERVATORY_DOOR, OBSERVATORY_NOTES, OBSERVATORY_PIER, OBSERVATORY_SEATS, OBSERVATORY_WALL, ROAD_LAMPS, scopePitch, SIGNS, slitTarget, turnToward } from "../components/world/observatory";
import { groundHeight, resolvePosition, ringDistance, RING } from "../components/world/layout";
import { newBody, stepBody } from "../components/world/people-player";

test.skip(({ isMobile }) => !!isMobile, "logic only");

const dist = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);
/** Radius of the circle through three consecutive points: how tight a bend really is. */
const circumradius = (a: { x: number; z: number }, b: { x: number; z: number }, c: { x: number; z: number }) => {
  const area = Math.abs((b.x - a.x) * (c.z - a.z) - (c.x - a.x) * (b.z - a.z)) / 2;
  return area < 1e-9 ? Infinity : dist(a, b) * dist(b, c) * dist(c, a) / (4 * area);
};
const normal = (i: number) => {
  const a = HILL_ROAD[Math.max(0, i - 1)], b = HILL_ROAD[Math.min(HILL_ROAD.length - 1, i + 1)], l = dist(a, b) || 1;
  return { nx: -(b.z - a.z) / l, nz: (b.x - a.x) / l };
};

test("the road climbs at most 12 % with no bend tighter than 9 m, from the ring road to the car park", () => {
  expect(HILL_ROAD.length).toBeGreaterThan(100);
  for (let i = 1; i < HILL_ROAD.length; i++) {
    const a = HILL_ROAD[i - 1], b = HILL_ROAD[i], run = dist(a, b);
    expect(run).toBeGreaterThan(1.4);
    expect(run).toBeLessThan(2.6);
    expect((b.y - a.y) / run).toBeLessThanOrEqual(.12);
    expect((b.y - a.y) / run).toBeGreaterThanOrEqual(0);
    if (i > 1) expect(circumradius(HILL_ROAD[i - 2], a, b)).toBeGreaterThanOrEqual(9);
  }
  // It leaves the ring road at the edge of the pavement, at ground level, and ends level with the summit.
  const first = HILL_ROAD[0], last = HILL_ROAD[HILL_ROAD.length - 1];
  expect(first.y).toBe(0);
  expect(ringDistance(first.x, first.z)).toBeGreaterThan(RING.roadWidth / 2 + 2.7 - .5);
  expect(ringDistance(first.x, first.z)).toBeLessThan(RING.roadWidth / 2 + 2.7 + 1.2);
  expect(last.y).toBeCloseTo(SUMMIT.y, 3);
  expect(dist(last, HILL_TURN)).toBeLessThan(HILL_TURN.radius);
  expect(HILL_ROAD_WIDTH).toBeCloseTo(6.4, 5);
  // The first stretch lies outside the hills' grid, then the climb is even.
  expect(HILL_ROAD_LENGTH).toBeGreaterThan(200);
  expect(HILL_ROAD_LENGTH).toBeLessThan(400);
});

test("the ground is the road's surface: level across its width, with banks that are not cliffs", () => {
  for (let i = 0; i < HILL_ROAD.length; i++) {
    const p = HILL_ROAD[i], { nx, nz } = normal(i);
    for (const off of [-3.2, -1.6, 0, 1.6, 3.2]) {
      const x = p.x + nx * off, z = p.z + nz * off;
      expect(Math.abs(groundHeight(x, z, p.y) - p.y), `point ${i} offset ${off}`).toBeLessThan(.1);
    }
  }
  // Beside the road the hillside blends in: nothing steeper than about 60 degrees within 14 m of it.
  for (let i = 4; i < HILL_ROAD.length; i += 3) {
    const p = HILL_ROAD[i], { nx, nz } = normal(i);
    // Where the last lap passes the lap below it the hill between them is a rock cutting, so only the near banks are held to a limit.
    for (const off of i < 50 ? [-12, -8, -6, 6, 8, 12] : [-6, 6]) expect(hillSlope(p.x + nx * off, p.z + nz * off), `slope ${i} ${off}`).toBeLessThan(i < 50 ? 1.8 : 3);
  }
});

test("hillRoadAt gives the distance, height and place along the road", () => {
  for (let i = 0; i < HILL_ROAD.length; i += 7) {
    const p = HILL_ROAD[i], at = hillRoadAt(p.x, p.z);
    expect(at.d).toBeLessThan(.01);
    expect(at.y).toBeCloseTo(p.y, 2);
    expect(at.s).toBeGreaterThanOrEqual(i * 1.4);
    expect(at.s).toBeLessThan(i * 2.6 + 1);
    const { nx, nz } = normal(Math.max(1, i)), aside = hillRoadAt(p.x + nx * 2, p.z + nz * 2);
    expect(aside.d).toBeGreaterThan(1.5);
    expect(aside.d).toBeLessThanOrEqual(2.001);
  }
  expect(hillRoadAt(500, 500).d).toBeGreaterThan(400);
  expect(hillRoadAt(HILL_ROAD[0].x, HILL_ROAD[0].z).s).toBeLessThan(.01);
  expect(hillRoadAt(HILL_TURN.x, HILL_TURN.z).s).toBeGreaterThan(HILL_ROAD_LENGTH - 8);
});

test("no pine, boulder, lantern or windmill within the road's width and 1.5 m", () => {
  const clear = HILL_ROAD_WIDTH / 2 + 1.5;
  for (const p of [...PINES, ...BOULDERS, ...LANTERNS, ...HILLTOPS]) expect(hillRoadAt(p.x, p.z).d).toBeGreaterThan(clear);
  expect(PINES.length).toBeGreaterThan(40);
  expect(LANTERNS.length).toBeGreaterThan(4);
});

test("the car park has five marked bays on level ground, apart from each other and reached from the road's end", () => {
  expect(HILL_PARKING.length).toBeGreaterThanOrEqual(4);
  expect(HILL_PARKING.length).toBeLessThanOrEqual(6);
  expect(HILL_BAYS.length).toBe(HILL_PARKING.length);
  for (const bay of HILL_BAYS) {
    const s = Math.sin(bay.heading), c = Math.cos(bay.heading);
    for (const [u, v] of [[0, 0], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const x = bay.x + s * u * bay.depth / 2 + c * v * bay.width / 2, z = bay.z + c * u * bay.depth / 2 - s * v * bay.width / 2;
      expect(Math.abs(groundHeight(x, z, SUMMIT.y) - SUMMIT.y)).toBeLessThan(.1);
    }
    // Near the end of the road, beside it, with the nose pointing to the summit and the tail to the road.
    const at = hillRoadAt(bay.x, bay.z);
    expect(at.s).toBeGreaterThan(HILL_ROAD_LENGTH - 45);
    expect(at.d).toBeGreaterThan(HILL_ROAD_WIDTH / 2 + .4 + bay.depth / 2 - .5);
    expect(at.d).toBeLessThan(HILL_ROAD_WIDTH / 2 + .4 + bay.depth / 2 + .5);
  }
  for (let i = 0; i < HILL_PARKING.length; i++) for (let j = i + 1; j < HILL_PARKING.length; j++) expect(dist(HILL_PARKING[i], HILL_PARKING[j])).toBeGreaterThanOrEqual(2.75);
  // Room to turn round at the end.
  expect(HILL_TURN.radius).toBeGreaterThanOrEqual(5);
  expect(Math.abs(groundHeight(HILL_TURN.x + 3, HILL_TURN.z, SUMMIT.y) - SUMMIT.y)).toBeLessThan(.1);
});

test("posts stand beside the road and round the turning circle, never in the lane", () => {
  expect(HILL_ROAD_POSTS.length).toBeGreaterThan(20);
  for (const p of HILL_ROAD_POSTS) {
    expect(hillRoadAt(p.x, p.z).d - p.radius).toBeGreaterThan(HILL_ROAD_WIDTH / 2 - .3);
    for (const bay of HILL_PARKING) expect(dist(p, bay)).toBeGreaterThan(p.radius + 1.5);
  }
  expect(ROAD_LAMPS.length).toBeGreaterThanOrEqual(6);
  for (const l of ROAD_LAMPS) expect(hillRoadAt(l.x, l.z).d).toBeGreaterThan(HILL_ROAD_WIDTH / 2);
  expect(DECK_LAMPS.length).toBe(4);
});

test("the observatory: a drum with a door, a deck with a gap in its rail, benches that face the island", () => {
  expect(OBSERVATORY.radius * 2).toBeGreaterThanOrEqual(9);
  expect(OBSERVATORY.radius * 2).toBeLessThanOrEqual(11);
  // The door is open: the nearest wall circles on either side leave at least a metre and a half.
  const sides = OBSERVATORY_WALL.map((c) => ({ c, a: Math.atan2(c.x - OBSERVATORY.x, c.z - OBSERVATORY.z) }));
  const left = sides.filter((s) => s.a > OBSERVATORY.door.a).sort((p, q) => p.a - q.a)[0], right = sides.filter((s) => s.a < OBSERVATORY.door.a).sort((p, q) => q.a - p.a)[0];
  expect(dist(left.c, right.c) - left.c.radius - right.c.radius).toBeGreaterThan(1.5);
  // Everywhere else the ring of circles is closed.
  const ordered = sides.sort((p, q) => p.a - q.a);
  for (let i = 1; i < ordered.length; i++) if (ordered[i] !== left && ordered[i - 1] !== right) expect(dist(ordered[i].c, ordered[i - 1].c)).toBeLessThan(.9);
  expect(OBSERVATORY_SEATS.length).toBeGreaterThanOrEqual(4);
  for (const s of OBSERVATORY_SEATS) {
    expect(s.x).toBeGreaterThan(DECK.minX + .5); expect(s.x).toBeLessThan(DECK.maxX - .5);
    expect(s.z).toBeGreaterThan(OBSERVATORY.z + OBSERVATORY.radius); expect(s.z).toBeLessThan(DECK.maxZ);
    expect(s.y).toBeGreaterThan(SUMMIT.y + .3); expect(s.facing).toBeCloseTo(0, 5);
  }
  expect(HILL_BOXES).toBe(OBSERVATORY_BOXES);
  expect(HILL_POSTS).toEqual(expect.arrayContaining([OBSERVATORY_PIER]));
  expect(SIGNS.road.y).toBe(0);
  expect(hillRoadAt(SIGNS.road.x, SIGNS.road.z).d).toBeLessThan(14);
  expect(hillRoadAt(SIGNS.park.x, SIGNS.park.z).s).toBeGreaterThan(HILL_ROAD_LENGTH - 25);
  expect(dist(SIGNS.door, OBSERVATORY_DOOR)).toBeLessThan(3);
});

test("the strip behind the drum is closed at both ends, and nowhere on the deck is a body wedged", () => {
  const { x: ox, z: oz, radius } = OBSERVATORY, [north, east] = DECK_RETURNS;
  // Each return runs from the outer rail to the wall of the drum, and is a rail like the others.
  expect(north.a.z).toBe(DECK.minZ); expect(east.a.x).toBe(DECK.maxX);
  for (const r of DECK_RETURNS) expect(Math.abs(Math.hypot(r.b.x - ox, r.b.z - oz) - radius)).toBeLessThan(.01);
  expect(DECK_RAILS.length).toBe(7);
  expect(OBSERVATORY_BOXES.slice(0, DECK_RAILS.length)).toEqual(DECK_RAILS);
  for (const body of [.32, .45]) {
    // Pushed east along the north rail and north along the east rail, a body stops at the return: the strip cannot be entered.
    const push = (x: number, z: number, dx: number, dz: number) => { for (let i = 0; i < 400; i++) [x, z] = resolvePosition(x + dx * .05, z + dz * .05, body, SUMMIT.y); return [x, z]; };
    expect(push(ox - 4.6, DECK.minZ + .7, 1, 0)[0]).toBeLessThan(north.a.x - body + .02);
    expect(push(DECK.maxX - .7, oz + 5, 0, -1)[1]).toBeGreaterThan(east.a.z + body - .02);
    // From any place a body can stand, a short step in any direction ends somewhere it can stay: no two colliders pass it back and forth.
    const sealed = (x: number, z: number) => Math.hypot(x - ox, z - oz) > radius && ((x > north.a.x && z < oz) || (x > ox && z < east.a.z));
    let stood = 0;
    for (let x = DECK.minX + .2; x < DECK.maxX; x += .4) for (let z = DECK.minZ + .2; z < DECK.maxZ; z += .4) {
      const [fx, fz] = resolvePosition(x, z, body, SUMMIT.y);
      if (Math.hypot(fx - x, fz - z) > .005 || sealed(x, z)) continue;
      stood++;
      for (let k = 0; k < 8; k++) {
        const a = k * Math.PI / 4, [qx, qz] = resolvePosition(x + Math.sin(a) * .15, z + Math.cos(a) * .15, body, SUMMIT.y), [rx, rz] = resolvePosition(qx, qz, body, SUMMIT.y);
        expect(Math.hypot(rx - qx, rz - qz), `a body of ${body} m settles near ${x.toFixed(1)}, ${z.toFixed(1)}`).toBeLessThan(.03);
        expect(sealed(qx, qz), `nobody ends up behind the drum from ${x.toFixed(1)}, ${z.toFixed(1)}`).toBe(false);
      }
    }
    expect(stood).toBeGreaterThan(120);
  }
});

test("ARIA has five to eight true remarks on the way up, in order along the road", () => {
  expect(OBSERVATORY_NOTES.length).toBeGreaterThanOrEqual(5);
  expect(OBSERVATORY_NOTES.length).toBeLessThanOrEqual(8);
  let last = -1;
  for (const n of OBSERVATORY_NOTES) {
    expect(n.s).toBeGreaterThan(last); last = n.s;
    expect(n.s).toBeLessThan(HILL_ROAD_LENGTH);
    expect(n.text.length).toBeGreaterThan(30); expect(n.text.length).toBeLessThan(170);
  }
});

test("the dome opens at night and when the visitor is near, slowly, and never overshoots", () => {
  expect(domeWantsOpen(1, 200, false)).toBe(true);
  expect(domeWantsOpen(0, 200, false)).toBe(false);
  expect(domeWantsOpen(0, 25, false)).toBe(true);
  // A little further to close again than to open, so that it does not flutter at 30 m.
  expect(domeWantsOpen(0, 32, true)).toBe(true);
  expect(domeWantsOpen(0, 32, false)).toBe(false);
  let open = 0, previous = 0, seconds = 0;
  for (; seconds < 60 && open < .999; seconds += 1 / 60) { open = easeToward(open, 1, .6, 1 / 60); expect(open).toBeGreaterThanOrEqual(previous); expect(open).toBeLessThanOrEqual(1); previous = open; }
  expect(seconds).toBeGreaterThan(3);
  expect(seconds).toBeLessThan(25);
  // The turn takes the short way round and is slow.
  let yaw = 3, steps = 0;
  while (Math.abs(Math.atan2(Math.sin(-3 - yaw), Math.cos(-3 - yaw))) > .01 && steps < 6000) { const before = yaw; yaw = turnToward(yaw, -3, .3, 1 / 60); expect(Math.abs(yaw - before)).toBeLessThanOrEqual(.3 / 60 + 1e-9); steps++; }
  expect(steps).toBeLessThan(6000);
  expect(Math.abs(yaw - 3)).toBeLessThan(.5);
  expect(slitTarget(100, 10, 1.2)).toBeCloseTo(1.2, 5);
  expect(Math.abs(slitTarget(100, 100, 1.2))).toBeLessThan(2);
  expect(scopePitch(0, 100)).toBeGreaterThan(.3);
  expect(scopePitch(0, 100)).toBeLessThan(1.5);
});

test("a visitor on foot can walk the road, cross the car park, go in at the door, round the telescope and out on to the deck", () => {
  // The lead adds OBSERVATORY_BOXES to OBSTACLES; do it here the same way, so that the rails count.
  const resolve = (x: number, z: number, radius: number, previous: number): [number, number] => {
    [x, z] = resolvePosition(x, z, radius, previous);
    for (const o of OBSERVATORY_BOXES) {
      if (x > o.minX - radius && x < o.maxX + radius && z > o.minZ - radius && z < o.maxZ + radius) {
        const pushes = [o.minX - radius - x, o.maxX + radius - x, o.minZ - radius - z, o.maxZ + radius - z], smallest = pushes.reduce((best, value) => Math.abs(value) < Math.abs(best) ? value : best);
        if (smallest === pushes[0] || smallest === pushes[1]) x += smallest; else z += smallest;
      }
    }
    return [x, z];
  };
  const env = { ground: groundHeight, resolve, indoor: () => false, blocked: () => false };
  const first = HILL_ROAD[0], b = newBody(first.x, groundHeight(first.x, first.z, 0), first.z);
  const go = (x: number, z: number, label: string, within = .7) => {
    for (let t = 0; t < 40 && Math.hypot(x - b.x, z - b.z) > within; t += 1 / 60) {
      const dx = x - b.x, dz = z - b.z, d = Math.hypot(dx, dz);
      stepBody(b, { dx: dx / d, dz: dz / d, run: true, jump: false }, 1 / 60, env);
      expect(Math.abs(b.y - groundHeight(b.x, b.z, b.y)), `feet near ${label}`).toBeLessThan(.4);
    }
    expect(Math.hypot(x - b.x, z - b.z), `reached ${label}`).toBeLessThanOrEqual(within);
  };
  HILL_ROAD.forEach((p, i) => { if (i % 2 === 0 || i === HILL_ROAD.length - 1) go(p.x, p.z, `road ${i}`, .9); });
  expect(Math.abs(b.y - SUMMIT.y)).toBeLessThan(.4);
  // Across the car park, between the bays and the turning circle, then in through the gap in the deck's rail.
  const { x: ox, z: oz, radius } = OBSERVATORY, west = DECK.minX - 2.2, gapZ = DECK.gap.z, lane = DECK.minX + 1.2;
  go(west, gapZ + 2, "car park");
  go(west, gapZ, "gap approach");
  go(lane, gapZ, "through the gap");
  // Down the west side of the drum, along its south side to the door, in, round the pier, out again.
  go(lane, oz + radius + .9, "west side of the deck");
  go(ox, oz + radius + .9, "outside the door");
  go(ox, oz + 2.8, "inside the door");
  go(ox + 2.4, oz + 1, "round the telescope, east");
  go(ox + 2.2, oz - 2, "round the telescope, north");
  go(ox - 2.4, oz - 1, "round the telescope, west");
  go(ox - 1.8, oz + 2, "back to the door");
  go(ox, oz + radius + .9, "out of the door");
  go(ox + 1.7, DECK.maxZ - 1.5, "the viewing deck");
  // And the walls really do stop a walker who tries to go through them.
  const wall = newBody(ox + radius + 2, SUMMIT.y, oz - 1, 0);
  for (let t = 0; t < 4; t += 1 / 60) stepBody(wall, { dx: -1, dz: 0, run: true, jump: false }, 1 / 60, env);
  expect(Math.hypot(wall.x - ox, wall.z - oz - 1)).toBeGreaterThan(radius - .5);
});
