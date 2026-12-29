import { expect, test } from "@playwright/test";
import { backStreetAt } from "../components/world/back-streets";
import { CITY } from "../components/world/city-forms";
import { BUILDINGS, groundHeight, LIGHTHOUSE, PLACES, resolvePosition, SURFACE } from "../components/world/layout";
import { MORE_BLOCKS, MORE_LANES, MORE_PIECES, MORE_SLABS, nearMoreBlocks } from "../components/world/more-blocks";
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
  const way = [[25.5, 126], [25.5, 153.4], [80, 153.4], [80, 188]];
  way.slice(1).forEach(([x1, z1], i) => {
    const [x0, z0] = way[i], n = Math.ceil(Math.hypot(x1 - x0, z1 - z0) / .5);
    for (let k = 0; k <= n; k++) { const x = x0 + (x1 - x0) * k / n, z = z0 + (z1 - z0) * k / n, [rx, rz] = resolvePosition(x, z, .45, 0); expect(Math.hypot(rx - x, rz - z), `${x},${z}`).toBeLessThan(.001); }
  });
  const [vx, vz] = PLACES.find((p) => p.id === "lighthouse")!.position;
  for (let t = 0; t <= 1; t += .02) { const x = vx + (LIGHTHOUSE.x - vx) * t, z = vz + (LIGHTHOUSE.z - vz) * t; for (const b of MORE_BLOCKS) expect(Math.abs(x - b.x) < b.width / 2 + 3 && Math.abs(z - b.z) < b.depth / 2 + 3).toBe(false); }
});
