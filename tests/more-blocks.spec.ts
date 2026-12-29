import { expect, test } from "@playwright/test";
import { backStreetAt } from "../components/world/back-streets";
import { CITY } from "../components/world/city-forms";
import { BUILDINGS, groundHeight, LIGHTHOUSE, PLACES, resolvePosition, SURFACE } from "../components/world/layout";
import { MORE_BLOCKS, MORE_LANES, MORE_PIECES, MORE_SLABS, nearMoreBlocks } from "../components/world/more-blocks";
import { NEW_STREET_OUTINGS, NEW_STREET_POSED, NEW_STREET_SITES } from "../components/world/people-new-streets";
import { POSED_SITES } from "../components/world/people-outside";
import { WALK_TOP } from "../components/world/terrace";
import { treeSpots } from "../components/world/tree-spots";

test.beforeEach(({}, info) => test.skip(info.project.name === "mobile", "Logic only"));

test("the added blocks come last, with the shape they ask for, and stop a visitor", () => {
  MORE_BLOCKS.forEach((m, i) => {
    const at = BUILDINGS.length - MORE_BLOCKS.length + i, b = BUILDINGS[at];
    expect([b.x, b.z, b.width, b.depth, b.height]).toEqual([m.x, m.z, m.width, m.depth, m.height]);
    expect([CITY[at].form, CITY[at].dress]).toEqual([m.form, m.dress]);
    const [x, z] = resolvePosition(m.x + 7, m.z, .45, 0);
    expect(Math.hypot(x - m.x - 7, z - m.z)).toBeGreaterThan(1);
  });
});

test("every point of their ground is found, and no tree grows out of it", () => {
  for (const r of [...MORE_SLABS, ...MORE_LANES]) for (const x of [r.minX + .1, r.maxX - .1]) for (const z of [r.minZ + .1, r.maxZ - .1]) {
    if (z > 117) expect(nearMoreBlocks(x, z), `${x},${z}`).toBe(true);
    expect(backStreetAt(x, z), `${x},${z}`).not.toBeNull();
    expect([WALK_TOP, SURFACE.road]).toContain(groundHeight(x, z, 0));
  }
  const pits = MORE_PIECES.filter((p) => p.kind === "pit");
  expect(pits.length % 2).toBe(0); // phones plant every other pit
  for (const phone of [false, true]) for (const t of treeSpots(phone)) if (backStreetAt(t.x, t.z) && nearMoreBlocks(t.x, t.z)) expect(pits.some((p) => p.x === t.x && p.z === t.z), `${t.x},${t.z}`).toBe(true);
});

test("one can walk from the ring road through to Maker Street, and still see the lighthouse from its viewpoint", () => {
  const way = [[24.4, 126], [24.4, 154.2], [80, 154.2], [80, 188]]; // past the parked cars
  way.slice(1).forEach(([x1, z1], i) => {
    const [x0, z0] = way[i], n = Math.ceil(Math.hypot(x1 - x0, z1 - z0) / .5);
    for (let k = 0; k <= n; k++) { const x = x0 + (x1 - x0) * k / n, z = z0 + (z1 - z0) * k / n, [rx, rz] = resolvePosition(x, z, .45, 0); expect(Math.hypot(rx - x, rz - z), `${x},${z}`).toBeLessThan(.001); }
  });
  const [vx, vz] = PLACES.find((p) => p.id === "lighthouse")!.position;
  for (let t = 0; t <= 1; t += .02) { const x = vx + (LIGHTHOUSE.x - vx) * t, z = vz + (LIGHTHOUSE.z - vz) * t; for (const b of MORE_BLOCKS) expect(Math.abs(x - b.x) < b.width / 2 + 3 && Math.abs(z - b.z) < b.depth / 2 + 3).toBe(false); }
});

test("the new streets have people: on every bench facing the way it does, and strolling in reach of a phone", () => {
  const seated = NEW_STREET_POSED.flatMap((s) => s.people).filter((p) => p.sit);
  for (const bench of MORE_PIECES.filter((p) => p.kind === "bench")) {
    const on = seated.filter((p) => Math.hypot(p.x - bench.x, p.z - bench.z) < .6);
    expect(on.length, `${bench.x},${bench.z}`).toBeGreaterThan(0);
    for (const p of on) expect((bench.turn ? Math.cos(p.facing) : Math.sin(p.facing)) * bench.front!).toBeCloseTo(1, 5);
  }
  for (const s of NEW_STREET_SITES) { expect(s.phone).toBeGreaterThan(0); expect(s.people).toBeGreaterThanOrEqual(s.phone); expect(s.cast!.length).toBeGreaterThanOrEqual(s.people); }
});

test("nobody who stays put is given a motion that only the visitor's character has", () => {
  for (const s of POSED_SITES) for (const p of s.people) if (p.act) expect(["wave", "talk", "present", "look", "box"], `${s.id} ${p.person}`).toContain(p.act.gesture);
});

test("nobody is seen twice in the lanes behind Maker Street", () => {
  const here = [...NEW_STREET_SITES.find((s) => s.id === "lanes")!.cast!, ...NEW_STREET_POSED.filter((s) => s.at[0] > 23 && s.at[0] < 108).flatMap((s) => s.people), ...NEW_STREET_OUTINGS.flatMap((o) => o.group)];
  const names = here.map((p) => `${p.person} ${p.outfit}`);
  expect(names.filter((n, i) => names.indexOf(n) !== i)).toEqual([]);
});
