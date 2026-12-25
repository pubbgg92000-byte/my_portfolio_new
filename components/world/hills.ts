// The hills north of the mansion: height, trail and summit. Pure maths, shared by the ground mesh, the
// walker, the trees and the map, so feet always meet the grass.
import { clamp01, ease, HILL_ROAD_POSTS, nearLevel, padCut, PEAKS, roadCut, SUMMIT, wild } from "./hill-road";
import { DECK_LAMPS, OBSERVATORY, OBSERVATORY_BOXES, OBSERVATORY_PIER, OBSERVATORY_WALL } from "./observatory";

/** Everything on the hills lies inside this box (metres). */
export const HILLS = { minX: -175, maxX: 160, minZ: -250, maxZ: -125, cell: 2.5 } as const;

export { SUMMIT };
/** The tops of the other hills, for the windmills. */
export const HILLTOPS = PEAKS.slice(1, 4).map(({ x, z }) => ({ x, z }));
const inBox = (x: number, z: number) => x > HILLS.minX && x < HILLS.maxX && z > HILLS.minZ && z < HILLS.maxZ;

/** The trail winds round the hill at an even climb. It starts beside the ring road. */
export const TRAIL: { x: number; y: number; z: number }[] = (() => {
  const from = 1.42, turn = 2.8, steps = 90, out: { x: number; y: number; z: number }[] = [];
  let last = 60;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps, a = from + turn * t, y = t * SUMMIT.y;
    // Walk outwards from the top to where the hillside is as high as the trail should be here.
    let r = 11;
    while (r < last && wild(SUMMIT.x + Math.cos(a) * r, SUMMIT.z + Math.sin(a) * r) > y) r += .25;
    last = r;
    out.push({ x: SUMMIT.x + Math.cos(a) * r, y, z: SUMMIT.z + Math.sin(a) * r });
  }
  // Round off the corners that the folds of the hill leave in it.
  for (let pass = 0; pass < 6; pass++) for (let i = 1; i < steps; i++) { out[i].x = (out[i - 1].x + out[i].x * 2 + out[i + 1].x) / 4; out[i].z = (out[i - 1].z + out[i].z * 2 + out[i + 1].z) / 4; }
  return out;
})();
export const TRAIL_WIDTH = 1.7;
/** Distance to the trail and its height there. */
export function trailAt(x: number, z: number) {
  let d = Infinity, y = 0;
  for (let i = 1; i < TRAIL.length; i++) {
    const a = TRAIL[i - 1], b = TRAIL[i], dx = b.x - a.x, dz = b.z - a.z;
    const t = clamp01(((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz || 1));
    const e = Math.hypot(x - a.x - dx * t, z - a.z - dz * t);
    if (e < d) { d = e; y = a.y + (b.y - a.y) * t; }
  }
  return { d, y };
}

function shape(x: number, z: number) {
  let h = wild(x, z);
  const trail = trailAt(x, z);
  if (trail.d < 7) h += (trail.y - h) * (1 - ease(TRAIL_WIDTH + .4, 7, trail.d));
  const top = Math.hypot(x - SUMMIT.x, z - SUMMIT.z);
  if (top < SUMMIT.flat + 9) h += (SUMMIT.y - h) * (1 - ease(SUMMIT.flat, SUMMIT.flat + 9, top));
  // The car park and the road are level, and the hillside blends into them over a few metres: further where the cut is deep.
  // The road goes last, so that its lane stays level wherever another part of the hill crowds it.
  const pad = padCut(x, z);
  if (pad.d < 12) { const bank = (3 + Math.min(5, Math.abs(pad.y - h) * .6)) * (.2 + .8 * ease(SUMMIT.flat - 4, SUMMIT.flat + 4, top)); if (pad.d < bank) h += (pad.y - h) * (1 - ease(0, bank, pad.d)); }
  const cut = roadCut(x, z);
  if (cut.d < 28) { const bank = (4 + Math.min(22, Math.abs(cut.y - h) * 3)) * (.2 + .8 * ease(SUMMIT.flat - 4, SUMMIT.flat + 4, top)); if (cut.d < bank) h += (cut.y - h) * (1 - ease(0, bank, cut.d)); }
  // The coast road runs along the foot of the hills on level sand.
  return h * ease(253, 248, Math.hypot(x, z));
}

/** Heights on a grid. The mesh draws these points, and hillHeight reads the same triangles. */
export const GRID = (() => {
  const nx = Math.round((HILLS.maxX - HILLS.minX) / HILLS.cell) + 1, nz = Math.round((HILLS.maxZ - HILLS.minZ) / HILLS.cell) + 1;
  const y = new Float32Array(nx * nz);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) y[j * nx + i] = shape(HILLS.minX + i * HILLS.cell, HILLS.minZ + j * HILLS.cell);
  return { nx, nz, y };
})();

