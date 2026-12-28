import { type BufferGeometry, ConeGeometry, CylinderGeometry, SphereGeometry, TorusGeometry } from "three";
import { boxAt, cylAt, merge, painted } from "./env-geom";
import { NORTH_PIECES } from "./north-row";
import { STREET_PIECES } from "./back-streets";
import { type Piece, PIECE_SIZE, PIECES, WALK_TOP } from "./terrace";

const IRON = "#1a1c1e";
const part = (g: BufferGeometry, hex: string) => painted(g, hex);
/** One piece about its own middle, its front towards +x. */
const BUILD: Record<Piece["kind"], (phone: boolean, winter: boolean) => BufferGeometry[]> = {
  pit(phone, winter) {
    const [w, d] = PIECE_SIZE.pit, out = [part(boxAt(w - .1, .04, d - .1, 0, .02, 0), "#3b2c1f")];
    // Low hoops of iron, as tall as a shin.
    for (const s of [-1, 1]) out.push(part(boxAt(.035, .035, d, s * w / 2, .42, 0), IRON), part(boxAt(w, .035, .035, 0, .42, s * d / 2), IRON), part(boxAt(.03, .03, d, s * w / 2, .1, 0), IRON), part(boxAt(w, .03, .03, 0, .1, s * d / 2), IRON));
    if (!phone) for (const s of [-1, 1]) {
      for (let k = 0; k <= 8; k++) out.push(part(boxAt(.022, .44, .022, s * w / 2, .22, (k / 8 - .5) * d), IRON));
      for (let k = 1; k < 7; k++) out.push(part(boxAt(.022, .44, .022, (k / 7 - .5) * w, .22, s * d / 2), IRON));
    }
    // Gourds and asters for most of the year; in winter only the soil.
    if (!winter) for (let k = 0; k < 5; k++) out.push(part(new SphereGeometry(.17, 6, 4).scale(1, .75, 1).translate(Math.cos(k * 1.26 + .4) * .58, .12, Math.sin(k * 1.26 + .4) * .72), ["#c79a2e", "#b8862a", "#6f7d34"][k % 3]));
    return out;
  },
  bin: () => [part(cylAt(.26, .22, .82, 0, .45, 0, 12), "#22352c"), part(cylAt(.28, .28, .06, 0, .88, 0, 12), IRON), part(cylAt(.15, .15, .03, 0, .92, 0, 10), "#050505"), part(cylAt(.24, .24, .04, 0, .06, 0, 12), IRON)],
  "post box": () => [part(boxAt(.5, .95, .56, 0, .66, 0), "#1f3f6b"), part(new CylinderGeometry(.28, .28, .5, 12, 1, false, 0, Math.PI).rotateX(Math.PI / 2).rotateZ(Math.PI / 2).rotateY(Math.PI / 2).translate(0, 1.13, 0), "#1f3f6b"), part(boxAt(.02, .05, .4, .26, 1.02, 0), "#0a0a0a"), part(boxAt(.02, .22, .3, .255, .72, 0), "#d8d4c8"),
    ...[-1, 1].flatMap((a) => [-1, 1].map((b) => part(boxAt(.06, .2, .06, a * .2, .1, b * .22), IRON)))],
  hydrant: () => [part(cylAt(.11, .13, .5, 0, .28, 0, 10), "#8e2a22"), part(new SphereGeometry(.125, 10, 5, 0, Math.PI * 2, 0, Math.PI / 2).translate(0, .53, 0), "#a9a59b"), part(cylAt(.16, .16, .05, 0, .04, 0, 10), "#6e211b"), part(new CylinderGeometry(.055, .055, .34, 8).rotateX(Math.PI / 2).translate(0, .4, 0), "#a9a59b"), part(cylAt(.03, .03, .08, 0, .69, 0, 6), "#a9a59b")],
  bench: () => [...[-.18, 0, .18].map((x) => part(boxAt(.14, .05, 1.9, x, .46, 0), "#7c5233")), ...[.68, .88].map((y) => part(boxAt(.05, .13, 1.9, -.27, y, 0), "#7c5233")), ...[-1, 1].flatMap((s) => [part(boxAt(.5, .05, .06, 0, .42, s * .72), IRON), part(boxAt(.05, .44, .06, .2, .22, s * .72), IRON), part(boxAt(.05, .95, .06, -.24, .48, s * .72), IRON)])],
  tub: (_, winter) => [part(cylAt(.28, .2, .5, 0, .25, 0, 10), "#9a5636"), part(new SphereGeometry(.34, 8, 6).scale(1, .9, 1).translate(0, .72, 0), "#4d6b35"), ...(winter ? [] : [0, 1, 2, 3, 4]).map((k) => part(new SphereGeometry(.08, 5, 4).translate(Math.cos(k * 1.26) * .25, .84 + (k % 2) * .1, Math.sin(k * 1.26) * .25), k % 2 ? "#d8a33a" : "#c4553a"))],
  board: () => [-1, 1].flatMap((s) => [part(boxAt(.04, .95, .6, 0, 0, 0).rotateZ(s * .22).translate(s * .13, .5, 0), "#5a3a22"), part(boxAt(.02, .75, .48, s * .025, .02, 0).rotateZ(s * .22).translate(s * .13, .5, 0), "#15201c"), ...[.16, .04, -.08].map((y, i) => part(boxAt(.01, .035, .34 - i * .07, s * .038, y, 0).rotateZ(s * .22).translate(s * .13, .5, 0), "#e3dcc8"))]),
  skip: () => [part(boxAt(1.15, .95, 2.05, 0, .62, 0), "#2c5140"), part(boxAt(1.22, .09, 2.1, 0, 1.12, 0).rotateZ(.07), "#1c2a24"), ...[-1, 1].flatMap((s) => [part(boxAt(.05, .8, .07, .6, .62, s * .55), "#234234"), part(boxAt(.5, .07, .07, .1, .78, s * 1.02), IRON), part(cylAt(.08, .08, .08, .4, .08, s * .8, 8), IRON), part(cylAt(.08, .08, .08, -.4, .08, s * .8, 8), IRON)])],
  // Three boxes for newspapers and leaflets in a row.
  news: () => ["#9c3127", "#2a4a72", "#c9a13a"].flatMap((hex, k) => { const z = (k - 1) * .53; return [part(boxAt(.42, .62, .46, 0, .78, z), hex), part(boxAt(.02, .3, .34, .215, .9, z), "#cfd2cc"), part(boxAt(.02, .05, .3, .22, .62, z), "#e8e4d8"), part(boxAt(.1, .46, .1, 0, .24, z), IRON), part(boxAt(.34, .04, .36, 0, .02, z), IRON)]; }),
  phone: () => [part(boxAt(.86, .08, .86, 0, .04, 0), "#6d7275"), part(boxAt(.9, .34, .9, 0, 2.3, 0), "#22497a"), part(boxAt(.92, .05, .92, 0, 2.49, 0), "#b9bdbf"), ...[-1, 1].flatMap((a) => [-1, 1].map((b) => part(boxAt(.05, 2.1, .05, a * .41, 1.1, b * .41), "#9aa0a3"))),
    part(boxAt(.05, 1.2, .8, -.41, 1.5, 0), "#5e666b"), ...[-1, 1].map((b) => part(boxAt(.7, .5, .03, 0, .6, b * .41), "#7f888d")), part(boxAt(.2, .5, .3, -.28, 1.5, 0), "#15181a"), part(boxAt(.08, .24, .07, -.15, 1.52, -.17), "#050606"), part(boxAt(.34, .04, .5, -.24, 1.1, 0), "#9aa0a3")],
  crates: () => [[0, 0, .1], [.02, .36, .06], [-.02, .72, .12]].map(([x, y, z]) => part(boxAt(.6, .33, .5, x, y + .17, z - .4), y ? "#3b6ea0" : "#a5793f")).concat([[0, 0], [.03, .3]].map(([x, y]) => part(boxAt(.7, .28, .58, x, y + .14, .3), y ? "#b98d55" : "#a07644")), [part(boxAt(.5, .06, .4, .02, .63, .3), "#6d8a3c")]),
  hoop: () => [part(cylAt(.09, .1, 3.3, 0, 1.65, 0, 8), "#5d6468"), part(boxAt(.1, .1, 1.25, 0, 3.25, .6), "#5d6468"), part(boxAt(1.8, 1.05, .05, 0, 3.4, 1.22), "#e4e3dc"), part(boxAt(.6, .04, .02, 0, 3.62, 1.255), "#b8392b"), part(boxAt(.6, .04, .02, 0, 3.17, 1.255), "#b8392b"), ...[-1, 1].map((s) => part(boxAt(.04, .49, .02, s * .3, 3.4, 1.255), "#b8392b")),
    part(new TorusGeometry(.23, .015, 5, 14).rotateX(Math.PI / 2).translate(0, 3.05, 1.5), "#c4472d"), ...Array.from({ length: 10 }, (_, k) => part(boxAt(.012, .42, .012, 0, 0, 0).rotateX(-.2).translate(0, 2.84, .19).rotateY(k * Math.PI / 5).translate(0, 0, 1.5), "#e9e6da"))],
  // A cart with a striped parasol; whoever sells is off for a coffee.
  cart: () => [part(boxAt(.85, .75, 1.7, 0, .75, 0), "#c9cccb"), part(boxAt(.95, .05, 1.85, 0, 1.15, 0), "#e6e7e4"), part(boxAt(.02, .42, 1.5, .435, .78, 0), "#b8392b"), part(boxAt(.02, .1, 1.3, .45, .82, 0), "#f2d9a0"), part(boxAt(.4, .3, .6, -.1, 1.32, -.5), "#8f979a"), part(boxAt(.35, .22, .5, -.05, 1.28, .35), "#d8a23a"),
    ...[-1, 1].flatMap((s) => [part(new TorusGeometry(.24, .035, 5, 12).rotateY(Math.PI / 2).translate(s * .44, .28, .45), IRON), part(boxAt(.05, .4, .05, s * .36, .2, -.7), IRON)]), part(cylAt(.025, .025, 1.3, 0, 1.8, .1, 6), "#dfe2e2"), ...[0, 1, 2, 3, 4, 5, 6, 7].map((k) => part(new ConeGeometry(1.05, .42, 2, 1, false, k * Math.PI / 4, Math.PI / 4).translate(0, 2.5, .1), k % 2 ? "#f0e7d2" : "#c03a2c"))],
};
/** Everything on the pavements of the city but the trees, for the mesh of the street furniture. */
const TALL: ReadonlySet<Piece["kind"]> = new Set(["phone", "cart", "hoop"]);
/** `only`: the pieces that stand out from afar, or the low ones (up to 1.4 m), which a phone leaves out in the distance (squares.tsx). */
export const terraceFurniture = (phone: boolean, winter = false, only?: "tall" | "low") => [...PIECES, ...STREET_PIECES, ...NORTH_PIECES].filter((p) => !only || TALL.has(p.kind) === (only === "tall")).map((p) => merge(BUILD[p.kind](phone, winter)).rotateY(((p.front ?? Math.sign(p.x)) > 0 ? 0 : Math.PI) - (p.turn ? Math.PI / 2 : 0)).translate(p.x, p.y ?? WALK_TOP, p.z));
