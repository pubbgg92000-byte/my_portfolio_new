import { type BufferGeometry, CylinderGeometry, SphereGeometry } from "three";
import { boxAt, cylAt, merge, painted } from "./env-geom";
import { type Piece, PIECE_SIZE, PIECES, WALK_TOP } from "./terrace";

const IRON = "#1a1c1e";
const part = (g: BufferGeometry, hex: string) => painted(g, hex);
/** One piece about its own middle, its front towards +x. */
const BUILD: Record<Piece["kind"], (phone: boolean) => BufferGeometry[]> = {
  pit(phone) {
    const [w, d] = PIECE_SIZE.pit, out = [part(boxAt(w - .1, .04, d - .1, 0, .02, 0), "#3b2c1f")];
    // Low hoops of iron, as tall as a shin.
    for (const s of [-1, 1]) out.push(part(boxAt(.035, .035, d, s * w / 2, .42, 0), IRON), part(boxAt(w, .035, .035, 0, .42, s * d / 2), IRON), part(boxAt(.03, .03, d, s * w / 2, .1, 0), IRON), part(boxAt(w, .03, .03, 0, .1, s * d / 2), IRON));
    if (!phone) for (const s of [-1, 1]) {
      for (let k = 0; k <= 8; k++) out.push(part(boxAt(.022, .44, .022, s * w / 2, .22, (k / 8 - .5) * d), IRON));
      for (let k = 1; k < 7; k++) out.push(part(boxAt(.022, .44, .022, (k / 7 - .5) * w, .22, s * d / 2), IRON));
    }
    for (let k = 0; k < 5; k++) out.push(part(new SphereGeometry(.17, 6, 4).scale(1, .75, 1).translate(Math.cos(k * 1.26 + .4) * .58, .12, Math.sin(k * 1.26 + .4) * .72), ["#c79a2e", "#b8862a", "#6f7d34"][k % 3]));
    return out;
  },
  bin: () => [part(cylAt(.26, .22, .82, 0, .45, 0, 12), "#22352c"), part(cylAt(.28, .28, .06, 0, .88, 0, 12), IRON), part(cylAt(.15, .15, .03, 0, .92, 0, 10), "#050505"), part(cylAt(.24, .24, .04, 0, .06, 0, 12), IRON)],
  "post box": () => [part(boxAt(.5, .95, .56, 0, .66, 0), "#1f3f6b"), part(new CylinderGeometry(.28, .28, .5, 12, 1, false, 0, Math.PI).rotateX(Math.PI / 2).rotateZ(Math.PI / 2).rotateY(Math.PI / 2).translate(0, 1.13, 0), "#1f3f6b"), part(boxAt(.02, .05, .4, .26, 1.02, 0), "#0a0a0a"), part(boxAt(.02, .22, .3, .255, .72, 0), "#d8d4c8"),
    ...[-1, 1].flatMap((a) => [-1, 1].map((b) => part(boxAt(.06, .2, .06, a * .2, .1, b * .22), IRON)))],
  hydrant: () => [part(cylAt(.11, .13, .5, 0, .28, 0, 10), "#8e2a22"), part(new SphereGeometry(.125, 10, 5, 0, Math.PI * 2, 0, Math.PI / 2).translate(0, .53, 0), "#a9a59b"), part(cylAt(.16, .16, .05, 0, .04, 0, 10), "#6e211b"), part(new CylinderGeometry(.055, .055, .34, 8).rotateX(Math.PI / 2).translate(0, .4, 0), "#a9a59b"), part(cylAt(.03, .03, .08, 0, .69, 0, 6), "#a9a59b")],
  bench: () => [...[-.18, 0, .18].map((x) => part(boxAt(.14, .05, 1.9, x, .46, 0), "#7c5233")), ...[.68, .88].map((y) => part(boxAt(.05, .13, 1.9, -.27, y, 0), "#7c5233")), ...[-1, 1].flatMap((s) => [part(boxAt(.5, .05, .06, 0, .42, s * .72), IRON), part(boxAt(.05, .44, .06, .2, .22, s * .72), IRON), part(boxAt(.05, .95, .06, -.24, .48, s * .72), IRON)])],
  tub: () => [part(cylAt(.28, .2, .5, 0, .25, 0, 10), "#9a5636"), part(new SphereGeometry(.34, 8, 6).scale(1, .9, 1).translate(0, .72, 0), "#4d6b35"), ...[0, 1, 2, 3, 4].map((k) => part(new SphereGeometry(.08, 5, 4).translate(Math.cos(k * 1.26) * .25, .84 + (k % 2) * .1, Math.sin(k * 1.26) * .25), k % 2 ? "#d8a33a" : "#c4553a"))],
  board: () => [-1, 1].flatMap((s) => [part(boxAt(.04, .95, .6, 0, 0, 0).rotateZ(s * .22).translate(s * .13, .5, 0), "#5a3a22"), part(boxAt(.02, .75, .48, s * .025, .02, 0).rotateZ(s * .22).translate(s * .13, .5, 0), "#15201c"), ...[.16, .04, -.08].map((y, i) => part(boxAt(.01, .035, .34 - i * .07, s * .038, y, 0).rotateZ(s * .22).translate(s * .13, .5, 0), "#e3dcc8"))]),
};
/** Everything on the pavement of the town houses but the trees, for the mesh of the street furniture. */
export const terraceFurniture = (phone: boolean) => PIECES.map((p) => merge(BUILD[p.kind](phone)).rotateY(p.side * p.x > 0 && p.x > 0 ? 0 : Math.PI).translate(p.x, WALK_TOP, p.z));
