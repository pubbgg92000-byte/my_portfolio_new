import { expect, test } from "@playwright/test";
import { BUILDINGS, BUS_STOP_BOXES, groundHeight, PROJECT_SLOTS, projectSpot, resolvePosition, RING, ringDistance } from "../components/world/layout";
import { NORTH_FRONT, NORTH_PIECES, NORTH_ROWS, NORTH_WALK, NORTH_WALK_FROM, NORTH_YARDS } from "../components/world/north-row";
import { HOUSE, pieceSize, WALK_TOP } from "../components/world/terrace";
import { treeSpots } from "../components/world/tree-spots";

test.beforeEach(({}, info) => test.skip(info.project.name === "mobile", "Logic only"));
const boxOf = (p: (typeof NORTH_PIECES)[number]) => { const [w, d] = pieceSize(p); return { minX: p.x - w / 2, maxX: p.x + w / 2, minZ: p.z - d / 2, maxZ: p.z + d / 2 }; };
type B = ReturnType<typeof boxOf>;
const meet = (a: B, b: B) => a.minX < b.maxX && a.maxX > b.minX && a.minZ < b.maxZ && a.maxZ > b.minZ;

test("the row faces the ring road from the north, one lot after another", () => {
  NORTH_ROWS.forEach((row, i) => {
    const lot = BUILDINGS.find((b) => b.was && b.x === row.z && b.z > 130)!;
    expect([lot.x, lot.z - lot.depth / 2, lot.width]).toEqual([row.z, NORTH_FRONT, HOUSE.width * HOUSE.perLot]);
    if (i) expect(row.z - NORTH_ROWS[i - 1].z).toBe(HOUSE.width * HOUSE.perLot);
  });
  for (let x = NORTH_WALK.x - NORTH_WALK.w / 2; x <= NORTH_WALK.x + NORTH_WALK.w / 2; x += 1) expect(ringDistance(x, NORTH_WALK_FROM)).toBeGreaterThan(RING.roadWidth / 2 + 2.7);
  for (const b of BUS_STOP_BOXES) expect(b.maxZ).toBeLessThan(NORTH_WALK_FROM);
});

test("its pavement is open on both sides of the trees, and its yards and furniture stop a body", () => {
  for (const z of [126, 130]) for (let x = NORTH_WALK.x - NORTH_WALK.w / 2 + .5; x < NORTH_WALK.x + NORTH_WALK.w / 2 - .5; x += .5) {
    const [rx, rz] = resolvePosition(x, z, .4, 0);
    expect(Math.hypot(rx - x, rz - z), `${x},${z}`).toBeLessThan(.001); expect(groundHeight(x, z, 0)).toBe(WALK_TOP);
  }
  for (const p of [...NORTH_YARDS, ...NORTH_PIECES]) { const [x, z] = resolvePosition(p.x + .03, p.z + .03, .3, 0); expect(Math.hypot(x - p.x, z - p.z)).toBeGreaterThan(.2); }
});

test("furniture stands on the ground it is drawn on, apart from everything else, with a tree in every pit", () => {
  const trees = treeSpots(false);
  NORTH_PIECES.forEach((p, i) => {
    expect(groundHeight(p.x, p.z, 0), `${p.kind} ${p.x},${p.z}`).toBeCloseTo(p.y ?? WALK_TOP, 3);
    for (const q of [...NORTH_PIECES.slice(i + 1).map(boxOf), ...BUILDINGS.map((b) => ({ minX: b.x - b.width / 2, maxX: b.x + b.width / 2, minZ: b.z - b.depth / 2, maxZ: b.z + b.depth / 2 }))]) expect(meet(boxOf(p), q), `${p.kind} ${p.x},${p.z}`).toBe(false);
    if (p.kind === "pit") expect(trees.some((t) => t.x === p.x && t.z === p.z)).toBe(true);
    else for (const t of trees) if (t.kind !== "shrub") expect(Math.hypot(t.x - p.x, t.z - p.z), `${p.kind} ${p.x},${p.z} by a tree`).toBeGreaterThan(.9);
  });
});

test("nothing new stands between a visitor and a project board", () => {
  for (const slot of PROJECT_SLOTS) {
    const from = projectSpot(slot);
    for (let t = 0; t <= .85; t += .05) { const x = from.x + (slot.x - from.x) * t, z = from.z + (slot.z - from.z) * t; for (const p of NORTH_PIECES) { const b = boxOf(p); expect(x > b.minX - .3 && x < b.maxX + .3 && z > b.minZ - .3 && z < b.maxZ + .3, `${p.kind} before ${slot.z}`).toBe(false); } }
  }
});
