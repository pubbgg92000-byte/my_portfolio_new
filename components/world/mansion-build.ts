/** Merged-geometry builder for the mansion: many boxes, quads and wall shapes in a few buffers per material. */
import { BufferGeometry, Color, Float32BufferAttribute, Shape, ShapeGeometry, Vector2 } from "three";
import type { Opening, WallSeg } from "./mansion-derive";

type Bucket = { pos: number[]; nor: number[]; uv: number[]; col: number[]; idx: number[] };
const tmp = new Color();

export class Builder {
  private buckets = new Map<string, Bucket>();
  private bucket(key: string) {
    let b = this.buckets.get(key);
    if (!b) this.buckets.set(key, (b = { pos: [], nor: [], uv: [], col: [], idx: [] }));
    return b;
  }

  /** Four corners in counter-clockwise order seen from the front (normal n). uv in metres / tile. */
  quad(key: string, p: [number, number, number][], n: [number, number, number], color: string | number, uv: [number, number][]) {
    const b = this.bucket(key);
    const base = b.pos.length / 3;
    tmp.set(color);
    for (let i = 0; i < 4; i++) {
      b.pos.push(...p[i]); b.nor.push(...n); b.uv.push(...uv[i]); b.col.push(tmp.r, tmp.g, tmp.b);
    }
    b.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }

  /** Quad whose winding is fixed automatically to face the given normal. */
  quadAuto(key: string, p: [number, number, number][], n: [number, number, number], color: string | number, uv: [number, number][] = [[0, 0], [1, 0], [1, 1], [0, 1]]) {
    const e1 = [p[1][0] - p[0][0], p[1][1] - p[0][1], p[1][2] - p[0][2]], e2 = [p[3][0] - p[0][0], p[3][1] - p[0][1], p[3][2] - p[0][2]];
    const cr = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
    if (cr[0] * n[0] + cr[1] * n[1] + cr[2] * n[2] >= 0) this.quad(key, p, n, color, uv);
    else this.quad(key, [p[3], p[2], p[1], p[0]], n, color, [uv[3], uv[2], uv[1], uv[0]]);
  }

  /** Bar between two points whose cross-section is w (across x) by h (perpendicular, in the y-z plane). */
  bar(key: string, a: [number, number, number], b: [number, number, number], w: number, h: number, color: string | number) {
    const dy = b[1] - a[1], dz = b[2] - a[2], len = Math.hypot(dy, dz) || 1;
    const ny = dz / len, nz = -dy / len; // perpendicular in the y-z plane
    const up = ny < 0 ? -1 : 1;
    const oy = (ny * up * h) / 2, oz = (nz * up * h) / 2, ox = w / 2;
    const P = (pt: [number, number, number], sx: number, sn: number): [number, number, number] => [pt[0] + sx * ox, pt[1] + sn * oy, pt[2] + sn * oz];
    this.quadAuto(key, [P(a, -1, 1), P(b, -1, 1), P(b, 1, 1), P(a, 1, 1)], [0, ny * up, nz * up], color);
    this.quadAuto(key, [P(a, -1, -1), P(b, -1, -1), P(b, 1, -1), P(a, 1, -1)], [0, -ny * up, -nz * up], color);
    this.quadAuto(key, [P(a, -1, -1), P(b, -1, -1), P(b, -1, 1), P(a, -1, 1)], [-1, 0, 0], color);
    this.quadAuto(key, [P(a, 1, -1), P(b, 1, -1), P(b, 1, 1), P(a, 1, 1)], [1, 0, 0], color);
  }

  /** Axis-aligned box. tile = metres per texture repeat. `omit` names the sides nobody can see, such as the back of a moulding. */
  box(key: string, cx: number, cy: number, cz: number, sx: number, sy: number, sz: number, color: string | number = "#ffffff", tile = 2, omit = "") {
    const x0 = cx - sx / 2, x1 = cx + sx / 2, y0 = cy - sy / 2, y1 = cy + sy / 2, z0 = cz - sz / 2, z1 = cz + sz / 2;
    const u = (a: number, c: number): [number, number][] => [[a / tile, c / tile], [(a + 0) / tile, c / tile], [0, 0], [0, 0]];
    void u;
    if (!omit.includes("+z")) this.quad(key, [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], [0, 0, 1], color, [[x0 / tile, y0 / tile], [x1 / tile, y0 / tile], [x1 / tile, y1 / tile], [x0 / tile, y1 / tile]]);
    if (!omit.includes("-z")) this.quad(key, [[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]], [0, 0, -1], color, [[x1 / tile, y0 / tile], [x0 / tile, y0 / tile], [x0 / tile, y1 / tile], [x1 / tile, y1 / tile]]);
    if (!omit.includes("+x")) this.quad(key, [[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]], [1, 0, 0], color, [[z1 / tile, y0 / tile], [z0 / tile, y0 / tile], [z0 / tile, y1 / tile], [z1 / tile, y1 / tile]]);
    if (!omit.includes("-x")) this.quad(key, [[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]], [-1, 0, 0], color, [[z0 / tile, y0 / tile], [z1 / tile, y0 / tile], [z1 / tile, y1 / tile], [z0 / tile, y1 / tile]]);
    if (!omit.includes("+y")) this.quad(key, [[x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]], [0, 1, 0], color, [[x0 / tile, z1 / tile], [x1 / tile, z1 / tile], [x1 / tile, z0 / tile], [x0 / tile, z0 / tile]]);
    if (!omit.includes("-y")) this.quad(key, [[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]], [0, -1, 0], color, [[x0 / tile, z0 / tile], [x1 / tile, z0 / tile], [x1 / tile, z1 / tile], [x0 / tile, z1 / tile]]);
  }

