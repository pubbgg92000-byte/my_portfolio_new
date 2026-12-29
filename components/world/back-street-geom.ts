/** The ground of the back streets (back-streets.ts), for the meshes of the roads, and the fence of the ball court, for the mesh of the city. */
import { BufferGeometry, Float32BufferAttribute, PlaneGeometry, RingGeometry } from "three";
import { COURT, LANES, type Rect, SLABS, STRIPS } from "./back-streets";
import { boxAt, painted, streetAt } from "./env-geom";
import { BUILDINGS, SURFACE } from "./layout";
import { MORE_STRIP } from "./more-blocks";
import { DEEP, FRONT, WALK_TOP } from "./terrace";

const mid = (r: Rect) => ({ x: (r.minX + r.maxX) / 2, z: (r.minZ + r.maxZ) / 2, w: r.maxX - r.minX, d: r.maxZ - r.minZ });
const flat = (w: number, d: number, x: number, y: number, z: number) => new PlaneGeometry(w, d).rotateX(-Math.PI / 2).translate(x, y, z);

/** Four flat pieces that meet at the corners, so that slabs and kerb run round the block, and the face of the kerb below them. */
function frame(r: Rect, [ix, iz]: [number, number]) {
  // Metres from each kerb to the wall of the block, in the order of the four pieces.
  const b = BUILDINGS.find((o) => !o.was && o.x + o.width / 2 > r.minX && o.x - o.width / 2 < r.maxX && o.z > r.minZ && o.z < r.maxZ);
  const wall = b && [b.z - b.depth / 2 - r.minZ, r.maxX - b.x - b.width / 2, r.maxZ - b.z - b.depth / 2, b.x - b.width / 2 - r.minX];
  const pos: number[] = [], nor: number[] = [], uv: number[] = [], street: number[] = [], idx: number[] = [], H = WALK_TOP;
  const out = [[r.minX, r.minZ], [r.maxX, r.minZ], [r.maxX, r.maxZ], [r.minX, r.maxZ]], inn = [[r.minX + ix, r.minZ + iz], [r.maxX - ix, r.minZ + iz], [r.maxX - ix, r.maxZ - iz], [r.minX + ix, r.maxZ - iz]];
  const quad = (p: number[][], n: [number, number, number], in_: number, along: (q: number[]) => number, k: number) => {
    const at = pos.length / 3;
    p.forEach((q, i) => { pos.push(q[0], q[1], q[2]); nor.push(...n); uv.push(q[0] * .1, q[2] * .1); const from = i > 1 ? in_ : 0; street.push(from, wall && wall[k] > 0 ? 100 + wall[k] - from : 0, along(q)); });
    idx.push(at, at + 2, at + 1, at, at + 3, at + 2);
  };
  for (let k = 0; k < 4; k++) {
    const j = (k + 1) % 4, a = out[k], b = out[j], c = inn[j], d = inn[k], x = k % 2 === 0, along = (q: number[]) => x ? q[0] : q[2];
    quad([[a[0], H, a[1]], [b[0], H, b[1]], [c[0], H, c[1]], [d[0], H, d[1]]], [0, 1, 0], x ? iz : ix, along, k);
    quad([[b[0], 0, b[1]], [a[0], 0, a[1]], [a[0], H, a[1]], [b[0], H, b[1]]].reverse(), k === 0 ? [0, 0, -1] : k === 1 ? [1, 0, 0] : k === 2 ? [0, 0, 1] : [-1, 0, 0], 0, along, k);
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute(pos, 3)); g.setAttribute("normal", new Float32BufferAttribute(nor, 3)); g.setAttribute("uv", new Float32BufferAttribute(uv, 2)); g.setAttribute("street", new Float32BufferAttribute(street, 3)); g.setIndex(idx);
  return g;
}
export const backPavement = () => [
  ...SLABS.map((s) => frame(s, s.inset)),
  ...STRIPS.map((s) => { const m = mid(s); if (s === MORE_STRIP) return streetAt(boxAt(m.w, WALK_TOP, m.d, m.x, WALK_TOP / 2, m.z), (x, z) => [s.maxZ - z, 100 + z - s.minZ, x]);
    const edge = Math.min(Math.abs(s.minX), Math.abs(s.maxX)); return streetAt(boxAt(m.w, WALK_TOP, m.d, m.x, WALK_TOP / 2, m.z), (x, z) => [Math.abs(x) - edge + .4, edge === FRONT + DEEP ? 100 + Math.abs(x) - edge : 0, z]); }),
];
export const backLanes = () => LANES.map((l) => { const m = mid(l), half = (l.along === "z" ? m.w : m.d) / 2; return streetAt(flat(m.w, m.d, m.x, SURFACE.road, m.z), (x, z) => l.along === "z" ? [x - m.x, half, z] : [z - m.z, half, x]); });
export const courtFloor = () => streetAt(flat(COURT.width, COURT.depth, COURT.x, WALK_TOP, COURT.z), (x, z) => [x, -1, z]);

/** Paint of the ball court: the floor in two colours, and the lines. */
export function courtMarks() {
  const { x, z, play: [w, d] } = COURT, y = WALK_TOP, line = "#e9e6da", L = .07, out: BufferGeometry[] = [];
  const area = (hex: string, aw: number, ad: number, ax: number, az: number, up: number) => out.push(painted(flat(aw, ad, x + ax, y + up, z + az), hex));
  area("#3f6b58", w, d, 0, 0, .008);
  const ring = (radius: number, az: number, from: number, sweep: number) => out.push(painted(new RingGeometry(radius - L / 2, radius + L / 2, 28, 1, from, sweep).rotateX(-Math.PI / 2).translate(x, y + .02, z + az), line));
  for (const s of [-1, 1]) {
    area("#a2543b", 3.6, 5.2, 0, s * (d / 2 - 2.6), .013); // the key
    area(line, L, d, s * w / 2, 0, .02); area(line, w, L, 0, s * d / 2, .02); area(line, 3.6, L, 0, s * (d / 2 - 5.2), .02);
    for (const e of [-1, 1]) area(line, L, 5.2, e * 1.8, s * (d / 2 - 2.6), .02);
    ring(1.8, s * (d / 2 - 5.2), s > 0 ? 0 : Math.PI, Math.PI); ring(5.1, s * (d / 2 - 1.4), s > 0 ? 0 : Math.PI, Math.PI);
  }
  area(line, w, L, 0, 0, .02); ring(1.8, 0, 0, Math.PI * 2);
  return out;
}
