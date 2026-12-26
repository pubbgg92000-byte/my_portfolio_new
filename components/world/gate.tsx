import { type BufferGeometry, CylinderGeometry, Matrix4, SphereGeometry, TorusGeometry } from "three";
import { PAVILION } from "./gate-place";
import { AVENUE, GATE } from "./layout";
import { Builder } from "./mansion-build";
import { nameLetters } from "./name-letters";

export { PAVILION };

const STONE = "#efe5cf", STONE2 = "#ddd0b2", IRON = "#1d2a27", GOLD = "#d9b46a";

/** Where the gate's gold ornament (a round emblem with leaves) sits above the overthrow: half width and heights, in metres. */
export const GATE_ORNAMENT = { halfWidth: 2.8, minY: 8.4, maxY: 11 } as const;
/** The round emblem in the middle of it: its size, and the height of its letters. */
export const GATE_EMBLEM = { radius: .94, letters: .74 } as const;
/** The initials on the inner piers: A at the west pier, R at the east one, as a visitor arriving from the south reads them. */
export const GATE_INITIALS = { height: 1.3, y: 4, depth: .1 } as const;

function buildGate(light: boolean) {
  const B = new Builder(), { z, piers, fenceTo } = GATE;
  const pier = (x: number, h: number, initials?: { south: string; north: string }) => {
    B.box("stone", x, .3, z, 1.9, .6, 1.9, STONE2);
    B.box("stone", x, h / 2 + .3, z, 1.5, h - .6, 1.5, STONE, 3);
    for (let y = 1.3; y < h - .6; y += .9) B.box("stone", x, y, z, 1.54, .05, 1.54, "#c9bda0");
    B.box("stone", x, h + .1, z, 1.9, .22, 1.9, STONE2); B.box("stone", x, h + .3, z, 2.15, .2, 2.15, STONE);
    // Lantern.
    B.column("green", x, h + .4, z, .28, .25, IRON, 8, .16);
    B.box("lamp", x, h + 1.05, z, .5, .75, .5, "#ffe0a4");
    for (const a of [-1, 1]) for (const b of [-1, 1]) B.box("green", x + a * .27, h + 1.05, z + b * .27, .06, .82, .06, IRON);
    B.column("green", x, h + 1.46, z, .5, .4, IRON, 4, .04); B.dome("gold", x, z, h + 1.86, .08, .1, GOLD, 8, 3);
    if (!initials) return;
    // A framed dark panel on each face with one raised gold letter, facing away from the pier on both sides (never mirrored).
    const { height, y, depth } = GATE_INITIALS, face = .75;
    for (const [side, letter] of [[1, initials.south], [-1, initials.north]] as const) {
      B.box("stone", x, y, z + side * (face + .02), 1.5, 1.9, .04, STONE2);
      B.box("green", x, y, z + side * (face + .03), 1.4, 1.8, .06, "#1f5a4d");
      const g = nameLetters(letter, height, depth, 0);
      if (side < 0) g.rotateY(Math.PI);
      B.geometry("gold", g.translate(x, y - height / 2, z + side * (face + .06)), "#e0ac4e");
    }
  };
  const inner = piers[2], outer = piers[3], tall = 6;
  for (const k of [-1, 1]) { pier(k * inner, tall, k < 0 ? { south: "A", north: "R" } : { south: "R", north: "A" }); pier(k * outer, 4.2); }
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
  // The overthrow: two iron arches with the emblem and gold leaves between them.
  const half = inner - .6, spring = tall + .5, rise = 1.7, seg = light ? 14 : 28;
  const curve = (t: number, lift: number): [number, number] => [-half + 2 * half * t, spring + lift + Math.sin(t * Math.PI) * rise];
  for (const [lift, thick] of [[0, .16], [2.3, .13]] as const) for (let i = 0; i < seg; i++) {
    const [x0, y0] = curve(i / seg, lift), [x1, y1] = curve((i + 1) / seg, lift), len = Math.hypot(x1 - x0, y1 - y0);
    B.geometry("green", new CylinderGeometry(thick / 2, thick / 2, len * 1.04, 6).rotateZ(Math.atan2(y1 - y0, x1 - x0) - Math.PI / 2).translate((x0 + x1) / 2, (y0 + y1) / 2, z), IRON);
  }
  for (const t of [0, .08, .16, .84, .92, 1]) { const [x, y] = curve(t, 0); B.column("green", x, y, z, .04, 2.3, IRON, 5); }
  const cy = spring + rise + 1.15, GOLD2 = "#e0ac4e";
  // The emblem of the house in the middle: a dark enamel disc in a gold rim with the initials, the same on both faces so that it reads from the road and from the plaza.
  const disc = (color: string, part: string, radius: number, depth: number) => B.geometry(part, new CylinderGeometry(radius, radius, depth, light ? 20 : 40).rotateX(Math.PI / 2).translate(0, cy, z), color);
  disc(GOLD2, "gold", GATE_EMBLEM.radius, .16); disc("#14322c", "green", GATE_EMBLEM.radius - .09, .2);
  for (const f of [1, -1]) {
    const turned = (g: BufferGeometry, y: number) => { if (f < 0) g.rotateY(Math.PI); return g.translate(0, y, z + f * .1); };
    B.geometry("gold", turned(new TorusGeometry(GATE_EMBLEM.radius - .2, .018, 4, light ? 20 : 40), cy), GOLD2);
    B.geometry("gold", turned(nameLetters("AR", GATE_EMBLEM.letters, .06, .06), cy - GATE_EMBLEM.letters / 2 + .04), "#f0bf5e");
    B.geometry("gold", turned(new CylinderGeometry(.055, .055, .08, 12).rotateX(Math.PI / 2), cy - .52), "#ff6a1a");
  }
  for (const k of [-1, 1]) for (let i = 0; i < 4; i++) {
    // Leaves fan out from the emblem and curl upwards.
    const leaf = new SphereGeometry(.5, 6, 4).scale(.62, .15, .05).rotateZ(k * (.3 + i * .22)).translate(k * (1.5 + i * .3), cy - .22 + i * .2, z);
    B.geometry("gold", leaf, GOLD2);
  }
  B.dome("gold", 0, z, spring + rise + 2.35, .22, .3, GOLD, 10, 4);
  return B.build();
}

