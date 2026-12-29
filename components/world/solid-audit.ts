/**
 * The audit of what is solid and what must stay free, outdoors. Pure data, no React: tests/solid-free.spec.ts walks it.
 *
 * Both lists are made from the numbers the world is DRAWN from (the drawing code's own sizes, written next to each entry), not from
 * the colliders, so that a collider that is too big, too small or missing shows up. Adding a thing later is one line in
 * SOLID_SOURCES or FREE_SOURCES: the entrance trees, the porch cars, the observatory.
 */
import { FENCES, STREET_PIECES } from "./back-streets";
import { NORTH_PIECES, NORTH_YARDS } from "./north-row";
import { PIECES, pieceSize, YARDS } from "./terrace";
import { OLD_CARS, sizeOf } from "./old-cars";
import { STANDING_CARS as STANDING, STREET_CARS } from "./street-parking";
import { boulders, bridge, stones } from "./beauty-pond";
import { CITY } from "./city-forms";
import { ENTRANCE_HEDGES, ENTRANCE_TRUNKS, STEM } from "./entrance-avenue";
import { SEATS, standSpot } from "./hero-actions";
import { HILL_ROAD } from "./hill-road";
import { DECK, DECK_RAILS, OBSERVATORY, OBSERVATORY_BOXES, OBSERVATORY_DOOR } from "./observatory";
import { VISITOR_SIGN } from "./visitor-count";
import {
  AVENUE, AVENUE_LAMPS, AVENUE_WALL, BENCH_SPOTS, MEDIAN_LAMP, medianOpen, BUS_STOP, CAFE_KIOSK, CAFE_TABLES, CONTACT_BOOTH, FESTIVE_TREE, GATE, SIGNAL_POLES, SIGNPOSTS, insideHall, JOURNEY, LIGHTHOUSE, LOGGIA, MAKER_STREET, MAKER_LAMPS,
  PIER, PLACES, PLANTERS, PLAZA, PLAZA_LAMPS, PLINTH, PORTICO, POND, PROJECT_SLOTS, projectSpot, RING, ringCurve, SHOP, SHOPS, shopSpot, SKILLS, STEPS, WADE_RADIUS,
  BUILDINGS,
} from "./layout";
import { BANYAN, FITTINGS, HOUSES, LANES, QUARTER, QUARTER_BENCHES, QUARTER_LAMPS, solidsOf } from "./quarter";
import { PARKED } from "./traffic-drive-physics";
import { treeSpots } from "./tree-spots";
import { TOUR } from "./tour";

/** A drawn footprint on the ground: an oriented box (rotation about y as in three.js) or a disc. */
export type Shape = { kind: "box"; x: number; z: number; w: number; d: number; rot?: number } | { kind: "disc"; x: number; z: number; r: number };
export type Solid = {
  id: string; category: string; drawn: Shape;
  /** Why this entry is not measured against a drawn size (the size lives in a model file, or the shape is a known approximation). */
  exception?: string;
  /** Approaches to skip, as object-frame directions 0..3 = from -z, +z, -x, +x (a neighbour or a staircase stands there). */
  skip?: number[];
  /** Largest allowed overshoot (m) beyond the drawn edge, when a rotated box cannot be fitted by an axis-aligned one. */
  big?: number;
};
export type Free =
  | { id: string; category: string; kind: "line"; points: [number, number][]; car?: boolean; climb?: boolean }
  | { id: string; category: string; kind: "spot"; x: number; z: number; floor?: number; car?: boolean }
  /** A seat: where the sitter stands up, and that somebody can walk up to it from one of eight sides. */
  | { id: string; category: string; kind: "seat"; x: number; z: number; facing: number; stand: [number, number] };

export const box = (x: number, z: number, w: number, d: number, rot = 0): Shape => ({ kind: "box", x, z, w, d, rot });
export const disc = (x: number, z: number, r: number): Shape => ({ kind: "disc", x, z, r });