  /** Vertices written for a material so far; with `restamp`, gives the faces added since then coordinates of their own. */
  count(key: string) { return this.bucket(key).pos.length / 3; }
  /** `uv` gets the corner (0 to 3, from the lower left, anticlockwise) and the normal of the face. */
  restamp(key: string, from: number, uv: (corner: number, normal: [number, number, number]) => [number, number]) {
    const b = this.bucket(key);
    for (let i = from; i < b.pos.length / 3; i++) [b.uv[i * 2], b.uv[i * 2 + 1]] = uv((i - from) % 4, [b.nor[i * 3], b.nor[i * 3 + 1], b.nor[i * 3 + 2]]);
  }

  /** Box with only its top face missing/included choices kept simple: horizontal slab facing up and/or down. */
  slab(key: string, x0: number, z0: number, x1: number, z1: number, y: number, up: boolean, color: string | number, tile = 2) {
    const uv: [number, number][] = [[x0 / tile, z1 / tile], [x1 / tile, z1 / tile], [x1 / tile, z0 / tile], [x0 / tile, z0 / tile]];
    if (up) this.quad(key, [[x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0]], [0, 1, 0], color, uv);
    else this.quad(key, [[x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1]], [0, -1, 0], color, [[x0 / tile, z0 / tile], [x1 / tile, z0 / tile], [x1 / tile, z1 / tile], [x0 / tile, z1 / tile]]);
  }

  /** Any geometry, painted one colour. */
  geometry(key: string, g: BufferGeometry, color: string | number) {
    const b = this.bucket(key), base = b.pos.length / 3, { position, normal, uv } = g.attributes;
    tmp.set(color);
    for (let i = 0; i < position.count; i++) {
      b.pos.push(position.getX(i), position.getY(i), position.getZ(i)); b.nor.push(normal.getX(i), normal.getY(i), normal.getZ(i));
      b.uv.push(uv.getX(i), uv.getY(i)); b.col.push(tmp.r, tmp.g, tmp.b);
    }
    for (let i = 0; i < (g.index?.count ?? position.count); i++) b.idx.push(base + (g.index ? g.index.getX(i) : i));
    g.dispose();
  }

  /** Vertical cylinder-ish column with n sides. */
  column(key: string, cx: number, y0: number, cz: number, r: number, h: number, color: string | number, sides = 16, r1 = r) {
    for (let i = 0; i < sides; i++) {
      const a0 = (i / sides) * Math.PI * 2, a1 = ((i + 1) / sides) * Math.PI * 2;
      const am = (a0 + a1) / 2;
      const p: [number, number, number][] = [
        [cx + Math.cos(a0) * r, y0, cz + Math.sin(a0) * r], [cx + Math.cos(a1) * r, y0, cz + Math.sin(a1) * r],
        [cx + Math.cos(a1) * r1, y0 + h, cz + Math.sin(a1) * r1], [cx + Math.cos(a0) * r1, y0 + h, cz + Math.sin(a0) * r1],
      ];
      // Counter-clockwise from outside when going a0 -> a1 around +y is clockwise; flip the order.
      const q: [number, number, number][] = [p[1], p[0], p[3], p[2]];
      const u0 = i / sides * 3, u1 = (i + 1) / sides * 3;
      this.quad(key, q, [Math.cos(am), 0, Math.sin(am)], color, [[u1, 0], [u0, 0], [u0, h / 3], [u1, h / 3]]);
    }
  }

