// The Lantern Quarter: an old town of narrow streets west of Project Avenue. This file is its plan, in metres: where people walk,
// where the houses stand, which of them can be entered, and what is hidden inside. quarter-build.ts turns it into geometry.
// No imports from layout.ts, which reads the walls from here.

export type Rect = { minX: number; maxX: number; minZ: number; maxZ: number };
const rect = (x0: number, z0: number, x1: number, z1: number): Rect => ({ minX: Math.min(x0, x1), maxX: Math.max(x0, x1), minZ: Math.min(z0, z1), maxZ: Math.max(z0, z1) });
const within = (r: Rect, x: number, z: number, by = 0) => x > r.minX + by && x < r.maxX - by && z > r.minZ + by && z < r.maxZ - by;

/** Lantern Street runs west from the avenue to the banyan square. */
export const QUARTER = { x: -60, z: 168, street: { z: 172, half: 4, from: -8, to: -94 }, square: { x: -103, z: 172, radius: 9 }, gate: -23 } as const;

/** Everything paved, and free to walk. */
export const LANES: (Rect & { id: string })[] = Object.entries({
  street: rect(-94, 168, -8, 176),
  square: rect(-112, 162, -94, 182),
  "north-alley": rect(-41.2, 124, -38, 168),
  "weavers-lane": rect(-67.2, 154.4, -41.2, 158),
  "arch-alley": rect(-67.2, 140, -64, 168),
  "well-yard": rect(-61, 134, -45, 150.4),
  "well-gate": rect(-54, 150.4, -51.6, 154.4),
  "back-lane": rect(-83.4, 140, -64, 143.4),
  "washing-alley": rect(-83.4, 140, -80.2, 168),
  "umbrella-alley": rect(-53.2, 176, -50, 214),
  "south-alley": rect(-81.2, 176, -78, 210),
  "cinema-yard": rect(-76, 189.6, -57, 203),
  "cinema-gate-east": rect(-57, 194, -53.2, 197),
  "cinema-gate-west": rect(-78, 196, -76, 198.6),
  "potters-lane": rect(-50, 188, -24, 191.4),
}).map(([id, r]) => ({ id, ...r }));

/** Sides are named by where they face: S is +z, E is +x. */
export type Side = "N" | "S" | "E" | "W";
/** A room to walk into: the space inside, and a doorway in one wall. */
export type Room = Rect & { id: string; door: Side; from: number; to: number };
export type House = Rect & { id: string; h: number; color: string; roof: "flat" | "tile" | "none"; /** Starts this high: it bridges a lane. */ over?: number; room?: Room; /** The street side with a shop front, and which sign hangs there. */ shop?: { side: Side; sign: number } };
/** Ceiling height of the rooms (m), and how high a doorway is. */
export const ROOM_H = 3.5, DOOR_H = 2.7;

const LIME = "#efe6d2", OCHRE = "#e0a94f", ROSE = "#d98f7c", TEAL = "#6fa9a4", SKY = "#93b7cf", MINT = "#a9c49a", CLAY = "#c97b55", CREAM = "#f3dcb0", PLUM = "#a98aa8";
type Extra = Partial<Pick<House, "over" | "room" | "shop">>;
const house = (id: string, x0: number, z0: number, x1: number, z1: number, h: number, color: string, roof: House["roof"] = "flat", extra: Extra = {}): House => ({ id, ...rect(x0, z0, x1, z1), h, color, roof, ...extra });

