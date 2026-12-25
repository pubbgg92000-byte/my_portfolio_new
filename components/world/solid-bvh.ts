// The solid world outdoors as one mesh in a bounding-volume tree (three-mesh-bvh): the tall things at their real heights,
// whatever stops a visitor on the ground, tree trunks and posts. Flying and the cameras outdoors ask it; walking keeps its
// own colliders (layout.ts), and rooms have theirs (camera-walls.ts). No React, so tests/solid-bvh.spec.ts can run it.
import { BoxGeometry, DoubleSide, Ray, Vector3 } from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { MeshBVH } from "three-mesh-bvh";
import { TALL } from "./fly-in";
import { ALL_GROUND_OBSTACLES, FIXED_CIRCLES, groundHeight } from "./layout";
import { treeColliders } from "./tree-spots";

/** A box of the solid world: its footprint, and from where to where it stands (m). */
export type Solid = { minX: number; maxX: number; minZ: number; maxZ: number; y0: number; y1: number };
/** Low things count as this tall, as they do for the flights to a place (fly-in.ts). */
const LOW = 7, TRUNK = 5, DEEP = -2;
const post = (c: { x: number; z: number; radius: number }, height: number): Solid => {
  const y = groundHeight(c.x, c.z, 0);
  return { minX: c.x - c.radius, maxX: c.x + c.radius, minZ: c.z - c.radius, maxZ: c.z + c.radius, y0: y + DEEP, y1: y + height };
};
export const SOLIDS: Solid[] = [
  ...TALL.map((b) => ({ minX: b.minX, maxX: b.maxX, minZ: b.minZ, maxZ: b.maxZ, y0: DEEP, y1: b.top })),
  ...ALL_GROUND_OBSTACLES.map((b) => ({ minX: b.minX, maxX: b.maxX, minZ: b.minZ, maxZ: b.maxZ, y0: DEEP, y1: LOW })),
  // The pond is round and wide, and water: nothing stops a camera above it.
  ...FIXED_CIRCLES.filter((c) => c.radius < 6).map((c) => post(c, LOW)),
  ...treeColliders(false).map((c) => post(c, TRUNK)),
];

let tree: MeshBVH | null = null;
/** Built on first use: about a thousand boxes, a few milliseconds. */
export function solidTree() {
  if (tree) return tree;
  const boxes = SOLIDS.map((s) => new BoxGeometry(s.maxX - s.minX, s.y1 - s.y0, s.maxZ - s.minZ).translate((s.minX + s.maxX) / 2, (s.y0 + s.y1) / 2, (s.minZ + s.maxZ) / 2));
  const all = mergeGeometries(boxes)!;
  for (const b of boxes) b.dispose();
  return (tree = new MeshBVH(all));
}
const within = (x: number, y: number, z: number) => SOLIDS.some((s) => y > s.y0 && y < s.y1 && x > s.minX && x < s.maxX && z > s.minZ && z < s.maxZ);
/** Inside something solid, or under the ground. */
export const insideSolid = (x: number, y: number, z: number) => y < groundHeight(x, z, 0) || within(x, y, z);

const hit = { point: new Vector3(), distance: 0, faceIndex: 0 }, way = new Vector3(), ray = new Ray();
/**
 * Moves a ball out of whatever solid thing it touches or is inside of, and on to the ground if it is under it.
 * True when it had to move. For anything that flies: call it after every step.
 */
export function pushOut(p: Vector3, radius: number, again = true): boolean {
  const bvh = solidTree(), clear = radius + .002;
  let moved = false, settled = false;
  // The ground is not in the tree: it is a height, and cheaper to ask. First, so that a ball lifted out of a hillside
  // is then moved out of the tree that stands there.
  const under = groundHeight(p.x, p.z, 0) + radius;
  if (p.y < under) { p.y = under; moved = true; }
  for (let pass = 0; pass < 12 && !settled; pass++) {
    // Inside something: out through the nearest side of whatever is quickest to leave, or over its top. Never down.
    let inside: Solid | null = null, least = Infinity;
    for (const s of SOLIDS) if (p.y > s.y0 && p.y < s.y1 && p.x > s.minX && p.x < s.maxX && p.z > s.minZ && p.z < s.maxZ) {
      const d = Math.min(p.x - s.minX, s.maxX - p.x, p.z - s.minZ, s.maxZ - p.z, s.y1 - p.y);
      if (d < least) { least = d; inside = s; }
    }
    if (inside) {
      const s = inside;
      if (least === p.x - s.minX) p.x = s.minX - clear; else if (least === s.maxX - p.x) p.x = s.maxX + clear;
      else if (least === p.z - s.minZ) p.z = s.minZ - clear; else if (least === s.maxZ - p.z) p.z = s.maxZ + clear; else p.y = s.y1 + clear;
      moved = true;
      continue;
    }
    // Outside but touching: back from the nearest point of the surface, which the tree finds among a thousand boxes.
    const found = bvh.closestPointToPoint(p, hit, 0, radius);
    if (!found || found.distance >= radius) { settled = true; break; }
    way.copy(p).sub(found.point);
    if (way.lengthSq() < 1e-10) way.set(0, 1, 0); else way.normalize();
    p.copy(found.point).addScaledVector(way, clear);
    moved = true;
  }
  // A gap too narrow for the ball, or a nest of walls: up and over whatever is in the way.
  for (let guard = 0; guard < 8 && !settled; guard++) {
    let top = -Infinity;
    for (const s of SOLIDS) if (p.y < s.y1 + radius && p.y > s.y0 - radius && p.x > s.minX - radius && p.x < s.maxX + radius && p.z > s.minZ - radius && p.z < s.maxZ + radius) top = Math.max(top, s.y1);
    if (top === -Infinity) break;
    p.y = top + clear; moved = true;
  }
  // Moving sideways on a slope can put it under the ground again: once more from there.
  if (p.y < groundHeight(p.x, p.z, 0) + radius) { p.y = groundHeight(p.x, p.z, 0) + radius; if (again) pushOut(p, radius, false); return true; }
  return moved;
}
/** How far from `from` the first solid thing stands on the way to `to` (m), or null when the way is clear. For cameras. */
export function sightBlock(from: Vector3, to: Vector3) {
  const far = from.distanceTo(to);
  if (far < 1e-6) return null;
  ray.origin.copy(from); ray.direction.copy(to).sub(from).divideScalar(far);
  return solidTree().raycastFirst(ray, DoubleSide, 0, far)?.distance ?? null;
}
