import { expect, test } from "@playwright/test";
import { experiments, projects } from "../content/projects/projects";
import { MAKER_STREET, PLACES, PROJECT_SLOTS, projectSpot, resolveCar, resolvePosition, SHOPS, shopSpot } from "../components/world/layout";
import { AGENT_RADIUS, createCrowd, MAKER_SITE, stepCrowd, walkable } from "../components/world/people-crowd";

// Pure logic: no browser, no WebGL.
const clear = (x: number, z: number) => { const [rx, rz] = resolvePosition(x, z, .45, 0); return Math.hypot(rx - x, rz - z) < 1e-6; };

test("every experiment has a shop and every project a board, each with a clear place to stand", () => {
  expect(experiments.length).toBeLessThanOrEqual(SHOPS.length);
  expect(projects.length).toBeLessThanOrEqual(PROJECT_SLOTS.length);
  for (const s of SHOPS.map(shopSpot)) expect(clear(s.x, s.z), `shop at ${s.x},${s.z}`).toBe(true);
  for (const s of PROJECT_SLOTS.map(projectSpot)) expect(clear(s.x, s.z), `board at ${s.x},${s.z}`).toBe(true);
});

test("the street is open on foot and by car, from the avenue to the café square", () => {
  const place = PLACES.find((p) => p.id === "makers")!;
  for (let x = place.position[0]; x < MAKER_STREET.square.x - 2; x += .5) expect(clear(x, MAKER_STREET.z), `walk at x ${x}`).toBe(true);
  for (let x = 0; x < MAKER_STREET.square.x - 2; x += .5) {
    const [rx, rz] = resolveCar(x, MAKER_STREET.z, 1);
    expect(Math.hypot(rx - x, rz - MAKER_STREET.z), `drive at x ${x}`).toBeLessThan(.01);
  }
  // The shops themselves are solid.
  for (const s of SHOPS) expect(clear(s.x, s.z + (s.rotation ? 4 : -4))).toBe(false);
});

test("shoppers stay on the street, look in the windows and never overlap in ten minutes", () => {
  const crowd = createCrowd(7, 41, [], MAKER_SITE), seen = new Set<string>();
  for (const s of MAKER_SITE.looks) expect(walkable(crowd.world, s.x, s.z), `window at ${s.x},${s.z}`).toBe(true);
  for (const s of MAKER_SITE.chats) { expect(walkable(crowd.world, ...s.a)).toBe(true); expect(walkable(crowd.world, ...s.b)).toBe(true); }
  const start = crowd.agents.map((a) => [a.x, a.z]), far = crowd.agents.map(() => 0);
  let off = 0, gap = Infinity;
  for (let t = 0; t < 600; t += .1) {
    stepCrowd(crowd, .1, { x: 50 + Math.sin(t / 30) * 30, z: MAKER_STREET.z });
    crowd.agents.forEach((a, i) => {
      seen.add(a.state);
      if (!walkable(crowd.world, a.x, a.z, -2, AGENT_RADIUS - .05)) off++;
      far[i] = Math.max(far[i], Math.hypot(a.x - start[i][0], a.z - start[i][1]));
      for (const b of crowd.agents.slice(i + 1)) gap = Math.min(gap, Math.hypot(a.x - b.x, a.z - b.z));
    });
  }
  expect(off).toBe(0);
  expect(gap).toBeGreaterThan(.4);
  expect(Math.min(...far), "everybody gets about").toBeGreaterThan(8);
  expect(seen.has("look") && seen.has("chat") && !seen.has("sit")).toBe(true);
});
