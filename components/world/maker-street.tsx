"use client";

import { type ThreeEvent, useFrame } from "@react-three/fiber";
import { useMemo } from "react";
import { BoxGeometry, type BufferGeometry, CircleGeometry, Color, ConeGeometry, Matrix4, MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry, SphereGeometry } from "three";
import { type Experiment, experiments } from "@/content/projects/projects";
import type { Season } from "./climate";
import { boxAt, cylAt, merge, painted } from "./env-geom";
import { useWorldMaterial } from "./env-materials";
import { envUniforms } from "./env-state";
import { TreeField, type TreeSpot } from "./env-trees";
import { glowing } from "./glow";
import { CAFE_KIOSK, CAFE_TABLES, MAKER_STREET, SHOP, SHOPS } from "./layout";
import { type AtlasCell, type AtlasLayout, atlasPanel, coverPicture, fitText, signPicture, usePictureAtlas } from "./picture-atlas";
import { clickToOpen, openWorldPanel } from "./places";
import { isPhone } from "./quality";
import { bodyFont, displayFont } from "./textures";
import { useDispose } from "./use-dispose";
import { Squares } from "./squares";

/* Every shop comes from `experiments`: its picture hangs in the window and its name is over the door. The whole street is
   five meshes (walls, pictures and signs, lit glass, paving, plants), so more shops cost triangles but no draw calls. */

const PLASTER = ["#e8d6b8", "#c8714e", "#7d9ea6", "#dfb055", "#9cb189", "#d6947f", "#8790b5", "#eae0cc"];
const AWNING = ["#2f6d62", "#f1e3c6", "#c4492f", "#25455c", "#8c3b2c", "#2d5b7a", "#e3a63c", "#3d6b50"];
const STONE = "#efe6d3", DARK = "#1d272d", BASE = "#8d8578";
const TALL = (i: number) => i % 3 !== 1;

/** Cell: a 16:9 picture (1024 x 576) with a shop sign (1024 x 96) under it. The last two cells hold the street signs. */
const LAYOUT: AtlasLayout = { width: 1024, height: 672, columns: 2, count: SHOPS.length + 2 };
const sign = (g: CanvasRenderingContext2D, y: number, text: string, note: string, back: string, ink = "#fff6e6") => {
  g.fillStyle = back; g.fillRect(0, y, 1024, 96);
  g.fillStyle = ink; g.textBaseline = "middle"; g.textAlign = "left";
  fitText(g, text.toUpperCase(), 36, y + 50, 560, 60, 700, displayFont());
  g.textAlign = "right"; g.globalAlpha = .85;
  fitText(g, note, 988, y + 50, 380, 30, 600, bodyFont());
  g.globalAlpha = 1;
};
const shopCell = (e: Experiment, i: number): AtlasCell => ({
  src: e.image ? signPicture(e.image.src) : undefined,
  draw: (g, picture) => {
    if (picture) coverPicture(g, picture, 0, 0, 1024, 576);
    else {
      g.fillStyle = "#102029"; g.fillRect(0, 0, 1024, 576);
      g.textAlign = "center"; g.textBaseline = "middle";
      g.fillStyle = "#9fe3ff"; fitText(g, e.title, 512, 230, 900, 110, 700, displayFont());
      g.fillStyle = "#c9d6dc"; fitText(g, e.category, 512, 340, 900, 44, 500, bodyFont());
      g.fillStyle = "#f0c274"; fitText(g, e.technologies.slice(0, 4).join("  ·  "), 512, 420, 900, 40, 600, bodyFont());
    }
    sign(g, 576, e.title, e.technologies.slice(0, 2).join(" · "), i % 2 ? "#17232b" : "#23352f");
  },
});
const CELLS: AtlasCell[] = [
  ...SHOPS.flatMap((_, i) => experiments[i] ? [shopCell(experiments[i], i)] : []),
  { draw: (g) => { g.fillStyle = "#17232b"; g.fillRect(0, 0, 1024, 672); g.fillStyle = "#f6d79a"; g.textAlign = "center"; g.textBaseline = "middle"; fitText(g, "MAKER STREET", 512, 48, 940, 78, 700, displayFont());
    // Mural on the end walls, facing the avenue.
    g.fillStyle = "#fff6e6"; fitText(g, "Things I built", 512, 270, 900, 128, 700, displayFont());
    g.fillStyle = "#f6d79a"; fitText(g, `${SHOPS.length} shops, ${SHOPS.length} experiments`, 512, 400, 900, 58, 600, bodyFont());
    g.fillStyle = "#c3ced3"; fitText(g, "Walk up to a window and press E  →", 512, 500, 900, 46, 500, bodyFont()); } },
  { draw: (g) => { g.fillStyle = "#8c3b2c"; g.fillRect(0, 0, 1024, 672); g.fillStyle = "#fff1dc"; g.textAlign = "center"; g.textBaseline = "middle"; fitText(g, "STREET CAFÉ", 512, 64, 900, 92, 700, displayFont()); } },
];
const STREET_SIGN = SHOPS.length, CAFE_SIGN = SHOPS.length + 1;

