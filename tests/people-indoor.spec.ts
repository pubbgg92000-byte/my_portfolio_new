import { expect, test } from "@playwright/test";
import { nearestSeat, SEATS, standSpot } from "../components/world/hero-actions";
import { HOSTS } from "../components/world/hosts";
import { PLACES, resolvePosition } from "../components/world/layout";
import { DOORS, roomAt } from "../components/world/mansion-derive";
import { AGENT_RADIUS, corridorsFor, createCrowd, findPath, INDOOR_CORRIDOR, stepCrowd, walkable } from "../components/world/people-crowd";
import { AUDIENCE, INDOOR_SITES, inSight, ROOM_SEATS, THEATRE_SEATS } from "../components/world/people-indoor";
import { tourViews } from "../components/world/tour";

const crowdOf = (site: (typeof INDOOR_SITES)[number], people = site.people) => createCrowd(people, site.seed, corridorsFor(tourViews(), site.indoor.floor), site);

test("every wing has clear places to look, talk and walk", () => {
  for (const site of INDOOR_SITES) {
    const { world, graph } = crowdOf(site);
    const looks = site.looks.filter((s) => walkable(world, s.x, s.z));
    console.log(site.id, `looks ${looks.length}/${site.looks.length}`, `nodes ${graph.nodes.length}`);
    expect(looks.length, `${site.id} looks`).toBeGreaterThanOrEqual(site.people);
    for (const c of site.chats) { expect(walkable(world, ...c.a), `${site.id} chat ${c.a}`).toBe(true); expect(walkable(world, ...c.b), `${site.id} chat ${c.b}`).toBe(true); }
    for (const s of looks) expect(findPath(world, graph, site.chats[0].a, [s.x, s.z]), `${site.id} way to ${s.x.toFixed(1)},${s.z.toFixed(1)}`).not.toBeNull();
  }
});

for (const site of INDOOR_SITES) test(`people in the ${site.id} wing stay in their rooms, apart, and out of the tour's shots for 10 minutes`, () => {
  const crowd = crowdOf(site), [x0, z0, x1, z1] = site.bounds;
  let off = 0, inShot = 0, inDoor = 0, gap = Infinity, looking = 0, steps = 0, fastest = 0;
  const doors = DOORS.filter((d) => site.rooms.includes(d.room) !== site.rooms.includes(d.to));
  for (let t = 0; t < 600; t += .1) {
    // The visitor walks through the wing.
    const player = { x: (x0 + x1) / 2 + Math.sin(t / 17) * 3, z: (z0 + z1) / 2 + Math.sin(t / 31) * (z1 - z0) * .35 };
    stepCrowd(crowd, .1, player);
    for (const a of crowd.agents) {
      steps++;
      if (a.state === "look") looking++;
      fastest = Math.max(fastest, a.speed);
      if (!walkable(crowd.world, a.x, a.z, -2, AGENT_RADIUS - .05) || !site.rooms.includes(roomAt(a.x, a.z, a.floor)?.id ?? "")) off++;
      for (const d of doors) if (Math.hypot(a.x - (d.axis === "x" ? d.c : d.line), a.z - (d.axis === "x" ? d.line : d.c)) < .6) inDoor++;
      for (const [[ax, az], [bx, bz]] of crowd.world.corridors) {
        const dx = bx - ax, dz = bz - az, k = Math.min(1, Math.max(0, ((a.x - ax) * dx + (a.z - az) * dz) / (dx * dx + dz * dz || 1)));
        if (Math.hypot(a.x - ax - k * dx, a.z - az - k * dz) < INDOOR_CORRIDOR) inShot++;
      }
      for (const b of crowd.agents) if (b.id > a.id) gap = Math.min(gap, Math.hypot(a.x - b.x, a.z - b.z));
    }
  }
  expect(off).toBe(0);
  expect(inShot).toBe(0);
  expect(inDoor).toBe(0);
  expect(gap).toBeGreaterThan(.4);
  expect(fastest, "nobody runs indoors").toBeLessThan(1.3);
  expect(looking / steps, "mostly looking at the work").toBeGreaterThan(.3);
});

