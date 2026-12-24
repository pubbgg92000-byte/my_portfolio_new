import { expect, test } from "@playwright/test";
import { createHerd, DEER_GAP, DEER_SHY, DEER_SPEED, gapAhead, stepHerd } from "../components/world/deer-herd";
import credits from "../public/models/world/credits.json";
import { existsSync } from "node:fs";

test("deer wander, graze and look up without walking into each other", () => {
  const herd = createHerd(3, 147), seen = new Set<string>();
  let walked = 0, fastest = 0, closest = Infinity;
  for (let t = 0; t < 900; t += 1 / 30) {
    const before = herd.deer.map((d) => d.s);
    stepHerd(herd, 1 / 30, () => 50);
    herd.deer.forEach((d, i) => {
      const moved = (d.s - before[i] + herd.total) % herd.total;
      walked += moved; seen.add(d.v > .4 ? "walk" : d.rest);
      fastest = Math.max(fastest, moved * 30); closest = Math.min(closest, gapAhead(herd, i));
    });
  }
  expect(fastest).toBeLessThanOrEqual(DEER_SPEED + 1e-6);
  expect(closest).toBeGreaterThan(DEER_GAP - .5);
  expect([...seen].sort()).toEqual(expect.arrayContaining(["Graze", "Look", "walk"]));
  expect(walked / 3).toBeGreaterThan(150);
});

test("a deer stops and watches a visitor who comes close, then moves on", () => {
  const herd = createHerd(1, 190);
  herd.deer[0].mode = "walk"; herd.deer[0].left = 1e6;
  for (let t = 0; t < 3; t += 1 / 30) stepHerd(herd, 1 / 30, () => 50);
  expect(herd.deer[0].v).toBeGreaterThan(.7);
  for (let t = 0; t < 2; t += 1 / 30) stepHerd(herd, 1 / 30, () => DEER_SHY - 1);
  expect(herd.deer[0].v).toBe(0);
  expect(herd.deer[0].rest).toBe("Look");
  for (let t = 0; t < 3; t += 1 / 30) stepHerd(herd, 1 / 30, () => 50);
  expect(herd.deer[0].v).toBeGreaterThan(.7);
});

test("every credited model has its file, and the branded ones are gone", () => {
  for (const [name, credit] of Object.entries(credits as Record<string, { file: string; title: string }>)) {
    expect(["world", "animals", "vehicles", "studio"].some((folder) => existsSync(`public/models/${folder}/${credit.file}`)), name).toBe(true);
    expect(`${name} ${credit.title}`).not.toMatch(/woolworths|big w|porsche|carrera|lamborghini|dirty_car|rhino/i);
  }
});