export const HOUSES: House[] = [
  // North side of the street.
  house("flowers", -38, 158, -26, 168, 9.6, ROSE, "flat", { shop: { side: "S", sign: 0 } }),
  house("sweets", -52.6, 158, -41.2, 168, 8.4, OCHRE, "tile", { shop: { side: "S", sign: 1 } }),
  house("chai", -64, 158, -52.6, 168, 11, TEAL, "flat", { room: { id: "chai", ...rect(-62.8, 161.6, -53.8, 167.6), door: "S", from: -61.6, to: -55 } }),
  house("bridge", -67.2, 160, -64, 168, 8.2, LIME, "tile", { over: 4.4 }),
  house("textiles", -80.2, 158, -67.2, 168, 9.4, SKY, "flat", { shop: { side: "S", sign: 3 } }),
  house("music", -93.6, 156, -83.4, 168, 10.6, CREAM, "tile", { shop: { side: "S", sign: 4 } }),
  // Behind them, round the courtyard with the well.
  house("north-1", -38, 148, -26, 158, 7.4, CREAM, "tile"), house("north-2", -38, 137, -26, 148, 9, MINT),
  house("yard-east", -45, 134, -41.2, 154.4, 6.4, CLAY, "tile"),
  house("yard-south-1", -51.6, 150.4, -45, 154.4, 5.6, LIME), house("yard-south-2", -61, 150.4, -54, 154.4, 6.2, ROSE, "tile"),
  house("yard-west", -64, 134, -61, 154.4, 7, OCHRE),
  house("yard-north-1", -53, 126, -41.2, 134, 9.2, SKY), house("yard-north-2", -64, 126, -53, 134, 7.6, PLUM, "tile"),
  house("clocks", -80.2, 143.4, -67.2, 158, 7.8, CLAY, "flat", { room: { id: "clocks", ...rect(-74.4, 147, -67.6, 153.6), door: "E", from: 149.2, to: 151.4 } }),
  house("games", -73, 129, -64, 140, 7.2, TEAL, "flat", { room: { id: "games", ...rect(-72.2, 132, -64.8, 139.6), door: "S", from: -69.8, to: -67.4 } }),
  house("north-3", -85, 130, -73, 140, 8.4, LIME, "tile"), house("north-4", -93.6, 140, -83.4, 156, 7, MINT),
  // South side of the street.
  house("pottery", -38, 176, -26, 188, 8.8, MINT, "tile", { shop: { side: "N", sign: 5 } }),
  house("kites", -50, 176, -38, 188, 10.4, CREAM, "flat", { shop: { side: "N", sign: 6 } }),
  house("books", -64.6, 176, -53.2, 189.6, 8.2, PLUM, "tile", { room: { id: "books", ...rect(-62.4, 178.6, -53.6, 186.8), door: "E", from: 181.4, to: 184 } }),
  house("lamps", -78, 176, -64.6, 189.6, 11.4, LIME, "flat", { shop: { side: "N", sign: 8 } }),
  house("carpenter", -93.6, 176, -81.2, 188, 8.8, CLAY, "tile", { shop: { side: "N", sign: 9 } }),
  // Behind them, round the open-air cinema.
  house("south-1", -50, 191.4, -38, 204, 7, SKY, "tile"), house("south-2", -38, 191.4, -26, 202, 8.4, OCHRE),
  house("cinema-east-1", -57, 189.6, -53.2, 194, 5.8, ROSE), house("cinema-east-2", -57, 197, -53.2, 210, 6.8, TEAL, "tile"),
  house("cinema-south", -76, 203, -57, 211, 8.8, CREAM),
  house("wall-1", -78, 189.6, -76, 196, 3, LIME, "none"), house("wall-2", -78, 198.6, -76, 208, 3, LIME, "none"),
  house("south-3", -92, 188, -81.2, 202, 6.8, ROSE),
  // Either side of the square, which is open to the sea in the west.
  house("square-north", -108, 150, -95, 161, 8, SKY, "tile"), house("square-south", -107, 183.5, -95, 194, 7.4, OCHRE),
];

/** A house as solid blocks: one, or the walls round its room. `y0` and `y1` are heights. Geometry and collisions both use this. */
export type Solid = Rect & { y0: number; y1: number };
export function solidsOf(h: House): Solid[] {
  const block = (r: Rect, y0: number, y1: number): Solid => ({ minX: r.minX, maxX: r.maxX, minZ: r.minZ, maxZ: r.maxZ, y0, y1 });
  if (!h.room) return [block(h, h.over ?? 0, h.h)];
  const r = h.room, out: Solid[] = [block(h, ROOM_H, h.h)];
  const wall = (side: Side, w: Rect) => {
    if (r.door !== side) { out.push(block(w, 0, ROOM_H)); return; }
    const alongX = side === "N" || side === "S";
    out.push(
      block(alongX ? { ...w, maxX: r.from } : { ...w, maxZ: r.from }, 0, ROOM_H),
      block(alongX ? { ...w, minX: r.to } : { ...w, minZ: r.to }, 0, ROOM_H),
      block(alongX ? { ...w, minX: r.from, maxX: r.to } : { ...w, minZ: r.from, maxZ: r.to }, DOOR_H, ROOM_H),
    );
  };
  wall("W", rect(h.minX, h.minZ, r.minX, h.maxZ)); wall("E", rect(r.maxX, h.minZ, h.maxX, h.maxZ));
  wall("N", rect(r.minX, h.minZ, r.maxX, r.minZ)); wall("S", rect(r.minX, r.maxZ, r.maxX, h.maxZ));
  return out;
}

