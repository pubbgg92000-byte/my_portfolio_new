"use client";

// The bus stop on the pavement south of the ring road: a glass shelter with a bench the visitor can sit on, a lit timetable and
// a sign. Three draws, and only from close by. Its place, bench and colliders are in layout.ts (BUS_STOP).
import { useFrame } from "@react-three/fiber";
import { useMemo } from "react";
import { type BufferGeometry, CanvasTexture, MeshStandardMaterial, PlaneGeometry, SRGBColorSpace } from "three";
import { boxAt, cylAt, merge, painted } from "./env-geom";
import { envState } from "./env-state";
import { BUS_STOP } from "./layout";
import { useDispose } from "./use-dispose";

const FRAME = "#22343a", ROOF = "#1f5a4d", WOOD = "#a8703f";
/** Left half the round sign, right half the timetable. */
function drawPanel() {
  const canvas = document.createElement("canvas"); canvas.width = 1024; canvas.height = 512;
  const c = canvas.getContext("2d")!;
  c.fillStyle = "#1f5a4d"; c.fillRect(0, 0, 512, 512);
  c.fillStyle = "#fbf5e6"; c.beginPath(); c.roundRect(116, 96, 280, 220, 36); c.fill();
  c.fillStyle = "#1f5a4d"; c.fillRect(144, 128, 224, 96); c.fillRect(144, 246, 60, 22); c.fillRect(308, 246, 60, 22);
  c.fillStyle = "#fbf5e6"; for (const x of [168, 344]) { c.beginPath(); c.arc(x, 322, 27, 0, 7); c.fill(); }
  c.font = "700 92px system-ui, sans-serif"; c.textAlign = "center"; c.fillText("BUS", 256, 456);
  c.fillStyle = "#fbf5e6"; c.fillRect(512, 0, 512, 512); c.fillStyle = "#1f5a4d"; c.fillRect(512, 0, 512, 92);
  c.fillStyle = "#fbf5e6"; c.font = "700 44px system-ui, sans-serif"; c.fillText("Island loop", 768, 62);
  c.textAlign = "left"; c.fillStyle = "#23302c"; c.font = "600 34px system-ui, sans-serif";
  ["Mansion gate", "Maker Street", "Lantern Quarter", "Pier & beach", "Harbour towers"].forEach((stop, i) => {
    const y = 152 + i * 62;
    c.fillStyle = "#1f5a4d"; c.beginPath(); c.arc(562, y - 11, 11, 0, 7); c.fill(); if (i < 4) c.fillRect(559, y - 11, 6, 62);
    c.fillStyle = "#23302c"; c.fillText(stop, 596, y);
  });
  c.font = "500 27px system-ui, sans-serif"; c.fillStyle = "#4d5a55"; c.fillText("Or bring your own car: press C", 540, 484);
  const map = new CanvasTexture(canvas); map.colorSpace = SRGBColorSpace; map.anisotropy = 4;
  return map;
}
/** A panel with one half of the picture on it. */
function face(w: number, h: number, half: 0 | 1) {
  const g = new PlaneGeometry(w, h), uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setX(i, half / 2 + uv.getX(i) / 2);
  return g;
}

export function BusStop() {
  const s = useMemo(() => {
    // Built facing +z, then turned: the back wall is at -z.
    const { width: w, depth: d, height: h, sign } = BUS_STOP, frame: BufferGeometry[] = [], wood: BufferGeometry[] = [];
    for (const x of [-w / 2, w / 2]) for (const z of [-d / 2, d / 2]) frame.push(boxAt(.08, h, .08, x, h / 2, z));
    for (const y of [.14, 2.1]) { frame.push(boxAt(w, .06, .06, 0, y, -d / 2)); for (const x of [-w / 2, w / 2]) frame.push(boxAt(.06, .06, d, x, y, 0)); }
    for (const x of [-w / 6, w / 6]) frame.push(boxAt(.05, 2, .05, x, 1.12, -d / 2));
    for (const x of [-1.5, 0, 1.5]) frame.push(boxAt(.07, .46, .34, x, .23, -d / 2 + .34));
    frame.push(cylAt(.045, .045, 2.7, sign, 1.35, d / 2), boxAt(.7, .7, .11, sign, 2.6, d / 2));
    frame.push(boxAt(.92, .92, .04, w / 2 - .7, 1.35, -d / 2 + .04));
    for (const z of [.2, .34, .48]) wood.push(boxAt(w - .3, .05, .12, 0, .48, -d / 2 + z));
    const roof = [boxAt(w + .5, .1, d + .5, 0, h + .05, .05), boxAt(w + .56, .03, d + .56, 0, h + .115, .05)];
    const body = merge([painted(merge(frame), FRAME), painted(merge(wood), WOOD), painted(merge(roof), ROOF)]);
    const glass = merge([boxAt(w - .08, 1.9, .015, 0, 1.12, -d / 2), ...[-w / 2, w / 2].map((x) => boxAt(.015, 1.9, d - .08, x, 1.12, 0))]);
    const panels = merge([face(.66, .66, 0).translate(sign, 2.6, d / 2 + .057), face(.66, .66, 0).rotateY(Math.PI).translate(sign, 2.6, d / 2 - .057), face(.88, .88, 1).translate(w / 2 - .7, 1.35, -d / 2 + .062)]);
    const map = drawPanel();
    return {
      body, glass, panels, map,
      bodyMat: new MeshStandardMaterial({ vertexColors: true, roughness: .55, metalness: .25 }),
      glassMat: new MeshStandardMaterial({ color: "#cfe6e4", transparent: true, opacity: .24, roughness: .08, metalness: .1, depthWrite: false }),
      panelMat: new MeshStandardMaterial({ map, emissiveMap: map, emissive: "#ffffff", emissiveIntensity: 0, roughness: .6 }),
    };
  }, []);
  useDispose(() => Object.values(s).forEach((x) => x.dispose()), [s]);
  useFrame(() => { s.panelMat.emissiveIntensity = envState.night * .75; });
  return (
    <group position={[BUS_STOP.x, 0, BUS_STOP.z]} rotation-y={BUS_STOP.facing}>
      <mesh geometry={s.body} material={s.bodyMat} castShadow receiveShadow />
      <mesh geometry={s.panels} material={s.panelMat} />
      <mesh geometry={s.glass} material={s.glassMat} renderOrder={2} />
    </group>
  );
}
