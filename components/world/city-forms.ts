// The shape and dress of each city block. Pure data (no three.js): env-buildings.tsx draws it, tests/city-forms.spec.ts checks it.
import { BUILDINGS } from "./layout";
import { north, NORTH_ROWS } from "./north-row";
import { COURT, FENCES } from "./back-streets";
import { DEEP, doorAt, FRONT, HOUSE, houseHeight, type Terrace, TERRACES, WALK_TOP, YARD } from "./terrace";

/**
 * Boxes, a pitched roof over a rectangle, a round tank, its pointed lid, a leaning shop awning, a ladder that climbs `h` over `d`,
 * and a handrail that goes down `h` over `w`, away from the wall like an awning.
 */
export type Part = {
  shape: "box" | "roof" | "tank" | "cone" | "awning" | "flight" | "handrail";
  x: number; y: number; z: number; w: number; h: number; d: number;
  color: string; /** Walls get windows; everything else is plain. */ wall: boolean; /** A stone ledge, drawn with a row of dentils. */ trim?: boolean;
  /** An iron railing: a thin box with gaps between its bars. */ rail?: boolean; /** The same, of woven wire. */ wire?: boolean; /** A shape that points along x is made that way, and then swapped to point along z. */ swap?: boolean; /** Drawn on phones too, however small. */ keep?: boolean; /** A flower; in winter a sprig of evergreen stands in its place. */ bloom?: boolean; /** Its own seed, instead of the one of the block. */ seed?: number;
};
export type Form = "slab" | "stepped" | "corner" | "twin" | "podium" | "house" | "terrace" | "loft" | "garden";
/** How the walls look: windows in rows, glass bands, brick with small windows, upright fins, or a row of town houses. */
export const DRESS = ["rows", "glass", "brick", "fins", "terrace"] as const;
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