/** Furniture and street things people walk round. `h` is how high they reach. */
export const FITTINGS: (Rect & { id: string; h: number })[] = Object.entries({
  "gate-1": [-23.4, 167.6, -22.6, 168.4, 6], "gate-2": [-23.4, 175.6, -22.6, 176.4, 6],
  well: [-54.6, 140.6, -51.4, 143.8, 1.1], tulsi: [-47.6, 136.6, -46.4, 137.8, 1.3],
  "chai-counter": [-61.8, 163.6, -56.6, 164.5, 1.1], "chai-shelf": [-62.8, 161.6, -53.8, 162.1, 3],
  "book-shelf-n": [-62.4, 178.6, -55, 179.1, 3], "book-shelf-s": [-62.4, 186.3, -55, 186.8, 3], "book-shelf-w": [-62.4, 179.1, -61.9, 186.3, 3], "book-table": [-59.4, 181.7, -57.4, 183.7, .8],
  "clock-bench": [-74.4, 148.6, -73.4, 152, 1], "clock-tall": [-72.6, 147, -71.8, 147.6, 2.4],
  "game-1": [-72.2, 132.1, -71.2, 133.3, 1.9], "game-2": [-70.2, 132, -69, 133, 1.9], "game-3": [-68, 132, -66.8, 133, 1.9], "game-4": [-65.8, 134.6, -64.8, 135.8, 1.9],
  fruit: [-47.8, 169, -45.2, 170.4, 1.2], rickshaw: [-34.6, 173.6, -31.6, 175.2, 1.9],
  "flower-stand": [-36.6, 167.2, -30.6, 168, 1], "pots-1": [-46, 190.4, -42, 191.4, 1], "pots-2": [-34, 188, -30, 188.9, 1],
  projector: [-67.2, 192, -65.8, 193, 1.5],
}).map(([id, [x0, z0, x1, z1, h]]) => ({ id, ...rect(x0, z0, x1, z1), h }));

/** Stone benches: centre, and the way a sitter faces (0 is +z). */
export const QUARTER_BENCHES = [
  ...[-70.8, -62.2].flatMap((x) => [194.6, 197.2].map((z) => ({ x, z, facing: 0 }))),
  { x: -59.8, z: 140, facing: Math.PI / 2 }, { x: -46.2, z: 145, facing: -Math.PI / 2 },
  { x: -86, z: 169, facing: 0 }, { x: -73.6, z: 175, facing: Math.PI },
];
export const BENCH = { width: 2.6, depth: .6, height: .46 } as const;
/** The banyan in the square, on a round stone seat. */
export const BANYAN = { x: QUARTER.square.x, z: QUARTER.square.z, seat: 2.7 } as const;
const BANYAN_SEATS = [20, 100, 160, 250, 320].map((d) => { const a = d * Math.PI / 180; return { x: BANYAN.x + Math.sin(a) * (BANYAN.seat - .3), z: BANYAN.z + Math.cos(a) * (BANYAN.seat - .3), facing: a }; });
export const QUARTER_SEATS = [...QUARTER_BENCHES, ...BANYAN_SEATS].map((s) => ({ ...s, floor: 0 }));

const benchRect = (b: { x: number; z: number; facing: number }): Rect => {
  const turned = Math.abs(Math.sin(b.facing)) > .5, w = turned ? BENCH.depth : BENCH.width, d = turned ? BENCH.width : BENCH.depth;
  return rect(b.x - w / 2, b.z - d / 2, b.x + w / 2, b.z + d / 2);
};
/** Outlines nobody walks through. */
export const QUARTER_BOXES: Rect[] = [...HOUSES.flatMap(solidsOf).filter((s) => s.y0 < 2.2), ...FITTINGS, ...QUARTER_BENCHES.map(benchRect)]
  .map(({ minX, maxX, minZ, maxZ }) => ({ minX, maxX, minZ, maxZ }));
/** What hangs over people: ceilings, lintels and the house across the alley. Only the camera needs these. */
export const QUARTER_OVERHEAD: Solid[] = HOUSES.flatMap(solidsOf).filter((s) => s.y0 >= 2.2);

export const inQuarter = (x: number, z: number, by = 0) => x > -114 - by && x < -20 + by && z > 122 - by && z < 214 + by;
export const laneAt = (x: number, z: number) => LANES.find((l) => within(l, x, z))?.id;
export const roomIn = (x: number, z: number) => HOUSES.find((h) => h.room && within(h.room, x, z, -.4))?.room!.id;

/** Lamps on the street and the square: where they stand, and whether their arm reaches south. */
export const QUARTER_LAMPS = [[-26.6, 175.5, 0], [-52.6, 168.5, 1], [-64.6, 175.5, 0], [-93.8, 168.4, 1], [-95.6, 180.6, 0], [-53.6, 190.6, 1]].map(([x, z, north]) => ({ x, z, north: !!north }));