const move = (g: BufferGeometry, m: Matrix4) => { g.applyMatrix4(m); return g; };
/** Tilted slab, for awnings: `y` and `z` are its back edge. */
function awning(w: number, depth: number, x: number, y: number, z: number, stripes: string[]) {
  const n = Math.round(w / .6), step = w / n;
  return Array.from({ length: n }, (_, i) => {
    const g = new BoxGeometry(step, .06, depth); g.translate(0, 0, depth / 2); g.rotateX(.42); g.translate(x - w / 2 + (i + .5) * step, y, z);
    return painted(g, stripes[i % stripes.length]);
  });
}

function build() {
  const solid: BufferGeometry[] = [], pictures: BufferGeometry[] = [], lit: BufferGeometry[] = [], plants: TreeSpot[] = [];
  const glass = (w: number, h: number, x: number, y: number, z: number, color = "#ffcf8a") => { const g = new PlaneGeometry(w, h); g.translate(x, y, z); return painted(g, color); };
  SHOPS.forEach((shop, i) => {
    if (!experiments[i]) return;
    const at = new Matrix4().makeRotationY(shop.rotation).setPosition(shop.x, 0, shop.z);
    const h = TALL(i) ? 10 : 7, w = SHOP.width, d = SHOP.depth, wall = PLASTER[i % PLASTER.length], cloth = [AWNING[i % AWNING.length], "#fbf3e2"];
    const parts = [
      painted(boxAt(w, h, d, 0, h / 2, -d / 2), wall),
      painted(boxAt(w + .16, .5, d + .16, 0, .25, -d / 2), BASE),
      // String course over the shopfront, cornice and a low parapet with corner blocks.
      painted(boxAt(w + .3, .22, d + .3, 0, 6.66, -d / 2), STONE), painted(boxAt(w + .6, .34, d + .6, 0, h, -d / 2), STONE),
      painted(boxAt(w + .1, .7, .3, 0, h + .5, -.15), wall),
      ...[-1, 1].flatMap((s) => [painted(boxAt(.55, h, .24, s * (w / 2 - .28), h / 2, .1), STONE), painted(boxAt(.7, 1.05, .5, s * (w / 2 - .28), h + .62, -.12), STONE)]),
      // Shop window, name board, door with its step.
      painted(boxAt(8.1, 4.76, .2, -1.9, 3.05, .06), DARK), painted(boxAt(8.4, .18, .5, -1.9, .6, .2), STONE),
      painted(boxAt(11.7, 1.18, .18, 0, 6.02, .08), DARK),
      painted(boxAt(2.4, 3.7, .2, 4.35, 1.85, .06), DARK), painted(boxAt(.1, 3.2, .1, 4.35, 1.75, .2), "#7b5c33"), ...[.95, 2.75].map((y) => painted(boxAt(2, .1, .08, 4.35, y, .2), "#7b5c33")), ...[-1, 1].map((s) => painted(boxAt(.06, .7, .08, 4.35 + s * .2, 1.6, .25), "#d6a546")), painted(boxAt(2.9, .16, 1.1, 4.35, .08, .6), STONE),
      ...awning(3, 1.25, 4.35, 4.15, .12, cloth),
      ...[2.75, 5.95].map((x) => painted(boxAt(.1, .1, .3, x, 3.3, .2), DARK)),
      // Planters either side of the window, and a chimney or water tank on the roof.
      ...[-6.0, 2.0].map((x) => painted(boxAt(.9, .55, .7, x < 0 ? -6.1 : 2.45, .28, .75), "#a05f3d")),
      painted(boxAt(1.5, 1.7, 1.2, i % 2 ? 3.4 : -3.6, h + .9, -5.4), BASE),
      // Back windows, seen from the beach and the park.
      ...[-4.2, 0, 4.2].flatMap((x) => [painted(boxAt(1.9, 2.1, .08, x, 3, -d - .02), STONE), painted(boxAt(1.55, 1.75, .1, x, 3, -d - .05), "#33454d")]),
    ];
    if (TALL(i)) for (const x of [-4.35, -1.45, 1.45, 4.35]) parts.push(painted(boxAt(1.75, 2.15, .12, x, 8.35, .04), STONE), painted(boxAt(1.95, .14, .3, x, 7.22, .12), STONE), painted(boxAt(.07, 1.85, .05, x, 8.35, .14), STONE), painted(boxAt(1.45, .07, .05, x, 8.5, .14), STONE));
    parts.forEach((g) => solid.push(move(g, at)));
    pictures.push(move(atlasPanel(7.68, 4.32, LAYOUT, i, [0, 0, 1024, 576]).translate(-1.9, 3.05, .18), at));
    pictures.push(move(atlasPanel(11.4, 1.069, LAYOUT, i, [0, 576, 1024, 96]).translate(0, 6.02, .19), at));
    lit.push(move(glass(1.96, 3.1, 4.35, 1.75, .175), at));
    for (const x of [2.75, 5.95]) lit.push(move(painted(boxAt(.2, .34, .2, x, 3.1, .38), "#ffe0a6"), at));
    if (TALL(i)) [-4.35, -1.45, 1.45, 4.35].forEach((x, k) => lit.push(move(glass(1.45, 1.85, x, 8.35, .11, (i * 3 + k * 5) % 4 ? "#ffc27a" : "#40525c"), at)));
    for (const x of [-6.1, 2.45]) { const s = shop.rotation ? -1 : 1; plants.push({ x: shop.x + x * s, z: shop.z + .75 * s, s: .42, kind: "shrub", rot: i + x, y: .5 }); }
  });

  // Street gate: two stone posts carrying the name, read from the avenue and from the shops.
  const { z, gate, halfWidth } = MAKER_STREET;
  for (const s of [-1, 1]) solid.push(painted(boxAt(.6, 5.6, .6, gate, 2.8, z + s * (halfWidth - .4)), STONE), painted(boxAt(.8, .3, .8, gate, .15, z + s * (halfWidth - .4)), BASE));
  solid.push(painted(boxAt(.4, 1.3, halfWidth * 2, gate, 5.5, z), DARK), painted(boxAt(.6, .16, halfWidth * 2 + .4, gate, 6.23, z), "#c9973f"), painted(boxAt(.6, .16, halfWidth * 2 + .4, gate, 4.8, z), "#c9973f"));
  for (const s of [-1, 1]) pictures.push(atlasPanel(9.6, .9, LAYOUT, STREET_SIGN, [0, 0, 1024, 96]).rotateY(s * Math.PI / 2).translate(gate + s * .21, 5.5, z));

  for (const s of [-1, 1]) {
    const x = SHOPS[0].x - SHOP.width / 2, cz = z + s * (halfWidth + 1 + SHOP.depth / 2);
    solid.push(painted(boxAt(.16, 4.5, 7.7, x - .06, 4, cz), "#c9973f"));
    pictures.push(atlasPanel(7.4, 4.2, LAYOUT, STREET_SIGN, [0, 100, 1024, 572]).rotateY(-Math.PI / 2).translate(x - .16, 4, cz));
  }

  // Café: kiosk with an open counter, round tables, chairs and parasols.
  const { x: kx, z: kz, width, depth } = CAFE_KIOSK, kiosk = new Matrix4().makeRotationY(-Math.PI / 2).setPosition(kx - depth / 2, 0, kz);
  for (const g of [
    painted(boxAt(width, 3.4, depth, 0, 1.7, -depth / 2), "#efe2c8"), painted(boxAt(width + .5, .2, depth + .5, 0, 3.5, -depth / 2), "#8c3b2c"),
    painted(boxAt(width - .6, .14, .6, 0, 1.15, .22), "#8a5a35"), painted(boxAt(width - 1, .9, .1, 0, 4.2, -.2), "#8c3b2c"),
    ...awning(width, 1.5, 0, 3.3, .02, ["#c4492f", "#fbf3e2"]),
  ]) solid.push(move(g, kiosk));
  lit.push(move(glass(width - .9, 1.6, 0, 2.1, .02, "#ffdca0"), kiosk));
  pictures.push(move(atlasPanel(4.3, .82, LAYOUT, CAFE_SIGN, [0, 0, 1024, 128]).translate(0, 4.2, -.13), kiosk));
  CAFE_TABLES.forEach((t, i) => {
    solid.push(painted(cylAt(.55, .55, .06, t.x, .75, t.z, 20), "#f3ead8"), painted(cylAt(.05, .05, .74, t.x, .37, t.z, 8), DARK), painted(cylAt(.28, .3, .05, t.x, .04, t.z, 14), DARK));
    const cone = new ConeGeometry(1.7, .62, 8); cone.translate(t.x, 2.75, t.z);
    solid.push(painted(cylAt(.03, .03, 2.7, t.x, 1.4, t.z, 6), "#d8ccb4"), painted(cone, i % 2 ? "#e3a63c" : "#c4492f"));
    for (let k = 0; k < 3; k++) {
      const a = i + k * Math.PI * 2 / 3, seat = new Matrix4().makeRotationY(a).setPosition(t.x + Math.sin(a) * .85, 0, t.z + Math.cos(a) * .85);
      solid.push(move(painted(boxAt(.42, .05, .42, 0, .46, 0), "#8a5a35"), seat), move(painted(boxAt(.42, .45, .05, 0, .72, .2), "#8a5a35"), seat));
      for (const [lx, lz] of [[-.18, -.18], [.18, -.18], [-.18, .18], [.18, .18]]) solid.push(move(painted(boxAt(.04, .46, .04, lx, .23, lz), DARK), seat));
    }
    const bulb = new SphereGeometry(.09, 8, 6); bulb.translate(t.x, 2.35, t.z); lit.push(painted(bulb, "#ffe0a6"));
  });

  const { square, from, to } = MAKER_STREET;
  const paving = merge([
    new PlaneGeometry(to - from + 3.1, halfWidth * 2 + 2.2).rotateX(-Math.PI / 2).translate((from + to) / 2 - 1.55, .055, z),
    new CircleGeometry(square.radius, 48).rotateX(-Math.PI / 2).translate(square.x, .05, square.z),
  ]);
  const flat = (list: BufferGeometry[]) => merge(list.map((g) => g.index ? g.toNonIndexed() : g));
  return { solid: flat(solid), pictures: flat(pictures), lit: flat(lit), paving, plants };
}