/** Height of the hills in metres, 0 on the level ground around them. */
export function hillHeight(x: number, z: number) {
  if (!inBox(x, z)) return 0;
  const u = (x - HILLS.minX) / HILLS.cell, v = (z - HILLS.minZ) / HILLS.cell, i = Math.min(GRID.nx - 2, Math.floor(u)), j = Math.min(GRID.nz - 2, Math.floor(v)), a = u - i, b = v - j;
  const at = (p: number, q: number) => GRID.y[(j + q) * GRID.nx + i + p];
  // Each square is two triangles, split from its (1, 0) corner to its (0, 1) corner.
  return Math.max(0, a + b < 1 ? at(0, 0) + (at(1, 0) - at(0, 0)) * a + (at(0, 1) - at(0, 0)) * b : at(1, 1) + (at(0, 1) - at(1, 1)) * (1 - a) + (at(1, 0) - at(1, 1)) * (1 - b));
}
/** Steepness: metres up per metre along. */
export const hillSlope = (x: number, z: number) => Math.hypot(hillHeight(x + 1, z) - hillHeight(x - 1, z), hillHeight(x, z + 1) - hillHeight(x, z - 1)) / 2;

/** What stands on the summit, in metres from its middle. The trail comes in from the north-west, the road from the south-west. */
export const HILLTOP = {
  observatory: { x: OBSERVATORY.x, z: OBSERVATORY.z, radius: OBSERVATORY.radius },
  telescope: { x: SUMMIT.x - 2, z: SUMMIT.z + 10.2 },
  fire: { x: SUMMIT.x + 5, z: SUMMIT.z + 5.6 },
  table: { x: SUMMIT.x + 11.2, z: SUMMIT.z + 6.4, turn: .5 },
} as const;
/** Lantern posts beside the trail, on alternate sides. */
export const LANTERNS = [2, 14, 27, 40, 53, 66, 78].flatMap((i, k) => {
  const a = TRAIL[i - 1], b = TRAIL[i + 1], length = Math.hypot(b.x - a.x, b.z - a.z), side = (k % 2 ? 1 : -1) * (TRAIL_WIDTH + .5);
  const x = TRAIL[i].x + (b.z - a.z) / length * side, z = TRAIL[i].z - (b.x - a.x) / length * side;
  // None stands in the road where the path crosses it.
  return nearLevel(x, z).d > 1.5 ? [{ x, z, y: hillHeight(x, z) }] : [];
});
const scatter = (seed: number) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
/** Free ground for a tree or a rock: off the trail, outside the camp, and clear of the road and the car park. */
export const hillFree = (x: number, z: number, room: number) => trailAt(x, z).d > TRAIL_WIDTH + room && Math.hypot(x - SUMMIT.x, z - SUMMIT.z) > SUMMIT.flat + room && nearLevel(x, z).d > room;
/** Rocks lie where the slope is steep, half sunk into the ground. */
export const BOULDERS = (() => {
  const next = scatter(91), out: { x: number; y: number; z: number; size: number; turn: number }[] = [];
  for (let i = 0; i < 900 && out.length < 22; i++) {
    const x = HILLS.minX + next() * (HILLS.maxX - HILLS.minX), z = HILLS.minZ + next() * (HILLS.maxZ - HILLS.minZ), size = 1.8 + next() ** 2 * 3.6;
    if (hillHeight(x, z) < 2 || hillSlope(x, z) < .42 || !hillFree(x, z, size * .7) || HILLTOPS.some((t) => Math.hypot(t.x - x, t.z - z) < 5)) continue;
    out.push({ x, y: hillHeight(x, z) - size * .12, z, size, turn: next() * Math.PI * 2 });
  }
  return out;
})();
/** Pines on the slopes, thinner towards the tops. */
export const PINES = (() => {
  const next = scatter(37), out: { x: number; z: number; size: number }[] = [];
  for (let i = 0; i < 1500 && out.length < 84; i++) {
    const x = HILLS.minX + next() * (HILLS.maxX - HILLS.minX), z = HILLS.minZ + next() * (HILLS.maxZ - HILLS.minZ), h = hillHeight(x, z);
    if (h < 1 || h > 9 + next() * 14 || hillSlope(x, z) > .85 || !hillFree(x, z, 2) || HILLTOPS.some((t) => Math.hypot(t.x - x, t.z - z) < 8)) continue;
    if (out.some((p) => Math.hypot(p.x - x, p.z - z) < 5) || BOULDERS.some((b) => Math.hypot(b.x - x, b.z - z) < b.size)) continue;
    out.push({ x, z, size: .9 + next() * .75 });
  }
  return out;
})();
/** Round things on the hills that stop a visitor: the camp, the observatory's wall and pier, lamps, rocks and windmills. */
export const HILL_POSTS = [
  { ...HILLTOP.telescope, radius: .35 }, { ...HILLTOP.fire, radius: .95 }, { x: HILLTOP.table.x, z: HILLTOP.table.z, radius: 1.35 },
  ...OBSERVATORY_WALL, OBSERVATORY_PIER, ...DECK_LAMPS.map(({ x, z }) => ({ x, z, radius: .16 })),
  ...LANTERNS.map(({ x, z }) => ({ x, z, radius: .16 })), ...BOULDERS.map(({ x, z, size }) => ({ x, z, radius: size * .42 })), ...HILLTOPS.map(({ x, z }) => ({ x, z, radius: 1.4 })),
];
/** Boxes that stop a visitor on the observatory's deck (rails and benches). Add these to OBSTACLES in layout.ts. */
export const HILL_BOXES = OBSERVATORY_BOXES;
/** What stops a car at the road's edge and round the car park. Add these to the car's collisions. */
export const HILL_CAR_POSTS = HILL_ROAD_POSTS;