/** The town houses of one lot (terrace.ts): walls, cornices, roofs, steps, railings, fire escapes and awnings. */
function terrace(row: Terrace, x: number, width: number): Part[] {
  const parts: Part[] = [], s = row.side, r = rng(Math.round(row.z * 7 + s * 1000));
  const add = (shape: Part["shape"], px: number, y: number, z: number, w: number, h: number, d: number, color: string, more: Partial<Part> = {}) => { parts.push({ shape, x: px, y, z, w, h, d, color, wall: false, ...more }); };
  /** x at `out` metres in front of the houses. */
  const out = (m: number) => s * (FRONT - m), IRON = "#17191b", W = HOUSE.width, floor = (k: number) => WALK_TOP + HOUSE.base + k * HOUSE.storey;
  row.houses.forEach((h, i) => {
    const top = houseHeight(h), door = doorAt(h), stone = h.style === "brownstone" ? h.tint : h.style === "limestone" ? "#c9bda6" : "#a89a86";
    add("box", x, top / 2, h.z, width, top, W, h.tint, { wall: true, seed: h.seed });
    add("box", x, top + .3, h.z, width + .9, .6, W, h.cornice, { trim: true });
    add("box", x, top + .68, h.z, width + 1, .16, W, h.cornice, { keep: true });
    // On the roof: a parapet between two houses, a chimney, the stair head, and on one house of the row a water tower.
    add("box", x, top + 1, h.z - W / 2 + .15, width - .6, .8, .3, "#7d5a4c");
    add("box", x + s * (2 + r() * 3), top + 1.5, h.z - W / 2 + .6, 1.1, 2.4, .7, "#7a4437");
    add("box", x + s * (r() * 3), top + 1.7, h.z + 1, 2.6, 2.2, 2.2, "#8b8780", { keep: true });
    for (let k = 0; k < 2; k++) add("box", x - s * (3 + r() * 3), top + 1, h.z + (r() - .5) * 4, .9, .8, .8, "#a3a7a8");
    if (i === (row.z > 60 ? 2 : 0)) {
      const wx = x - s * 1.5, y = top + .7;
      for (const a of [-1, 1]) for (const b of [-1, 1]) add("box", wx + a * .95, y + 1.3, h.z + b * .95, .16, 2.6, .16, "#3a3431", { keep: true });
      add("box", wx, y + 2.6, h.z, 2.5, .16, 2.5, "#3a3431"); add("tank", wx, y + 4.1, h.z, 2.7, 2.9, 2.7, "#6b4a35"); add("cone", wx, y + 6.05, h.z, 3, 1, 3, "#4a3a30", { keep: true });
    }
    if (h.style === "shop") add("awning", out(.72), 3.2, h.z, -1.5 * s, .8, W - .9, ["#2f5d50", "#8a2f2a", "#26405e", "#6a5230"][(i + Math.round(Math.abs(row.z))) % 4]);
    else {
      // Five steps to the door between low walls, with a railing on each, and the iron fence of the yard.
      const rise = HOUSE.base / 5, run = (YARD - .1) / 5, y = WALK_TOP;
      for (let k = 0; k < 5; k++) add("box", out((k + 1) * run / 2), y + (5 - k - .5) * rise, door, (k + 1) * run, rise, 1.5, stone, { keep: true });
      for (const e of [-1, 1]) {
        add("handrail", out(YARD / 2), y + HOUSE.base / 2 + .62, door + e * .78, -s * YARD, HOUSE.base, .05, IRON, { rail: true });
        add("box", out(YARD - .08), y + .62, door + e * .82, .2, 1.24, .2, IRON, { keep: true });
      }
      const from = h.z - W / 2 + .06, to = h.z + W / 2 - .06;
      for (const [a, b] of [[from, door - .9], [door + .9, to]]) if (b - a > .3) add("box", out(YARD - .05), y + .52, (a + b) / 2, .05, 1.04, b - a, IRON, { rail: true });
      add("box", out(YARD / 2), y + .52, to, YARD, 1.04, .05, IRON, { rail: true });
      // A box of flowers under a window.
      add("box", out(.16), floor(0) + .56, h.z, .3, .22, 1.24, "#3c4a35"); for (let k = 0; k < 7; k++) add("box", out(.16 + (k % 2) * .06), floor(0) + .74 + (k * 3 % 4) * .03, h.z + (k - 3) * .16, .16, .14, .15, k % 3 === 1 ? "#55703a" : ["#b5653f", "#c99f45", "#8a5068"][i % 3], { bloom: k % 3 !== 1 });
    }
    if (h.escape) for (let k = 1; k < h.floors; k++) {
      // A landing at every floor above the first, on the two bays away from the door, and the ladder down to the next.
      const z = h.z - h.door * W / 6, y = floor(k) + .35;
      add("box", out(.5), y, z, 1, .06, 3.4, IRON, { keep: true });
      add("box", out(.98), y + .5, z, .05, 1, 3.4, IRON, { rail: true });
      for (const e of [-1, 1]) add("box", out(.5), y + .5, z + e * 1.7, 1, 1, .05, IRON, { rail: true });
      if (k > 1) add("flight", out(.55), y - HOUSE.storey / 2, z, .55, HOUSE.storey * (k % 2 ? 1 : -1), 2.4, IRON, { rail: true });
    }
  });
  return parts;
}

