/**
 * Audit of what is solid and what is free inside the mansion, on its roof, balconies and terrace. Pure data, so a test can run it in Node
 * (tests/solid-free-indoor.spec.ts). Every entry is built from the same data the rooms are drawn from, and carries the footprint that is
 * DRAWN, so the test can compare it with what actually stops a walker.
 *
 * To audit a new kind of thing, add one function to SOLID_SOURCES or FREE_SOURCES. Nothing else needs to change.
 */
import { SEATS } from "./hero-actions";
import { INDOOR_SITES } from "./people-indoor";
import { insideHall, PLACES } from "./layout";
import {
  COLLIDERS, DOORS, emptyFurniture, FRAMES, FRONT_DOORS, PEDESTALS, PLACED, propFootprint, RAILS, ROOF, ROOF_BENCHES, ROOMS, roomAt, room, SOLID_PROPS,
  STAIRS, TOWERS, WALLS, type Box,
} from "./mansion-derive";
import { floorY } from "./mansion-rooms";

/** A floor outline, turned: centre, half across, half deep, and the turn (0 means `hd` runs along z). Or a circle when `r` is set. */
export type Shape = { x: number; z: number; hw: number; hd: number; rot: number; r?: undefined } | { x: number; z: number; r: number; hw?: undefined; hd?: undefined; rot?: undefined };
/** Storeys: 0, 1, 2 are the floors, 3 is the roof deck. */
export const floorOf = (storey: number) => (storey >= 3 ? ROOF.y : floorY(storey));

export type SolidCat =
  | "wall" | "front-door-leaf" | "pedestal" | "empty-plinth" | "empty-bench" | "furniture" | "theatre-seat" | "stair-side" | "stair-wedge" | "rail"
  | "roof-balustrade" | "roof-pavilion" | "roof-drum" | "roof-tower" | "roof-bench";
export type Solid = {
  id: string; cat: SolidCat; storey: number; drawn: Shape;
  /** Boxes that stop a walker here, from COLLIDERS. */
  stops: Box[];
  /** The collider is allowed to be this much bigger than the drawn thing, with the reason (stair guards, approximated circles). */
  slack?: { extra: number; why: string };
};
export type FreeCat =
  | "doorway" | "front-doorway" | "stair-up" | "stair-down" | "landing" | "balcony" | "roof-access" | "seat" | "theatre-aisle" | "exhibit-stand"
  | "pedestal-stand" | "tour-stop" | "quick-travel" | "indoor-site";
export type Free = {
  id: string; cat: FreeCat; storey: number;
  /** A line to walk, end to end, in order (doors: from one metre before to one metre after). */
  line?: [number, number][];
  /** Or a spot to stand on (and, for exhibits, the thing it looks at). */
  spot?: [number, number]; look?: [number, number];
  /** A seat, for the sit test. */
  seat?: { x: number; z: number; facing: number; floor: number };
  /** Stairs: the flight, with its floor below and above. */
  stair?: { rect: [number, number, number, number]; dir: "n" | "s" | "e" | "w"; floor: number };
  /** Doors: the width of the opening. */
  width?: number;
};

const rect = (b: Box): Shape => ({ x: (b.minX + b.maxX) / 2, z: (b.minZ + b.maxZ) / 2, hw: (b.maxX - b.minX) / 2, hd: (b.maxZ - b.minZ) / 2, rot: 0 });
const box = (minX: number, minZ: number, maxX: number, maxZ: number): Box => ({ minX, maxX, minZ, maxZ });
const storeyOfFloor = (k: number) => Math.min(2, k);
/** The colliders of a storey that touch a footprint (the ones that are supposed to be it). */
export function stopsFor(storey: number, s: Shape, pad = .6): Box[] {
  const r = s.r ?? Math.hypot(s.hw!, s.hd!);
  return COLLIDERS[storey].filter((b) => b.maxX > s.x - r - pad && b.minX < s.x + r + pad && b.maxZ > s.z - r - pad && b.minZ < s.z + r + pad);
}

