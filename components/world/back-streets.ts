/**
 * The streets behind the ring road: a raised pavement round every city block, narrow lanes of asphalt between them, a ball court on two
 * empty lots in the old town, and what stands along the kerbs. Only numbers: layout.ts takes the heights and the colliders from here,
 * env-roads.tsx draws the ground, terrace-furniture.ts the pieces, env-buildings.tsx the fence, env-grass.tsx keeps the grass away.
 */
import { MORE_LANES, MORE_PIECES, MORE_SLABS, MORE_STRIP, nearMoreBlocks } from "./more-blocks";
import { DEEP, FRONT, type Piece, WALK_FROM } from "./terrace";

export type Rect = { minX: number; maxX: number; minZ: number; maxZ: number };
/** Half a block with its pavement, the lane between two blocks, and the distance from one block to the next (`BUILDINGS` in layout.ts). */
const HALF = 11, LANE = 4, STEP = 26;
/** `x` runs away from the middle of the island on either side. */
const on = (side: 1 | -1, x0: number, x1: number, minZ: number, maxZ: number): Rect => ({ minX: side > 0 ? x0 : -x1, maxX: side > 0 ? x1 : -x0, minZ, maxZ });

/** The blocks of each side: |x|, z, and where the pavement starts when a landmark stands against the block. */
const LOTS: readonly [side: 1 | -1, x: number, z: number, from?: number][] = [
  [-1, 176, -104], [-1, 176, 52, 172], [-1, 176, 78], [-1, 176, 104], [-1, 176, -26, 177], [-1, 176, 0, 177], [-1, 176, 26, 172],
  ...[-52, -26, 0, 26, 52].flatMap((z) => [[-1, 202, z], [1, 202, z]] as [1 | -1, number, number][]),
  ...[-104, -78, -52].map((z) => [1, 150, z] as [1, number, number]),
  [1, 176, -78], [1, 176, -52], [1, 176, 52], [1, 176, 78], [1, 176, 104], [1, 176, -26, 177.5], [1, 176, 0, 177.5], [1, 176, 26, 170],
];
/** The ball court takes the place of two blocks. */
export const COURT = { x: -176, z: -65, /** Inside the fence. */ width: 13.2, depth: 30, /** The lines. */ play: [11.4, 23] as const, fence: 3.2, gate: 2.2 } as const;

/** A pavement with a kerb all round. `inset` is how far in its slabs are drawn: a building or the court covers the rest. */
export type Slab = Rect & { inset: [x: number, z: number] };
export const SLABS: readonly Slab[] = [
  ...LOTS.map(([side, x, z, from]): Slab => ({ ...on(side, from ?? x - HALF, x + HALF, z - HALF, z + HALF), inset: [4.2, 4.2] })),
  { ...on(-1, 176 - HALF, 176 + HALF, COURT.z - HALF - STEP / 2, COURT.z + HALF + STEP / 2), inset: [HALF - COURT.width / 2, HALF + STEP / 2 - COURT.depth / 2] },
  ...MORE_SLABS,
];
/** Strips of the same pavement without a kerb: behind the town houses, and between the ring road and the three blocks in the south-east. */
export const STRIPS: readonly Rect[] = [
  on(-1, FRONT + DEEP, 161, -91, -39), on(-1, FRONT + DEEP, 161, 48, 117), on(1, FRONT + DEEP, 161, 39, 117), on(1, WALK_FROM, 150 - HALF, -115, -41),
  on(-1, 165, 172, 48, 63), // beside the office
  MORE_STRIP,
];
/** Asphalt between the pavements, level with the ring road. `along` says which way it runs. */
export type Lane = Rect & { along: "x" | "z" };
export const LANES: readonly Lane[] = ([
  [on(-1, 161, 165, -115, -37), "z"], [on(-1, 161, 165, 48, 115), "z"], [on(1, 161, 165, -115, -37), "z"], [on(1, 161, 165, 41, 115), "z"],
  [on(-1, 187, 191, -67, 67), "z"], [on(1, 187, 191, -67, 67), "z"],
  // Across, from one lane to the next or up to a landmark.
  [on(-1, 165, 187, -93, -89), "x"], [on(-1, 165, 187, 63, 67), "x"], [on(-1, 165, 187, 89, 93), "x"], [on(-1, 177, 187, -41, -37), "x"], [on(-1, 177, 187, -15, -11), "x"], [on(-1, 177, 187, 11, 15), "x"], [on(-1, 172, 187, 37, 41), "x"],
  [on(1, 165, 187, 63, 67), "x"], [on(1, 165, 187, 89, 93), "x"], [on(1, 165, 187, -67, -63), "x"], [on(1, 165, 187, -41, -37), "x"], [on(1, 177.5, 187, -15, -11), "x"], [on(1, 170, 187, 11, 15), "x"], [on(1, 170, 187, 37, 41), "x"],
  [on(1, 139, 161, -93, -89), "x"], [on(1, 139, 161, -67, -63), "x"],
  ...[-39, -13, 13, 39].flatMap((z) => [-1, 1].map((s) => [on(s as 1 | -1, 191, 213, z - LANE / 2, z + LANE / 2), "x"])),
] as [Rect, Lane["along"]][]).map(([r, along]) => ({ ...r, along })).concat(MORE_LANES);