/** Signed distance from a point to the footprint: negative inside. */
export function sdf(s: Shape, x: number, z: number) {
  if (s.kind === "disc") return Math.hypot(x - s.x, z - s.z) - s.r;
  const a = s.rot ?? 0, dx = x - s.x, dz = z - s.z, lx = dx * Math.cos(a) - dz * Math.sin(a), lz = dx * Math.sin(a) + dz * Math.cos(a);
  const qx = Math.abs(lx) - s.w / 2, qz = Math.abs(lz) - s.d / 2;
  return Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qz), 0);
}
/** The four directions to push a body at the footprint from, as unit vectors towards its centre, in the object's own frame. */
export function approaches(s: Shape): { dir: [number, number]; reach: number }[] {
  if (s.kind === "disc") return [[0, 1], [0, -1], [1, 0], [-1, 0]].map(([dx, dz]) => ({ dir: [dx, dz] as [number, number], reach: s.r }));
  const a = s.rot ?? 0, c = Math.cos(a), si = Math.sin(a);
  // Local +z axis in the world is (sin a, cos a), local +x is (cos a, -sin a).
  const zx = si, zz = c, xx = c, xz = -si;
  return [
    { dir: [zx, zz], reach: s.d / 2 }, { dir: [-zx, -zz], reach: s.d / 2 }, { dir: [xx, xz], reach: s.w / 2 }, { dir: [-xx, -xz], reach: s.w / 2 },
  ];
}
export const insideShape = (s: Shape, x: number, z: number, by = 0) => sdf(s, x, z) < -by;

export type Resolve = (x: number, z: number, radius: number) => [number, number];
/** What a body of this radius meets at one face centre: how far beyond the drawn edge it is stopped. */
export type Stop = { /** Metres beyond the drawn edge (negative: inside it); -Infinity when nothing stops it. */ offset: number; at: [number, number]; /** Another solid stands right there, so the number is not this one's alone. */ crowded: boolean } | null;
/**
 * Slides a body inwards along the line through the middle of a face and finds where the layout first pushes it back. Null when the
 * line is blocked before it reaches the face (a neighbour is in the way). `others` are the other solids, to tell a crowded face.
 */
export function measure(s: Solid, radius: number, resolve: Resolve, others: readonly Solid[] = []): Stop[] {
  return approaches(s.drawn).map(({ dir, reach }, side) => {
    if (s.skip?.includes(side)) return null;
    const at = (e: number): [number, number] => [s.drawn.x - dir[0] * (reach + e), s.drawn.z - dir[1] * (reach + e)];
    const moved = (e: number) => { const [x, z] = at(e), [rx, rz] = resolve(x, z, radius); return Math.hypot(rx - x, rz - z) > .004; };
    if (moved(radius + 1)) return null;
    let free = radius + 1;
    for (let e = radius + 1; e > -reach + .02; e -= .02) { if (moved(e)) break; free = e; }
    const edge = at(free - .02);
    const crowded = others.some((o) => o !== s && sdf(o.drawn, edge[0], edge[1]) < radius + .45);
    if (free <= -reach + .05) return { offset: -Infinity, at: edge, crowded };
    return { offset: free - radius, at: edge, crowded };
  });
}

// ---------------------------------------------------------------------------------------------------------------------------------
// What is solid
// ---------------------------------------------------------------------------------------------------------------------------------

const one = (id: string, category: string, drawn: Shape, extra: Partial<Solid> = {}): Solid => ({ id, category, drawn, ...extra });

/** The house of a city block as drawn: the ground-floor wall parts (city-forms.ts) round their outline. */
function cityBlocks(): Solid[] {
  return BUILDINGS.map((b, i) => {
    const walls = CITY[i].parts.filter((p) => p.wall && p.y - p.h / 2 < 1);
    const x0 = Math.min(...walls.map((p) => p.x - p.w / 2)), x1 = Math.max(...walls.map((p) => p.x + p.w / 2));
    const z0 = Math.min(...walls.map((p) => p.z - p.d / 2)), z1 = Math.max(...walls.map((p) => p.z + p.d / 2));
    const covered = walls.reduce((sum, p) => sum + p.w * p.d, 0), outline = (x1 - x0) * (z1 - z0);
    const lit = covered < outline * .97;
    return one(`block-${i}`, "city block", box((x0 + x1) / 2, (z0 + z1) / 2, x1 - x0, z1 - z0), lit ? { exception: `outline of an L or stepped block: ${(outline - covered).toFixed(0)} m² of its box is open (inside the city, off the walks)` } : {});
  });
}

/** Trees: trunk radius as drawn by env-trees.tsx (the base of the tube: oak .3, pine .24, palm .22) times the tree's scale. */
function trees(): Solid[] {
  return treeSpots(false).filter((t) => t.kind !== "shrub").map((t, i) => one(`tree-${i}`, "tree trunk", disc(t.x, t.z, (t.kind === "oak" ? .3 : t.kind === "pine" ? .24 : .22) * t.s)));
}