/** Whether somebody in a room looks out of its door in this direction. */
function seesOut(r: Room, x: number, z: number, dx: number, dz: number) {
  const [nx, nz] = { N: [0, -1], S: [0, 1], E: [1, 0], W: [-1, 0] }[r.door], ahead = dx * nx + dz * nz;
  if (ahead <= 0) return false;
  const line = { N: r.minZ, S: r.maxZ, E: r.maxX, W: r.minX }[r.door], t = Math.abs(line - (nx ? x : z)) / ahead, at = nx ? z + dz * t : x + dx * t;
  return at > r.from - .8 && at < r.to + .8;
}
/** True when the houses hide a block with this outline and height completely from somebody down in the lanes. */
export function hiddenByTown(x: number, y: number, z: number, block: Rect & { top: number }) {
  if (y > 5 || !inQuarter(x, z)) return false;
  const corners = [[block.minX, block.minZ], [block.maxX, block.minZ], [block.minX, block.maxZ], [block.maxX, block.maxZ]].map(([bx, bz]) => Math.atan2(bx - x, bz - z));
  // The block is far away on one side, so its angles never wrap round.
  const first = corners[0], turns = corners.map((a) => Math.atan2(Math.sin(a - first), Math.cos(a - first))), lo = Math.min(...turns), hi = Math.max(...turns);
  const near = Math.hypot(Math.max(block.minX - x, 0, x - block.maxX), Math.max(block.minZ - z, 0, z - block.maxZ)), rise = (block.top - y) / near, steps = Math.ceil((hi - lo) / .02);
  for (let k = 0; k <= steps; k++) {
    const a = first + lo + (hi - lo) * k / steps, dx = Math.sin(a), dz = Math.cos(a);
    const hidden = HOUSES.some((h) => {
      if (h.over) return false;
      if (within(h, x, z)) return !!h.room && !seesOut(h.room, x, z, dx, dz);
      const tx = [(h.minX - x) / dx, (h.maxX - x) / dx], tz = [(h.minZ - z) / dz, (h.maxZ - z) / dz], from = Math.max(Math.min(...tx), Math.min(...tz)), to = Math.min(Math.max(...tx), Math.max(...tz));
      return from > 0 && from < to && y + rise * from < h.h;
    });
    if (!hidden) return false;
  }
  return true;
}

/** Hidden places, found by walking into them. `at` is a spot to stand. */
export type Find = { id: string; title: string; text: string; at: [number, number]; area: Rect };
const lane = (id: string) => LANES.find((l) => l.id === id)!, room = (id: string) => HOUSES.find((h) => h.room?.id === id)!.room!;
export const FINDS: Find[] = [
  { id: "well", title: "The courtyard with the well", text: "A quiet corner behind the shops, and the cats know it.", at: [-53, 147], area: lane("well-yard") },
  { id: "clocks", title: "The clockmaker", text: "Every clock on these walls shows your own time.", at: [-70, 150.3], area: room("clocks") },
  { id: "games", title: "The games room", text: "Four machines, each with something Arvind built.", at: [-68.6, 136.5], area: room("games") },
  { id: "books", title: "The bookshop", text: "Arvind's skills, shelf by shelf.", at: [-56, 182.7], area: room("books") },
  { id: "cinema", title: "The open-air cinema", text: "Take a bench: the film is Arvind's work.", at: [-66.5, 195.8], area: lane("cinema-yard") },
];
export const findAt = (x: number, z: number) => FINDS.find((f) => within(f.area, x, z));

/** Shops and signs, in Telugu and English. The order is the one `shop.sign` uses. */
export const SIGNS: [telugu: string, english: string, back: string][] = [
  ["పూలు", "Flowers", "#7a2f45"], ["మిఠాయి", "Sweets", "#8a4a1c"], ["చాయ్", "Chai", "#1f4d47"], ["బట్టలు", "Textiles", "#27476a"], ["సంగీతం", "Music", "#6a3a1f"], ["కుండలు", "Pottery", "#3f5a35"],
  ["గాలిపటాలు", "Kites", "#8c3b2c"], ["పుస్తకాలు", "Books", "#4b3558"], ["దీపాలు", "Lamps", "#5a4a22"], ["వడ్రంగి", "Carpenter", "#59331f"], ["గడియారాలు", "Clocks", "#1d3440"], ["ఆటలు", "Games", "#2a2f55"],
  ["దీపాల వీధి", "Lantern Street", "#17232b"], ["సినిమా", "Open-air cinema", "#17232b"],
];
export const SIGN = { chai: 2, books: 7, clocks: 10, games: 11, street: 12, cinema: 13 } as const;
