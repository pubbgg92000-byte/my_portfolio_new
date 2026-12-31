import { expect, test } from "@playwright/test";
import { FLY, landingSpot, newFly, standable, stepFly, takeOffSpot, topSpeed, vantageSpot, type FlyInput } from "../components/world/fly";
import { BEACH_RADIUS, EYE_HEIGHT, groundHeight, insideHall, PLACES, resolvePosition, SEA_LEVEL } from "../components/world/layout";
import { ROOF } from "../components/world/mansion-derive";
import { blockedAt } from "../components/world/fly-in";
import { insideSolid, pushOut, sightBlock } from "../components/world/solid-bvh";
import { treeSpots } from "../components/world/tree-spots";
import { Vector3 } from "three";

test.skip(({ isMobile }) => !!isMobile, "logic only");

/** A small seeded random source, so a failure can be repeated. */
const random = (seed: number) => () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
const idle: FlyInput = { forward: 0, strafe: 0, lift: 0, yaw: 0, pitch: 0 };

test("the velocity comes to rest without overshoot, and covers the same distance at any frame rate", () => {
  const distances: number[] = [];
  for (const fps of [30, 60, 144]) {
    const s = newFly(0, 400, 0); // far above everything, no limits near
    s.y = 100;
    const dt = 1 / fps;
    let peak = 0;
    // One second of full speed ahead, then let go for two seconds.
    for (let i = 0; i < fps; i++) { stepFly(s, { ...idle, forward: 1, yaw: Math.PI / 2 }, dt); peak = Math.max(peak, Math.hypot(s.vx, s.vz)); }
    expect(peak).toBeLessThanOrEqual(topSpeed(100) + 1e-6);
    let last = Math.hypot(s.vx, s.vz);
    for (let i = 0; i < fps * 2; i++) {
      stepFly(s, { ...idle, yaw: Math.PI / 2 }, dt);
      const now = Math.hypot(s.vx, s.vz);
      expect(now).toBeLessThanOrEqual(last + 1e-9); // only ever slows
      expect(s.vx).toBeLessThanOrEqual(1e-9); // never turns round (yaw pi/2 looks along -x)
      last = now;
    }
    expect(last).toBeLessThan(.01);
    distances.push(Math.hypot(s.x, s.z));
  }
  for (const d of distances) expect(Math.abs(d - distances[0]) / distances[0]).toBeLessThan(.03);
});

test("it is slow near the ground and quick above the roofs, and speed never passes the top", () => {
  expect(topSpeed(.5)).toBeCloseTo(FLY.low, 5);
  expect(topSpeed(60)).toBeCloseTo(FLY.top, 5);
  expect(topSpeed(10)).toBeGreaterThan(FLY.low);
  expect(topSpeed(10)).toBeLessThan(FLY.top);
});

test("ten thousand random steps over the island never end inside a solid, under the ground or too near the sea", () => {
  const rand = random(7);
  const s = newFly(0, 30, 120);
  const input: FlyInput = { ...idle };
  let bad = "", hall = 0, steps = 0;
  const floor = SEA_LEVEL + FLY.seaMargin - 1e-6;
  for (let i = 0; i < 10000 && !bad; i++) {
    // Keys held for a while, then something else; now and then a jump to somewhere else on the island and out to sea.
    if (i % 25 === 0) {
      Object.assign(input, { forward: rand() < .8 ? 1 : -1 * rand(), strafe: rand() * 2 - 1, lift: rand() * 2 - 1, yaw: rand() * Math.PI * 2, pitch: (rand() - .5) * 2 });
    }
    if (i % 400 === 399) { const a = rand() * Math.PI * 2, r = rand() * 330; Object.assign(s, newFly(Math.cos(a) * r, 2 + rand() * 60, Math.sin(a) * r)); }
    stepFly(s, input, [1 / 30, 1 / 60, 1 / 144, .05][i % 4]);
    steps++;
    if (insideHall(s.x, s.z, s.y)) hall++;
    if (insideSolid(s.x, s.y, s.z)) bad = `inside a solid at ${s.x.toFixed(1)}, ${s.y.toFixed(1)}, ${s.z.toFixed(1)} (step ${i})`;
    else if (s.y < groundHeight(s.x, s.z, 0) - 1e-6) bad = `under the ground at step ${i}`;
    else if (s.y < floor) bad = `below the sea margin at step ${i}`;
    else if (s.y > FLY.ceilingHard + 1e-6 || Math.hypot(s.x, s.z) > FLY.wallHard + 1e-6) bad = `outside the air space at step ${i}`;
  }
  expect(bad).toBe("");
  expect(hall).toBe(0);
  expect(steps).toBe(10000);
});

test("flying straight at the mansion stops outside it and the rooms never load", () => {
  const s = newFly(0, 8, 90);
  for (let i = 0; i < 60 * 12; i++) {
    stepFly(s, { ...idle, forward: 1, yaw: 0, pitch: 0 }, 1 / 60);
    expect(insideHall(s.x, s.z, s.y)).toBe(false);
    expect(insideSolid(s.x, s.y, s.z)).toBe(false);
  }
  expect(s.z).toBeGreaterThan(-1);
});

