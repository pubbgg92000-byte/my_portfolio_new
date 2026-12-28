/**
 * A row of town houses on the north side of the ring road, east of the avenue, and the furniture along the avenue itself. The houses are
 * those of terrace.ts, worked out as if they stood in the east, and then turned to face south: `north` swaps the two directions.
 */
import { buildRows, FRONT, HOUSE, type Piece, type Rect, type Terrace, yardsOf } from "./terrace";

/** z of the fronts, and of the outer edge of their pavement, which leaves the bus stop and the verge of the ring road free. */
export const NORTH_FRONT = 133.5, NORTH_WALK_FROM = 124.8;
/** The middle of each row of four, by x. */
export const NORTH_ROWS: readonly Terrace[] = buildRows([[1, 41], [1, 67], [1, 93]], 905);
/** From the frame of terrace.ts (x away from the road, z along it) to the world. */
export const north = (x: number, z: number) => ({ x: z, z: x - FRONT + NORTH_FRONT });
export const NORTH_YARDS: readonly Rect[] = yardsOf(NORTH_ROWS).map((r) => ({ ...north(r.x, r.z), w: r.d, d: r.w }));
const LONG = NORTH_ROWS.length * HOUSE.perLot * HOUSE.width;
export const NORTH_WALK: Rect = { x: 67, z: (NORTH_FRONT + NORTH_WALK_FROM) / 2, w: LONG, d: NORTH_FRONT - NORTH_WALK_FROM };
export const onNorthWalk = (x: number, z: number) => z > NORTH_WALK_FROM && z < NORTH_FRONT && Math.abs(x - NORTH_WALK.x) < LONG / 2;

const put = (kind: Piece["kind"], x: number, z: number, more: Partial<Piece> = {}): Piece => ({ kind, x, z, side: 1, ...more });
/** On that pavement. The trees stand further in than those of the ring road: people walk their dogs along the kerb (people-outside.ts). */
const ROW_PIECES = NORTH_ROWS.flatMap(({ z: x, houses }, i): Piece[] => {
  const at = (kind: Piece["kind"], along: number, z = 128.2, front: 1 | -1 = 1) => put(kind, x + along, z, { turn: true, front });
  return [
    at("pit", -8.2), at("pit", 7.4), at("bin", -5.6), at(i % 2 ? "post box" : "bench", 2.6), at(i === 1 ? "phone" : "hydrant", 11.2),
    ...houses.filter((h) => h.style === "shop").flatMap((h) => [at("board", h.z - x - 1.9, 130.9), ...[-1, 1].map((k) => at("tub", h.z - x + k * 2.85, 133.05))]),
  ];
});
/** Beside the avenue, on the grass behind its footpaths, between the benches and the project boards. */
const AVENUE_PIECES = [
  ...[-1, 1].flatMap((s) => [72, 138, 182].map((z) => put("bin", s * 12, z + s * 2, { y: 0 }))),
  put("news", 12.2, 127.5, { front: -1, y: 0 }), put("news", -12.2, 194.5, { front: 1, y: 0 }),
  put("hydrant", -11.9, 131, { front: 1, y: 0 }), put("hydrant", 11.9, 153, { front: -1, y: 0 }), put("post box", 12.1, 168.5, { front: -1, y: 0 }), put("phone", -12.2, 169.5, { front: 1, y: 0 }), put("post box", -12.1, 82, { front: 1, y: 0 }),
];
export const NORTH_PIECES: readonly Piece[] = [put("cart", 30, 128.2, { turn: true }), ...ROW_PIECES, ...AVENUE_PIECES];