const inside = (r: Rect, x: number, z: number) => x > r.minX && x < r.maxX && z > r.minZ && z < r.maxZ;
/** Pavement, lane or neither at a point of the two districts and of the blocks added later. */
export function backStreetAt(x: number, z: number): "pavement" | "lane" | null {
  const far = Math.abs(x);
  if ((far < WALK_FROM || far > 213 || Math.abs(z) > 117) && !nearMoreBlocks(x, z)) return null;
  if (SLABS.some((r) => inside(r, x, z)) || STRIPS.some((r) => inside(r, x, z))) return "pavement";
  return LANES.some((r) => inside(r, x, z)) ? "lane" : null;
}
/** Where no grass grows, for the shader of the grass: |x| and z, as few boxes as will do. Bare lots inside them have their lawn, only no tufts. */
export const BARE: readonly Rect[] = [
  { minX: 158, maxX: 187.4, minZ: -115.4, maxZ: -37 }, { minX: 158, maxX: 187.4, minZ: 39, maxZ: 117.4 }, { minX: 170, maxX: 213.4, minZ: -67.4, maxZ: 67.4 },
];
export const BARE_EAST: Rect = { minX: WALK_FROM - .3, maxX: 161, minZ: -115.4, maxZ: -40.6 };

/** The fence of the court: posts, and panels of wire between them with a gap on both long sides. */
const C = COURT, half = { x: C.width / 2, z: C.depth / 2 };
export const FENCES: readonly Rect[] = [-1, 1].flatMap((s) => {
  const x = C.x + s * half.x, z = C.z + s * half.z;
  return [
    ...[-1, 1].map((e): Rect => { const a = C.z + e * C.gate / 2, b = C.z + e * half.z; return { minX: x - .08, maxX: x + .08, minZ: Math.min(a, b), maxZ: Math.max(a, b) }; }),
    { minX: C.x - half.x, maxX: C.x + half.x, minZ: z - .08, maxZ: z + .08 },
  ];
});

const put = (kind: Piece["kind"], x: number, z: number, front: 1 | -1 = 1): Piece => ({ kind, x, z, side: 1, front });
/** Along the kerbs. `front` is the way a piece faces, along x; a hoop faces along z. */
export const STREET_PIECES: readonly Piece[] = [
  // The wide pavement between the ring road and the glass blocks: trees, seats, a food cart.
  ...[-111, -98, -85, -72, -59, -46].map((z) => put("pit", 134.6, z)),
  put("bench", 134.2, -104.5, 1), put("bench", 134.2, -52.5, 1), put("cart", 134.8, -78.5, 1), put("news", 134, -65.5, 1), put("phone", 134.2, -92, 1), put("bin", 134, -75, 1), put("bin", 134, -101.6), put("hydrant", 133.7, -55.8, 1),
  // Round the ball court.
  ...[-1, 1].flatMap((s) => [-1, 1].map((e) => put("pit", C.x + e * 4.6, C.z + s * 20.4))),
  ...[-1, 1].map((s) => put("bench", C.x + s * 5.9, C.z + 8, s > 0 ? -1 : 1)), ...[-1, 1].map((s) => put("hoop", C.x, C.z + s * 12.7, s > 0 ? -1 : 1)), put("bin", -166, -70.5), put("news", -166, -58, 1), put("bench", -166.1, -78, 1),
  // Behind the shops: skips and crates against the backs of the town houses.
  put("skip", -159.9, -57, -1), put("crates", -159.5, -61, -1), put("skip", -159.9, 70, -1), put("crates", -159.5, 99, -1), put("skip", 159.9, 63, 1), put("crates", 159.5, 86, 1), put("skip", 159.9, 108, 1),
  // At the corners of the blocks.
  put("post box", -166, 69, 1), put("hydrant", -165.8, 87, 1), put("bin", -165.8, 95.5), put("news", -166, 109, 1), put("phone", -166.1, -112, 1),
  put("bin", 165.8, 61.5), put("hydrant", 165.8, 87.4, -1), put("news", 166, 95.5, -1), put("post box", 166, -61, -1), put("skip", 165.75, -86.4, 1), put("crates", 160.2, -86, -1), put("bin", 160.2, -61.4),
  ...[-1, 1].flatMap((s) => [put("bin", s * 191.8, -15.8), put("hydrant", s * 191.8, 35.6, s > 0 ? -1 : 1), put("news", s * 192, 17, s > 0 ? -1 : 1), put("skip", s * 192.2, -43, s > 0 ? 1 : -1), put("phone", s * 192.1, 61, s > 0 ? -1 : 1)]),
  ...MORE_PIECES,
];
