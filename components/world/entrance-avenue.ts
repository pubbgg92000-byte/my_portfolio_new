import type { Box } from "./layout";

/**
 * The royal approach: pleached limes in two formal rows, pleached screens between them and a clipped
 * hedge behind the estate fence. Pure data and maths (no drawing), so tests and the navigation mesh can read it.
 *
 * The positions are fixed numbers, not read from layout.ts: layout.ts is meant to import the colliders below,
 * and tests/entrance.spec.ts proves against the real layout that nothing stands where it must not.
 * Metres, x east, z south, a visitor arrives from large z looking north.
 */

export type EntranceTree = { x: number; z: number; row: "outside" | "inside" };
/** A clipped hedge panel carried on the stems of two neighbouring trees, between z0 and z1 at height 2.2 to 4.2. */
export type EntranceScreen = { x: number; z0: number; z1: number };
export type Entrance = { trees: EntranceTree[]; screens: EntranceScreen[]; hedges: Box[] };

/** Stem radius, crown half width, and where the pleached head starts and ends. */
export const STEM = { radius: .22, crown: .85, from: 2.2, to: 4.6 } as const;
/**
 * Height of the hedge behind the fence, and its depth. It grows right up to the railings (z 64.85): a gap narrower
 * than a body between two colliders is a place where a body pushed out of one lands in the other and stays.
 */
export const HEDGE = { height: 1.5, depth: 1.2, from: 14.3, to: 35.5, z: 64.25 } as const;
/** The last 12 m inside the gate stay free of trees. */
export const FREE_INSIDE = { minZ: 53, maxZ: 65, halfWidth: 30 } as const;

/** Outside the gate: just beyond the avenue's low hedge walls, 6 m apart, with a bay left at the bench near z = 84. */
const OUTSIDE = { x: 9.4, zs: [71, 77, 89, 95] };
/** Inside the gate: beside the 30 m wide walk to the steps, 7 m apart; the pavilion, fir and benches keep the rest clear. */
const INSIDE = { x: 18.5, zs: [26, 33, 40] };

const overlaps = (b: Box, x0: number, x1: number, z0: number, z1: number) => x1 > b.minX && x0 < b.maxX && z1 > b.minZ && z0 < b.maxZ;

/** The trees, screens and hedges of the approach, without whatever falls in a `clear` box (a driveway, say). */
export function entrance(clear: Box[] = []): Entrance {
  const r = STEM.crown;
  const trees: EntranceTree[] = [];
  for (const [row, set] of [["outside", OUTSIDE], ["inside", INSIDE]] as const) for (const z of set.zs) for (const side of [-1, 1]) {
    const x = side * set.x;
    if (!clear.some((b) => overlaps(b, x - r, x + r, z - r, z + r))) trees.push({ x, z, row });
  }
  // A screen joins neighbouring trees of the outer rows when both are still there.
  const screens: EntranceScreen[] = [];
  for (const side of [-1, 1]) {
    const col = trees.filter((t) => t.row === "outside" && Math.sign(t.x) === side).sort((a, b) => a.z - b.z);
    for (let i = 0; i + 1 < col.length; i++) if (col[i + 1].z - col[i].z < 6.5) screens.push({ x: col[i].x, z0: col[i].z, z1: col[i + 1].z });
  }
  // The hedge is cut wherever a clear box crosses it.
  const hedges: Box[] = [];
  const z0 = HEDGE.z - HEDGE.depth / 2, z1 = HEDGE.z + HEDGE.depth / 2;
  for (const side of [-1, 1]) {
    let spans: [number, number][] = [[HEDGE.from, HEDGE.to]];
    for (const b of clear) {
      if (!(z1 > b.minZ && z0 < b.maxZ)) continue;
      const lo = side < 0 ? -b.maxX : b.minX, hi = side < 0 ? -b.minX : b.maxX; // in the mirrored frame, 0 at the gate's axis
      spans = spans.flatMap(([a, c]) => (hi <= a || lo >= c) ? [[a, c] as [number, number]] : [[a, Math.min(c, lo)], [Math.max(a, hi), c]] as [number, number][]);
    }
    for (const [a, c] of spans) if (c - a > .6) hedges.push(side < 0 ? { minX: -c, maxX: -a, minZ: z0, maxZ: z1 } : { minX: a, maxX: c, minZ: z0, maxZ: z1 });
  }
  return { trees, screens, hedges };
}

const DEFAULT = entrance();
/** Stems that stop a visitor, for layout.ts (FIXED_CIRCLES) and the navigation mesh. */
export const ENTRANCE_TRUNKS: { x: number; z: number; radius: number }[] = DEFAULT.trees.map(({ x, z }) => ({ x, z, radius: STEM.radius }));
/** The hedges behind the iron fence, for layout.ts (OBSTACLES) and the navigation mesh. */
export const ENTRANCE_HEDGES: Box[] = DEFAULT.hedges;

/** Stems for a given `clear` list: use this, with the same list as the drawing, if a driveway removes trees. */
export const entranceTrunks = (clear: Box[] = []) => entrance(clear).trees.map(({ x, z }) => ({ x, z, radius: STEM.radius }));

/** Whether a body of this radius at (x, z) touches a stem or a hedge. */
export function entranceBlocked(x: number, z: number, radius = 0, clear: Box[] = []) {
  const { trees, hedges } = clear.length ? entrance(clear) : DEFAULT;
  return trees.some((t) => Math.hypot(x - t.x, z - t.z) < STEM.radius + radius)
    || hedges.some((h) => x > h.minX - radius && x < h.maxX + radius && z > h.minZ - radius && z < h.maxZ + radius);
}
