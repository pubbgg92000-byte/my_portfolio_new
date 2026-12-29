import { expect, test } from "@playwright/test";
import { backStreetAt, COURT, FENCES, LANES, SLABS, STREET_PIECES, STRIPS } from "../components/world/back-streets";
import { COAST, coastDistance } from "../components/world/coast-road";
import { BUILDINGS, groundHeight, LANDMARKS, resolvePosition, SURFACE } from "../components/world/layout";
import { LANE_ROWS } from "../components/world/street-parking";
import { PIECE_SIZE, WALK_TOP } from "../components/world/terrace";
import { treeSpots } from "../components/world/tree-spots";

test.beforeEach(({}, info) => test.skip(info.project.name === "mobile", "Logic only"));

test("every city block has a pavement round it, wider than its walls", () => {
  for (const b of BUILDINGS.filter((b) => !b.was)) {
    // A block with a landmark against it has its pavement on the other side only.
    const out = b.x + Math.sign(b.x) * (b.width / 2 + .7);
    expect(backStreetAt(out, b.z), `${b.x},${b.z}`).toBe("pavement");
    for (const s of [-1, 1]) expect(backStreetAt(b.x + Math.sign(b.x) * 6, b.z + s * (b.depth / 2 + .5)), `${b.x},${b.z}`).toBe("pavement");
    // The slabs are drawn only so far in: the walls cover the rest.
    const slab = SLABS.find((s) => out > s.minX && out < s.maxX && b.z > s.minZ && b.z < s.maxZ)!;
    expect(Math.abs(slab.maxZ - slab.inset[1] - b.z)).toBeLessThan(b.depth / 2 + .01);
  }
});

test("pavements and lanes do not lie on one another, nor on the coast road", () => {
  const all = [...SLABS, ...STRIPS, ...LANES];
  all.forEach((a, i) => {
    for (const x of [a.minX, a.maxX]) for (const z of [a.minZ, a.maxZ]) expect(coastDistance(x, z), `${x},${z}`).toBeLessThan(-COAST.width / 2 - .5);
    for (const b of all.slice(i + 1)) expect(Math.min(a.maxX, b.maxX) - Math.max(a.minX, b.minX) > .01 && Math.min(a.maxZ, b.maxZ) - Math.max(a.minZ, b.minZ) > .01, JSON.stringify([a, b])).toBe(false);
  });
});

test("the lanes can be walked from end to end, at the height they are drawn", () => {
  for (const l of LANES) {
    // Where cars stand along one side, on the other half.
    const row = LANE_ROWS.find((r) => r.x > l.minX && r.x < l.maxX && r.z > l.minZ && r.z < l.maxZ), aside = row ? .95 : 0;
    const x = (l.minX + l.maxX) / 2 - aside * Math.round(Math.cos(row?.heading ?? 0)), z = (l.minZ + l.maxZ) / 2 + aside * Math.round(Math.sin(row?.heading ?? 0)), long = l.along === "z" ? l.maxZ - l.minZ : l.maxX - l.minX;
    for (let t = -long / 2 + .5; t < long / 2 - .4; t += .5) {
      const px = l.along === "x" ? x + t : x, pz = l.along === "z" ? z + t : z, [rx, rz] = resolvePosition(px, pz, .45, 0);
      if (Object.values(LANDMARKS).some((m) => Math.hypot(m.x - px, m.z - pz) < 26)) continue;
      expect(Math.hypot(rx - px, rz - pz), `${px},${pz}`).toBeLessThan(.001);
      expect(groundHeight(px, pz, 0)).toBe(SURFACE.road);
    }
  }
});

test("furniture stands on the pavement, clear of the walls and of each other, and the pits have their trees", () => {
  const trees = treeSpots(false), box = (p: typeof STREET_PIECES[number]) => { const [w, d] = PIECE_SIZE[p.kind]; return [p.x - w / 2, p.x + w / 2, p.z - d / 2, p.z + d / 2]; };
  STREET_PIECES.forEach((p, i) => {
    const [a, b, c, d] = box(p);
    for (const x of [a, b]) for (const z of [c, d]) expect(backStreetAt(x, z), `${p.kind} ${p.x},${p.z}`).toBe("pavement");
    for (const o of BUILDINGS) expect(a < o.x + o.width / 2 && b > o.x - o.width / 2 && c < o.z + o.depth / 2 && d > o.z - o.depth / 2, `${p.kind} ${p.x},${p.z} in a wall`).toBe(false);
    for (const q of STREET_PIECES.slice(i + 1)) { const [e, f, g, h] = box(q); expect(a < f && b > e && c < h && d > g, `${p.kind} and ${q.kind} at ${p.x},${p.z}`).toBe(false); }
    if (p.kind === "pit") expect(trees.some((t) => t.x === p.x && t.z === p.z), `a tree at ${p.x},${p.z}`).toBe(true);
  });
});

test("the ball court is fenced, and open through its gates", () => {
  for (const f of FENCES) { const x = (f.minX + f.maxX) / 2, z = (f.minZ + f.maxZ) / 2, [rx, rz] = resolvePosition(x + .05, z + .05, .3, 0); expect(Math.hypot(rx - x, rz - z)).toBeGreaterThan(.2); }
  for (let x = COURT.x - COURT.width / 2 - 1.5; x < COURT.x + COURT.width / 2 + 1.5; x += .25) {
    const [rx, rz] = resolvePosition(x, COURT.z, .45, 0);
    expect(Math.hypot(rx - x, rz - COURT.z)).toBeLessThan(.001); expect(groundHeight(x, COURT.z, 0)).toBe(WALK_TOP);
  }
});