/* ------------------------------- solids ------------------------------ */
export const SOLID_SOURCES: Record<SolidCat, () => Solid[]> = {
  /** Wall runs between the doorways, exactly as the facade and the rooms draw them (thickness t, centred on the line). */
  wall: () => WALLS.flatMap((s, n) => {
    const out: Solid[] = [];
    let cur = s.a;
    const runs: [number, number][] = [];
    for (const d of [...s.doors].sort((p, q) => p.c - q.c)) { if (d.c - d.w / 2 > cur) runs.push([cur, d.c - d.w / 2]); cur = d.c + d.w / 2; }
    if (s.b > cur) runs.push([cur, s.b]);
    for (const [lo, hi] of runs) {
      const h = s.t / 2, drawn = s.axis === "x" ? box(lo, s.line - h, hi, s.line + h) : box(s.line - h, lo, s.line + h, hi);
      out.push({ id: `wall#${n}:${s.rooms.join("|")}@${s.line}[${lo.toFixed(1)},${hi.toFixed(1)}]`, cat: "wall", storey: storeyOfFloor(s.floor), drawn: rect(drawn), stops: [] });
    }
    return out;
  }),
  /** The leaves of the front doors stand open inside the entrance hall, a quarter turn from the opening. */
  "front-door-leaf": () => FRONT_DOORS.flatMap((d, i) => {
    const door = DOORS.find((o) => o.kind === "front" && o.axis === "x" && Math.abs(o.c - d.x) < .01)!, outward = door.seg.outward;
    return [-1, 1].map((side): Solid => {
      const edge = d.x + side * d.hinge, tip = d.z - outward * d.leaf;
      return { id: `leaf#${i}${side < 0 ? "w" : "e"}`, cat: "front-door-leaf", storey: 0, drawn: rect(box(Math.min(edge, edge + side * .25), Math.min(d.z, tip), Math.max(edge, edge + side * .25), Math.max(d.z, tip))), stops: [] };
    });
  }),
  /** Marble stand: 0.94 m trim at the foot. */
  pedestal: () => PEDESTALS.map((p, i) => ({ id: `pedestal#${i}:${p.object}`, cat: "pedestal" as const, storey: storeyOfFloor(p.floor), drawn: rect(box(p.x - .47, p.z - .47, p.x + .47, p.z + .47)), stops: [] })),
  /** "Space for new work": plinths 1.14 m at the foot and velvet benches, as mansion-room-geo draws them. */
  "empty-plinth": () => ROOMS.filter((r) => r.empty).flatMap((r) => emptyFurniture(r).filter((e) => e.kind === "plinth").map((e, i): Solid => ({ id: `${r.id}:plinth${i}`, cat: "empty-plinth", storey: storeyOfFloor(r.floor), drawn: rect(box(e.x - .57, e.z - .57, e.x + .57, e.z + .57)), stops: [] }))),
  "empty-bench": () => ROOMS.filter((r) => r.empty).flatMap((r) => emptyFurniture(r).filter((e) => e.kind === "bench").map((e, i): Solid => ({ id: `${r.id}:bench${i}`, cat: "empty-bench", storey: storeyOfFloor(r.floor), drawn: rect(box(e.x - e.w / 2, e.z - e.d / 2, e.x + e.w / 2, e.z + e.d / 2)), stops: [] }))),
  /** Sofas, armchairs, tables, shelves, cabinets, beds, plants and the rest, at the size of the model that is drawn. */
  furniture: () => PLACED.filter((p) => !p.y && SOLID_PROPS.has(p.m) && !(p.room === "theatre" && p.m === "armchair")).flatMap((p, i) => {
    const f = propFootprint(p);
    return f ? [{ id: `${p.room}:${p.m}#${i}`, cat: "furniture" as const, storey: storeyOfFloor(p.floor), drawn: { x: f.x, z: f.z, hw: f.hw, hd: f.hd, rot: f.rot }, stops: [] }] : [];
  }),
  "theatre-seat": () => PLACED.filter((p) => p.room === "theatre" && p.m === "armchair").map((p, i) => {
    const f = propFootprint(p)!;
    return { id: `theatre:seat#${i}`, cat: "theatre-seat" as const, storey: 0, drawn: { x: f.x, z: f.z, hw: f.hw, hd: f.hd, rot: f.rot }, stops: [] };
  }),
  /** The plaster sides of a flight (0.2 m, inside the ramp's edge, with the hand rail on top). */
  "stair-side": () => STAIRS.flatMap((st) => {
    const [x0, z0, x1, z1] = st.rect, along = st.dir === "n" || st.dir === "s";
    const sides = along ? [box(x0, z0, x0 + .2, z1), box(x1 - .2, z0, x1, z1)] : [box(x0, z0, x1, z0 + .2), box(x0, z1 - .2, x1, z1)];
    return [st.floor, st.floor + 1].flatMap((k) => sides.map((b, i): Solid => ({ id: `${st.id}:side${i}@${k}`, cat: "stair-side", storey: storeyOfFloor(k), drawn: rect(b), stops: [] })));
  }),
  /** Flights that start on the ground floor are solid masonry underneath: the wall at the high end, where the ramp is too high to step on. */
  "stair-wedge": () => STAIRS.filter((st) => st.floor === 0).map((st): Solid => {
    const [x0, z0, x1, z1] = st.rect;
    const face = st.dir === "n" ? box(x0, z0, x1, z0 + .1) : st.dir === "s" ? box(x0, z1 - .1, x1, z1) : st.dir === "e" ? box(x1 - .1, z0, x1, z1) : box(x0, z0, x0 + .1, z1);
    return { id: `${st.id}:wedge`, cat: "stair-wedge", storey: 0, drawn: rect(face), stops: [] };
  }),
  /** Balustrades of landings and the terrace: a gilded rail on a 0.22 m foot. */
  rail: () => RAILS.map((rl, i): Solid => ({
    id: `rail#${i}:${rl.room}`, cat: "rail", storey: storeyOfFloor(rl.floor),
    drawn: rect(rl.axis === "x" ? box(rl.a, rl.line - .11, rl.b, rl.line + .11) : box(rl.line - .11, rl.a, rl.line + .11, rl.b)), stops: [],
  })),
  /** The roof's stone balustrade stands outside the deck's edge (mansion-exterior-geo: 1.3 m deep at the foot). */
  "roof-balustrade": () => [
    box(-49.7, -51.7, 49.7, -50.4), box(-49.7, -5.6, 49.7, -4.3), box(-49.7, -51.7, -48.4, -4.3), box(48.4, -51.7, 49.7, -4.3),
  ].map((b, i): Solid => ({ id: `roof-balustrade#${i}`, cat: "roof-balustrade", storey: 3, drawn: rect(b), stops: [] })),
  /** The pavilion over the spiral stair: 3.1 m square, with its cap 3.6 m. */
  "roof-pavilion": () => [{ id: "roof-pavilion", cat: "roof-pavilion" as const, storey: 3, drawn: rect(box(ROOF.stair.x - 1.55, ROOF.stair.z - 1.55, ROOF.stair.x + 1.55, ROOF.stair.z + 1.55)), stops: [] }],
  /** The drum of the rotunda dome (radius 9.3 at the foot, 9.4 at the gilded ring). The collider is thirty-six slices, whose corners stand up to 0.2 m out. */
  "roof-drum": () => [{ id: "roof-drum", cat: "roof-drum" as const, storey: 3, drawn: { x: 0, z: -41, r: 9.3 }, stops: [], slack: { extra: .25, why: "thirty-six slices stand in for a circle" } }],
  "roof-tower": () => TOWERS.at.map(([x, z], i): Solid => ({ id: `roof-tower#${i}`, cat: "roof-tower", storey: 3, drawn: rect(box(x - TOWERS.half, z - TOWERS.half, x + TOWERS.half, z + TOWERS.half)), stops: [] })),
  /** Three stone benches on the roof, looking out over the front: a 2.2 m seat on two 0.5 m feet. */
  "roof-bench": () => ROOF_BENCHES.map((b, i): Solid => ({ id: `roof-bench#${i}`, cat: "roof-bench", storey: 3, drawn: rect(box(b.x - 1.1, b.z - .3, b.x + 1.1, b.z + .3)), stops: [] })),
};