/** Ticket pavilion in the mansion's own stone, with a green dome. */
function buildPavilion() {
  const B = new Builder(), stone = "#efe5cf", trim = "#ddd0b2", gold = "#d9b46a";
  B.box("stone", 0, .1, 0, 4.4, .2, 3.6, trim);
  B.box("stone", 0, .75, 0, 3.6, 1.1, 2.8, stone, 3); B.box("marble", 0, 1.35, .15, 3.9, .1, 3.3, "#f6f0e2");
  B.box("stone", 0, 2.1, -1.3, 3.6, 1.6, .2, stone, 3);
  B.box("card", 0, 2, -1.18, 3.2, 1.2, .02, "#1f5a4d");
  for (const x of [-1.7, 1.7]) for (const z of [-1.3, 1.3]) { B.column("stone", x, 1.4, z, .15, 1.6, "#fbf5e6", 12, .13); B.box("stone", x, 2.95, z, .42, .14, .42, trim); }
  B.box("stone", 0, 3.27, 0, 4.2, .5, 3.4, stone, 3); B.box("gold", 0, 3.55, 0, 4.36, .06, 3.56, gold); B.box("stone", 0, 3.66, 0, 4.5, .16, 3.7, trim);
  B.dome("green", 0, 0, 3.74, 1.5, 1.15, "#2f7565", 20, 6); B.column("gold", 0, 4.85, 0, .07, .5, gold, 8, .02);
  return B.build();
}


/** The estate gate and the ticket pavilion by material, ready to merge with the mansion's exterior: they add no draw calls. */
export function buildGrounds(light: boolean): Record<string, BufferGeometry[]> {
  const out: Record<string, BufferGeometry[]> = {};
  const add = (parts: Record<string, BufferGeometry>) => { for (const [k, g] of Object.entries(parts)) (out[k] ??= []).push(g); };
  add(buildGate(light));
  const move = new Matrix4().makeRotationY(PAVILION.turn).setPosition(...PAVILION.at);
  add(Object.fromEntries(Object.entries(buildPavilion()).map(([k, g]) => [k, g.applyMatrix4(move)])));
  return out;
}