test("no two people in a wing look the same, and nobody looks like the host there", () => {
  for (const site of INDOOR_SITES) {
    const names = site.cast!.map((c) => `${c.person}-${c.outfit}`);
    expect(site.cast!.length).toBeGreaterThanOrEqual(site.people);
    expect(new Set(names).size, site.id).toBe(names.length);
    for (const h of HOSTS) if (site.rooms.includes(roomAt(h.x, h.z, h.y)?.id ?? "")) expect(site.cast!.map((c) => c.person), `${site.id} host ${h.id}`).not.toContain(h.person);
  }
  expect(AUDIENCE.map((a) => a.person + a.outfit)).toHaveLength(new Set(AUDIENCE.map((a) => a.person + a.outfit)).size);
});

test("the visitor can sit in any free theatre seat and stand up again", () => {
  expect(THEATRE_SEATS).toHaveLength(12);
  for (const s of THEATRE_SEATS) expect(Math.sin(s.facing), "chairs face the screen on the east wall").toBeCloseTo(1, 5);
  const free = SEATS.filter((s) => THEATRE_SEATS.some((t) => t === s));
  expect(free).toHaveLength(12 - AUDIENCE.length);
  for (const s of free) {
    expect(nearestSeat(s.x + 1, s.z, s.floor)?.seat).toBe(s);
    const [x, z] = standSpot(s), [rx, rz] = resolvePosition(x, z, .38, s.floor);
    expect(Math.hypot(rx - x, rz - z), `${s.x},${s.z}`).toBeLessThan(.01);
  }
  // Seats belong to their own floor.
  expect(nearestSeat(free[0].x, free[0].z, 8.5)).toBeNull();
  expect(nearestSeat(-17, 21, 0)?.seat.floor).toBeUndefined();
});

test("the theatre is entered beside the seats, with the audience and the screen ahead", () => {
  const p = PLACES.find((q) => q.id === "theatre")!, [x, z] = p.position;
  const [rx, rz] = resolvePosition(x, z, .45, p.floor);
  expect(Math.hypot(rx - x, rz - z)).toBeLessThan(.01);
  const ahead = AUDIENCE.filter((a) => { const s = THEATRE_SEATS[a.seat]; return (s.x - x) * -Math.sin(p.yaw) + (s.z - z) * -Math.cos(p.yaw) > 0; });
  expect(ahead.length).toBeGreaterThanOrEqual(3);
});

test("people behind walls are not drawn, and those seen through a door or window are", () => {
  const hall = { x: 0, z: -24 };
  expect(inSight(hall, { x: 8, z: -20 }, 0), "same room").toBe(true);
  expect(inSight(hall, { x: 18, z: -24 }, 0), "through the arch to the east gallery").toBe(true);
  expect(inSight(hall, { x: 18, z: -46 }, 0), "behind the wall").toBe(false);
  expect(inSight({ x: 0, z: 10 }, { x: 0, z: -12 }, 0), "through the front doors").toBe(true);
  expect(inSight({ x: 4, z: 270 }, { x: 2.4, z: 289 }, 0), "out at the pier").toBe(true);
});

test("every sofa and chair can be sat on and left again", () => {
  expect(ROOM_SEATS.length).toBeGreaterThan(40);
  for (const s of ROOM_SEATS) {
    const [x, z] = standSpot(s), [rx, rz] = resolvePosition(x, z, .3, s.floor);
    expect(Math.hypot(rx - x, rz - z), `${s.x},${s.z}`).toBeLessThan(.02);
    expect(roomAt(x, z, s.floor)?.id, `${s.x},${s.z}`).toBe(roomAt(s.x, s.z, s.floor)?.id);
  }
});