  /** A wall face or reveal expressed in wall coordinates (u along the wall, v up). */
  wallFace(key: string, seg: WallSeg, y0: number, off: number, facing: 1 | -1, height: number, color: string | number, tile = 2.5) {
    const shape = wallShape(seg, height);
    const geo = new ShapeGeometry(shape, 10);
    const pos = geo.getAttribute("position"), index = geo.index!;
    const keep = seg.axis === "x" ? facing > 0 : facing < 0;
    const b = this.bucket(key);
    const base = b.pos.length / 3;
    tmp.set(color);
    for (let i = 0; i < pos.count; i++) {
      const u = pos.getX(i), v = pos.getY(i);
      if (seg.axis === "x") { b.pos.push(seg.a + u, y0 + v, seg.line + off); b.nor.push(0, 0, facing); b.uv.push((seg.a + u) / tile, v / tile); }
      else { b.pos.push(seg.line + off, y0 + v, seg.a + u); b.nor.push(facing, 0, 0); b.uv.push((seg.a + u) / tile, v / tile); }
      b.col.push(tmp.r, tmp.g, tmp.b);
    }
    for (let i = 0; i < index.count; i += 3) {
      const a = index.getX(i), c = index.getX(i + 1), d = index.getX(i + 2);
      if (keep) b.idx.push(base + a, base + c, base + d); else b.idx.push(base + a, base + d, base + c);
    }
    geo.dispose();
  }

  /** Reveals (the thickness inside door and window openings). */
  reveals(key: string, seg: WallSeg, y0: number, color: string | number) {
    const b = this.bucket(key);
    tmp.set(color);
    const h = seg.t / 2;
    for (const o of [...seg.doors, ...seg.windows]) {
      const pts = openingPoints(o, seg, o.kind === "door");
      const cu = o.c - seg.a, cv = o.bottom + o.h / 2;
      for (let i = 0; i < pts.length - (o.kind === "door" ? 1 : 0); i++) {
        const p = pts[i], q = pts[(i + 1) % pts.length];
        const du = q.x - p.x, dv = q.y - p.y;
        let nu = -dv, nv = du;
        if (nu * (cu - p.x) + nv * (cv - p.y) < 0) { nu = -nu; nv = -nv; }
        const len = Math.hypot(nu, nv) || 1; nu /= len; nv /= len;
        const mk = (pu: number, pv: number, o2: number): [number, number, number] => seg.axis === "x" ? [seg.a + pu, y0 + pv, seg.line + o2] : [seg.line + o2, y0 + pv, seg.a + pu];
        const n3: [number, number, number] = seg.axis === "x" ? [nu, nv, 0] : [0, nv, nu];
        const corners = [mk(p.x, p.y, -h), mk(q.x, q.y, -h), mk(q.x, q.y, h), mk(p.x, p.y, h)];
        // Orient so the geometric normal agrees with n3.
        const e1 = [corners[1][0] - corners[0][0], corners[1][1] - corners[0][1], corners[1][2] - corners[0][2]];
        const e2 = [corners[3][0] - corners[0][0], corners[3][1] - corners[0][1], corners[3][2] - corners[0][2]];
        const cr = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
        const ok = cr[0] * n3[0] + cr[1] * n3[1] + cr[2] * n3[2] > 0;
        const c = ok ? corners : [corners[3], corners[2], corners[1], corners[0]];
        const base = b.pos.length / 3;
        for (const q3 of c) { b.pos.push(...q3); b.nor.push(...n3); b.uv.push(q3[0] / 2 + q3[2] / 2, q3[1] / 2); b.col.push(tmp.r, tmp.g, tmp.b); }
        b.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
      }
    }
  }

  /** Arch-shaped flat strip (door/window architrave) on one face. */
  archStrip(key: string, seg: WallSeg, y0: number, o: Opening, off: number, facing: 1 | -1, width: number, color: string | number, n = 14) {
    const r = o.w / 2;
    const spring = o.bottom + o.h - r;
    const cu = o.c - seg.a;
    const b = this.bucket(key);
    tmp.set(color);
    const mk = (u: number, v: number): [number, number, number] => seg.axis === "x" ? [seg.a + u, y0 + v, seg.line + off] : [seg.line + off, y0 + v, seg.a + u];
    const nrm: [number, number, number] = seg.axis === "x" ? [0, 0, facing] : [facing, 0, 0];
    const keep = seg.axis === "x" ? facing > 0 : facing < 0;
    const push = (c: [number, number, number][]) => {
      const base = b.pos.length / 3;
      const order = keep ? c : [c[3], c[2], c[1], c[0]];
      for (const q of order) { b.pos.push(...q); b.nor.push(...nrm); b.uv.push(q[0] / 2 + q[2] / 2, q[1] / 2); b.col.push(tmp.r, tmp.g, tmp.b); }
      b.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
    };
    for (let i = 0; i < n; i++) {
      const a0 = Math.PI - (i / n) * Math.PI, a1 = Math.PI - ((i + 1) / n) * Math.PI;
      const p = (a: number, rr: number) => mk(cu + Math.cos(a) * rr, spring + Math.sin(a) * rr);
      push([p(a0, r), p(a1, r), p(a1, r + width), p(a0, r + width)]);
    }
    // Straight sides.
    push([mk(cu - r - width, o.bottom), mk(cu - r, o.bottom), mk(cu - r, spring), mk(cu - r - width, spring)]);
    push([mk(cu + r, o.bottom), mk(cu + r + width, o.bottom), mk(cu + r + width, spring), mk(cu + r, spring)]);
  }

