import { expect, test } from "@playwright/test";
import { MARKET_HUTS, PIER, SEA_LEVEL } from "../components/world/layout";
import { CAROLERS, clearOf } from "../components/world/people-outside";
import { CRAB_BAND, createCrabs, leap, stepCrabs } from "../components/world/sea-life";

test.beforeEach(({}, info) => test.skip(info.project.name === "mobile", "Logic only"));

test("crabs stay on the wet sand, clear of the pier, and run from the visitor", () => {
  const crabs = createCrabs(14), start = crabs.map((c) => c.a), far = { x: 0, z: 0 };
  const moved = crabs.map(() => 0);
  for (let t = 0; t < 120; t += 1 / 30) {
    const from = crabs.map((c) => [c.x, c.z]);
    stepCrabs(crabs, 1 / 30, t, far);
    crabs.forEach((c, i) => { moved[i] += Math.hypot(c.x - from[i][0], c.z - from[i][1]); });
  }
  crabs.forEach((c, i) => {
    expect(moved[i]).toBeGreaterThan(1);
    expect(Math.hypot(c.x, c.z)).toBeGreaterThan(CRAB_BAND[0]); expect(Math.hypot(c.x, c.z)).toBeLessThan(CRAB_BAND[1]);
    expect(Math.abs(c.x)).toBeGreaterThan(PIER.width / 2);
    expect(Math.abs(c.a - start[i]) * 257).toBeLessThan(8);
  });
  const c = crabs[0], me = { x: c.x - Math.cos(c.a), z: c.z + Math.sin(c.a) };
  for (let i = 0; i < 90; i++) stepCrabs(crabs, 1 / 30, 200 + i / 30, me);
  expect(Math.hypot(c.x - me.x, c.z - me.z)).toBeGreaterThan(2.5);
});

test("fish leap beside the pier, never through it, and fall back in", () => {
  for (let i = 0; i < 9; i++) {
    let out = 0, top = -9, reach = 99;
    for (let t = 0; t < 120; t += 1 / 30) {
      const f = leap(i, t);
      if (!f.out) continue;
      out++; top = Math.max(top, f.y); reach = Math.min(reach, Math.abs(f.x) - PIER.width / 2);
    }
    expect(out).toBeGreaterThan(60); expect(out).toBeLessThan(120 * 30 * .2);
    expect(top).toBeGreaterThan(SEA_LEVEL + .4);
    expect(reach).toBeGreaterThan(1.5);
  }
});

test("the market huts stand on clear ground, apart from each other and the singers", () => {
  MARKET_HUTS.forEach((h, i) => {
    expect(clearOf(h.x, h.z, 2.3), `hut ${i}`).toBe(true);
    for (const o of MARKET_HUTS.slice(i + 1)) expect(Math.hypot(h.x - o.x, h.z - o.z)).toBeGreaterThan(6);
    for (const p of CAROLERS.people) expect(Math.hypot(h.x - p.x, h.z - p.z)).toBeGreaterThan(4);
  });
});
