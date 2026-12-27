// Turns the plan in quarter.ts into geometry: a shell that is always there, and details for visitors who are close.
import { BoxGeometry, BufferAttribute, BufferGeometry, CircleGeometry, Color, ConeGeometry, CylinderGeometry, Float32BufferAttribute, IcosahedronGeometry, Matrix4, OctahedronGeometry, PlaneGeometry, RingGeometry, TorusGeometry } from "three";
import { merge } from "./env-geom";
import { atlasPanel, type AtlasLayout } from "./picture-atlas";
import { BANYAN, BENCH, DOOR_H, FITTINGS, HOUSES, type House, laneAt, LANES, QUARTER, QUARTER_BENCHES, ROOM_H, roomIn, type Side, SIGN, SIGNS, solidsOf } from "./quarter";

/** What the wall shader does with a surface: plaster, roof tiles, plain paint, or a window. A window adds up to .9, its own number, which decides whether there is light behind it. */
export const PLASTER = 0, TILES = 1, PLAIN = 2, PANE = 3;
/** Cell: a 16:9 picture (1024 x 576), or three signs of 1024 x 192. Pictures come first. */
export const PICTURES = 4;
export const ATLAS: AtlasLayout = { width: 1024, height: 576, columns: 3, count: PICTURES + Math.ceil(SIGNS.length / 3) };

function rng(seed: number) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const color = new Color();
type Extent = { minX: number; maxX: number; minZ: number; maxZ: number; h: number };
/**
 * Metres to the two upright edges and to the top of the face a point lies on. The wall shader wears the corners of a house
 * with it and draws frames and curtains in windows. Surfaces without such edges are "far from any edge".
 */
function edges(g: BufferGeometry, own: boolean, of?: Extent) {
  const p = g.attributes.position, n = g.attributes.normal, out = new Float32Array(p.count * 3).fill(9);
  if (own || of) {
    g.computeBoundingBox();
    const b = g.boundingBox!, e = of ?? { minX: b.min.x, maxX: b.max.x, minZ: b.min.z, maxZ: b.max.z, h: b.max.y };
    for (let i = 0; i < p.count; i++) {
      if (Math.abs(n.getY(i)) > .5) continue;
      const alongZ = Math.abs(n.getX(i)) > .5, at = alongZ ? p.getZ(i) : p.getX(i);
      out.set([at - (alongZ ? e.minZ : e.minX), (alongZ ? e.maxZ : e.maxX) - at, e.h - p.getY(i)], i * 3);
    }
  }
  return new Float32BufferAttribute(out, 3);
}
function paint(g: BufferGeometry, hex: string, kind = PLAIN, of?: Extent) {
  const flat = g.index ? g.toNonIndexed() : g, n = flat.attributes.position.count, c = new Float32Array(n * 3);
  color.set(hex);
  for (let i = 0; i < n; i++) color.toArray(c, i * 3);
  flat.setAttribute("color", new Float32BufferAttribute(c, 3));
  flat.setAttribute("aKind", new Float32BufferAttribute(new Float32Array(n).fill(kind), 1));
  flat.setAttribute("aEdge", edges(flat, (kind === PLASTER || kind >= PANE) && /^(Box|Plane)Geometry$/.test(g.type), of));
  flat.deleteAttribute("uv");
  return flat;
}
const TURN: Record<Side, number> = { S: 0, E: Math.PI / 2, N: Math.PI, W: -Math.PI / 2 };
const OUT: Record<Side, [number, number]> = { S: [0, 1], N: [0, -1], E: [1, 0], W: [-1, 0] };
type Wall = { side: Side; length: number; at: Matrix4; /** World position `d` metres outside the wall, `u` along it. */ point: (u: number, d: number) => [number, number] };
/** The four walls of a block. In the frame of a wall, +z points outwards and x runs along it from its middle. */
function wallsOf(h: Pick<House, "minX" | "maxX" | "minZ" | "maxZ">): Wall[] {
  const cx = (h.minX + h.maxX) / 2, cz = (h.minZ + h.maxZ) / 2, w = h.maxX - h.minX, d = h.maxZ - h.minZ;
  return (["S", "E", "N", "W"] as const).map((side) => {
    const [nx, nz] = OUT[side], alongX = nx === 0, x = cx + nx * w / 2, z = cz + nz * d / 2;
    const at = new Matrix4().makeRotationY(TURN[side]).setPosition(x, 0, z), cos = Math.cos(TURN[side]), sin = Math.sin(TURN[side]);
    return { side, length: alongX ? w : d, at, point: (u, out) => [x + cos * u + nx * out, z - sin * u + nz * out] };
  });
}
const covered = (x: number, z: number, y: number, but: House) => HOUSES.some((h) => h !== but && h.h > y && (h.over ?? 0) < y && x > h.minX && x < h.maxX && z > h.minZ && z < h.maxZ);

const SHUTTERS = ["#2f6d62", "#8c3b2c", "#27476a", "#6a4a2a", "#4b6b3a"], CLOTHS = ["#c4492f", "#2f6d62", "#e3a63c", "#27476a", "#a83f5f", "#5b7d3c"], WOOD = "#6f4a2c", DARK = "#1d2326", STONE = "#cfc3ab", TILE = ["#a8553a", "#b8633f", "#95482f"];