  /** Horizontal polygon (shape x -> world x, shape y -> world z) with holes, at height y. facing: 1 up, -1 down. */
  planeShape(key: string, shape: Shape, y: number, facing: 1 | -1, color: string | number, tile = 2) {
    const geo = new ShapeGeometry(shape, 24);
    const pos = geo.getAttribute("position"), index = geo.index!;
    const b = this.bucket(key);
    const base = b.pos.length / 3;
    tmp.set(color);
    for (let i = 0; i < pos.count; i++) { b.pos.push(pos.getX(i), y, pos.getY(i)); b.nor.push(0, facing, 0); b.uv.push(pos.getX(i) / tile, pos.getY(i) / tile); b.col.push(tmp.r, tmp.g, tmp.b); }
    for (let i = 0; i < index.count; i += 3) {
      const a = index.getX(i), c = index.getX(i + 1), d = index.getX(i + 2);
      if (facing < 0) b.idx.push(base + a, base + c, base + d); else b.idx.push(base + a, base + d, base + c);
    }
    geo.dispose();
  }

  /** Flat pane filling a window opening (arched or square), at wall offset `off`. */
  pane(key: string, seg: WallSeg, y0: number, o: Opening, off: number, facing: 1 | -1, color: string | number, uvFull = false) {
    const pts = openingPoints(o, seg, false);
    const shape = new Shape(pts.map((p) => new Vector2(p.x, p.y)));
    const geo = new ShapeGeometry(shape, 8);
    const pos = geo.getAttribute("position"), index = geo.index!;
    const keep = seg.axis === "x" ? facing > 0 : facing < 0;
    const b = this.bucket(key);
    const base = b.pos.length / 3;
    tmp.set(color);
    const cu = o.c - seg.a;
    for (let i = 0; i < pos.count; i++) {
      const u = pos.getX(i), v = pos.getY(i);
      if (seg.axis === "x") { b.pos.push(seg.a + u, y0 + v, seg.line + off); b.nor.push(0, 0, facing); } else { b.pos.push(seg.line + off, y0 + v, seg.a + u); b.nor.push(facing, 0, 0); }
      if (uvFull) b.uv.push((u - (cu - o.w / 2)) / o.w, (v - o.bottom) / o.h); else b.uv.push(u / 2, v / 2);
      b.col.push(tmp.r, tmp.g, tmp.b);
    }
    for (let i = 0; i < index.count; i += 3) {
      const a = index.getX(i), c = index.getX(i + 1), d = index.getX(i + 2);
      if (keep) b.idx.push(base + a, base + c, base + d); else b.idx.push(base + a, base + d, base + c);
    }
    geo.dispose();
  }

  /** Gable prism along z: base width w at y, apex height rise, from z0 to z1. */
  prism(key: string, cx: number, y: number, z0: number, z1: number, w: number, rise: number, color: string | number) {
    const l = cx - w / 2, r = cx + w / 2, ax = cx, ay = y + rise;
    const slope = Math.hypot(w / 2, rise);
    const sn = rise / slope, cn = (w / 2) / slope;
    this.quad(key, [[l, y, z1], [r, y, z1], [ax, ay, z1]].concat([[ax, ay, z1]]) as [number, number, number][], [0, 0, 1], color, [[0, 0], [1, 0], [0.5, 1], [0.5, 1]]);
    this.quad(key, [[r, y, z0], [l, y, z0], [ax, ay, z0], [ax, ay, z0]] as [number, number, number][], [0, 0, -1], color, [[0, 0], [1, 0], [0.5, 1], [0.5, 1]]);
    this.quad(key, [[l, y, z1], [ax, ay, z1], [ax, ay, z0], [l, y, z0]], [-sn, cn, 0], color, [[0, 0], [1, 0], [1, 1], [0, 1]]);
    this.quad(key, [[ax, ay, z1], [r, y, z1], [r, y, z0], [ax, ay, z0]], [sn, cn, 0], color, [[0, 0], [1, 0], [1, 1], [0, 1]]);
  }

