// The shape and dress of each city block. Pure data (no three.js): env-buildings.tsx draws it, tests/city-forms.spec.ts checks it.
import { BUILDINGS } from "./layout";

/** Boxes, a pitched roof over a rectangle, a round tank, and a leaning shop awning. */
export type Part = {
  shape: "box" | "roof" | "tank" | "awning";
  x: number; y: number; z: number; w: number; h: number; d: number;
  color: string; /** Walls get windows; everything else is plain. */ wall: boolean; /** A stone ledge, drawn with a row of dentils. */ trim?: boolean;
};
export type Form = "slab" | "stepped" | "corner" | "twin" | "podium" | "house";
/** How the walls look: windows in rows, glass bands, brick with small windows, or upright fins. */
export const DRESS = ["rows", "glass", "brick", "fins"] as const;
export type Block = { form: Form; dress: number; parts: Part[] };

const TINTS: string[][] = [
  ["#d8d2c4", "#e8dcc0", "#cfd6d2", "#e6cdb6", "#d5c3cf"],
  ["#8fb3c4", "#9cc2bd", "#a9b4cc", "#7f9fb8"],
  ["#a8553f", "#b8704a", "#8f4a3c", "#c08a62", "#9c6250"],
  ["#e9e4da", "#d9cbb0", "#b9c4c9", "#c9b7a2"],
];
const TILES = ["#8d4a38", "#5b626b", "#6f3f35", "#4d5a55"], CLOTH = ["#b3402f", "#2f6f62", "#d39a3a", "#2f5f86", "#7a3b5e"];

function rng(seed: number) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

/** West of the ring road is the old town: brick, steps and pitched roofs. East is the harbour side: glass and tall slabs. */
function choose(height: number, west: boolean, r: () => number): [Form, number] {
  const k = r();
  if (west) {
    const form: Form = height < 24 ? (k < .7 ? "house" : "corner") : k < .3 ? "stepped" : k < .55 ? "corner" : k < .8 ? "podium" : "slab";
    return [form, form === "house" || r() < .55 ? 2 : r() < .6 ? 0 : 3];
  }
  const form: Form = height < 20 ? (k < .5 ? "corner" : "podium") : k < .28 ? "twin" : k < .55 ? "stepped" : k < .8 ? "podium" : "slab";
  return [form, r() < .5 ? 1 : r() < .55 ? 3 : 0];
}

