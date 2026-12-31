import { expect, test } from "@playwright/test";
import { createHerd, DEER_GAP, DEER_SHY, DEER_SPEED, inPark, onBirdLawn, startsIn, stepHerd } from "../components/world/deer-herd";
import "../components/world/car-route";
import { CIRCLE_OBSTACLES, POND } from "../components/world/layout";
import { mulberry32 } from "../components/world/people-crowd";
import { treeSpots } from "../components/world/tree-spots";
import credits from "../public/models/world/credits.json";
import { existsSync } from "node:fs";

CIRCLE_OBSTACLES.push(...treeSpots(false).filter((t) => t.kind !== "shrub").map((t) => ({ x: t.x, z: t.z, radius: .34 * t.s })));
const begin = (seed: number) => createHerd(startsIn(inPark, [POND.x, POND.z], 30, 3, mulberry32(seed)), inPark, seed);

test("deer roam the park on ways of their own, graze and look up, and keep out of each other, the water and the trees", () => {
  const routes = new Set<string>();
  for (const seed of [1, 2, 3, 4]) {
    const herd = begin(seed), seen = new Set<string>(), bad = new Set<string>(), track: string[] = [];
    expect(herd.deer.length).toBe(3);
    let walked = 0, fastest = 0, closest = Infinity;
    for (let t = 0; t < 900; t += 1 / 30) {
      const before = herd.deer.map((d) => [d.x, d.z, d.heading]);
      stepHerd(herd, 1 / 30, () => 50);
      herd.deer.forEach((d, i) => {
        const moved = Math.hypot(d.x - before[i][0], d.z - before[i][1]);
        walked += moved; seen.add(d.v > .4 ? "walk" : d.rest); fastest = Math.max(fastest, moved * 30);
        if (!inPark(d.x, d.z) && !inPark(d.x + .1, d.z) && !inPark(d.x - .1, d.z)) bad.add(`${d.x.toFixed(1)},${d.z.toFixed(1)}`);
        herd.deer.slice(i + 1).forEach((o) => { closest = Math.min(closest, Math.hypot(o.x - d.x, o.z - d.z)); });
      });
      if (Math.round(t * 30) % 900 === 0) track.push(`${herd.deer[0].x.toFixed(0)},${herd.deer[0].z.toFixed(0)}`);
    }
    expect([...bad]).toEqual([]); expect(fastest).toBeLessThanOrEqual(DEER_SPEED + .02); expect(closest).toBeGreaterThan(DEER_GAP - 1);
    expect([...seen].sort()).toEqual(expect.arrayContaining(["Graze", "Look", "walk"])); expect(walked / 3, `metres each, seed ${seed}`).toBeGreaterThan(110);
    routes.add(track.join(" "));
  }
  expect(routes.size).toBe(4);
});

test("the big bird keeps strutting about its lawn", () => {
  for (const seed of [1, 2, 3]) {
    const one = createHerd(startsIn(onBirdLawn, [-74, 58], 14, 1, mulberry32(seed)), onBirdLawn, seed); expect(one.deer.length).toBe(1);
    one.deer[0].mode = "walk"; one.deer[0].left = Infinity; let walked = 0;
    for (let t = 0; t < 600; t += 1 / 30) { const { x, z } = one.deer[0]; stepHerd(one, 1 / 30, () => Infinity); walked += Math.hypot(one.deer[0].x - x, one.deer[0].z - z); }
    expect(walked).toBeGreaterThan(330);
  }
});

test("a deer stops and watches a visitor who comes close, then moves on", () => {
  const open = () => true, herd = createHerd([[0, 0]], open), [deer] = herd.deer;
  deer.mode = "walk"; deer.left = 1e6;
  for (let t = 0; t < 3; t += 1 / 30) stepHerd(herd, 1 / 30, () => 50);
  expect(deer.v).toBeGreaterThan(.6);
  for (let t = 0; t < 2; t += 1 / 30) stepHerd(herd, 1 / 30, () => DEER_SHY - 1);
  expect(deer.v).toBe(0); expect(deer.rest).toBe("Look");
  for (let t = 0; t < 3; t += 1 / 30) stepHerd(herd, 1 / 30, () => 50);
  expect(deer.v).toBeGreaterThan(.6);
});

test("every credited model has its file, and the branded ones are gone", () => {
  for (const [name, credit] of Object.entries(credits as Record<string, { file: string; title: string }>)) {
    expect(["world", "animals", "vehicles", "studio"].some((folder) => existsSync(`public/models/${folder}/${credit.file}`)), name).toBe(true);
    expect(`${name} ${credit.title}`).not.toMatch(/woolworths|big w|porsche|carrera|lamborghini|dirty_car|rhino/i);
  }
});