/** The pole of each lamp: a cylinder .07 to .09 wide with a base up to .16. */
const POLE = .13;
function lamps(): Solid[] {
  const avenue = [] as [number, number][];
  for (const z of AVENUE_LAMPS) avenue.push([-7.5, z], [7.5, z]);
  const median = ringCurve(0).getSpacedPoints(360).slice(0, 360).flatMap((p, i) => i % 12 !== 0 || medianOpen(p.x, p.z, MEDIAN_LAMP) ? [] : [[p.x, p.z] as [number, number]]);
  const signals = SIGNAL_POLES.map(({ x, z }) => [x, z] as [number, number]);
  return [
    ...avenue.map(([x, z], i) => one(`avenue-lamp-${i}`, "lamp post", disc(x, z, POLE))),
    ...PLAZA_LAMPS.map((l, i) => one(`plaza-lamp-${i}`, "lamp post", disc(l.x, l.z, POLE))),
    ...median.map(([x, z], i) => one(`median-lamp-${i}`, "lamp post", disc(x, z, POLE))),
    ...MAKER_LAMPS.map((l, i) => one(`maker-lamp-${i}`, "lamp post", disc(l.x, l.z, POLE))),
    ...QUARTER_LAMPS.map((l, i) => one(`quarter-lamp-${i}`, "lamp post", disc(l.x, l.z, POLE))),
    ...signals.map(([x, z], i) => one(`signal-${i}`, "lamp post", disc(x, z, .1))),
  ];
}