export const CITY: Block[] = (() => {
  const r = rng(311), made: Block[] = [];
  BUILDINGS.forEach((lot, i) => {
    // A lot with town houses goes through the same choices first, so that the blocks after it keep their looks.
    const b = { ...lot, ...lot.was };
    let [form, dress] = choose(b.height, b.x < 0, r);
    // Never the same as a neighbour.
    for (let k = 0; k < 6; k++) {
      const same = made.some((m, j) => m.form === form && m.dress === dress && Math.hypot(BUILDINGS[j].x - b.x, BUILDINGS[j].z - b.z) < 30);
      if (!same) break;
      [form, dress] = choose(b.height, b.x < 0, r);
    }
    if (lot.more) ({ form, dress } = lot.more);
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
    } else if (form === "loft") {
      // A brick warehouse: piers up the walls, three glazed gables on the roof, and a water tower.
      body(0, 0, W, D, 0, H);
      const pier = (x: number, z: number, size: number) => add("box", x, H / 2, z, size, H, size, "#94543f");
      for (const e of [-1, 1]) {
        for (const s of [-1, 1]) { pier(e * (W / 2 - .3), s * (D / 2 - .3), 1); pier(e * W / 6, s * (D / 2 - .1), .6); }
        pier(e * (W / 2 - .1), 0, .6);
      }
      for (let k = -1; k < 2; k++) add("roof", k * W * .29, H + .7, D * .14, W * .27, 2.3, D * .58, "#8fa9b3");
      const tx = -W * .28, tz = -D * .3;
      for (const e of [-1, 1]) for (const s of [-1, 1]) add("box", tx + e * .85, H + 1.7, tz + s * .85, .18, 3.1, .18, "#3a3431");
      add("tank", tx, H + 4.4, tz, 2.6, 2.6, 2.6, "#6b4a35"); add("cone", tx, H + 6.2, tz, 2.9, 1, 2.9, "#4a3a30");
      add("box", W * .28, H + 1.9, -D * .3, 3, 2.4, 2.6, "#8b8780");
    } else if (form === "garden") {
      // Four steps back, each with a hedge and a few small trees along its edge.
      const front = lot.more?.front ?? 1, tops = [.36, .6, .81, 1].map((t) => t * H);
      tops.forEach((to, k) => {
        const deep = D * (1 - k * .18), z = -front * (D - deep) / 2;
        body(0, z, W, deep, k ? tops[k - 1] : 0, to);
        if (k === 3) { roof(0, z, W, deep, H, true); return; }
        const edge = front * (D / 2 - k * .18 * D - .55);
        add("box", 0, to + 1.05, edge, W - .8, .8, .7, "#4f7a45");
        for (const e of [-1, 1]) add("box", e * W * (.18 + .1 * ((k + 1) % 2)), to + 1.7, edge - front * .5, 1.3, 2.1, 1.3, k % 2 ? "#5d8a4c" : "#3f6b3b");
      });
    } else { body(0, 0, W, D, 0, H); roof(0, 0, W, D, H, true); }
    // Awnings over some shop fronts, on the side towards the middle of the island.
    const face = b.x > 0 ? -1 : 1, cloth = CLOTH[Math.floor(r() * CLOTH.length)];
    if (form !== "corner" || face > 0) for (let k = -1; k < 2; k++) if (r() < .55) add("awning", face * (W / 2 + .75), 3.25, k * D * .3, 1.5 * face, .85, D * .22, cloth);
    made.push({ form, dress, parts });
  });
  BUILDINGS.forEach((b, i) => { const row = b.was && Math.abs(b.x) === 150 && TERRACES.find((t) => t.z === b.z && t.side === Math.sign(b.x)); if (row) made[i] = { form: "terrace", dress: 4, parts: terrace(row, b.x, b.width) }; });
  NORTH_ROWS.forEach((row) => {
    made[BUILDINGS.findIndex((b) => b.was && b.x === row.z && b.z > 130)] = { form: "terrace", dress: 4, parts: terrace(row, FRONT + DEEP / 2, DEEP).map((p) => {
      const points = p.shape === "awning" || p.shape === "handrail" || p.shape === "flight";
      return { ...p, ...north(p.x, p.z), ...(points ? { swap: true } : { w: p.d, d: p.w }) };
    }) };
  });
  return made;
})();

/** The fence round the ball court (back-streets.ts): posts, a tube along the top and the bottom, and the wire. */
export const FENCE: Part[] = FENCES.flatMap((f): Part[] => {
  const w = f.maxX - f.minX, d = f.maxZ - f.minZ, x = (f.minX + f.maxX) / 2, z = (f.minZ + f.maxZ) / 2, H = COURT.fence, long = w > d, n = Math.round(Math.max(w, d) / 3.3), steel = "#59615f", base = { color: steel, wall: false };
  const tube = (y: number): Part => ({ ...base, shape: "box", x, y: WALK_TOP + y, z, w: long ? w : .06, h: .06, d: long ? .06 : d, keep: true });
  return [
    tube(H), tube(.08), { ...base, shape: "box", x, y: WALK_TOP + H / 2, z, w: long ? w : .02, h: H, d: long ? .02 : d, wire: true, rail: true },
    ...Array.from({ length: n + 1 }, (_, k): Part => ({ ...base, shape: "box", x: long ? f.minX + k / n * w : x, y: WALK_TOP + H / 2, z: long ? z : f.minZ + k / n * d, w: .08, h: H, d: .08, keep: true })),
  ];
});