test("a landing ends on ground that can be stood on: above a roof, above water and above open ground", () => {
  const roof = landingSpot(0, -30); // above the mansion
  const sea = landingSpot(300, 40);
  const open = landingSpot(0, 88);
  for (const spot of [roof, sea, open]) {
    expect(standable(spot.x, spot.z)).toBe(true);
    expect(insideHall(spot.x, spot.z, spot.y)).toBe(false);
    expect(Math.hypot(spot.x, spot.z)).toBeLessThan(BEACH_RADIUS);
    const [rx, rz] = resolvePosition(spot.x, spot.z, .45, 0);
    expect(Math.hypot(rx - spot.x, rz - spot.z)).toBeLessThan(.05);
    expect(spot.y).toBeCloseTo(groundHeight(spot.x, spot.z, 0), 5);
  }
  expect(Math.hypot(roof.x - 0, roof.z + 30)).toBeGreaterThan(5); // it had to move off the roof
  expect(Math.hypot(sea.x - 300, sea.z - 40)).toBeGreaterThan(5);
  expect(Math.hypot(open.x, open.z - 88)).toBeLessThan(.01); // open ground: straight down
  // From a ring of random points: always somewhere to stand.
  const rand = random(3);
  for (let i = 0; i < 200; i++) {
    const a = rand() * Math.PI * 2, r = rand() * 320, spot = landingSpot(Math.cos(a) * r, Math.sin(a) * r);
    expect(standable(spot.x, spot.z)).toBe(true);
  }
});

test("taking off and landing keep the place and the heading", () => {
  const rand = random(11);
  let checked = 0, close = 0;
  for (let i = 0; i < 300; i++) {
    const a = rand() * Math.PI * 2, r = rand() * 200, x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (!standable(x, z)) continue;
    const g = groundHeight(x, z, 0), up = takeOffSpot(x, g, z);
    expect(Math.hypot(up.x - x, up.z - z)).toBeLessThan(1.5);
    expect(up.y).toBeGreaterThan(g + EYE_HEIGHT + 1);
    expect(insideSolid(up.x, up.y, up.z)).toBe(false);
    const down = landingSpot(up.x, up.z);
    // Beside a wall or a trunk the landing steps off a little; anywhere else it is straight down.
    expect(Math.hypot(down.x - x, down.z - z)).toBeLessThan(4);
    if (Math.hypot(down.x - x, down.z - z) < 1.5) close++;
    checked++;
  }
  expect(checked).toBeGreaterThan(100);
  expect(close / checked).toBeGreaterThan(.9);
  expect(ROOF.y).toBeGreaterThan(10);
});

test("flying to a place ends in the open, with no tree in front of what it shows", () => {
  const trees = treeSpots(false).filter((t) => t.kind !== "shrub"), off: string[] = [];
  for (const place of PLACES.filter((p) => p.floor === undefined)) {
    const g = groundHeight(place.position[0], place.position[1], 0), v = vantageSpot(place, g, blockedAt), eye = new Vector3(...v.spot), look = new Vector3(...v.look);
    if (pushOut(eye.clone(), FLY.radius) || insideHall(eye.x, eye.z, eye.y)) off.push(`${place.id}: the camera would be pushed away`);
    if (v.pitch < -.7) off.push(`${place.id}: looks straight down (${v.pitch.toFixed(2)})`);
    // The view points at what it is meant to show, unless the place asks for another height.
    const turn = Math.atan2(-(look.x - eye.x), -(look.z - eye.z)) - v.yaw;
    if (Math.abs(Math.sin(turn / 2)) > .01) off.push(`${place.id}: looks past its subject`);
    // Crowns are about 3.5 m wide each way at scale 1 and start at 2 m. The last few metres belong to the subject.
    const length = eye.distanceTo(look), way = look.clone().sub(eye).divideScalar(length);
    for (let d = 0; d < length - 5; d += .5) {
      const at = eye.clone().addScaledVector(way, d), h = at.y - groundHeight(at.x, at.z, 0);
      const tree = trees.find((t) => h > 1.5 && h < 8 * t.s && Math.hypot(t.x - at.x, t.z - at.z) < 3.5 * t.s);
      if (tree) { off.push(`${place.id}: a tree at ${tree.x.toFixed(0)},${tree.z.toFixed(0)} is in the way`); break; }
    }
    if (place.hover) { const wall = sightBlock(eye, look); if (wall !== null && wall < 5) off.push(`${place.id}: something stands ${wall.toFixed(0)} m in front`); }
  }
  expect(off).toEqual([]);
});

test("a camera exactly on a wall is moved off it, not up to the roof", () => {
  for (const [x, z] of [[0, -53], [-50, -40], [-50, -20]]) {
    const at = new Vector3(x, 9, z);
    expect(pushOut(at, FLY.radius)).toBe(true);
    expect(at.y).toBeCloseTo(9, 1);
    expect(Math.hypot(at.x - x, at.z - z)).toBeLessThan(1);
  }
});