export const SOLID_SOURCES: Record<string, () => Solid[]> = {
  // terrace.ts and north-row.ts: the steps and railings before each town house, and the furniture of their pavement.
  "town houses": () => [
    ...YARDS.map((y, i) => one(`yard-${i}`, "front yard", box(y.x, y.z, y.w, y.d))),
    ...PIECES.map((p, i) => one(`piece-${i}`, p.kind, box(p.x, p.z, ...pieceSize(p)))),
    ...NORTH_YARDS.map((y, i) => one(`north-yard-${i}`, "front yard", box(y.x, y.z, y.w, y.d))),
    ...NORTH_PIECES.map((p, i) => one(`north-piece-${i}`, p.kind, box(p.x, p.z, ...pieceSize(p)))),
  ],
  // back-streets.ts: the furniture of the lanes, and the wire fence of the ball court.
  "back streets": () => [
    ...STREET_PIECES.map((p, i) => one(`street-piece-${i}`, p.kind, box(p.x, p.z, ...pieceSize(p)))),
    ...FENCES.map((f, i) => one(`court-fence-${i}`, "court fence", box((f.minX + f.maxX) / 2, (f.minZ + f.maxZ) / 2, f.maxX - f.minX, f.maxZ - f.minZ))),
  ],
  // street-parking.ts: the cars along the kerbs, a hand narrower than their mirrors and rounded at the corners.
  "street cars": () => STANDING.map((c, i) => one(`street-car-${i}`, "parked car", box(c.x, c.z, STREET_CARS[c.model].width - .1, STREET_CARS[c.model].length - .3, c.heading))),
  // old-cars.ts: the same allowance.
  "old cars": () => OLD_CARS.map((c, i) => one(`old-car-${i}`, "parked car", box(c.x, c.z, sizeOf(c).width - .1, sizeOf(c).length - .3, c.heading))),
  "brook": () => [
    ...boulders.map((s,i) => one("pond-rock-"+i, "pond boulder", disc(s.x,s.z,s.radius))),
    ...[-1,1].map(side => one("brook-rail-"+side, "bridge rail", box(bridge.x,bridge.z+side*1.25,7.2,.16))),
  ],
  // city.tsx / env-buildings.tsx: the wall parts of every block.
  "city blocks": cityBlocks,
  // maker-street.tsx: the shop is boxAt(13, h, 9) with a .16 base course; the door step sticks out .6 at one low point.
  shops: () => SHOPS.map((s, i) => one(`shop-${i}`, "shop", box(s.x, s.z + (s.rotation ? 1 : -1) * SHOP.depth / 2, SHOP.width + .16, SHOP.depth + .16))),
  // maker-street.tsx: kiosk 5.4 x 3.4; tables are a .55 top with chairs .85 out, a chair is about .25 across.
  "cafe": () => [one("kiosk", "kiosk", box(CAFE_KIOSK.x, CAFE_KIOSK.z, CAFE_KIOSK.depth, CAFE_KIOSK.width)), ...CAFE_TABLES.map((t, i) => one(`cafe-table-${i}`, "cafe table", disc(t.x, t.z, 1.1)))],
  "maker gate": () => [-1, 1].map((s) => one(`street-gate-${s}`, "gate pier", box(MAKER_STREET.gate, MAKER_STREET.z + s * (MAKER_STREET.halfWidth - .4), .8, .8))),
  // climate.tsx: the base course of the clock tower is 6.2 wide.
  "clock tower": () => [one("clock-tower", "tower", box(42, 30, 6.2, 6.2))],
  // gate.tsx: piers have a 1.9 plinth; the two outer ones are 4.2 high and the inner ones 6 m. Fence: .5 wall, end post .8 at fenceTo.
  "estate gate": () => [
    ...GATE.piers.map((x, i) => one(`gate-pier-${i}`, "gate pier", box(x, GATE.z, 1.9, 1.9))),
    ...[-1, 1].map((k) => one(`gate-fence-${k}`, "fence", box(k * (GATE.piers[3] + .75 + GATE.fenceTo) / 2, GATE.z, GATE.fenceTo - GATE.piers[3] - .75, .5))),
    ...[-1, 1].map((k) => one(`gate-end-post-${k}`, "fence", box(k * GATE.fenceTo, GATE.z, .8, .8))),
    // The open leaves of the big gate, folded back along the drive: bars at x = +-(5 + .3), 4.4 m long from z - .9.
    ...[-1, 1].map((k) => one(`gate-leaf-${k}`, "gate leaf", box(k * (AVENUE.width / 2 + .3), GATE.z - .9 - 2.2, .08, 4.4))),
  ],
  // mansion-exterior-geo.ts: the stone rail round the plinth sits on its edge and is .5 thick, with a post .7 square at each end.
  plinth: () => {
    const { minX, maxX, minZ, maxZ } = PLINTH, F = STEPS.front, B = STEPS.back, W = STEPS.west;
    const run = (id: string, x0: number, z0: number, x1: number, z1: number) => one(id, "plinth rail", box((x0 + x1) / 2, (z0 + z1) / 2, Math.abs(x1 - x0) + (x0 === x1 ? .5 : .7), Math.abs(z1 - z0) + (z0 === z1 ? .5 : .7)));
    return [
      run("plinth-front-w", minX, maxZ, -F.half - 1.4, maxZ), run("plinth-front-e", F.half + 1.4, maxZ, maxX, maxZ),
      run("plinth-back-w", minX, minZ, -B.half, minZ), run("plinth-back-e", B.half, minZ, maxX, minZ),
      run("plinth-east", maxX, minZ, maxX, maxZ), run("plinth-west-n", minX, minZ, minX, W.at - W.half), run("plinth-west-s", minX, W.at + W.half, minX, maxZ),
      // Walls beside the front steps: 1.4 wide, the whole run.
      ...[-1, 1].map((k) => one(`step-wall-${k}`, "step wall", box(k * (F.half + .7), PLINTH.maxZ + F.run / 2, 1.4, F.run))),
    ];
  },
  // Portico columns: base block 2.3 square at z -1.8. Loggia: 1.8 square bases. Both carry the balcony so they stay solid.
  columns: () => [
    ...PORTICO.map((x, i) => one(`portico-${i}`, "column", box(x, -1.8, 2.3, 2.3), { big: .5 })),
    ...LOGGIA.x.flatMap((x) => [-x, x].map((at) => one(`loggia-${at}`, "column", box(at, LOGGIA.z, 1.8, 1.8)))),
  ],
  // city.tsx StreetFurniture, rotated a quarter turn: a bench about 1.0 x 2.6, a stone planter 1.9 x 3.2, both at |x| = 12.
  "street furniture": () => [-1, 1].flatMap((side) => [72, 88, 138, 160, 182, 204, 244].flatMap((z) => [
    one(`bench-${side}-${z}`, "bench", box(side * 12.25, z, 1.0, 2.6)), one(`planter-${side}-${z}`, "planter", box(side * 12, z - 4 * side, 1.9, 3.2)),
  ])),
  // people.tsx benches: 1.8 x .8, facing as given.
  "park benches": () => BENCH_SPOTS.map((b, i) => one(`park-bench-${i}`, "bench", box(b.x, b.z, 1.8, .8, b.facing))),
  // bus-stop.tsx: the back wall with the bench in front of it, two glass sides, and the pole of the sign.
  "bus stop": () => {
    const { x, z, width: w, depth: d, sign } = BUS_STOP;
    return [
      one("bus-stop-back", "kiosk", box(x, z + d / 2 - .29, w + .08, .66)),
      ...[-1, 1].map((k) => one(`bus-stop-side-${k}`, "kiosk", box(x + k * w / 2, z, .08, d + .08))),
      one("bus-stop-sign", "sign", disc(x - sign, z - d / 2, .045)),
    ];
  },
  // quarter.ts: benches 2.6 x .6, turned when they face sideways.
  "quarter benches": () => QUARTER_BENCHES.map((b, i) => { const turned = Math.abs(Math.sin(b.facing)) > .5; return one(`quarter-bench-${i}`, "bench", box(b.x, b.z, turned ? .6 : 2.6, turned ? 2.6 : .6)); }),
  fountain: () => [one("fountain", "fountain", disc(PLAZA.x, PLAZA.z, 7.7))],
  "ticket pavilion": () => [one("ticket-pavilion", "kiosk", box(-20, 13, 4.4, 3.6, .35))],
  // places.tsx: the kiosk base is 8.4 x 2, turned by pi/2 + .6 (west side) or -pi/2 - .6 (east side).
  "project boards": () => PROJECT_SLOTS.map((s, i) => one(`board-${i}`, "exhibit board", box(s.x, s.z, 8.4, 2, s.x < 0 ? Math.PI / 2 + .6 : -Math.PI / 2 - .6), { big: .5 })),
  // places.tsx: pillar r .9 at the base; sign 6 x .3 tilted so about 6 x 1; journey boards 6.4 x .3; booth 4.9 x 2.5; lighthouse base r 5.4.
  garden: () => [
    ...SKILLS.pillars.map((p, i) => one(`pillar-${i}`, "exhibit stand", disc(p.x, p.z, .9))),
    one("skills-sign", "sign", box(SKILLS.x, SKILLS.z + 10, 6, 1)),
    ...JOURNEY.stops.map((x, i) => one(`journey-${i}`, "exhibit board", box(x, JOURNEY.z, 6.4, .3), { big: .5 })),
    one("contact-booth", "kiosk", box(CONTACT_BOOTH.x, CONTACT_BOOTH.z - .1, 4.9, 2.5)),
    one("lighthouse", "lighthouse", disc(LIGHTHOUSE.x, LIGHTHOUSE.z, 5.4)),
  ],
  // terrain.tsx Pier: rails .1 wide on both sides of the deck, from the end of the avenue (z 238) to the end of the pier (z 300).
  "pier rails": () => [-1, 1].map((k) => one(`pier-rail-${k}`, "wall or fence", box(k * (PIER.width / 2 - .1), (AVENUE.to + PIER.to) / 2, .1, PIER.to - AVENUE.to))),
  "signposts": () => SIGNPOSTS.map((z, i) => one(`signpost-${i}`, "sign", box(11.5, z, .25, .25))),
  // The low hedge wall along the avenue is .5 wide and .88 high: a visitor cannot walk through it (no jump clears it).
  "avenue wall": () => AVENUE_WALL.stretches.map(([side, from, to], i) => one(`avenue-wall-${i}`, "wall or fence", box(side * AVENUE_WALL.x, (from + to) / 2, AVENUE_WALL.width, to - from))),
  // quarter.ts: houses (their ground blocks) and fittings; the rooms' walls are the same blocks, with doorways left open.
  "quarter houses": () => HOUSES.flatMap((h) => solidsOf(h).filter((s) => s.y0 < 2.2).map((s, i) => one(`${h.id}-${i}`, "quarter house", box((s.minX + s.maxX) / 2, (s.minZ + s.maxZ) / 2, s.maxX - s.minX, s.maxZ - s.minZ)))),
  "quarter fittings": () => FITTINGS.map((f) => one(f.id, "fitting", box((f.minX + f.maxX) / 2, (f.minZ + f.maxZ) / 2, f.maxX - f.minX, f.maxZ - f.minZ))),
  // festive.tsx: the fir stands in a pot of the full radius all year. terrain.tsx BeachFurniture: loungers 1.2 x 2.8 with the backrest, parasol poles .06 wide.
  "fir": () => [one("fir", "tree trunk", disc(FESTIVE_TREE.x, FESTIVE_TREE.z, FESTIVE_TREE.radius))],
  loungers: () => [-1, 1].flatMap((side) => [0, 1, 2].flatMap((i) => {
    const x = side * (18 + i * 12), z = 240 - i * 4, turn = .25 * side;
    return [one(`lounger-${side}-${i}`, "lounger", box(x - Math.sin(turn) * .2, z - Math.cos(turn) * .2, 1.2, 2.8, turn)), one(`parasol-${side}-${i}`, "lamp post", disc(x + 2, z, .08))];
  })),
  // The pond's deep middle: not drawn as a solid. It is the wading limit, like WADE_RADIUS for the sea (water is shallow at the rim).
  "pond deep": () => [one("pond-deep", "water limit", disc(POND.x, POND.z, POND.radius - 6), { exception: "wading limit, as designed" })],
  banyan: () => [one("banyan-seat", "tree trunk", disc(BANYAN.x, BANYAN.z, BANYAN.seat))],
  planters: () => PLANTERS.map((p, i) => one(`festive-planter-${i}`, "planter", disc(p.x, p.z, p.radius))),
  trees,
  lamps,
  // observatory-view.tsx: the deck's rails are .12 thick with a gap on the west side, two short ones close the strip behind the drum, and
  // its four benches are 1.6 x .6. The drum is a
  // ring wall from 4.5 to 5.2 m, open for 1.9 m at the door on its south side: 36 pieces of it, each turned to face outwards.
  observatory: () => {
    const { x, z, radius, inner, door } = OBSERVATORY, mid = (radius + inner) / 2, jamb = Math.asin(door.width / 2 / radius), step = (Math.PI * 2 - jamb * 2) / 36;
    return [
      ...OBSERVATORY_BOXES.map((b, i) => one(`deck-${i}`, i < DECK_RAILS.length ? "fence" : "bench", box((b.minX + b.maxX) / 2, (b.minZ + b.maxZ) / 2, b.maxX - b.minX, b.maxZ - b.minZ))),
      ...Array.from({ length: 36 }, (_, k) => { const a = door.a + jamb + (k + .5) * step; return one(`drum-${k}`, "building", box(x + Math.sin(a) * mid, z + Math.cos(a) * mid, step * mid, radius - inner, a)); }),
    ];
  },
  // entrance-avenue-view.tsx: fourteen pleached limes with stems .22 in radius (their screens begin 2.2 m up, so one walks
  // under them), and a clipped hedge .9 deep behind the estate fence on both sides.
  "royal entrance": () => [
    ...ENTRANCE_TRUNKS.map((t, i) => one(`lime-${i}`, "tree trunk", disc(t.x, t.z, STEM.radius))),
    ...ENTRANCE_HEDGES.map((b, i) => one(`entrance-hedge-${i}`, "hedge", box((b.minX + b.maxX) / 2, (b.minZ + b.maxZ) / 2, b.maxX - b.minX, b.maxZ - b.minZ))),
  ],
  // visitor-sign.tsx: the welcome sign inside the gate, a board on two posts.
  "welcome sign": () => [one("welcome-sign", "sign", disc(VISITOR_SIGN.x, VISITOR_SIGN.z, VISITOR_SIGN.radius))],
  // The models: the size of these is in the GLB, which a pure test cannot open. They are checked to be solid, not for their size.
  models: () => [
    ...[[-162 - .9, -12, 27.2, 45.6, "market hall and stalls"], [162, -16, 30, 30, "tower"], [160, 30, 18, 18, "office tower"], [-160, 34, 22, 26, "office"], [73, 49, 17, 12, "helicopter"], [92, 52, 14, 12, "vintage plane"],
      [-76, 57, 9, 8, "sculpture display"], [62, -22, 24, 22, "experiments pavilion"], [62, -86, 20, 17, "gallery house"], [87, -85, 16, 15, "loft display"]].map(([x, z, w, d, name]) =>
      one(`model-${name}`, "model", box(x as number, z as number, w as number, d as number), { exception: "size is in the model file" })),
  ],
};
/** Everything with a footprint that stops a walker. */
export const solids = () => Object.values(SOLID_SOURCES).flatMap((make) => make());

