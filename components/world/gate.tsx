"use client";

import { useMemo } from "react";
import { CylinderGeometry, TorusGeometry } from "three";
import { AVENUE, GATE } from "./layout";
import { Builder } from "./mansion-build";
import { getMansionMaterials } from "./mansion-materials";
import { nameLetters } from "./name-letters";
import { isPhone } from "./quality";
import { useDispose } from "./use-dispose";

const STONE = "#efe5cf", STONE2 = "#ddd0b2", IRON = "#1d2a27", GOLD = "#d9b46a";

function buildGate(light: boolean) {
  const B = new Builder(), { z, piers, fenceTo } = GATE;
  const pier = (x: number, h: number) => {
    B.box("stone", x, .3, z, 1.9, .6, 1.9, STONE2);
    B.box("stone", x, h / 2 + .3, z, 1.5, h - .6, 1.5, STONE, 3);
    for (let y = 1.3; y < h - .6; y += .9) B.box("stone", x, y, z, 1.54, .05, 1.54, "#c9bda0");
    B.box("stone", x, h + .1, z, 1.9, .22, 1.9, STONE2); B.box("stone", x, h + .3, z, 2.15, .2, 2.15, STONE);
    // Lantern.
    B.column("green", x, h + .4, z, .28, .25, IRON, 8, .16);
    B.box("lamp", x, h + 1.05, z, .5, .75, .5, "#ffe0a4");
    for (const a of [-1, 1]) for (const b of [-1, 1]) B.box("green", x + a * .27, h + 1.05, z + b * .27, .06, .82, .06, IRON);
    B.column("green", x, h + 1.46, z, .5, .4, IRON, 4, .04); B.dome("gold", x, z, h + 1.86, .08, .1, GOLD, 8, 3);
  };
  const inner = piers[2], outer = piers[3], tall = 6;
  for (const k of [-1, 1]) { pier(k * inner, tall); pier(k * outer, 4.2); }
  // Iron rods with gold spear tips between two heights.
  const railing = (x0: number, x1: number, top: (t: number) => number, gap: number) => {
    const n = Math.max(2, Math.round((x1 - x0) / gap));
    for (let i = 0; i <= n; i++) {
      const x = x0 + (x1 - x0) * i / n, h = top(i / n);
      B.column("green", x, .12, z, .028, h - .12, IRON, light ? 4 : 5); B.column("gold", x, h, z, .05, .22, GOLD, 4, .004);
    }
    for (const y of [.25, 1.3]) B.box("green", (x0 + x1) / 2, y, z, x1 - x0, .06, .06, IRON);
  };
  const gap = light ? .5 : .24;
  for (const k of [-1, 1]) {
    // Fence out to the trees, on a low wall.
    const a = Math.min(k * (outer + .75), k * fenceTo), b = Math.max(k * (outer + .75), k * fenceTo);
    B.box("stone", (a + b) / 2, .3, z, b - a, .6, .5, STONE, 3); B.box("stone", (a + b) / 2, .64, z, b - a, .1, .62, STONE2);
    railing(a, b, () => 2.4, gap * 1.4); B.box("green", (a + b) / 2, 2.2, z, b - a, .06, .06, IRON);
    B.box("stone", k * fenceTo, 1.4, z, .8, 2.8, .8, STONE); B.box("stone", k * fenceTo, 2.9, z, 1, .2, 1, STONE2);
    // A small arch over each footpath.
    B.geometry("green", new TorusGeometry((outer - inner) / 2 - .7, .06, 5, 18, Math.PI).translate(k * (inner + outer) / 2, 3.2, z), IRON);
    // The open leaves of the big gate, folded back along the drive.
    const x = k * (AVENUE.width / 2 + .3), w = 4.4, n = Math.round(w / gap);
    for (let i = 0; i <= n; i++) { const zz = z - .9 - w * i / n, h = 3.1 + Math.sin((1 - i / n) * Math.PI / 2) * 1.2; B.column("green", x, .15, zz, .03, h - .15, IRON, light ? 4 : 5); B.column("gold", x, h, zz, .055, .24, GOLD, 4, .004); }
    for (const y of [.3, 1.4, 2.9]) B.box("green", x, y, z - .9 - w / 2, .07, .08, w, IRON);
  }
  // The overthrow: two iron arches with the name between them.
  const half = inner - .6, spring = tall + .5, rise = 1.7, seg = light ? 14 : 28;
  const curve = (t: number, lift: number): [number, number] => [-half + 2 * half * t, spring + lift + Math.sin(t * Math.PI) * rise];
  for (const [lift, thick] of [[0, .16], [2.3, .13]] as const) for (let i = 0; i < seg; i++) {
    const [x0, y0] = curve(i / seg, lift), [x1, y1] = curve((i + 1) / seg, lift), len = Math.hypot(x1 - x0, y1 - y0);
    B.geometry("green", new CylinderGeometry(thick / 2, thick / 2, len * 1.04, 6).rotateZ(Math.atan2(y1 - y0, x1 - x0) - Math.PI / 2).translate((x0 + x1) / 2, (y0 + y1) / 2, z), IRON);
  }
  for (const t of [0, .08, .16, .84, .92, 1]) { const [x, y] = curve(t, 0); B.column("green", x, y, z, .04, 2.3, IRON, 5); }
  B.geometry("gold", nameLetters("ARVIND", 1.35, .12, .34).translate(0, spring + rise + .42, z - .06), "#e0ac4e");
  B.dome("gold", 0, z, spring + rise + 2.35, .22, .3, GOLD, 10, 4);
  return B.build();
}

/** The estate gate across the avenue: stone piers, open iron leaves and the name overhead. */
export function EstateGate() {
  const mats = getMansionMaterials();
  const parts = useMemo(() => Object.entries(buildGate(isPhone())), []);
  useDispose(() => parts.forEach(([, g]) => g.dispose()), [parts]);
  return <>{parts.map(([k, g]) => <mesh key={k} geometry={g} material={mats[k] ?? mats.stone} matrixAutoUpdate={false} />)}</>;
}