/** A tiled roof with its ridge along the longer side; the gable ends are walls. */
function gable(w: number, d: number, rise: number) {
  const long = w >= d, x = w / 2, z = d / 2, a: [number, number, number][] = long
    ? [[-x, 0, -z], [x, 0, -z], [x, 0, z], [-x, 0, z], [-x, rise, 0], [x, rise, 0]] : [[-x, 0, z], [-x, 0, -z], [x, 0, -z], [x, 0, z], [0, rise, z], [0, rise, -z]];
  const tri = (list: number[][]) => { const g = new BufferGeometry(); g.setAttribute("position", new Float32BufferAttribute(list.flat().flatMap((i) => a[i]), 3)); g.computeVertexNormals(); return g; };
  return { slopes: tri([[3, 2, 5], [3, 5, 4], [1, 0, 4], [1, 4, 5]]), ends: tri([[0, 3, 4], [2, 1, 5]]) };
}

export type QuarterParts = { shell: BufferGeometry; detail: BufferGeometry; signs: BufferGeometry; lit: BufferGeometry; paving: BufferGeometry; /** The details are sorted by place: which triangles belong to each square or room. */ cells: Cell[] };
export type Cell = { x: number; z: number; /** Set for what stands in a room. */ room?: string; from: number; count: number };
const CELL = 11;
/** Merges parts so that everything close together is one stretch of the result. */
function byPlace(parts: BufferGeometry[]): { geometry: BufferGeometry; cells: Cell[] } {
  const groups = new Map<string, { cell: Cell; parts: BufferGeometry[] }>();
  for (const p of parts) {
    p.computeBoundingBox();
    const b = p.boundingBox!, x = (b.min.x + b.max.x) / 2, z = (b.min.z + b.max.z) / 2, room = b.max.y < ROOM_H + .2 ? roomIn(x, z) : undefined, i = Math.floor(x / CELL), j = Math.floor(z / CELL), key = room ?? `${i},${j}`;
    if (!groups.has(key)) groups.set(key, { cell: { x: room ? x : (i + .5) * CELL, z: room ? z : (j + .5) * CELL, room, from: 0, count: 0 }, parts: [] });
    groups.get(key)!.parts.push(p);
  }
  let from = 0;
  for (const g of groups.values()) { g.cell.from = from; g.cell.count = g.parts.reduce((n, p) => n + p.attributes.position.count, 0); from += g.cell.count; }
  return { geometry: merge([...groups.values()].flatMap((g) => g.parts)), cells: [...groups.values()].map((g) => g.cell) };
}
/** Where the arcade screens and the cinema hang, for clicks: middle and picture. */
export const SCREENS = [["game-1", 0], ["game-2", 1], ["game-3", 2], ["game-4", 3]] as const;

