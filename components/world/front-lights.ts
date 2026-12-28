/**
 * The light that shop windows and front doors throw on the pavement after dark. Only numbers: env-lamps.tsx draws it in the mesh of the
 * street lamps' light, so it costs no draw call.
 */
import { CITY } from "./city-forms";
import { BUILDINGS, pavedHeight, SURFACE } from "./layout";
import { north, NORTH_ROWS } from "./north-row";
import { doorAt, FRONT, HOUSE, TERRACES, WALK_TOP, YARD } from "./terrace";

export type FrontLight = {
  /** Middle of the lit front, on the ground. */ x: number; z: number; /** Away from the wall. */ dx: number; dz: number;
  /** Half its width, how far the light reaches, and how far the pavement does. */ half: number; depth: number; edge: number; gain: number;
  /** Beyond the kerb lies a lane, not grass: in the wet the window shows there too. */ lane: boolean;
};
/** How far from a shop its window can be seen in wet ground (m). */
export const MIRROR_REACH = 9;
const REACH = 4.6, onPavement = (x: number, z: number) => Math.abs(pavedHeight(x, z) - WALK_TOP) < .001;
/** How far the pavement goes on from a point, up to `most`. */
function pavementFrom(x: number, z: number, dx: number, dz: number, most: number) {
  let d = .1;
  while (d < most && onPavement(x + dx * d, z + dz * d)) d += .1;
  return Math.min(d, most);
}
const front = (x: number, z: number, dx: number, dz: number, half: number, depth: number, gain: number): FrontLight => {
  const edge = pavementFrom(x, z, dx, dz, MIRROR_REACH), beyond = pavedHeight(x + dx * (edge + .3), z + dz * (edge + .3));
  return { x, z, dx, dz, half, depth, edge, gain, lane: edge < MIRROR_REACH && Math.abs(beyond - SURFACE.road) < .001 };
};

/** Town houses: a shop lights the pavement from its window on, a door from the foot of its steps. */
const houses = [...TERRACES.map((t) => ({ t, turned: false })), ...NORTH_ROWS.map((t) => ({ t, turned: true }))].flatMap(({ t, turned }) => t.houses.map((h) => {
  const shop = h.style === "shop", out = shop ? .02 : YARD + .02, along = shop ? h.z : doorAt(h), side = t.side, x = side * (FRONT - out);
  const at = turned ? north(x, along) : { x, z: along }, [dx, dz] = turned ? [0, -1] : [-side, 0];
  return shop ? front(at.x, at.z, dx, dz, HOUSE.width / 2 - .5, REACH, .16) : front(at.x, at.z, dx, dz, .75, 2.6, .1);
}));
/** City blocks have shops on every side of the ground floor. A side against a landmark or another part of the block is left out. */
const blocks = BUILDINGS.flatMap((b, i) => {
  if (b.was) return [];
  const walls = CITY[i].parts.filter((p) => p.wall && p.y - p.h / 2 < 1), inWall = (x: number, z: number) => walls.some((p) => Math.abs(x - p.x) < p.w / 2 && Math.abs(z - p.z) < p.d / 2);
  return walls.flatMap((p) => ([[1, 0], [-1, 0], [0, 1], [0, -1]] as const).flatMap(([dx, dz]) => {
    const x = p.x + dx * (p.w / 2 + .02), z = p.z + dz * (p.d / 2 + .02), half = (dx ? p.d : p.w) / 2;
    // The stretch of this side that has pavement before it, and no other part of an L-shaped block.
    const free = Array.from({ length: 41 }, (_, k) => (k / 20 - 1) * (half - .05)).filter((t) => { const px = x + dx * .4 + (dz ? t : 0), pz = z + dz * .4 + (dx ? t : 0); return !inWall(px, pz) && onPavement(px, pz); });
    if (free.length < 8) return [];
    const from = free[0], to = free[free.length - 1], mid = (from + to) / 2, mx = x + (dz ? mid : 0), mz = z + (dx ? mid : 0);
    return [front(mx, mz, dx, dz, (to - from) / 2 - .2, REACH, .13)];
  }));
});
export const FRONT_LIGHTS: readonly FrontLight[] = [...houses, ...blocks];