// ---------------------------------------------------------------------------------------------------------------------------------
// What must stay free
// ---------------------------------------------------------------------------------------------------------------------------------

const polar = (angle: number, r: number): [number, number] => [Math.cos(angle) * r, Math.sin(angle) * r];
const line = (id: string, category: string, points: [number, number][], extra: { car?: boolean; climb?: boolean } = {}): Free => ({ id, category, kind: "line", points, ...extra });
const spot = (id: string, category: string, x: number, z: number, extra: { floor?: number; car?: boolean } = {}): Free => ({ id, category, kind: "spot", x, z, ...extra });
/** A line along the middle of a rectangle's longer side. */
const along = (r: { minX: number; maxX: number; minZ: number; maxZ: number }): [number, number][] => {
  const cx = (r.minX + r.maxX) / 2, cz = (r.minZ + r.maxZ) / 2;
  return r.maxX - r.minX >= r.maxZ - r.minZ ? [[r.minX + .6, cz], [r.maxX - .6, cz]] : [[cx, r.minZ + .6], [cx, r.maxZ - .6]];
};

export const FREE_SOURCES: Record<string, () => Free[]> = {
  "pond crossing": () => [
    line("brook-deck", "bridge", [[bridge.x-4,bridge.z],[bridge.x+4,bridge.z]], { climb:true }),
    ...stones.filter(s => s.height <= .7).map((s,i) => line("brook-step-"+i, "stone", [[s.x,s.z-.55],[s.x,s.z]], { climb:true })),
  ],
  // The estate gate: the carriageway between the inner piers and both footpath arches.
  gate: () => [
    line("gate-carriageway", "gate", [[0, 78], [0, 52]], { car: true }),
    ...[-1, 1].map((k) => line(`gate-footpath-${k}`, "gate", [[k * (GATE.piers[2] + GATE.piers[3]) / 2, 74], [k * (GATE.piers[2] + GATE.piers[3]) / 2, 50]])),
  ],
  // The avenue and its crossings.
  roads: () => {
    const lane = (offset: number) => ringCurve(offset).getSpacedPoints(240).map((p) => [p.x, p.z] as [number, number]);
    return [
      line("avenue-footway", "road", [[2, 64], [2, 236]]), line("avenue-lane-east", "road", [[2.5, 70], [2.5, 226]], { car: true }), line("avenue-lane-west", "road", [[-2.5, 226], [-2.5, 70]], { car: true }),
      line("ring-inner-lane", "road", lane(-3), { car: true }), line("ring-outer-lane", "road", lane(3), { car: true }),
      line("crossing-east", "road", [[3, 108], [11, 108]]), line("crossing-west", "road", [[-3, 108], [-11, 108]]),
      line("ring-crossing-north", "road", [[-3, RING.halfDepth + 1], [-3, RING.halfDepth - 3.5]]),
    ];
  },
  // Maker Street, Lantern Street and every lane of the quarter, the park and the hill trail's foot.
  streets: () => [
    line("maker-street", "path", [[3, MAKER_STREET.z], [MAKER_STREET.square.x - 4, MAKER_STREET.z]], { car: false }),
    line("lantern-street", "path", [[-6, QUARTER.street.z], [-90, QUARTER.street.z]], { car: true }),
    ...LANES.filter((l) => !["street", "square", "well-yard"].includes(l.id)).map((l) => line(`lane-${l.id}`, "path", along(l))),
    // The courtyard with the well: in by the gate, then west past the well (-54.6 to -51.4, z up to 143.8) and the bench.
    line("lane-well-yard", "path", [[-52.8, 154], [-52.8, 147], [-58, 146], [-58, 137]]),
    line("park-path", "path", [[-20, 40], [-40, 24], [-56, 6]]),
    line("plaza-ring", "plaza", Array.from({ length: 33 }, (_, i) => [PLAZA.x + Math.sin(i / 32 * Math.PI * 2) * 12, PLAZA.z + Math.cos(i / 32 * Math.PI * 2) * 12] as [number, number])),
    line("plaza-to-avenue", "plaza", [[0, 40], [0, 62]]), line("plaza-cross", "plaza", [[-26, 30], [-12, 30]]), line("plaza-cross-east", "plaza", [[12, 30], [26, 30]]),
    line("skills-garden", "path", [[-24, -60], [24, -60]]), line("journey-walk", "path", [[-100, -76], [-44, -76]]),
  ],
  // The three flights of steps up to the plinth, climbed and descended, and the terrace in front of the doors.
  steps: () => [
    line("front-steps-up", "steps", [[0, 12], [0, 0]], { climb: true }), line("front-steps-down", "steps", [[0, 0], [0, 12]], { climb: true }),
    line("back-steps-up", "steps", [[0, -60.5], [0, -53]], { climb: true }), line("back-steps-down", "steps", [[0, -53], [0, -60.5]], { climb: true }),
    // The west flight arrives on a strip 1.6 m wide between the rail and the house wall (x -48.4).
    line("west-steps-up", "steps", [[PLINTH.minX - STEPS.west.run - 3, STEPS.west.at], [PLINTH.minX + .95, STEPS.west.at]], { climb: true }),
    line("west-steps-down", "steps", [[PLINTH.minX + .95, STEPS.west.at], [PLINTH.minX - STEPS.west.run - 3, STEPS.west.at]], { climb: true }),
    // In front of the portico columns (z -2.95 to -.65) and behind the rail (z 1.75).
    line("plinth-terrace", "terrace", [[-40, .4], [40, .4]]),
  ],
  // The observatory: in by the gap in the deck's west rail, round the drum to the door on its south side and in to the telescope.
  // The road up the hill is for a car as well.
  observatory: () => [
    line("observatory-deck", "observatory", [[DECK.minX - 3, DECK.gap.z], [DECK.minX + 1.2, DECK.gap.z], [DECK.minX + 1.2, OBSERVATORY_DOOR.z + 1], [OBSERVATORY_DOOR.x, OBSERVATORY_DOOR.z + 1]]),
    line("observatory-door", "observatory", [[OBSERVATORY_DOOR.x, OBSERVATORY_DOOR.z + 1], [OBSERVATORY.x, OBSERVATORY.z + 2]]),
    line("hill-road", "road", HILL_ROAD.map((p) => [p.x, p.z] as [number, number]), { car: true }),
  ],
  // The pier, and the sea waded into up to WADE_RADIUS and out again; the beach.
  water: () => [
    line("pier-deck", "pier", [[0, 232], [0, 292]]),
    line("beach", "beach", [[-30, 243], [-100, 218]]),
    line("wade-out-south", "water", [polar(1.67, 240), polar(1.67, WADE_RADIUS - .6)]), line("wade-back-south", "water", [polar(1.67, WADE_RADIUS - .6), polar(1.67, 240)]),
    line("wade-out-east", "water", [polar(.25, 240), polar(.25, WADE_RADIUS - .6)]),
    line("wade-out-pond", "water", [[POND.x - POND.radius - 2, POND.z], [POND.x - POND.radius + 5, POND.z]]),
  ],
  // Quick-travel points, tour stops, the visitor's start, shop and board spots.
  places: () => [
    ...PLACES.filter((p) => !p.upper && !p.floor && !insideHall(p.position[0], p.position[1])).map((p) => spot(`place-${p.id}`, "quick travel", p.position[0], p.position[1])),
    ...TOUR.filter((t) => !insideHall(t.view.position[0], t.view.position[1]) && !t.view.upper && !t.view.floor).map((t, i) => spot(`tour-${i}`, "tour stop", t.view.position[0], t.view.position[1])),
    spot("start", "visitor start", 0, 88),
    ...SHOPS.map((s, i) => spot(`shop-window-${i}`, "shop door", shopSpot(s).x, shopSpot(s).z)),
    // maker-street.tsx: the door is 4.35 right of the shop's middle (looking at it), with a step .6 out; the front is local +z.
    ...SHOPS.map((s, i) => { const k = s.rotation ? -1 : 1; return spot(`shop-door-${i}`, "shop door", s.x + 4.35 * k, s.z + 1.3 * k); }),
    ...PROJECT_SLOTS.map((s, i) => spot(`board-spot-${i}`, "exhibit spot", projectSpot(s).x, projectSpot(s).z)),
    ...JOURNEY.stops.map((x, i) => spot(`journey-spot-${i}`, "exhibit spot", x, JOURNEY.z + 3)),
    ...SKILLS.pillars.map((p, i) => spot(`pillar-spot-${i}`, "exhibit spot", p.x + Math.sin(p.rotation) * 1.9, p.z + Math.cos(p.rotation) * 1.9)),
    spot("contact-spot", "exhibit spot", CONTACT_BOOTH.x, CONTACT_BOOTH.z - 5),
  ],
  // Every doorway of the quarter's rooms, walked through from the lane to the middle of the room.
  doorways: () => HOUSES.flatMap((h) => {
    const r = h.room;
    if (!r) return [];
    const mid = (r.from + r.to) / 2, [nx, nz] = { N: [0, -1], S: [0, 1], E: [1, 0], W: [-1, 0] }[r.door], face = { N: r.minZ, S: r.maxZ, E: r.maxX, W: r.minX }[r.door];
    const at = (d: number): [number, number] => nx ? [face + nx * d, mid] : [mid, face + nz * d];
    return [line(`doorway-${r.id}`, "doorway", [at(2.5), at(-1.8)])];
  }),
  // Every seat outdoors: where somebody stands up, and one way to walk up to it.
  seats: () => SEATS.filter((s) => !insideHall(s.x, s.z) && !s.floor).map((s, i): Free => ({ id: `seat-${i}`, category: "sit zone", kind: "seat", x: s.x, z: s.z, facing: s.facing, stand: standSpot(s) })),
  // The visitor's car: where it waits, and the spot beside it to get out.
  car: () => [spot("car-bay", "car bay", PARKED.x, PARKED.z, { car: true }), line("car-bay-to-avenue", "car bay", [[PARKED.x, PARKED.z], [PARKED.x, 94], [-2.5, 92]], { car: true })],
  // Christmas market aisles between the huts and the fir (only in season, but the lines are checked with the huts in place).
  market: () => [
    ...[100.5, 113.5].map((deg) => { const a = deg * Math.PI / 180; return line(`market-aisle-${deg}`, "market aisle", [[PLAZA.x + Math.sin(a) * (PLAZA.radius - 4), PLAZA.z + Math.cos(a) * (PLAZA.radius - 4)], [PLAZA.x + Math.sin(a) * (PLAZA.radius + 8), PLAZA.z + Math.cos(a) * (PLAZA.radius + 8)]]); }),
    spot("fir-approach", "market aisle", FESTIVE_TREE.x - FESTIVE_TREE.radius - .8, FESTIVE_TREE.z),
  ],
};
export const frees = () => Object.values(FREE_SOURCES).flatMap((make) => make());