export function buildQuarter(phone: boolean): QuarterParts {
  const r = rng(1908), shell: BufferGeometry[] = [], detail: BufferGeometry[] = [], signs: BufferGeometry[] = [], lit: BufferGeometry[] = [];
  const put = (list: BufferGeometry[], g: BufferGeometry, hex: string, kind = PLAIN, at?: Matrix4, of?: Extent) => { const p = paint(g, hex, kind, of); if (at) p.applyMatrix4(at); list.push(p); };
  const box = (w: number, h: number, d: number, x: number, y: number, z: number) => new BoxGeometry(w, h, d).translate(x, y, z);
  const pole = (r0: number, r1: number, h: number, x: number, y: number, z: number, n = 8) => new CylinderGeometry(r0, r1, h, n).translate(x, y, z);
  const board = (w: number, h: number, sign: number, m: Matrix4) => signs.push(atlasPanel(w, h, ATLAS, PICTURES + Math.floor(sign / 3), [0, (sign % 3) * 192, 1024, 192]).applyMatrix4(m));
  const picture = (w: number, h: number, i: number, m: Matrix4) => signs.push(atlasPanel(w, h, ATLAS, i, [0, 0, 1024, 576]).applyMatrix4(m));
  const place = (x: number, y: number, z: number, turn = 0) => new Matrix4().makeRotationY(turn).setPosition(x, y, z);
  /** A cloth roof over a shop front, sloping away from the wall. */
  const awning = (w: number, x: number, y: number, out: number, hex: string, m: Matrix4) => {
    const n = Math.max(2, Math.round(w / .8));
    for (let k = 0; k < n; k++) put(detail, new BoxGeometry(w / n, .05, out).translate(0, 0, out / 2).rotateX(.36).translate(x - w / 2 + (k + .5) * w / n, y, .04), k % 2 ? "#f6ead0" : hex, PLAIN, m);
  };

  HOUSES.forEach((h, i) => {
    const cx = (h.minX + h.maxX) / 2, cz = (h.minZ + h.maxZ) / 2, w = h.maxX - h.minX, d = h.maxZ - h.minZ, shutter = SHUTTERS[Math.floor(r() * SHUTTERS.length)];
    for (const s of solidsOf(h)) put(shell, box(s.maxX - s.minX, s.y1 - s.y0, s.maxZ - s.minZ, (s.minX + s.maxX) / 2, (s.y0 + s.y1) / 2, (s.minZ + s.maxZ) / 2), h.color, PLASTER, undefined, h);
    if (h.roof === "none") { put(shell, box(w + .16, .16, d + .16, cx, h.h + .04, cz), STONE); return; }
    if (h.roof === "tile") {
      const rise = Math.min(w, d) * .2, roof = gable(w + 1, d + 1, rise + .2), ends = gable(w, d, rise);
      put(shell, roof.slopes.translate(cx, h.h - .1, cz), TILE[i % TILE.length], TILES);
      put(shell, ends.ends.translate(cx, h.h, cz), h.color, PLASTER, undefined, { ...h, h: 99 });
      put(shell, box(w + 1, .14, d + 1, cx, h.h - .1, cz), WOOD);
      roof.ends.dispose(); ends.slopes.dispose();
    } else {
      // A terrace: ledge, parapet, a stair head, and a tank or some pots.
      put(shell, box(w + .5, .24, d + .5, cx, h.h - .3, cz), STONE);
      for (const [pw, pd, px, pz] of [[w, .2, 0, d / 2 - .1], [w, .2, 0, .1 - d / 2], [.2, d, w / 2 - .1, 0], [.2, d, .1 - w / 2, 0]]) put(shell, box(pw, .85, pd, cx + px, h.h + .42, cz + pz), h.color, PLASTER);
      if (w > 7 && d > 7) {
        put(shell, box(2.6, 2.3, 2.6, cx - w * .24, h.h + 1.15, cz - d * .2), h.color, PLASTER); put(shell, box(3, .16, 3, cx - w * .24, h.h + 2.36, cz - d * .2), STONE);
        if (i % 2) { put(shell, pole(.8, .8, 1.4, cx + w * .26, h.h + 1.5, cz + d * .2, 12), "#2c3338"); put(shell, box(1.3, .8, 1.3, cx + w * .26, h.h + .4, cz + d * .2), STONE); }
      }
    }

    for (const wall of wallsOf(h)) {
      const open = (u: number, y: number) => !covered(...wall.point(u, .5), y, h), storeys = Math.max(1, Math.round(h.h / 3.4)), step = h.h / storeys;
      const front = laneAt(...wall.point(0, 1)) !== undefined || laneAt(...wall.point(wall.length * .35, 1)) !== undefined;
      const shop = h.shop?.side === wall.side, door = h.room?.door === wall.side;
      if (shop) {
        // Shop front: a door beside a lit window, a name over both, and a cloth to keep the sun off.
        const L = Math.min(wall.length - 1.4, 9), left = -L / 2;
        put(shell, new PlaneGeometry(L + .4, 3.3).translate(0, 1.65, .02), WOOD, PLAIN, wall.at);
        put(shell, new PlaneGeometry(L - 2.6, 2).translate(left + (L - 2.6) / 2, 1.75, .04), "#6b7f86", PANE + .9, wall.at);
        put(shell, new PlaneGeometry(1.7, 2.7).translate(L / 2 - 1, 1.35, .04), DARK, PLAIN, wall.at);
        for (let k = 0; k <= 3; k++) put(detail, box(.09, 2.1, .1, left + k * (L - 2.6) / 3, 1.75, .07), WOOD, PLAIN, wall.at);
        put(detail, box(L - 2.4, .14, .4, left + (L - 2.6) / 2, .68, .16), STONE, PLAIN, wall.at);
        for (const s of [-1, 1]) put(detail, box(.78, 2.5, .07, L / 2 - 1 + s * 1.15, 1.3, .3), shutter, PLAIN, wall.at);
        put(detail, box(2, .16, .7, L / 2 - 1, .08, .35), STONE, PLAIN, wall.at);
        put(detail, box(6.3, 1.26, .12, 0, 4.12, .08), WOOD, PLAIN, wall.at);
        board(6.1, 1.144, h.shop!.sign, new Matrix4().multiplyMatrices(wall.at, place(0, 4.12, .16)));
        awning(L + .3, 0, 3.42, 1.5, CLOTHS[i % CLOTHS.length], wall.at);
        for (const s of [-1, 1]) { put(detail, box(.05, .05, .34, s * 3.3, 4.7, .2), DARK, PLAIN, wall.at); lit.push(paint(new IcosahedronGeometry(.12, 1).translate(s * 3.3, 4.55, .36), "#ffd48a").applyMatrix4(wall.at)); }
      } else if (front && !door && !h.over && wall.length > 3 && !(h.id === "cinema-south" && wall.side === "N")) {
        // A house door with its step, off to one side.
        const u = (r() < .5 ? -1 : 1) * wall.length * .22;
        if (open(u, 1)) {
          put(shell, new PlaneGeometry(1.5, 2.6).translate(u, 1.3, .02), STONE, PLAIN, wall.at); put(shell, new PlaneGeometry(1.16, 2.36).translate(u, 1.18, .035), shutter, PLAIN, wall.at);
          put(detail, box(1.6, .15, .5, u, .075, .25), STONE, PLAIN, wall.at); put(detail, box(.05, 2.3, .05, u, 1.17, .05), DARK, PLAIN, wall.at);
          put(detail, box(1.7, .1, .7, u, 2.75, .35), WOOD, PLAIN, wall.at);
        }
      }
      const n = Math.floor((wall.length - .8) / 2.7);
      for (let s = 0; s < storeys; s++) for (let k = 0; k < n; k++) {
        if (s === 0 && (front || h.room) || h.over && s === 0) continue;
        const u = (k - (n - 1) / 2) * 2.7, y = s * step + 1.95;
        if (h.id === "cinema-south" && wall.side === "N" && Math.abs(u) < 5.6 || !open(u, y) || y + .9 > h.h - .4 || (h.over ?? 0) > y - .8 || shop && s === 1 && y < 5.9 && Math.abs(u) < 4) continue;
        put(shell, new PlaneGeometry(1.24, 1.66).translate(u, y, .02), STONE, PLAIN, wall.at);
        put(shell, new PlaneGeometry(1, 1.42).translate(u, y, .035), "#5d747c", PANE + r() * .9, wall.at);
        if (!front) continue;
        put(detail, box(1.4, .1, .22, u, y - .84, .1), STONE, PLAIN, wall.at);
        if (!phone) { put(detail, box(.04, 1.42, .04, u, y, .05), WOOD, PLAIN, wall.at); put(detail, box(1, .04, .04, u, y + .2, .05), WOOD, PLAIN, wall.at); }
        for (const e of [-1, 1]) put(detail, box(.5, 1.46, .05, u + e * .8, y, .06), shutter, PLAIN, wall.at);
        const kind = r();
        if (kind < .16 && wall.length > 6) {
          // A little balcony with washing or plants.
          put(detail, box(1.9, .12, .8, u, y - 1, .4), STONE, PLAIN, wall.at); put(detail, box(1.9, .06, .05, u, y - .05, .78), DARK, PLAIN, wall.at);
          for (let b = 0; b < 7; b++) put(detail, box(.03, .9, .03, u - .9 + b * .3, y - .5, .78), DARK, PLAIN, wall.at);
        } else if (kind < .42) {
          put(detail, box(.9, .2, .22, u, y - .7, .2), "#a05f3d", PLAIN, wall.at);
          for (let b = 0; b < 3; b++) put(detail, new IcosahedronGeometry(.17, 0).translate(u - .28 + b * .28, y - .5, .22), b === 1 ? "#d9476a" : "#4f7a45", PLAIN, wall.at);
        }
      }
      if (door) {
        const room = h.room!, alongX = wall.side === "N" || wall.side === "S", mid = (room.from + room.to) / 2, width = room.to - room.from;
        const m = alongX ? place(mid, 0, wall.side === "S" ? h.maxZ : h.minZ, TURN[wall.side]) : place(wall.side === "E" ? h.maxX : h.minX, 0, mid, TURN[wall.side]);
        put(detail, box(width + .4, .22, .5, 0, DOOR_H + .1, .02), WOOD, PLAIN, m);
        for (const s of [-1, 1]) put(detail, box(.2, DOOR_H, .5, s * (width / 2 + .1), DOOR_H / 2, .02), WOOD, PLAIN, m);
        const sign = SIGN[room.id as keyof typeof SIGN], size = Math.min(5.4, width + 1.6);
        put(detail, box(size + .16, size * .1875 + .12, .1, 0, 3.42, .1), WOOD, PLAIN, m);
        board(size, size * .1875, sign, new Matrix4().multiplyMatrices(m, place(0, 3.42, .17)));
        lit.push(paint(new IcosahedronGeometry(.13, 1).translate(size / 2 - .1, 2.86, .4), "#ffd48a").applyMatrix4(m));
        // A garland of marigolds over the way in.
        for (let k = 0; k <= 12; k++) { const t = k / 12; put(detail, new IcosahedronGeometry(.075, 0).translate((t - .5) * width, DOOR_H - .05 - Math.abs(Math.sin(t * Math.PI * 2)) * .22, .3), k % 3 ? "#f29a1f" : "#e2571e", PLAIN, m); }
      }
    }
    if (h.room) {
      const q = h.room;
      put(shell, new PlaneGeometry(q.maxX - q.minX, q.maxZ - q.minZ).rotateX(-Math.PI / 2).translate((q.minX + q.maxX) / 2, .07, (q.minZ + q.maxZ) / 2), "#9a6a45");
      lit.push(paint(new CylinderGeometry(.2, .42, .26, 22).translate((q.minX + q.maxX) / 2, ROOM_H - .5, (q.minZ + q.maxZ) / 2), "#ffdca0"));
    }
  });

  /* ---- things in the rooms and lanes ---- */
  const at = Object.fromEntries(FITTINGS.map((f) => [f.id, { ...f, x: (f.minX + f.maxX) / 2, z: (f.minZ + f.maxZ) / 2, w: f.maxX - f.minX, d: f.maxZ - f.minZ }]));
  const block = (id: string, hex: string, top = 0) => { const f = at[id]; put(detail, box(f.w, f.h - top, f.d, f.x, (f.h - top) / 2, f.z), hex); return f; };
  const jar = (x: number, y: number, z: number, s: number, hex: string) => { put(detail, new CylinderGeometry(.6 * s, .42 * s, .8 * s, 9).translate(x, y + .4 * s, z), hex); put(detail, new CylinderGeometry(.36 * s, .58 * s, .22 * s, 9).translate(x, y + .9 * s, z), hex); };

  // The street gate, read from the avenue and from inside.
  for (const id of ["gate-1", "gate-2"]) { const f = at[id]; put(shell, box(.8, 6, .8, f.x, 3, f.z), STONE, PLASTER); put(shell, box(1.1, .3, 1.1, f.x, 6.1, f.z), WOOD); lit.push(paint(new IcosahedronGeometry(.28, 1).translate(f.x, 6.6, f.z), "#ffd48a")); }
  const gx = at["gate-1"].x;
  put(shell, box(.4, 1.6, 8.6, gx, 5.1, QUARTER.street.z), "#17232b");
  for (const s of [-1, 1]) board(7.6, 1.42, SIGN.street, place(gx + s * .21, 5.1, QUARTER.street.z, s * Math.PI / 2));

  // Chai: a counter with a kettle and glasses, jars on a shelf, and stools.
  const counter = block("chai-counter", "#8a5a35"); put(detail, box(counter.w + .2, .08, counter.d + .2, counter.x, counter.h, counter.z), STONE);
  put(detail, pole(.24, .3, .36, counter.x - 1.6, counter.h + .22, counter.z, 14), "#b9bec2"); put(detail, new TorusGeometry(.2, .025, 5, 12).translate(counter.x - 1.6, counter.h + .46, counter.z), "#b9bec2");
  for (let k = 0; k < 8; k++) put(detail, pole(.055, .045, .13, counter.x - .6 + (k % 4) * .17, counter.h + .11, counter.z - .12 + Math.floor(k / 4) * .2, 7), "#c98a4a");
  const shelfRow = (id: string, colours: string[], step: number, tall: number, side: 1 | -1 | 0) => {
    const f = at[id], alongX = f.w > f.d;
    put(detail, alongX ? box(f.w, f.h, .06, f.x, f.h / 2, side > 0 ? f.minZ + .03 : f.maxZ - .03) : box(.06, f.h, f.d, f.minX + .03, f.h / 2, f.z), "#4a3020");
    for (let y = .25; y < f.h; y += .68) {
      put(detail, box(f.w, .05, f.d, f.x, y, f.z), WOOD);
      if (y > f.h - .3) break;
      // Seen from one side only, so a book or jar is two triangles.
      const length = alongX ? f.w : f.d;
      for (let u = .1; u < length - .1;) {
        const wide = step * (.7 + r() * .7), high = tall * (.75 + r() * .25), g = new PlaneGeometry(wide * .94, high).translate(0, y + high / 2 + .025, 0);
        if (alongX) { if (side < 0) g.rotateY(Math.PI); g.translate(f.minX + u + wide / 2, 0, side > 0 ? f.maxZ - .08 : f.minZ + .08); } else g.rotateY(Math.PI / 2).translate(f.maxX - .08, 0, f.minZ + u + wide / 2);
        put(detail, g, colours[Math.floor(r() * colours.length)]); u += wide;
      }
    }
  };
  shelfRow("chai-shelf", ["#c98a4a", "#8d5a2c", "#d8b066", "#7a3b22", "#cfd6d2"], .3, .36, 1);
  const stool = (x: number, z: number) => { put(detail, pole(.2, .2, .06, x, .46, z, 10), "#a8703f"); for (let k = 0; k < 3; k++) put(detail, pole(.02, .03, .44, x + Math.sin(k * 2.1) * .14, .22, z + Math.cos(k * 2.1) * .14, 5), DARK); };
  for (const [x, z] of [[-61, 166.6], [-57.6, 166.4], [-62.2, 169.2], [-54.2, 169]]) stool(x, z);

  // The bookshop.
  const spines = ["#8c3b2c", "#27476a", "#2f6d62", "#c9973f", "#efe0bf", "#5b3a63", "#3a3f44", "#a8553a"];
  shelfRow("book-shelf-n", spines, .085, .46, 1); shelfRow("book-shelf-s", spines, .085, .46, -1); shelfRow("book-shelf-w", spines, .085, .46, 1);
  const table = at["book-table"]; put(detail, box(table.w, .08, table.d, table.x, table.h, table.z), WOOD);
  for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) put(detail, box(.1, table.h, .1, table.x + a * .85, table.h / 2, table.z + b * .85), WOOD);
  for (let k = 0; k < 9; k++) put(detail, box(.34, .06, .46, table.x - .6 + (k % 3) * .58, table.h + .07 + Math.floor(k / 3) * .062, table.z - .3 + (k % 2) * .5), spines[k % spines.length]);

  // The clockmaker's bench and tall clock. The dials are drawn in quarter-view.tsx, with hands that move.
  const bench = block("clock-bench", WOOD); put(detail, box(bench.w + .1, .06, bench.d + .1, bench.x, bench.h, bench.z), "#8a5a35");
  for (let k = 0; k < 5; k++) put(detail, pole(.06 + (k % 2) * .04, .08, .05, bench.x - .1 + (k % 2) * .3, bench.h + .06, bench.z - 1.2 + k * .55, 9), k % 2 ? "#d8b066" : "#b9bec2");
  const tall = block("clock-tall", "#5a3520"); put(detail, box(tall.w + .16, .14, tall.d + .1, tall.x, tall.h, tall.z), WOOD); put(detail, new CylinderGeometry(.13, .13, .03, 14).rotateX(Math.PI / 2).translate(tall.x, .95, tall.maxZ + .02), "#d8b066");

  // The games room: machines with a tilted screen, buttons and a stick.
  SCREENS.forEach(([id, i]) => {
    const f = at[id], wallE = i === 3, m = place(f.x, 0, f.z, wallE ? -Math.PI / 2 : i === 0 ? .45 : 0), hex = ["#8c3b2c", "#27476a", "#2f6d62", "#5b3a63"][i];
    for (const g of [box(.94, 1, .84, 0, .5, 0), box(.94, .86, .5, 0, 1.43, -.17), box(1, .07, 1, 0, 1.03, .02)]) put(detail, g, hex, PLAIN, m);
    put(detail, box(.9, .2, .06, 0, 1.78, .1), "#f0c274", PLAIN, m);
    put(detail, pole(.02, .02, .14, -.24, 1.13, .3, 6), DARK, PLAIN, m); put(detail, new IcosahedronGeometry(.045, 1).translate(-.24, 1.21, .3), "#d8302f", PLAIN, m);
    for (let k = 0; k < 3; k++) put(detail, pole(.035, .035, .03, .08 + k * .11, 1.08, .3 - (k % 2) * .05, 8), ["#e3a63c", "#3fae6a", "#3d8fd0"][k], PLAIN, m);
    picture(.86, .484, i, new Matrix4().multiplyMatrices(m, place(0, 1.4, .09)));
  });
  put(detail, new PlaneGeometry(5.4, 5.4).rotateX(-Math.PI / 2).translate(-68.5, .08, 136.2), "#39305f");

  // The courtyard: a well, a tulsi stand, pots, and a pattern of rice flour on the ground.
  const well = at.well;
  put(detail, new CylinderGeometry(1.5, 1.6, .9, 18, 1, true).translate(well.x, .45, well.z), STONE, PLASTER); put(detail, new RingGeometry(1.12, 1.56, 18).rotateX(-Math.PI / 2).translate(well.x, .91, well.z), "#e8dcc4"); put(detail, new CircleGeometry(1.14, 18).rotateX(-Math.PI / 2).translate(well.x, .5, well.z), "#1b3a40");
  put(detail, new CylinderGeometry(1.12, 1.12, .5, 18, 1, true).scale(-1, 1, 1).translate(well.x, .68, well.z), "#9c917c");
  for (const s of [-1, 1]) put(detail, box(.14, 2.7, .14, well.x + s * 1.3, 1.35, well.z), WOOD);
  put(detail, new CylinderGeometry(.07, .07, 2.6, 8).rotateZ(Math.PI / 2).translate(well.x, 2.3, well.z), WOOD); put(detail, pole(.012, .012, 1.1, well.x + .2, 1.75, well.z, 4), "#d8c9a4"); put(detail, pole(.17, .13, .26, well.x + .2, 1.15, well.z, 10), "#a8703f");
  { const g = gable(3.4, 2, .7); put(detail, g.slopes.translate(well.x, 2.66, well.z), TILE[0], TILES); g.ends.dispose(); }
  const tulsi = at.tulsi; put(detail, box(1.2, .3, 1.2, tulsi.x, .15, tulsi.z), "#c4492f"); put(detail, box(.7, .9, .7, tulsi.x, .75, tulsi.z), "#e0a94f"); for (let k = 0; k < 5; k++) put(detail, new IcosahedronGeometry(.24, 0).translate(tulsi.x + Math.sin(k * 1.3) * .2, 1.38 + (k % 2) * .2, tulsi.z + Math.cos(k * 1.3) * .2), "#3f7a3b");
  const muggu = (x: number, z: number, s: number, hex: string) => {
    for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4; put(detail, new RingGeometry(.3 * s, .36 * s, 12, 1, 0, Math.PI * 1.35).rotateZ(-.68).translate(.62 * s, 0, 0).rotateZ(a).rotateX(-Math.PI / 2).translate(x, .075, z), k % 2 ? "#fdf8ee" : hex); put(detail, new CircleGeometry(.055 * s, 6).rotateX(-Math.PI / 2).translate(x + Math.cos(a + .39) * s * .95, .076, z + Math.sin(a + .39) * s * .95), "#fdf8ee"); }
    put(detail, new RingGeometry(.2 * s, .26 * s, 16).rotateX(-Math.PI / 2).translate(x, .075, z), "#fdf8ee"); put(detail, new CircleGeometry(.12 * s, 10).rotateX(-Math.PI / 2).translate(x, .076, z), "#e2571e");
  };
  muggu(-56, 146.8, 1.5, "#e36a8d"); muggu(-86.6, 170.4, 1, "#f0b13c"); muggu(-63.6, 176.9, .7, "#4aa3a0");

  // Pottery, flowers, fruit, and an auto-rickshaw waiting by the gate.
  const clay = ["#b5653f", "#a4552f", "#c77b4f"];
  for (const id of ["pots-1", "pots-2"]) { const f = at[id]; put(detail, box(f.w, .3, f.d, f.x, .15, f.z), WOOD); for (let k = 0; k < Math.floor(f.w / .62); k++) jar(f.minX + .36 + k * .62, .3, f.z, .42 + r() * .2, clay[k % 3]); }
  const stand = at["flower-stand"]; put(detail, box(stand.w, .5, stand.d, stand.x, .25, stand.z), WOOD);
  for (let k = 0; k < 9; k++) { const x = stand.minX + .4 + k * .64; put(detail, new CylinderGeometry(.27, .2, .3, 9).translate(x, .62, stand.z), "#c9a26a"); for (let b = 0; b < (phone ? 3 : 6); b++) put(detail, new IcosahedronGeometry(.13, 0).translate(x + Math.sin(b * 2.4) * .15, .84 + (b % 2) * .06, stand.z + Math.cos(b * 2.4) * .14), ["#f29a1f", "#e2571e", "#fff3e0", "#d9476a"][k % 4]); }
  const cart = at.fruit; put(detail, box(cart.w, .12, cart.d, cart.x, .86, cart.z), "#3d7a6a"); put(detail, box(cart.w, .2, .06, cart.x, 1, cart.minZ), "#3d7a6a"); put(detail, box(cart.w, .2, .06, cart.x, 1, cart.maxZ), "#3d7a6a");
  for (const s of [-1, 1]) for (const q of [-1, 1]) { put(detail, new TorusGeometry(.36, .04, 5, 14).translate(cart.x + s * .85, .4, cart.z + q * .62), DARK); for (let k = 0; k < 3; k++) put(detail, box(.7, .03, .03, 0, 0, 0).rotateZ(k * Math.PI / 3).translate(cart.x + s * .85, .4, cart.z + q * .62), WOOD); }
  for (let k = 0; k < (phone ? 14 : 34); k++) put(detail, new IcosahedronGeometry(.13, phone ? 0 : 1).translate(cart.minX + .24 + (k % 12) * .19, 1 + (k > 23 ? .16 : 0), cart.z - .4 + (Math.floor(k / 12) % 3) * .38), ["#f0a52e", "#d8432f", "#8fb13c"][Math.floor((k % 12) / 4)]);
  for (const s of [-1, 1]) put(detail, box(.05, 1.5, .05, cart.x + s * 1.2, 1.6, cart.minZ + .1), WOOD); put(detail, box(cart.w + .5, .05, cart.d + .5, cart.x, 2.36, cart.z), "#e3a63c");
  const auto = at.rickshaw, rm = place(auto.x, 0, auto.z);
  for (const [g, hex] of [
    [box(1.75, .55, 1.3, .35, .62, 0), "#2f7d4f"], [box(.9, .5, 1.05, -.95, .58, 0), "#2f7d4f"], [box(.1, 1, 1.2, 1.2, 1.3, 0), "#2f7d4f"], [box(2.5, .1, 1.36, -.02, 1.84, 0), "#e9b42c"], [box(.9, .4, 1.34, .8, 1.62, 0), "#e9b42c"],
    [box(.05, 1, 1.1, -1.12, 1.32, 0), "#8fa9b3"], [box(.55, .16, 1.1, .75, .98, 0), "#5a3520"], [box(.14, .5, 1.1, 1.06, 1.24, 0), "#5a3520"], [box(.4, .12, .5, -.45, .95, 0), "#5a3520"],
    ...[-1, 1].map((s) => [box(.06, .96, .06, -.35, 1.34, s * .62), DARK] as const), ...[-1, 1].map((s) => [new CylinderGeometry(.26, .26, .14, 14).rotateX(Math.PI / 2).translate(.75, .26, s * .56), DARK] as const),
    [new CylinderGeometry(.26, .26, .14, 14).rotateX(Math.PI / 2).translate(-1.15, .26, 0), DARK],
  ] as const) put(detail, g, hex, PLAIN, rm);
  lit.push(paint(new CircleGeometry(.12, 10).rotateY(-Math.PI / 2).translate(-1.41, .7, 0), "#fff0cc").applyMatrix4(rm));

  // The cinema: a white sheet on the wall, benches, and a projector on its crate.
  put(detail, box(8.3, 4.85, .14, -66.5, 3.1, 202.9), DARK); put(detail, box(7.9, 4.5, .1, -66.5, 3.1, 202.84), "#f7f4ec");
  board(4.6, .86, SIGN.cinema, place(-66.5, 6.1, 202.95, Math.PI));
  const crate = at.projector; put(detail, box(crate.w, .95, crate.d, crate.x, .475, crate.z), WOOD); put(detail, box(.6, .32, .7, crate.x, 1.12, crate.z), "#3a3f44"); put(detail, new CylinderGeometry(.09, .11, .2, 10).rotateX(Math.PI / 2).translate(crate.x, 1.14, crate.z + .42), "#8fa9b3");
  for (const b of QUARTER_BENCHES) { const m = place(b.x, 0, b.z, b.facing); put(detail, box(BENCH.width, .12, BENCH.depth, 0, BENCH.height - .06, 0), "#dccfb4", PLASTER, m); for (const s of [-1, 1]) put(detail, box(.3, BENCH.height - .12, BENCH.depth - .1, s * .95, (BENCH.height - .12) / 2, 0), STONE, PLASTER, m); }

  // The banyan's seat and hanging roots. The tree itself is planted in quarter-view.tsx.
  put(detail, new CylinderGeometry(BANYAN.seat, BANYAN.seat + .1, .46, 24).translate(BANYAN.x, .23, BANYAN.z), STONE, PLASTER); put(detail, new CylinderGeometry(BANYAN.seat - .75, BANYAN.seat - .7, .14, 24).translate(BANYAN.x, .53, BANYAN.z), "#6b5138");
  for (let k = 0; k < 15; k++) { const a = k * 2.4, d = .75 + (k % 4) * .3, tall = 3 + (k * 7 % 5) * .55; put(detail, pole(.018, .012 + (k % 3) * .012, tall, 0, -tall / 2, 0, 5).rotateZ((k % 5 - 2) * .025).translate(BANYAN.x + Math.sin(a) * d, 5.6, BANYAN.z + Math.cos(a) * d), "#8a7154"); }

  // Bulbs across the street and the cinema, umbrellas over one alley and washing over two others.
  const string = (x0: number, z0: number, x1: number, z1: number, y: number, n: number) => {
    const dip = .55, p = (t: number) => [x0 + (x1 - x0) * t, y - Math.sin(t * Math.PI) * dip, z0 + (z1 - z0) * t] as const;
    for (let k = 0; k < n; k++) {
      const [ax, ay, az] = p(k / n), [bx, by, bz] = p((k + 1) / n), l = Math.hypot(bx - ax, by - ay, bz - az);
      put(detail, new BoxGeometry(.02, .02, l).applyMatrix4(new Matrix4().makeRotationY(Math.atan2(bx - ax, bz - az)).multiply(new Matrix4().makeRotationX(-Math.asin((by - ay) / l)))).translate((ax + bx) / 2, (ay + by) / 2, (az + bz) / 2), DARK);
      if (k) lit.push(paint(new OctahedronGeometry(k % 2 ? .07 : .09, 0).translate(ax, ay - .12, az), ["#ffd48a", "#ffb35c", "#ffe7b8"][k % 3]));
    }
  };
  for (let x = -29; x > -92; x -= phone ? 12 : 6.6) string(x, 168, x - (phone ? 0 : 1.6), 176, 5.9, 9);
  for (const z of [192.5, 196.5, 200]) string(-76, z, -57, z + .4, 4.9, phone ? 9 : 15);
  for (let k = 0; k < 4; k++) string(BANYAN.x, BANYAN.z, BANYAN.x + Math.sin(k * 1.57 + .6) * 9, BANYAN.z + Math.cos(k * 1.57 + .6) * 9, 4.6, 7);
  for (let k = 0; k < (phone ? 7 : 13); k++) { const z = 178.4 + k * (phone ? 1.8 : .98), hex = ["#d9476a", "#e3a63c", "#3d8fd0", "#5bab6a", "#8a5fb0", "#e2571e"][k % 6]; put(detail, new ConeGeometry(.78, .36, 8, 1, true).rotateX((k % 3 - 1) * .16).translate(-51.6 + (k % 2 ? .55 : -.55), 4.5 + (k % 3) * .3, z), hex); put(detail, new ConeGeometry(.76, .34, 8, 1, true).scale(-1, 1, 1).rotateX((k % 3 - 1) * .16).translate(-51.6 + (k % 2 ? .55 : -.55), 4.48 + (k % 3) * .3, z), hex); }
  const washing = (x0: number, x1: number, z: number, y: number) => {
    put(detail, box(x1 - x0, .02, .02, (x0 + x1) / 2, y, z), DARK);
    for (let x = x0 + .4; x < x1 - .5; x += .72) { const g = [0, Math.PI].map((t) => new PlaneGeometry(.6, .7 + r() * .4).rotateY(t)), hex = [...CLOTHS, "#f6f1e6", "#f6f1e6"][Math.floor(r() * 8)]; g.forEach((q) => put(detail, q.translate(x + .25, y - .5, z), hex)); }
  };
  for (const [z, y] of [[147, 4.6], [153, 5.2], [162, 4.8]]) washing(-83.4, -80.2, z, y);
  for (const [z, y] of [[136, 4.8], [142, 5.3], [151, 4.7]]) washing(-41.2, -38, z, y);

  const paving = merge((LANES.filter((l) => l.id !== "square").map((l) => new PlaneGeometry(l.maxX - l.minX, l.maxZ - l.minZ).rotateX(-Math.PI / 2).translate((l.minX + l.maxX) / 2, .05, (l.minZ + l.maxZ) / 2)) as BufferGeometry[]).concat(new CircleGeometry(10.5, 40).rotateX(-Math.PI / 2).translate(QUARTER.square.x, .045, QUARTER.square.z)));
  const sorted = byPlace(detail);
  // Filled by the view with the triangles that are near.
  sorted.geometry.setIndex(new BufferAttribute(new Uint32Array(sorted.geometry.attributes.position.count), 1)); sorted.geometry.setDrawRange(0, 0);
  return { shell: merge(shell), detail: sorted.geometry, cells: sorted.cells, signs: merge(signs), lit: merge(lit), paving };
}

/** Dials on the clockmaker's walls: middle, radius, and the way each one faces. */
export const DIALS: { x: number; y: number; z: number; r: number; facing: number }[] = [
  ...[-73.4, -71.1, -70, -68.8].map((x, i) => ({ x, y: 2 + (i % 2) * .5, z: 147.03, r: .3 + (i % 3) * .06, facing: 0 })),
  { x: -72.2, y: 2.02, z: 147.63, r: .27, facing: 0 },
  ...[-73.2, -71.9, -70.4, -69].map((x, i) => ({ x, y: 2.35 - (i % 2) * .55, z: 153.57, r: .28 + ((i + 1) % 3) * .08, facing: Math.PI })),
  ...[148.2, 149.7, 151.2, 152.6].map((z, i) => ({ x: -74.37, y: 1.75 + (i % 2) * .7, z, r: .3 + (i % 2) * .1, facing: Math.PI / 2 })),
];