/* -------------------------------- frees ------------------------------ */
const OUT = 1;
export const FREE_SOURCES: Record<FreeCat, () => Free[]> = {
  /** A line across every doorway, from a metre before to a metre after, both ways (the test walks it once each way). */
  doorway: () => DOORS.filter((d) => d.kind !== "front").map((d, i) => {
    const half = d.seg.t / 2 + OUT;
    const line: [number, number][] = d.axis === "x" ? [[d.c, d.line - half], [d.c, d.line + half]] : [[d.line - half, d.c], [d.line + half, d.c]];
    return { id: `door#${i}:${d.room}>${d.to}`, cat: "doorway" as const, storey: storeyOfFloor(d.floor), line, width: d.w };
  }),
  "front-doorway": () => DOORS.filter((d) => d.kind === "front").map((d, i) => {
    const half = d.seg.t / 2 + OUT + 3;
    const line: [number, number][] = [[d.c, d.line - half], [d.c, d.line + half]];
    return { id: `front-door#${i}`, cat: "front-doorway" as const, storey: 0, line, width: d.w };
  }),
  "stair-up": () => STAIRS.map((st) => ({ id: `${st.id}:up`, cat: "stair-up" as const, storey: storeyOfFloor(st.floor), stair: { rect: st.rect, dir: st.dir, floor: st.floor } })),
  "stair-down": () => STAIRS.map((st) => ({ id: `${st.id}:down`, cat: "stair-down" as const, storey: storeyOfFloor(st.floor + 1), stair: { rect: st.rect, dir: st.dir, floor: st.floor } })),
  /** Along every landing from end to end, on the side of its balustrade that stays clear of the plant at its middle. */
  landing: () => ROOMS.filter((r) => r.parent).map((r) => {
    const [x0, z0, x1, z1] = r.bounds, deep = z1 - z0, z = deep > 3 ? z0 + deep * .22 : (z0 + z1) / 2;
    return { id: `landing:${r.id}`, cat: "landing" as const, storey: storeyOfFloor(r.floor), line: [[x0 + 2, z], [x1 - 2, z]] as [number, number][] };
  }),
  /** Out on to the terrace through the salon's double door and along its balustrade. */
  balcony: () => ROOMS.filter((r) => r.open && !r.parent).map((r) => {
    const [x0, z0, x1, z1] = r.bounds, cz = (z0 + z1) / 2;
    // The plants stand at the ends, 2.5 m in: the walk stops short of them.
    return { id: `balcony:${r.id}`, cat: "balcony" as const, storey: storeyOfFloor(r.floor), line: [[0, z1 - 3.4], [0, cz], [x0 + 4, cz], [x1 - 4, cz]] as [number, number][] };
  }),
  /** The roof: the door of the pavilion and the quick-travel spot. */
  "roof-access": () => [
    { id: "roof:pavilion-door", cat: "roof-access" as const, storey: 3, line: [[ROOF.door.x, ROOF.door.z + 1.2], [ROOF.door.x, ROOF.door.z]] as [number, number][] },
    { id: "roof:benches", cat: "roof-access" as const, storey: 3, line: [[-12, -9.5], [12, -9.5]] as [number, number][] },
    { id: "roof:west-of-the-dome", cat: "roof-access" as const, storey: 3, line: [[-20, -9.5], [-20, -41], [-20, -48.5]] as [number, number][] },
    { id: "roof:east-of-the-dome", cat: "roof-access" as const, storey: 3, line: [[20, -9.5], [20, -41], [20, -48.5]] as [number, number][] },
  ],
  /** Every seat visitors can take indoors (what SEATS holds): the sit test approaches it, sits and stands up. */
  seat: () => SEATS.filter((s) => s.floor !== undefined && s.floor >= 3).map((s, i) => ({
    id: `seat#${i}:${roomAt(s.x, s.z, s.floor! + .1)?.id ?? "roof"}`, cat: "seat" as const, storey: s.floor! >= ROOF.y - .5 ? 3 : Math.round((s.floor! - 3) / 8), seat: s as { x: number; z: number; facing: number; floor: number },
  })),
  /** The aisles of the theatre: between the rows, and down the side to the screen. */
  "theatre-aisle": () => {
    const [x0, z0, x1, z1] = room("theatre").bounds, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    return [
      { id: "theatre:row-aisle-a", line: [[cx - 11.5, cz - 1.5], [cx - .2, cz - 1.5]] }, { id: "theatre:row-aisle-b", line: [[cx - 11.5, cz + 1.5], [cx - .2, cz + 1.5]] },
      { id: "theatre:between-seats", line: [[cx - 8.5, cz - 6], [cx - 8.5, cz + 6]] }, { id: "theatre:front-of-screen", line: [[cx + 1.8, cz - 7], [cx + 1.8, cz + 7]] },
      { id: "theatre:back", line: [[cx - 10.95, cz - 7], [cx - 10.95, cz + 7]] },
    ].map((a) => ({ ...a, cat: "theatre-aisle" as const, storey: 0, line: a.line as [number, number][] }));
  },
  /** Where a visitor stands to see each picture (FRAMES.view), looking at it. */
  "exhibit-stand": () => FRAMES.map((f) => ({ id: `view:${f.id}:${f.exhibit.kind}`, cat: "exhibit-stand" as const, storey: storeyOfFloor(f.floor), spot: f.view, look: [f.x, f.z] as [number, number] })),
  /** A free place within the prompt's reach of each pedestal (places.tsx: 2.8 m), with the pedestal in sight. */
  "pedestal-stand": () => PEDESTALS.map((p, i) => ({ id: `pedestal-view#${i}:${p.object}`, cat: "pedestal-stand" as const, storey: storeyOfFloor(p.floor), spot: [p.x, p.z] as [number, number], look: [p.x, p.z] as [number, number] })),
  /** Quick-travel spots in the mansion (PLACES whose spot is inside the hall). */
  "quick-travel": () => PLACES.filter((p) => insideHall(p.position[0], p.position[1], p.floor ?? 3) && p.id !== "rooftop").map((p) => ({ id: `place:${p.id}`, cat: "quick-travel" as const, storey: p.floor === undefined ? 0 : Math.round((p.floor - 3) / 8), spot: p.position })),
  /** The places where indoor people stand: chats, looks and nodes. */
  "indoor-site": () => INDOOR_SITES.flatMap((s) => [
    ...s.chats.flatMap((c, i) => [{ id: `${s.id}:chat${i}a`, spot: c.a }, { id: `${s.id}:chat${i}b`, spot: c.b }]),
    ...s.looks.map((l, i) => ({ id: `${s.id}:look${i}`, spot: [l.x, l.z] as [number, number] })),
  ].map((e) => ({ ...e, cat: "indoor-site" as const, storey: Math.round((s.indoor.floor - 3) / 8), spot: e.spot as [number, number] }))),
  /** Tour stops inside: filled by the test from the tour (it imports content), see TOUR_STOPS. */
  "tour-stop": () => [],
};
export const allSolids = (): Solid[] => (Object.keys(SOLID_SOURCES) as SolidCat[]).flatMap((k) => SOLID_SOURCES[k]());
export const allFrees = (): Free[] => (Object.keys(FREE_SOURCES) as FreeCat[]).flatMap((k) => FREE_SOURCES[k]());

