import { BoxGeometry, BufferGeometry, Color, CylinderGeometry, Float32BufferAttribute, Matrix4, Vector3 } from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { RING, ringCurve } from "./layout";

export function merge(geos: BufferGeometry[]) {
  const g = mergeGeometries(geos.map(x => x.index ? x : x), false)!; geos.forEach(x => x.dispose()); return g;
}
/** Gives a whole geometry one vertex colour, so differently coloured parts can share a mesh. */
export function painted(g: BufferGeometry, hex: string) {
  const c = new Color(hex), n = g.attributes.position.count, data = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) c.toArray(data, i * 3);
  g.setAttribute("color", new Float32BufferAttribute(data, 3)); return g;
}
export function boxAt(w: number, h: number, d: number, x: number, y: number, z: number, ry = 0) {
  const g = new BoxGeometry(w, h, d); g.applyMatrix4(new Matrix4().makeRotationY(ry).setPosition(x, y, z)); return g;
}
export function cylAt(r0: number, r1: number, h: number, x: number, y: number, z: number, seg = 10) {
  const g = new CylinderGeometry(r0, r1, h, seg); g.translate(x, y, z); return g;
}

let cache: { x: number; z: number; tx: number; tz: number }[] | null = null;
/** Evenly spaced points of the ring-road centre line with unit tangents. */
export function ringPoints() {
  if (cache) return cache;
  const pts = ringCurve(0).getSpacedPoints(360); pts.pop();
  cache = pts.map((p, i) => { const a = pts[(i + 1) % pts.length], b = pts[(i + pts.length - 1) % pts.length]; const t = new Vector3().subVectors(a, b).normalize(); return { x: p.x, z: p.z, tx: t.x, tz: t.z }; });
  return cache;
}

export type RibbonOptions = { skip?: (x: number, z: number) => boolean; dash?: [number, number]; /** Offset at which `skip` is asked, instead of on the centre line. */ at?: number; /** Adds the attribute `street` (see `streetAt`). */ street?: "road" | "pavement" };
/**
 * Where each corner lies on its street, for the surface drawn by street-surface.ts. On a road: metres from the middle line, half the
 * road's width (below 0: plain asphalt, no gutter), metres along it. On a pavement: metres from the face of the kerb, 100 plus the metres
 * to the wall behind it (0: no wall), metres along it.
 */
export function streetAt(g: BufferGeometry, at: (x: number, z: number, i: number) => [number, number, number]) {
  const p = g.attributes.position, data = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) data.set(at(p.getX(i), p.getZ(i), i), i * 3);
  g.setAttribute("street", new Float32BufferAttribute(data, 3)); return g;
}
/** Strip along the ring road at a lateral offset: flat decal (height 0) or an extruded kerb with side faces. */
export function ribbon(offset: number, width: number, y0: number, height: number, o: RibbonOptions = {}) {
  const pts = ringPoints(), pos: number[] = [], nor: number[] = [], uv: number[] = [], idx: number[] = [], street: number[] = [];
  const top = y0 + height, step = Math.hypot(pts[1].x - pts[0].x, pts[1].z - pts[0].z), kerb = RING.roadWidth / 2;
  const mark = (k: number, n: number) => { const off = offset + k * width / 2; street.push(o.street === "road" ? off : Math.abs(off) - kerb, o.street === "road" ? kerb : 0, n * step); };
  const push = (x: number, y: number, z: number, nx: number, ny: number, nz: number) => { pos.push(x, y, z); nor.push(nx, ny, nz); uv.push(x * .1, z * .1); return pos.length / 3 - 1; };
  const side = (p: typeof pts[number], k: number) => [p.x - p.tz * (offset + k * width / 2), p.z + p.tx * (offset + k * width / 2)] as const;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], first = i;
    let b = pts[(i + 1) % pts.length];
    const skipped = (p: typeof a, q: typeof a) => o.skip?.((p.x + q.x) / 2 - p.tz * (o.at ?? 0), (p.z + q.z) / 2 + p.tx * (o.at ?? 0));
    if (skipped(a, b)) continue;
    if (o.dash && i % (o.dash[0] + o.dash[1]) >= o.dash[0]) continue;
    // Straight stretches need one long piece, not one per point.
    if (!o.dash) for (let c = i + 2; c < pts.length && a.tx * b.tx + a.tz * b.tz > .999999; c++) {
      const p = pts[c];
      if (a.tx * p.tx + a.tz * p.tz < .999999 || skipped(b, p)) break;
      b = p; i++;
    }
    const [ax0, az0] = side(a, -1), [ax1, az1] = side(a, 1), [bx0, bz0] = side(b, -1), [bx1, bz1] = side(b, 1);
    const q = [push(ax0, top, az0, 0, 1, 0), push(ax1, top, az1, 0, 1, 0), push(bx1, top, bz1, 0, 1, 0), push(bx0, top, bz0, 0, 1, 0)];
    if (o.street) { mark(-1, first); mark(1, first); mark(1, i + 1); mark(-1, i + 1); }
    // Wind the top face upwards whichever way the ring runs.
    const up = ((bx1 - ax0) * (az1 - az0) - (bz1 - az0) * (ax1 - ax0)) ;
    if (up < 0) idx.push(q[0], q[2], q[1], q[0], q[3], q[2]); else idx.push(q[0], q[1], q[2], q[0], q[2], q[3]);
    if (height > .02) for (const [sx, sz, ex, ez, nx, nz] of [[ax0, az0, bx0, bz0, a.tz, -a.tx], [ax1, az1, bx1, bz1, -a.tz, a.tx]] as const) {
      const s = [push(sx, top, sz, nx, 0, nz), push(ex, top, ez, nx, 0, nz), push(ex, y0, ez, nx, 0, nz), push(sx, y0, sz, nx, 0, nz)];
      if (o.street) { const k = sx === ax0 && sz === az0 ? -1 : 1; mark(k, first); mark(k, i + 1); mark(k, i + 1); mark(k, first); }
      idx.push(s[0], s[1], s[2], s[0], s[2], s[3], s[0], s[2], s[1], s[0], s[3], s[2]);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute(pos, 3)); g.setAttribute("normal", new Float32BufferAttribute(nor, 3)); g.setAttribute("uv", new Float32BufferAttribute(uv, 2));
  if (o.street) g.setAttribute("street", new Float32BufferAttribute(street, 3));
  g.setIndex(idx); return g;
}
export type Extent = { minX: number; maxX: number; minZ: number; maxZ: number; h: number };
/**
 * Metres to the two upright edges and to the top of the face a point lies on. The wall shader wears the corners of a house
 * with it and draws frames and curtains in windows. Surfaces without such edges are "far from any edge".
 */
export function edges(g: BufferGeometry, own: boolean, of?: Extent) {
  const p = g.attributes.position, n = g.attributes.normal, out = new Float32Array(p.count * 3).fill(9);
  if (own || of) {
    g.computeBoundingBox();
    const b = g.boundingBox!, e = of ?? { minX: b.min.x, maxX: b.max.x, minZ: b.min.z, maxZ: b.max.z, h: b.max.y };
    for (let i = 0; i < p.count; i++) {
      if (Math.abs(n.getY(i)) > .5) continue;
      const alongZ = Math.abs(n.getX(i)) > .5, at = alongZ ? p.getZ(i) : p.getX(i);
      out.set([at - (alongZ ? e.minZ : e.minX), (alongZ ? e.maxZ : e.maxX) - at, e.h - p.getY(i)], i * 3);
    }
  }
  return new Float32BufferAttribute(out, 3);
}
