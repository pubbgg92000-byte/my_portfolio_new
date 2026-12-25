/**
 * The walkable world as plain triangles, made from the same colliders and floors the visitor walks on. scripts/build-navmesh.mjs turns
 * it into public/models/world/navmesh-v1.json, which people, animals and ARIA find their way with (nav.ts).
 */
import { ALL_GROUND_OBSTACLES, box, FIXED_CIRCLES, groundHeight, MARKET_WALLS, OBSTACLES, PIER, PORTICO, STEPS, PLINTH, WALKER_BARRIERS } from "./layout";
// The parking bays cut gaps into the pavement when this file loads, and the ground is lower there.
import "./car-route";
import { treeColliders } from "./tree-spots";
import { COLLIDERS, rampHeight, STAIRS } from "./mansion-derive";
import { floorY } from "./mansion-rooms";

type Box = { minX: number; maxX: number; minZ: number; maxZ: number };
/** Beyond this the beach is under water, and only the visitor wades. */
const DRY = 259;
/** The house with its plinth and steps, sampled finely storey by storey. */
export const HOUSE_AREA: Box = { minX: PLINTH.minX - STEPS.west.run - 1, maxX: PLINTH.maxX + 2, minZ: PLINTH.minZ - STEPS.back.run - 1, maxZ: PLINTH.maxZ + STEPS.front.run + 1 };

export function navSource() {
  const positions: number[] = [], indices: number[] = [];
  const quad = (a: number[], b: number[], c: number[], d: number[]) => {
    const i = positions.length / 3;
    positions.push(...a, ...b, ...c, ...d); indices.push(i, i + 1, i + 2, i, i + 2, i + 3);
  };
  /** A sheet over `area`; `height` gives null where there is nothing to stand on. */
  const sheet = (area: Box, step: number, height: (x: number, z: number) => number | null) => {
    const nx = Math.round((area.maxX - area.minX) / step), nz = Math.round((area.maxZ - area.minZ) / step);
    const at = (i: number, j: number) => [area.minX + i * step, area.minZ + j * step] as const;
    const rows = Array.from({ length: nx + 1 }, (_, i) => Array.from({ length: nz + 1 }, (_, j) => height(...at(i, j))));
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
      const h = [rows[i][j], rows[i][j + 1], rows[i + 1][j + 1], rows[i + 1][j]];
      if (h.some((v) => v === null)) continue;
      const [x0, z0] = at(i, j), [x1, z1] = at(i + 1, j + 1);
      quad([x0, h[0]!, z0], [x0, h[1]!, z1], [x1, h[2]!, z1], [x1, h[3]!, z0]);
    }
  };
  /** Something solid. Its top is too high to step on. */
  const block = ({ minX: x0, maxX: x1, minZ: z0, maxZ: z1 }: Box, y0: number, y1: number) => {
    quad([x0, y1, z0], [x0, y1, z1], [x1, y1, z1], [x1, y1, z0]);
    quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]); quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]);
    quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]); quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]);
  };

  /** Something round and solid: a polygon that holds the whole circle, with more sides the larger it is (the pond is 37 m across). */
  const round = (cx: number, cz: number, radius: number, y0: number, y1: number) => {
    const n = radius < .5 ? 4 : radius < 4 ? 8 : 24, reach = radius / Math.cos(Math.PI / n);
    const at = (i: number) => { const a = (i + .5) / n * Math.PI * 2; return [cx + Math.sin(a) * reach, cz + Math.cos(a) * reach] as const; };
    for (let i = 0; i < n; i++) {
      const [ax, az] = at(i), [bx, bz] = at(i + 1);
      quad([ax, y0, az], [bx, y0, bz], [bx, y1, bz], [ax, y1, az]);
      quad([cx, y1, cz], [ax, y1, az], [bx, y1, bz], [bx, y1, bz]);
    }
  };

  const H = HOUSE_AREA, onPier = (x: number, z: number) => Math.abs(x - PIER.x) < PIER.width / 2 && z > PIER.from - 2 && z < PIER.to;
  const outside = (x: number, z: number) => x > H.minX && x < H.maxX && z > H.minZ && z < H.maxZ || Math.hypot(x, z) > DRY && !onPier(x, z) ? null : groundHeight(x, z, 0);
  // The island round the house, in four strips so that the edges meet the finer sheets exactly.
  const R = 262, far = 330, wide = (minX: number, maxX: number, minZ: number, maxZ: number) => sheet({ minX, maxX, minZ, maxZ }, 1, outside);
  const e = { x0: Math.floor(H.minX), x1: Math.ceil(H.maxX), z0: Math.floor(H.minZ), z1: Math.ceil(H.maxZ) };
  wide(-R, R, -R, e.z0); wide(-R, R, e.z1, far); wide(-R, e.x0, e.z0, e.z1); wide(e.x1, R, e.z0, e.z1);
  const area = { minX: e.x0, maxX: e.x1, minZ: e.z0, maxZ: e.z1 };
  sheet(area, .25, (x, z) => { const h = groundHeight(x, z, 0); return h < floorY(0) + .01 ? h : null; });
  for (const k of [1, 2]) sheet({ minX: -48.5, maxX: 48.5, minZ: -50.5, maxZ: -1 }, .25, (x, z) => { const h = groundHeight(x, z, floorY(k)); return Math.abs(h - floorY(k)) < .01 ? h : null; });
  for (const st of STAIRS) sheet(area, .25, (x, z) => rampHeight(st, x, z));

  const ground = new Set<Box>(ALL_GROUND_OBSTACLES.slice(OBSTACLES.length));
  for (const o of OBSTACLES) { const y = groundHeight((o.minX + o.maxX) / 2, (o.minZ + o.maxZ) / 2, 0); block(o, Math.min(y, 0) - .5, y + 6); }
  for (const o of ground) block(o, floorY(0) - .2, floorY(0) + 3);
  for (const k of [1, 2]) for (const o of COLLIDERS[k]) block(o, floorY(k) - .2, floorY(k) + 3);
  // The fixed things, every tree trunk, and the Christmas huts in or out of season. Not the list that changes while the world runs.
  for (const c of [...FIXED_CIRCLES, ...MARKET_WALLS, ...treeColliders(false)]) { const y = groundHeight(c.x, c.z, 0); round(c.x, c.z, c.radius, y - .5, y + 3); }
  // What stops a walker only: the avenue's hedge wall and the pier's rails.
  for (const o of WALKER_BARRIERS) block(o, -.5, 2);
  // The portico's columns rise through the terrace above the door (the boxes in OBSTACLES, which are blocked at the ground only).
  for (const x of PORTICO) block(box(x, -1.8, 1.9, 1.9), floorY(1) - .2, floorY(1) + 3);
  return { positions, indices };
}
/** Changes whenever the walkable world does, so tests can tell a stale navmesh file. */
export function navStamp() {
  let a = 0x811c9dc5;
  const { positions } = navSource();
  for (const v of positions) { a ^= Math.round(v * 50); a = Math.imul(a, 0x01000193); }
  return `${positions.length}-${(a >>> 0).toString(36)}`;
}