/* -------------------------------- geometry --------------------------- */
/** Distance from a point to a shape's edge; negative inside. */
export function shapeGap(s: Shape, x: number, z: number): number {
  if (s.r !== undefined) return Math.hypot(x - s.x, z - s.z) - s.r;
  // Into the shape's own axes: u across, v deep (towards its front: (sin rot, cos rot)).
  const dx = x - s.x, dz = z - s.z, cu = Math.cos(s.rot!), su = Math.sin(s.rot!);
  const u = dx * cu - dz * su, v = dx * su + dz * cu;
  const qu = Math.abs(u) - s.hw!, qv = Math.abs(v) - s.hd!;
  return Math.hypot(Math.max(qu, 0), Math.max(qv, 0)) + Math.min(Math.max(qu, qv), 0);
}
/** Points one `dist` from the outline's middle on each of four sides, facing the shape. */
export function approaches(s: Shape, dist: number): { from: [number, number]; to: [number, number] }[] {
  const out: { from: [number, number]; to: [number, number] }[] = [];
  const r = s.r ?? 0;
  for (const k of [0, 1, 2, 3]) {
    const a = k * Math.PI / 2;
    // Directions are in the world, not the shape's own axes: the test is about what a walker meets.
    const dx = Math.sin(a), dz = Math.cos(a);
    const reach = s.r !== undefined ? r : Math.abs(dx) * (Math.abs(Math.cos(s.rot!)) * s.hw! + Math.abs(Math.sin(s.rot!)) * s.hd!) + Math.abs(dz) * (Math.abs(Math.sin(s.rot!)) * s.hw! + Math.abs(Math.cos(s.rot!)) * s.hd!);
    out.push({ from: [s.x + dx * (reach + dist), s.z + dz * (reach + dist)], to: [s.x, s.z] });
  }
  return out;
}
/** Whether a straight line between two points on a storey crosses a wall that has no doorway or window there. */
export function wallBetween(a: [number, number], b: [number, number], storey: number): boolean {
  for (const w of WALLS) {
    if (w.floor !== storey) continue;
    const [fa, ta, fl, tl] = w.axis === "x" ? [a[0], b[0], a[1], b[1]] : [a[1], b[1], a[0], b[0]];
    if ((fl - w.line) * (tl - w.line) >= 0) continue;
    const at = fa + (ta - fa) * (w.line - fl) / (tl - fl);
    if (at < w.a - .01 || at > w.b + .01) continue;
    if (![...w.doors].some((o) => Math.abs(at - o.c) < o.w / 2)) return true;
  }
  return false;
}
