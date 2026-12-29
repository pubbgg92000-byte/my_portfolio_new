/**
 * Six more city blocks: three between the town houses north of the ring road and the shops of Maker Street, one at each southern corner of
 * the ring road, and one that fills the empty lot in the north-east. Only numbers, in world coordinates: layout.ts adds the lots to
 * `BUILDINGS`, back-streets.ts the ground and the pieces to its own, city-forms.ts gives the blocks their shape.
 */
import type { Lane, Rect, Slab } from "./back-streets";
import type { Piece } from "./terrace";

/** `loft` and `garden` are used here only: a brick warehouse with a sawtooth roof, and storeys that step back behind hedges on the `front` side. */
export type MoreBlock = { x: number; z: number; width: number; depth: number; height: number; form: "loft" | "garden" | "stepped" | "twin"; dress: number; /** The way the terraces face, along z. */ front?: 1 | -1 };
export const MORE_BLOCKS: readonly MoreBlock[] = [
  { x: 41, z: 164, width: 17, depth: 13.6, height: 23, form: "loft", dress: 2 },
  { x: 67, z: 164, width: 18, depth: 13.6, height: 34, form: "garden", dress: 3, front: 1 },
  { x: 93, z: 164, width: 17, depth: 13.6, height: 41, form: "stepped", dress: 1 },
  { x: 142, z: 133, width: 17, depth: 16, height: 30, form: "twin", dress: 1 },
  { x: -142, z: 133, width: 17, depth: 16, height: 25, form: "garden", dress: 2, front: -1 },
  { x: 176, z: -105, width: 17, depth: 16, height: 30, form: "garden", dress: 1, front: 1 },
];

const rect = (minX: number, maxX: number, minZ: number, maxZ: number): Rect => ({ minX, maxX, minZ, maxZ });
export const MORE_SLABS: readonly Slab[] = [
  { ...rect(27.5, 52, 155.2, 172.8), inset: [5.6, 4.2] }, { ...rect(56, 78, 155.2, 172.8), inset: [4.2, 4.2] }, { ...rect(82, 104, 155.2, 172.8), inset: [4.2, 4.2] },
  { ...rect(131, 153, 121, 143), inset: [4.2, 4.2] }, { ...rect(-153, -131, 121, 143), inset: [4.2, 4.2] }, { ...rect(165, 187, -115, -93), inset: [4.2, 4.2] },
];
/** The narrow pavement along the backs of the town houses. */
export const MORE_STRIP: Rect = rect(28, 106, 150.5, 151.6);
const lane = (along: Lane["along"], minX: number, maxX: number, minZ: number, maxZ: number): Lane => ({ ...rect(minX, maxX, minZ, maxZ), along });
export const MORE_LANES: readonly Lane[] = [
  lane("z", 23.5, 27.5, 124.8, 151.6), lane("x", 23.5, 108, 151.6, 155.2), lane("x", 23.5, 108, 172.8, 176.4), // past the end of the row, behind it, and behind the shops
  lane("z", 23.5, 27.5, 155.2, 172.8), lane("z", 52, 56, 155.2, 172.8), lane("z", 78, 82, 155.2, 172.8), lane("z", 104, 108, 155.2, 172.8),
  lane("z", 78, 82, 176.4, 185.9), // out to Maker Street
  ...[1, -1].flatMap((s) => { const at = (a: number, b: number) => [Math.min(s * a, s * b), Math.max(s * a, s * b)] as const; return [lane("x", ...at(131, 161), 117, 121), lane("z", ...at(161, 165), 115, 121)]; }),
  lane("x", 165, 187, -93, -89),
];
/** Whether a point can be on any of this south of z 117. The rest lies in the box that back-streets.ts asks about anyway. */
export const nearMoreBlocks = (x: number, z: number) => z > 115 && (z < 143 && Math.abs(x) >= 131 && Math.abs(x) <= 165 || x > 23.4 && x < 108.1 && z > 124.7 && z < 186);
/** No grass there (env-grass.tsx), no bushes (env-beauty-woodland.tsx), and no trees but those in the pits (tree-spots.ts). */
export const MORE_BARE: readonly Rect[] = [
  rect(23.2, 27.8, 124.8, 151), rect(23.2, 108.3, 150, 176.7), rect(77.7, 82.3, 176, 186.2),
  rect(130.7, 153.3, 116.8, 143.3), rect(-153.3, -130.7, 116.8, 143.3), rect(153, 165.3, 116.8, 121.3), rect(-165.3, -153, 116.8, 121.3),
];
export const onMoreBare = (x: number, z: number, room = 0) => MORE_BARE.some((r) => x > r.minX - room && x < r.maxX + room && z > r.minZ - room && z < r.maxZ + room);

const put = (kind: Piece["kind"], x: number, z: number, front: 1 | -1 = 1, turn = false): Piece => ({ kind, x, z, side: 1, front, ...(turn ? { turn } : {}) });
/** Eight tree pits: phones plant every other one of all pits, so an even number keeps the trees after these where they were. */
export const MORE_PIECES: readonly Piece[] = [
  put("pit", 29, 158.6), put("pit", 29, 169.4), put("bench", 28.7, 164, -1), put("bin", 28.6, 161.4), put("news", 28.5, 166.8, -1), // on the side of the avenue
  put("skip", 51.1, 160, 1), put("crates", 51.3, 168.4, 1), put("post box", 56.8, 171.6, -1), put("hydrant", 77.4, 156.4, 1), put("bin", 77.3, 171.8), put("phone", 82.8, 171.8, -1), put("skip", 103, 164.6, 1),
  ...[1, -1].flatMap((s) => [put("pit", s * 135.4, 122.6), put("pit", s * 148.6, 122.6), put("bench", s * 142, 122.2, -1, true), put("bin", s * 139.2, 122), put("hydrant", s * 131.7, 127, s > 0 ? -1 : 1), put("skip", s * 152.1, 137, s > 0 ? 1 : -1)]),
  put("pit", 169.4, -94.7), put("pit", 182.6, -94.7), put("bench", 176, -94.2, 1, true), put("bin", 173.2, -94), put("news", 165.8, -100, -1), put("skip", 185.9, -106, 1),
];