const NIGHT = new Color("#ffffff");
const open = clickToOpen(() => undefined);
/** One click handler for the street: the shop nearest to the point that was hit. */
const click = (event: ThreeEvent<MouseEvent>) => {
  event.stopPropagation();
  const { x, z } = event.point;
  const i = SHOPS.findIndex((s) => Math.abs(x - s.x) < SHOP.width / 2 + .3 && Math.abs(z - s.z) < 2.5);
  if (experiments[i]) openWorldPanel({ kind: "experiment", slug: experiments[i].slug });
};

export function MakerStreet({ season }: { season: Season }) {
  const parts = useMemo(build, []);
  const atlas = usePictureAtlas(CELLS, LAYOUT);
  const paving = useWorldMaterial("concrete_pavers", { scale: .5, vary: .16, wet: .8, gain: 2.6, color: "#efdfc6" });
  const mats = useMemo(() => ({
    solid: new MeshStandardMaterial({ vertexColors: true, roughness: .86 }),
    pictures: new MeshBasicMaterial({ map: atlas, toneMapped: false }),
    lit: glowing(new MeshBasicMaterial({ vertexColors: true, toneMapped: false }), .5),
  }), [atlas]);
  useDispose(() => { [parts.solid, parts.pictures, parts.lit, parts.paving].forEach((g) => g.dispose()); }, [parts]);
  useDispose(() => Object.values(mats).forEach((m) => m.dispose()), [mats]);
  // Glass is dim by day and warm after dark.
  useFrame(() => { mats.lit.color.copy(NIGHT).multiplyScalar(.2 + envUniforms.uNight.value * 1.05); });
  return <group>
    <Squares side={16} geometry={parts.solid} material={mats.solid} castShadow={!isPhone()} receiveShadow />
    <mesh geometry={parts.pictures} material={mats.pictures} onClick={click} onPointerOver={open.onPointerOver} onPointerOut={open.onPointerOut} />
    <mesh geometry={parts.lit} material={mats.lit} />
    <mesh geometry={parts.paving} material={paving} receiveShadow />
    <TreeField spots={parts.plants} season={season} shadows={false} />
  </group>;
}
