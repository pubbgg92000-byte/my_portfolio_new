"use client";

import { useLayoutEffect, useMemo } from "react";
import { BoxGeometry, type BufferGeometry, ConeGeometry, CylinderGeometry, Float32BufferAttribute, IcosahedronGeometry, Matrix4, MeshStandardMaterial, PlaneGeometry, Shape, ShapeGeometry, TorusGeometry } from "three";
import { merge, painted } from "./env-geom";
import { wreath } from "./festive";
import { CIRCLE_OBSTACLES, MARKET_HUTS } from "./layout";
import { Sellers } from "./people-outside-view";
import { isPhone } from "./quality";
import { canvasTexture, displayFont, releaseCanvas } from "./textures";
import { useDispose } from "./use-dispose";

const STALLS = [
  { name: "Hot Chocolate", wood: "#8a5a36", dark: "#5d3a22", cloth: "#b3202e" },
  { name: "Gingerbread", wood: "#7c4f30", dark: "#523219", cloth: "#1f5a43" },
  { name: "Baubles & Gifts", wood: "#94643d", dark: "#613f25", cloth: "#b3202e" },
] as const;
const W = 3.2, D = 2.1, EAVE = 2.35, PITCH = .62;
const flat = (g: BufferGeometry) => (g.index ? g.toNonIndexed() : g);

/** A wooden chalet with an open counter, facing +z. */
function hut(i: number, light: boolean) {
  const { wood, dark, cloth } = STALLS[i], out: BufferGeometry[] = [];
  const add = (g: BufferGeometry, colour: string) => out.push(painted(flat(g), colour));
  const box = (w: number, h: number, d: number, x: number, y: number, z: number, colour: string) => add(new BoxGeometry(w, h, d).translate(x, y, z), colour);
  // Boarded walls: planks in two tones, open above the counter in front.
  const boards = 5;
  for (let k = 0; k < boards; k++) {
    const h = EAVE / boards, y = h * (k + .5), tone = k % 2 ? wood : dark;
    box(W, h - .015, .08, 0, y, -D / 2, tone);
    for (const s of [-1, 1]) box(.08, h - .015, D, s * W / 2, y, 0, tone);
    if (k < 2) box(W, h - .015, .08, 0, y, D / 2, k % 2 ? dark : wood);
  }
  for (const s of [-1, 1]) box(.13, EAVE, .13, s * W / 2, EAVE / 2, D / 2, dark);
  box(W + .3, .07, .62, 0, .98, D / 2 + .12, "#b98a5a");
  for (let k = 0; k < 8; k++) add(new ConeGeometry(.2, .24, 3).rotateX(Math.PI).scale(1, 1, .15).translate(-W / 2 + .2 + k * .4, .82, D / 2 + .42), k % 2 ? "#f3ead8" : cloth);
  // Gable roof with its ridge running back, and snow lying on it.
  const half = W / 2 + .32, slope = half / Math.cos(PITCH), ridge = EAVE + Math.tan(PITCH) * (W / 2);
  for (const s of [-1, 1]) {
    const slab = (t: number, lift: number, len: number, deep: number, colour: string) => add(new BoxGeometry(len, t, deep).translate(s * len / 2, lift, 0).rotateZ(-s * PITCH).translate(0, ridge, .1), colour);
    slab(.09, 0, slope, D + .75, dark);
    slab(.12, .1, slope - .05, D + .68, "#f3f8fb");
  }
  const gable = new Shape(); gable.moveTo(-W / 2, 0); gable.lineTo(W / 2, 0); gable.lineTo(0, ridge - EAVE); gable.closePath();
  add(new ShapeGeometry(gable).translate(0, EAVE, D / 2), wood); add(new ShapeGeometry(gable).rotateY(Math.PI).translate(0, EAVE, -D / 2), wood); add(new ShapeGeometry(gable).translate(0, EAVE, -D / 2 + .02), dark);
  box(W, .1, .1, 0, EAVE, D / 2, dark);
  // An evergreen garland along the front beam.
  for (let k = 0; k < (light ? 9 : 16); k++) add(new ConeGeometry(.09, .3, 4).rotateZ(Math.PI / 2 + (k % 2 ? .5 : -.5)).translate(-W / 2 + (k + .5) * W / (light ? 9 : 16), EAVE + .02, D / 2 + .1), k % 3 ? "#245a3c" : "#2d6743");
  // What it sells.
  const y = 1.015, z = D / 2 + .16;
  if (i === 0) {
    add(new CylinderGeometry(.17, .19, .46, 14).translate(-1.05, y + .23, z - .08), "#b5703c"); add(new CylinderGeometry(.06, .17, .1, 14).translate(-1.05, y + .51, z - .08), "#c98549"); add(new CylinderGeometry(.018, .018, .12, 6).rotateX(Math.PI / 2).translate(-1.05, y + .1, z + .15), "#d9c08a");
    for (let k = 0; k < 9; k++) { const x = -.5 + (k % 5) * .21, dz = k < 5 ? .1 : -.08; add(new CylinderGeometry(.045, .04, .1, 10).translate(x, y + .05, z + dz), k % 2 ? "#f3ead8" : "#b3202e"); add(new CylinderGeometry(.04, .04, .01, 10).translate(x, y + .102, z + dz), "#4a2a19"); }
    for (let k = 0; k < 3; k++) add(new CylinderGeometry(.06, .06, .2, 10).translate(.85 + k * .17, y + .1, z - .05), ["#f6f1e6", "#d98a4e", "#7a4a2a"][k]);
  } else if (i === 1) {
    for (let k = 0; k < 3; k++) { box(.72, .05, .42, -.95 + k * .95, y + .03, z, "#d6b98c"); for (let j = 0; j < 6; j++) add(new CylinderGeometry(.075, .075, .03, j % 2 ? 6 : 12).translate(-1.17 + k * .95 + (j % 3) * .22, y + .075, z + (j < 3 ? -.09 : .1)), ["#9a5b2c", "#a9692f", "#8a4f26"][(j + k) % 3]); }
    for (let k = 0; k < 7; k++) { const x = -1.35 + k * .45; add(new CylinderGeometry(.006, .006, .3, 4).translate(x, EAVE - .2, D / 2 - .12), "#f3ead8"); add(new TorusGeometry(.085, .035, 6, 12).translate(x, EAVE - .42, D / 2 - .12), k % 2 ? "#8a4f26" : "#a9692f"); }
  } else {
    const colours = ["#c9202f", "#e0b04a", "#1f7a5c", "#f0ece2", "#2f5f9e"];
    for (let k = 0; k < 2; k++) { box(.9, .1, .44, -.85 + k * 1.05, y + .05, z, "#a9793f"); for (let j = 0; j < 10; j++) add(new IcosahedronGeometry(.075, light ? 0 : 1).translate(-1.2 + k * 1.05 + (j % 5) * .175, y + .14, z + (j < 5 ? -.1 : .1)), colours[(j * 2 + k) % 5]); }
    for (let k = 0; k < 3; k++) { const x = .95 + (k % 2) * .3, h = k === 2 ? y + .38 : y + .12; box(.24, .24, .24, x, h, z, ["#b91f2e", "#1f5a4d", "#274b7d"][k]); box(.25, .25, .05, x, h, z, "#e8c46a"); }
    for (let k = 0; k < 6; k++) { const x = -1.3 + k * .52; add(new CylinderGeometry(.005, .005, .3, 4).translate(x, EAVE - .2, D / 2 - .12), "#e8c46a"); add(new IcosahedronGeometry(.085, light ? 0 : 1).translate(x, EAVE - .42, D / 2 - .12), colours[k % 5]); }
  }
  // Shelves at the back.
  for (let k = 0; k < 2; k++) { box(W - .3, .04, .26, 0, 1.25 + k * .5, -D / 2 + .17, "#a9793f"); for (let j = 0; j < 7; j++) box(.2, .22 + (j % 3) * .05, .16, -1.25 + j * .42, 1.4 + k * .5 + (j % 3) * .025, -D / 2 + .17, ["#b3202e", "#e6d3ad", "#1f5a43", "#d9a441"][(j + k) % 4]); }
  out.push(...wreath(0, EAVE + .78, D / 2 + .1, .17, light));
  return merge(out).applyMatrix4(place(i));
}
const place = (i: number) => new Matrix4().makeRotationY(MARKET_HUTS[i].facing).setPosition(MARKET_HUTS[i].x, 0, MARKET_HUTS[i].z);

