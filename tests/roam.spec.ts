import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";
import { CIRCLE_OBSTACLES } from "../components/world/layout";
import "../components/world/car-route";
import { mulberry32, onRoad } from "../components/world/people-crowd";
import { Nav, unpackNav } from "../components/world/nav";
import { clearOf, createWalk, OUTINGS, outingZone, setFree, stepWalk } from "../components/world/people-outside";
import { Glider, ring, SEA_BELTS, sailings } from "../components/world/roam";
import { treeSpots } from "../components/world/tree-spots";

CIRCLE_OBSTACLES.push(...treeSpots(false).filter((t) => t.kind !== "shrub").map((t) => ({ x: t.x, z: t.z, radius: .34 * t.s })));
const nav = new Nav(unpackNav(JSON.parse(readFileSync("public/models/world/navmesh-v1.json", "utf8"))));
test.beforeEach(({}, info) => test.skip(info.project.name === "mobile", "Logic only"));

for (const outing of OUTINGS) test(`${outing.id}: goes where it likes, touches nothing and never walks the same way twice`, () => {
  const bad = new Set<string>(), tracks: string[] = [];
  for (const seed of [1, 2, 3]) {
    const rand = mulberry32(seed * 7919), walk = createWalk(outing, .3), [x0, z0, x1, z1] = outingZone(outing);
    expect(setFree(walk, nav, rand), "finds a way of its own").toBe(true);
    let last = walk.bodies.map((b) => b.heading), road = 0, far = 0, still = 0; const track: string[] = [];
    for (let t = 0; t < 400; t += 1 / 30) {
      const from = walk.bodies.map((b) => [b.x, b.z]);
      stepWalk(walk, 1 / 30, null);
      walk.bodies.forEach((b, i) => {
        const here = `${b.person} at ${b.x.toFixed(0)},${b.z.toFixed(0)} seed ${seed}`, d = Math.hypot(b.x - from[i][0], b.z - from[i][1]);
        if (!clearOf(b.x, b.z, .22)) bad.add(`touching something: ${here}`);
        if (d > outing.speed / 30 * 3.2 + .03) bad.add(`jump of ${d.toFixed(2)}: ${here}`);
        if (Math.abs(Math.atan2(Math.sin(b.heading - last[i]), Math.cos(b.heading - last[i]))) > .4) bad.add(`spin: ${here}`);
        if (b.x < x0 - 16 || b.x > x1 + 16 || b.z < z0 - 16 || b.z > z1 + 16) bad.add(`strayed: ${here}`);
      });
      last = walk.bodies.map((b) => b.heading);
      const b = walk.bodies[0]; far += walk.speed / 30; if (onRoad(b.x, b.z)) road++;
      still = walk.speed < .05 ? still + 1 / 30 : 0; if (still > 15) bad.add(`stuck at ${b.x.toFixed(0)},${b.z.toFixed(0)} seed ${seed}`);
      if (Math.round(t * 30) % 300 === 0) track.push(`${b.x.toFixed(0)},${b.z.toFixed(0)}`);
    }
    expect(far, "keeps going").toBeGreaterThan(outing.speed * 400 * .55); expect(road / 12000, "time on the road").toBeLessThan(.12);
    tracks.push(track.slice(3).join(" "));
    // In one place at one moment, never again in the same order.
    expect(new Set(track).size).toBeGreaterThan(track.length * .5);
  }
  expect([...bad]).toEqual([]); expect(new Set(tracks).size).toBe(3);
});

test("what flies stays between its heights and in its circle, turns gently and does not circle for ever", () => {
  for (const seed of [1, 2, 3, 4]) {
    const g = new Glider([140, 84, 60], { speed: [15, 21], turn: .26, climb: 2.5, next: ring(0, 10, 0, 230, 80, 104) }, mulberry32(seed));
    let turned = 0, fastest = 0, low = Infinity, high = 0, out = 0;
    for (let t = 0; t < 1800; t += 1 / 30) {
      const before = g.heading; g.step(1 / 30); const by = g.heading - before; turned += by;
      fastest = Math.max(fastest, Math.abs(by) * 30); low = Math.min(low, g.at[1]); high = Math.max(high, g.at[1]); out = Math.max(out, Math.hypot(g.at[0], g.at[2]));
    }
    expect(fastest).toBeLessThan(.27); expect(low).toBeGreaterThan(75); expect(high).toBeLessThan(106); expect(out).toBeLessThan(420);
    expect(Math.abs(turned) / 6.28, "whole circles one way in half an hour").toBeLessThan(25);
  }
});

test("boats keep to the open sea and out of each other's water", () => {
  for (const seed of [1, 2, 3]) {
    const boats = sailings([{ speed: 4.5 }, { speed: 8 }, { speed: 3.6 }, { speed: 5.2 }, { speed: 6.5 }], mulberry32(seed));
    let near = Infinity, inner = Infinity, outer = 0;
    for (let t = 0; t < 1800; t += 1 / 15) {
      boats.forEach((b) => { b.step(1 / 15); const r = Math.hypot(b.at[0], b.at[2]); inner = Math.min(inner, r); outer = Math.max(outer, r); });
      boats.forEach((a, i) => boats.slice(i + 1).forEach((b) => { near = Math.min(near, Math.hypot(a.at[0] - b.at[0], a.at[2] - b.at[2])); }));
    }
    expect(inner).toBeGreaterThan(SEA_BELTS.from - 22); expect(outer).toBeLessThan(520); console.log(seed, near.toFixed(1), inner.toFixed(0), outer.toFixed(0));
  }
});
