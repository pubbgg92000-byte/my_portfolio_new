import { type BufferGeometry, ExtrudeGeometry, Path, Shape } from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

type P = [number, number];
const poly = (points: P[]) => { const s = new Shape(); points.forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y))); s.closePath(); return s; };
const box = (x0: number, y0: number, x1: number, y1: number) => poly([[x0, y0], [x1, y0], [x1, y1], [x0, y1]]);
const hole = (s: Shape, points: P[]) => { const p = new Path(); points.forEach(([x, y], i) => (i ? p.lineTo(x, y) : p.moveTo(x, y))); p.closePath(); s.holes.push(p); return s; };
/** A bowl: half a ring to the right of `x`, as in R and D. */
const bowl = (x: number, y0: number, y1: number, reach: number, thick: number) => {
  const cy = (y0 + y1) / 2, ry = (y1 - y0) / 2, s = new Shape();
  const arc = (rx: number, r: number): P[] => Array.from({ length: 13 }, (_, i) => { const a = Math.PI / 2 - i / 12 * Math.PI; return [x + Math.cos(a) * rx, cy + Math.sin(a) * r]; });
  [...arc(reach, ry), ...arc(reach - thick, ry - .1).reverse()].forEach(([px, py], i) => (i ? s.lineTo(px, py) : s.moveTo(px, py)));
  s.closePath();
  return s;
};
const serif = (x: number, y: number, w = .3) => box(x - w / 2, y, x + w / 2, y + .055);
/** Roman capitals one unit high: [width, shapes]. */
const LETTERS: Record<string, [number, Shape[]]> = {
  A: [.92, [hole(poly([[.06, 0], [.17, 0], [.27, .28], [.63, .28], [.72, 0], [.88, 0], [.53, 1], [.41, 1]]), [[.31, .38], [.45, .79], [.59, .38]]), serif(.11, 0, .24), serif(.8, 0, .28)]],
  R: [.84, [box(.1, 0, .25, 1), bowl(.25, .46, 1, .42, .15), poly([[.34, .5], [.5, .5], [.84, 0], [.65, 0]]), serif(.175, 0), serif(.14, .945, .2)]],
  V: [.9, [poly([[.04, 1], [.2, 1], [.47, .24], [.73, 1], [.84, 1], [.5, 0], [.39, 0]]), serif(.12, .945, .28), serif(.79, .945, .22)]],
  I: [.36, [box(.105, 0, .255, 1), serif(.18, 0), serif(.18, .945)]],
  N: [.96, [box(.12, 0, .22, 1), box(.74, 0, .84, 1), poly([[.12, 1], [.28, 1], [.84, 0], [.7, 0]]), serif(.17, 0, .28), serif(.79, .945, .28)]],
  D: [.9, [box(.1, 0, .25, 1), bowl(.25, 0, 1, .58, .16), serif(.15, .945, .2), serif(.15, 0, .2)]],
};
/** Raised letters, centred on x and standing on y = 0, facing +z. */
export function nameLetters(name: string, height: number, depth: number, spacing = .22): BufferGeometry {
  const parts: BufferGeometry[] = [];
  let x = 0;
  for (const ch of name.toUpperCase()) {
    const letter = LETTERS[ch];
    if (!letter) { x += .4; continue; }
    for (const shape of letter[1]) parts.push(new ExtrudeGeometry(shape, { depth: depth / height, bevelEnabled: false }).translate(x, 0, 0));
    x += letter[0] + spacing;
  }
  const g = mergeGeometries(parts)!;
  parts.forEach((p) => p.dispose());
  return g.translate(-(x - spacing) / 2, 0, 0).scale(height, height, height);
}