/** Three wooden huts beside the plaza, with somebody at each counter. In the Christmas season only. */
export function ChristmasMarket() {
  const phone = useMemo(isPhone, []);
  const kit = useMemo(() => {
    const map = canvasTexture({ width: 512, height: 288, background: "#5a1620", draw: (c, w) => {
      c.textAlign = "center"; c.textBaseline = "middle";
      STALLS.forEach((s, i) => { c.strokeStyle = "#e8c46a"; c.lineWidth = 3; c.strokeRect(8, i * 96 + 8, w - 16, 80); c.fillStyle = "#fbeed0"; c.font = `700 46px ${displayFont()}`; c.fillText(s.name, w / 2, i * 96 + 50); });
    } });
    releaseCanvas(map);
    const signs = merge(STALLS.map((_, i) => {
      const g = new PlaneGeometry(1.9, .36), uv = g.attributes.uv;
      g.setAttribute("uv", new Float32BufferAttribute(Array.from({ length: uv.count }, (_, k) => [uv.getX(k), 1 - (i + 1 - uv.getY(k)) / 3]).flat(), 2));
      return g.translate(0, EAVE + .3, D / 2 + .14).applyMatrix4(place(i));
    }));
    return { map, signs, huts: merge(STALLS.map((_, i) => hut(i, phone))), wood: new MeshStandardMaterial({ vertexColors: true, roughness: .75 }), board: new MeshStandardMaterial({ map, roughness: .6, emissive: "#ffffff", emissiveMap: map, emissiveIntensity: .25 }) };
  }, [phone]);
  useDispose(() => Object.values(kit).forEach((x) => x.dispose()), [kit]);
  // Solid only while they stand here.
  useLayoutEffect(() => {
    const walls = MARKET_HUTS.map(({ x, z }) => ({ x, z, radius: 1.95 }));
    CIRCLE_OBSTACLES.push(...walls);
    return () => { for (const w of walls) { const i = CIRCLE_OBSTACLES.indexOf(w); if (i >= 0) CIRCLE_OBSTACLES.splice(i, 1); } };
  }, []);
  return <>
    <mesh geometry={kit.huts} material={kit.wood} castShadow={!phone} receiveShadow />
    <mesh geometry={kit.signs} material={kit.board} />
    <Sellers />
  </>;
}