  /** Dome (or any surface of revolution): ring radii and heights from the bottom up. Outward-facing when `inward` is false. */
  dome(key: string, cx: number, cz: number, y: number, radius: number, rise: number, color: string | number, segs = 32, rings = 12, inward = false, grow = 0) {
    const pt = (i: number, j: number): [number, number, number] => {
      const a = (j / segs) * Math.PI * 2, t = (i / rings) * (Math.PI / 2);
      const rr = (Math.cos(t) * radius) + grow, hh = Math.sin(t) * rise + grow * 0.6;
      return [cx + Math.cos(a) * rr, y + hh, cz + Math.sin(a) * rr];
    };
    for (let i = 0; i < rings; i++) for (let j = 0; j < segs; j++) {
      const p00 = pt(i, j), p01 = pt(i, j + 1), p11 = pt(i + 1, j + 1), p10 = pt(i + 1, j);
      const am = ((j + 0.5) / segs) * Math.PI * 2, tm = ((i + 0.5) / rings) * (Math.PI / 2);
      const n: [number, number, number] = [Math.cos(am) * Math.cos(tm) * (inward ? -1 : 1), Math.sin(tm) * (inward ? -1 : 1), Math.sin(am) * Math.cos(tm) * (inward ? -1 : 1)];
      const uv: [number, number][] = [[j / segs * 4, i / rings * 2], [(j + 1) / segs * 4, i / rings * 2], [(j + 1) / segs * 4, (i + 1) / rings * 2], [j / segs * 4, (i + 1) / rings * 2]];
      // Counter-clockwise seen from outside is p00, p10, p11, p01 for this parametrisation.
      if (inward) this.quad(key, [p00, p01, p11, p10], n, color, uv);
      else this.quad(key, [p00, p10, p11, p01], n, color, uv);
    }
  }

  /** How many triangle corners a material has so far. */
  corners(key: string) { return this.bucket(key).idx.length; }

  build(): Record<string, BufferGeometry> {
    const out: Record<string, BufferGeometry> = {};
    for (const [key, b] of this.buckets) {
      if (!b.idx.length) continue;
      const g = new BufferGeometry();
      g.setAttribute("position", new Float32BufferAttribute(b.pos, 3));
      g.setAttribute("normal", new Float32BufferAttribute(b.nor, 3));
      g.setAttribute("uv", new Float32BufferAttribute(b.uv, 2));
      g.setAttribute("color", new Float32BufferAttribute(b.col, 3));
      g.setIndex(b.idx);
      g.computeBoundingSphere();
      g.computeBoundingBox();
      out[key] = g;
    }
    return out;
  }
}

/** Points of a door notch (left side, arch, right side) or a window contour, in wall coordinates relative to seg.a. */
function openingPoints(o: Opening, seg: WallSeg, door: boolean): Vector2[] {
  const cu = o.c - seg.a, hw = o.w / 2, top = o.bottom + o.h;
  void door;
  if (!o.arch) return [new Vector2(cu - hw, o.bottom), new Vector2(cu - hw, top), new Vector2(cu + hw, top), new Vector2(cu + hw, o.bottom)];
  const spring = top - hw;
  const pts: Vector2[] = [new Vector2(cu - hw, o.bottom), new Vector2(cu - hw, spring)];
  for (let i = 1; i < 12; i++) { const a = Math.PI - (i / 12) * Math.PI; pts.push(new Vector2(cu + Math.cos(a) * hw, spring + Math.sin(a) * hw)); }
  pts.push(new Vector2(cu + hw, spring), new Vector2(cu + hw, o.bottom));
  return pts;
}

/** Wall outline with door notches (open at the bottom) and window holes. */
export function wallShape(seg: WallSeg, height: number) {
  const len = seg.b - seg.a;
  const shape = new Shape();
  shape.moveTo(0, 0);
  for (const d of [...seg.doors].sort((p, q) => p.c - q.c)) {
    const pts = openingPoints(d, seg, true);
    for (const p of pts) shape.lineTo(p.x, p.y);
  }
  shape.lineTo(len, 0);
  shape.lineTo(len, height);
  shape.lineTo(0, height);
  shape.closePath();
  for (const w of seg.windows) {
    const hole = new Shape();
    const pts = openingPoints(w, seg, false);
    hole.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) hole.lineTo(pts[i].x, pts[i].y);
    hole.closePath();
    shape.holes.push(hole);
  }
  return shape;
}