export const CITY: Block[] = (() => {
  const r = rng(311), made: Block[] = [];
  BUILDINGS.forEach((b, i) => {
    let [form, dress] = choose(b.height, b.x < 0, r);
    // Never the same as a neighbour.
    for (let k = 0; k < 6; k++) {
      const same = made.some((m, j) => m.form === form && m.dress === dress && Math.hypot(BUILDINGS[j].x - b.x, BUILDINGS[j].z - b.z) < 30);
      if (!same) break;
      [form, dress] = choose(b.height, b.x < 0, r);
    }
    const tint = TINTS[dress][Math.floor(r() * TINTS[dress].length)], trim = dress === 2 ? "#cdbfa8" : "#8d949a", parts: Part[] = [], { width: W, depth: D, height: H } = b;
    const add = (shape: Part["shape"], x: number, y: number, z: number, w: number, h: number, d: number, color: string, wall = false, ledge = false) => parts.push({ shape, x: b.x + x, y, z: b.z + z, w, h, d, color, wall, ...(ledge ? { trim: true } : {}) });
    /** A block with a ledge round its top. */
    const body = (x: number, z: number, w: number, d: number, from: number, to: number) => { add("box", x, (from + to) / 2, z, w, to - from, d, tint, true); add("box", x, to + .35, z, w + .5, .7, d + .5, trim, false, true); };
    /** What stands on a flat roof: a stair head, air conditioning, and here and there a tank, a garden or a mast. */
    const roof = (x: number, z: number, w: number, d: number, y: number, extra: boolean) => {
      const spot = (room: number) => [x + (r() - .5) * (w - room), z + (r() - .5) * (d - room)] as const;
      const [sx, sz] = spot(w * .5); add("box", sx, y + 1.9, sz, w * .3, 2.4, d * .3, "#a6aaad");
      for (let k = 0; k < 2; k++) { const [ax, az] = spot(3); add("box", ax, y + 1.25, az, 1.5 + r(), 1.1, 1.3 + r(), "#c5c8c9"); }
      if (!extra) return;
      const kind = (i + (b.x < 0 ? 0 : 1)) % 3, [ex, ez] = spot(5);
      if (kind === 0) { add("tank", ex, y + 3.4, ez, 2.8, 2.8, 2.8, "#7a5a42"); add("box", ex, y + 1.4, ez, 1.7, 1.4, 1.7, "#4a4f54"); }
      else if (kind === 1) { add("box", x, y + .95, z + d * .28, w * .8, .5, d * .3, "#4f7a45"); for (let k = -1; k < 2; k++) add("box", x + k * w * .26, y + 1.7, z + d * .28, 1.3, 1.3, 1.3, "#3f6b3b"); }
      else { add("box", ex, y + 4, ez, .22, 6.6, .22, "#6b7278"); add("box", ex, y + 5.4, ez, 1.7, .14, .14, "#6b7278"); }
    };
    if (form === "house") {
      const eaves = Math.min(H, 15);
      add("box", 0, eaves / 2, 0, W, eaves, D, tint, true); add("box", 0, eaves + .15, 0, W + .7, .5, D + .7, trim, false, true);
      add("roof", 0, eaves + .4, 0, W + .9, Math.min(5.4, W * .3), D + .9, TILES[Math.floor(r() * TILES.length)]);
      add("box", W * .22, eaves + 4, D * .28, 1.3, 4.2, 1.3, "#8a4a3a");
    } else if (form === "stepped") {
      const a = H * (.45 + r() * .1), c = H * (.75 + r() * .08);
      body(0, 0, W, D, 0, a); body(0, 0, W * .76, D * .76, a, c); body(0, 0, W * .5, D * .5, c, H);
      const flat = parts.length; roof(0, 0, W * .5, D * .5, H, true); // always asked, so that the blocks after this one keep their looks
      if (H > 34) {
        parts.length = flat;
        // Art Deco: the setbacks go on above the roof and end in a spire.
        const stone = dress === 1 ? "#c3ccd0" : "#ddd3c0";
        [[.34, 2.6], [.22, 2.2], [.11, 1.5]].reduce((y, [size, tall]) => { add("box", 0, y + tall / 2, 0, Math.max(3, W * size), tall, Math.max(3, D * size) * (size < .2 ? .5 : 1), stone); return y + tall; }, H + .7);
        add("box", 0, H + 7.2, 0, .24, 1.2, .24, "#8d949a");
      }
    } else if (form === "corner") {
      const s = r() < .5 ? -1 : 1, low = H * (.5 + r() * .2);
      body(0, D * .25 * s, W, D * .5, 0, H); body(W * .25, -D * .25 * s, W * .5, D * .5, 0, low);
      roof(0, D * .25 * s, W, D * .5, H, true); roof(W * .25, -D * .25 * s, W * .5, D * .5, low, false);
    } else if (form === "twin") {
      body(0, 0, W, D, 0, 6.5); body(0, D * .29, W * .8, D * .36, 6.5, H); body(0, -D * .29, W * .8, D * .36, 6.5, H * .82);
      add("box", 0, H * .55, 0, W * .3, 2.6, D * .3, "#9fb7c2"); roof(0, D * .29, W * .8, D * .36, H, true);
    } else if (form === "podium") {
      body(0, 0, W, D, 0, 8.6); body(W * .08, D * .06, W * .66, D * .66, 8.6, H); roof(W * .08, D * .06, W * .66, D * .66, H, true);
      add("box", -W * .38, 9.5, 0, W * .12, .7, D * .8, "#4f7a45");
    } else { body(0, 0, W, D, 0, H); roof(0, 0, W, D, H, true); }
    // Awnings over some shop fronts, on the side towards the middle of the island.
    const face = b.x > 0 ? -1 : 1, cloth = CLOTH[Math.floor(r() * CLOTH.length)];
    if (form !== "corner" || face > 0) for (let k = -1; k < 2; k++) if (r() < .55) add("awning", face * (W / 2 + .75), 3.25, k * D * .3, 1.5 * face, .85, D * .22, cloth);
    made.push({ form, dress, parts });
  });
  return made;
})();
