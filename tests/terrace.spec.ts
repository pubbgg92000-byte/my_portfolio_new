import { expect, test } from "@playwright/test";
import { NORTH_ROWS } from "../components/world/north-row";
import { inParkingRow } from "../components/world/street-parking";
import { CITY } from "../components/world/city-forms";
import { BUILDINGS, groundHeight, resolvePosition, RING } from "../components/world/layout";
import { doorAt, FRONT, HOUSE, PIECES, TERRACES, WALK_FROM, WALK_TOP, WALKS, YARDS } from "../components/world/terrace";
import { treeSpots } from "../components/world/tree-spots";

test.beforeEach(({}, info) => test.skip(info.project.name === "mobile", "Logic only"));

test("every lot beside the ring road has its row of town houses, and neighbours differ", () => {
  expect(CITY.filter((c) => c.form === "terrace")).toHaveLength(TERRACES.length + NORTH_ROWS.length);
  for (const t of TERRACES) {
    expect(BUILDINGS.some((b) => b.z === t.z && Math.sign(b.x) === t.side && Math.abs(Math.abs(b.x) - b.width / 2 - FRONT) < .01)).toBe(true);
    for (let i = 1; i < t.houses.length; i++) expect(t.houses[i].tint).not.toBe(t.houses[i - 1].tint);
    // The shader reads the side of the door from the fraction of the seed.
    for (const h of t.houses) { expect(h.seed % 1 < .5).toBe(h.door < 0); expect(Math.abs(doorAt(h) - h.z)).toBeLessThan(HOUSE.width / 2 - .5); }
  }
});

test("the pavement in front is open from end to end, and its yards and furniture stop a body", () => {
  for (const w of WALKS) for (let z = w.z - w.d / 2 + .5; z < w.z + w.d / 2 - .5; z += .5) {
    // A lane between the trees and the yards.
    const x = Math.sign(w.x) * 137.2, [rx, rz] = resolvePosition(x, z, .45, 0);
    expect(Math.hypot(rx - x, rz - z), `${x},${z}`).toBeLessThan(.001);
    expect(groundHeight(x, z, 0)).toBe(WALK_TOP);
  }
  for (const p of [...YARDS, ...PIECES]) { const [x, z] = resolvePosition(p.x, p.z, .3, 0); expect(Math.hypot(x - p.x, z - p.z)).toBeGreaterThan(.2); }
});

test("nothing on the pavement stands in the road, in a parking place or in a doorway", () => {
  const trees = treeSpots(false);
  for (const p of PIECES) {
    expect(Math.abs(p.x)).toBeGreaterThan(WALK_FROM + .3); expect(Math.abs(p.x)).toBeGreaterThan(RING.halfWidth + RING.roadWidth / 2 + 2.7);
    expect(inParkingRow(p.x, p.z, .5)).toBe(false);
    if (p.kind === "pit") expect(trees.some((t) => t.x === p.x && t.z === p.z), `a tree at ${p.x},${p.z}`).toBe(true);
    const row = TERRACES.find((t) => t.side === Math.sign(p.x) && Math.abs(p.z - t.z) < 13)!;
    if (Math.abs(p.x) > 138) for (const h of row.houses) if (h.style !== "shop") expect(Math.abs(p.z - doorAt(h))).toBeGreaterThan(1);
  }
});
