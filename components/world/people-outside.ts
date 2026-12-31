// Life around the island beyond the plaza: people on the beach, the pier, the ring road, at the market, the café and the pond,
// joggers and families out for a walk. Pure data and maths like people-crowd.ts; tests/people-outside.spec.ts simulates it.
import { BANYAN, laneAt, QUARTER, QUARTER_BENCHES, QUARTER_SEATS } from "./quarter";
import { BUS_STOP, BUS_STOP_SEATS, CAFE_TABLES, FESTIVE_TREE, groundHeight, MARKET_HUTS, PIER, PLAZA, POND, RING, SEA_LEVEL, resolvePosition } from "./layout";
import { COURT } from "./back-streets";
import { HILLTOP } from "./hills";
import type { HumanGesture, Look, PersonId } from "./people-assets";
import { glanceUp } from "./people-cars";
import type { Nav } from "./nav";
import { errand, Trail, type Zone } from "./roam";
import { NEW_STREET_OUTINGS, NEW_STREET_POSED, NEW_STREET_SITES } from "./people-new-streets";
import type { Agent, Hazard, PlayerInfo, Pt, Site } from "./people-crowd";

/** What the renderer needs to know about anybody. */
export type Body = Pick<Agent, "id" | "person" | "outfit" | "x" | "z" | "heading" | "stride" | "gesture" | "sit" | "look" | "floor"> & { /** Both hands hold a book. */ holding?: boolean; /** Has a watering can: 0 level, 1 pouring. */ pour?: number; /** Left out of the picture just now (draw-budget.ts). */ gone?: boolean };
type Box = [x0: number, z0: number, x1: number, z1: number];
const cast = (list: [PersonId, number][]): Look[] => list.map(([person, outfit]) => ({ person, outfit }));

/* ---------------------------------------------------------------- strolling about */

export type OutsideSite = Site & { id: string; bounds: Box; people: number; phone: number; seed: number };
/** `looks` are [x, z, look x, look y, look z]. */
function area(id: string, bounds: Box, inZone: Site["inZone"], step: number, looks: number[][], chats: Pt[], people: number, phone: number, seed: number, who: [PersonId, number][]): OutsideSite {
  const [x0, z0, x1, z1] = bounds, nodes: Pt[] = [];
  for (let x = x0 + step / 2; x < x1; x += step) for (let z = z0 + Math.min(step, z1 - z0) / 2; z < z1; z += step) if (inZone(x, z)) nodes.push([x, z]);
  return {
    id, bounds, inZone, nodes, benches: false, people, phone, seed,
    looks: looks.map(([x, z, lx, ly, lz]) => ({ x, z, look: { x: lx, y: ly, z: lz } })),
    chats: chats.map(([x, z]) => ({ a: [x - .55, z] as Pt, b: [x + .55, z] as Pt })),
    spawn: [[1, (r) => [x0 + r() * (x1 - x0), z0 + r() * (z1 - z0)]]],
    cast: cast(who),
  };
}
const inside = ([x0, z0, x1, z1]: Box) => (x: number, z: number) => x > x0 && x < x1 && z > z0 && z < z1;
/** Dry sand and the first ankle-deep metres, on one side of the pier. */
const sand = (side: number) => (x: number, z: number) => { const r = Math.hypot(x, z); return x * side > 14.5 && x * side < 72 && r > 240 && r < 259.5; };
const shore = (side: number) => [17, 27, 38, 50, 62].map((x) => { const z = Math.sqrt(258 ** 2 - x * x); return [side * x, z, side * x * 1.4, .4, z * 1.4]; });
const CITY: Box = [22, RING.halfDepth + 8.3, 106, 134], MARKET: Box = [-147, -30, -130, 14], PARK: Box = [-98, 6, -44, 27];

const OLD_TOWN: Box = [-111, 163, -24, 181];
/** The middle of Lantern Street and round the banyan. */
const oldTown = (x: number, z: number) => laneAt(x, z) === "street" && x < -24 && Math.abs(z - QUARTER.street.z) < 3.3 && !(x > -48.8 && x < -44.2 && z < 171.4) && !(x > -35.6 && x < -30.6 && z > 172.6)
  || Math.hypot(x - BANYAN.x, z - BANYAN.z) > BANYAN.seat + .8 && Math.hypot(x - BANYAN.x, z - BANYAN.z) < 8.6;

export const OUTSIDE_SITES: OutsideSite[] = [
  area("beach-east", [14.5, 228, 72, 259], sand(1), 6, shore(1), [[21, 247], [48, 243]], 4, 2, 61, [["leo", 0], ["grace", 0], ["maya", 3], ["omar", 2]]),
  area("beach-west", [-72, 228, -14.5, 259], sand(-1), 6, shore(-1), [[-24, 247], [-46, 244]], 4, 1, 62, [["nina", 0], ["omar", 1], ["maya", 1], ["leo", 0]]),
  area("city", CITY, inside(CITY), 6, [[40, 121.6, 40, 1, 112], [66, 121.6, 66, 1, 112], [88, 122, 118, 14, 139], [58, 130, 90, 16, 60]], [[33, 126], [72, 127]], 5, 2, 63, [["grace", 0], ["victor", 1], ["leo", 0], ["elena", 4], ["omar", 3]]),
  area("market", MARKET, inside(MARKET), 6, [-26, -17, -8, 1, 10].map((z) => [-145.6, z, -150, 1.4, z]), [[-136, -20], [-137, 4]], 5, 2, 64, [["maya", 2], ["grace", 0], ["omar", 4], ["elena", 2], ["leo", 0]]),
  area("old-town", OLD_TOWN, oldTown, 4, [[-32, 170, -32, 1.8, 166], [-47, 171.8, -47, 1.6, 169], [-43.6, 174.6, -43.6, 3.6, 177], [-59, 170, -59, 1.6, 164], [-73.6, 169.6, -73.6, 3.4, 167], [-87, 174.6, -87, 3.4, 177]], [[-39.6, 172], [-78, 172.4]], 5, 2, 66, [["maya", 0], ["omar", 2], ["elena", 0], ["leo", 0], ["grace", 0]]),
  area("park", PARK, inside(PARK), 6, [[-88, 8, POND.x, .3, POND.z], [-72, 7.4, POND.x, .3, POND.z], [-60, 8, POND.x, .3, POND.z]], [[-80, 22], [-50, 23]], 3, 1, 65, [["elena", 3], ["leo", 0], ["grace", 0]]),
  ...NEW_STREET_SITES,
];

/* ---------------------------------------------------------------- staying in one place */

export type Posed = Look & {
  x: number; z: number; facing: number; sit?: boolean; phone?: boolean;
  /** What they look at when nobody is near. */ look?: [number, number, number];
  /** They do this now and then: seconds on, seconds off. */ act?: { gesture: HumanGesture; on: number; off: number };
  /** Height above the ground of what they stand or sit on. */ up?: number;
  prop?: "rod" | "book" | "can";
};
const side = Math.PI / 2;
/** Chairs at the café tables, facing the table. The kiosk draws three at each (maker-street.tsx). */
export const CAFE_SEATS = CAFE_TABLES.flatMap((t, i) => [0, 1, 2].map((k) => {
  const a = i + k * Math.PI * 2 / 3;
  return { x: t.x + Math.sin(a) * .8, z: t.z + Math.cos(a) * .8, facing: Math.atan2(-Math.sin(a), -Math.cos(a)) };
}));
/** The foot end of each beach lounger (terrain.tsx), facing the sea. */
export const LOUNGERS = [-1, 1].flatMap((s) => [0, 1, 2].map((i) => ({ x: s * (18 + i * 12) + Math.sin(.25 * s) * .75, z: 240 - i * 4 + Math.cos(.25 * s) * .75, facing: .25 * s })));
const cafe = (seat: number, person: PersonId, outfit: number, phone = false): Posed => ({ ...CAFE_SEATS[seat], person, outfit, sit: true, phone, look: [CAFE_TABLES[Math.floor(seat / 3)].x, 1.1, CAFE_TABLES[Math.floor(seat / 3)].z] });
const lounge = (i: number, person: PersonId, outfit: number, phone = false): Posed => ({ ...LOUNGERS[i], person, outfit, sit: true, phone, look: [LOUNGERS[i].x * 1.6, .5, 330] });
/** Whoever sits in the Lantern Quarter: benches at the cinema and the well, and the seat round the banyan. */
const TAKEN_QUARTER = [1, 5, QUARTER_BENCHES.length + 2];
const rest = (i: number, person: PersonId, outfit: number, look: [number, number, number], phone = false): Posed => ({ x: QUARTER_SEATS[TAKEN_QUARTER[i]].x, z: QUARTER_SEATS[TAKEN_QUARTER[i]].z, facing: QUARTER_SEATS[TAKEN_QUARTER[i]].facing, person, outfit, sit: true, phone, look });
/** Seats nobody has taken, for the visitor. */
const TAKEN_CHAIRS = [0, 1, 4, 9], TAKEN_LOUNGERS = [0, 4];
export const OUTSIDE_SEATS = [...CAFE_SEATS.filter((_, i) => !TAKEN_CHAIRS.includes(i)), ...LOUNGERS.filter((_, i) => !TAKEN_LOUNGERS.includes(i)), ...QUARTER_SEATS.filter((_, i) => !TAKEN_QUARTER.includes(i))].map((s) => ({ ...s, floor: 0 }));

export type PosedSite = { id: string; at: Pt; people: Posed[]; /** Metres from which they are there, for people behind walls. */ reach?: number };
const rail = PIER.width / 2 - .62, { fire, telescope } = HILLTOP;
export const POSED_SITES: PosedSite[] = [
  { id: "pier", at: [0, 272], people: [
    { person: "leo", outfit: 0, x: rail, z: 270, facing: side, look: [30, -.3, 272], prop: "rod", phone: true },
    { person: "sam", outfit: 0, x: rail, z: 271.5, facing: side - .3, look: [16, -.3, 268], act: { gesture: "look", on: 5, off: 13 } },
    { person: "omar", outfit: 2, x: -rail, z: 282, facing: -side, look: [-30, -.3, 284], prop: "rod" },
  ] },
  { id: "bus-stop", at: [BUS_STOP.x, BUS_STOP.z], people: [
    { person: "elena", outfit: 3, ...BUS_STOP_SEATS[0], sit: true, look: [40, 1.3, 114] },
    { person: "victor", outfit: 1, x: BUS_STOP.x + 2.7, z: BUS_STOP.z - .6, facing: Math.PI + .5, look: [36, 1.4, 116], act: { gesture: "look", on: 5, off: 11 }, phone: true },
  ] },
  { id: "cafe", at: [92, 192], people: [cafe(TAKEN_CHAIRS[0], "grace", 0, true), cafe(TAKEN_CHAIRS[1], "kabir", 0), cafe(TAKEN_CHAIRS[2], "elena", 1), cafe(TAKEN_CHAIRS[3], "victor", 3)] },
  { id: "loungers", at: [0, 240], people: [lounge(TAKEN_LOUNGERS[0], "maya", 2, true), lounge(TAKEN_LOUNGERS[1], "elena", 4)] },
  { id: "chai", at: [-58, 166], reach: 34, people: [
    { person: "omar", outfit: 1, x: -59.6, z: 162.85, facing: 0, act: { gesture: "talk", on: 5, off: 7 }, look: [-59, 1.5, 170], phone: true },
    { person: "victor", outfit: 2, x: -57.6, z: 166.4, facing: -2.4, sit: true, look: [-61, 1.2, 166.6] },
    { person: "elena", outfit: 3, x: -61, z: 166.6, facing: 2.2, sit: true, look: [-57.6, 1.2, 166.4], phone: true },
  ] },
  // Boxing practice on the ball court: one trains, the other holds the watch.
  { id: "ball-court", at: [COURT.x, COURT.z], reach: 60, people: [
    { person: "vikram", outfit: 0, x: COURT.x - 1.2, z: COURT.z + 1, facing: side, act: { gesture: "box", on: 16, off: 6 }, look: [COURT.x + 1.4, 1.5, COURT.z + 1.4] },
    { person: "kabir", outfit: 0, x: COURT.x + 1.6, z: COURT.z + 1.6, facing: -side, act: { gesture: "talk", on: 4, off: 9 }, look: [COURT.x - 1.2, 1.4, COURT.z + 1] },
  ] },
  { id: "flower-seller", at: [-30, 168], reach: 40, people: [{ person: "grace", outfit: 0, x: -29.7, z: 168.6, facing: -.3, act: { gesture: "talk", on: 4, off: 9 }, look: [-31, 1.5, 172], phone: true }] },
  { id: "potter", at: [-40, 190], reach: 18, people: [{ person: "victor", outfit: 4, x: -40.6, z: 189.9, facing: -side, look: [-44, .6, 190.6], phone: true }] },
  { id: "bookseller", at: [-60, 182.7], reach: 15, people: [{ person: "nina", outfit: 0, x: -60.6, z: 183.4, facing: side, look: [-54, 1.5, 182.7], act: { gesture: "talk", on: 4, off: 9 }, phone: true }] },
  { id: "clockmaker", at: [-72, 150], reach: 15, people: [{ person: "victor", outfit: 0, x: -72.7, z: 151.6, facing: side + .5, look: [-68, 1.5, 150.3], act: { gesture: "look", on: 5, off: 8 }, phone: true }] },
  { id: "player-two", at: [-68, 136], reach: 15, people: [{ person: "sam", outfit: 0, x: -69.6, z: 133.75, facing: Math.PI, look: [-69.6, 1.3, 132.4], phone: true }] },
  { id: "well", at: [-53, 142], reach: 22, people: [
    { person: "mia", outfit: 0, x: -57.4, z: 147.9, facing: 2.2, look: [-56, 0, 146.8], phone: true },
    rest(1, "maya", 1, [-57, .8, 147]),
  ] },
  { id: "cinema", at: [-66, 196], reach: 24, people: [rest(0, "leo", 0, [-66.5, 3, 202.8], true)] },
  { id: "banyan", at: [BANYAN.x, BANYAN.z], reach: 40, people: [rest(2, "omar", 4, [-90, 1.2, 174])] },
  // Waters the borders beside the west steps, clear of the path of the deer.
  { id: "gardener", at: [-55.4, -19.7], people: [{ person: "omar", outfit: 3, x: -55.4, z: -19.7, facing: side, look: [-53.4, .3, -19.7], prop: "can", phone: true }] },
  { id: "summit", at: [fire.x, fire.z], people: [
    { person: "nina", outfit: 0, x: fire.x - 2.3, z: fire.z + 1, facing: Math.atan2(2.3, -1), act: { gesture: "talk", on: 5, off: 6 }, look: [fire.x - 1.4, 28.6, fire.z - 1.9], phone: true },
    { person: "omar", outfit: 3, x: fire.x - 1.4, z: fire.z - 1.9, facing: Math.atan2(1.4, 1.9), act: { gesture: "talk", on: 4, off: 8 }, look: [fire.x - 2.3, 28.6, fire.z + 1] },
    { person: "grace", outfit: 0, x: telescope.x + 2.4, z: telescope.z + .6, facing: .2, look: [0, 12, -20], act: { gesture: "look", on: 6, off: 10 } },
  ] },
  ...NEW_STREET_POSED,
];
/** Carol singers beside the plaza in the Christmas season, in an arc facing the fir. */
export const CAROLERS: PosedSite = (() => {
  const cx = 28.4, cz = 39.6, face = Math.atan2(PLAZA.x - cx, PLAZA.z - cz), look: [number, number, number] = [FESTIVE_TREE.x, 6, FESTIVE_TREE.z];
  const row: [PersonId, number, number, number][] = [["mia", 0, -.95, .5], ["grace", 0, -1.55, -.35], ["victor", 2, -.5, -.6], ["maya", 1, .55, -.6], ["sam", 0, .1, .45], ["omar", 1, 1.55, -.35]];
  return { id: "carolers", at: [cx, cz], people: row.map(([person, outfit, left, ahead], i) => ({
    person, outfit, x: cx + Math.cos(face) * left + Math.sin(face) * ahead, z: cz - Math.sin(face) * left + Math.cos(face) * ahead, facing: face, look, prop: "book" as const, phone: i < 3,
  })) };
})();
/** One seller behind the counter of each market hut. */
export const MARKET_SELLERS: PosedSite = {
  id: "market-huts", at: [MARKET_HUTS[1].x, MARKET_HUTS[1].z],
  people: (["elena", "omar", "maya"] as const).map((person, i) => {
    const { x, z, facing } = MARKET_HUTS[i];
    return { person, outfit: [2, 4, 3][i], x: x + Math.sin(facing) * .12, z: z + Math.cos(facing) * .12, facing, look: [PLAZA.x, 1.6, PLAZA.z], act: { gesture: "talk", on: 4 + i, off: 7 + i * 2 }, phone: i === 1 };
  }),
};

export const posedBody = (p: Posed, id: number): Body => ({ id, person: p.person, outfit: p.outfit, x: p.x, z: p.z, heading: p.facing, stride: 0, gesture: "none", sit: !!p.sit, look: null, floor: groundHeight(p.x, p.z, 0) + (p.up ?? 0), holding: p.prop === "book", pour: p.prop === "can" ? 0 : undefined });
/** How far the can is tipped: nine seconds of water, then four of rest. */
export function pouring(time: number) {
  const t = ((time % 13) + 13) % 13, ease = (v: number) => { const k = Math.min(1, Math.max(0, v)); return k * k * (3 - 2 * k); };
  return ease(t / 1.1) * (1 - ease((t - 9) / .8));
}
/** People at a table or side by side take turns to talk, and everybody looks up at a visitor who comes close. */
export function stepPosed(site: PosedSite, bodies: Body[], time: number, visitor: PlayerInfo) {
  // Flying is not standing there: nobody looks up from a chat for a camera at 3 m, but now and then at one low overhead.
  const player = visitor && visitor.height === undefined ? visitor : null;
  site.people.forEach((p, i) => {
    const b = bodies[i], near = player && Math.hypot(player.x - p.x, player.z - p.z) < 3.2;
    const act = p.act, beat = act ? (time + i * 3.7) % (act.on + act.off) : Infinity;
    b.gesture = act && beat < act.on ? act.gesture : "none";
    if (p.prop === "can") b.pour = pouring(time);
    b.look = near ? { x: player.x, y: player.y ?? 1.7, z: player.z } : p.look ? { x: p.look[0], y: p.look[1], z: p.look[2] } : null;
    if (visitor && visitor.height !== undefined) {
      const up = glanceUp(i + site.id.length * 3, time, Math.hypot(visitor.x - p.x, visitor.z - p.z), visitor.height);
      if (up) { b.look = { x: visitor.x, y: visitor.y ?? 1.7, z: visitor.z }; if (up === 2 && !p.sit && !p.phone) b.gesture = "wave"; }
    }
  });
}

/* ---------------------------------------------------------------- walks and runs */

export type Outing = {
  id: string; path: Pt[]; speed: number; phone?: boolean;
  /** Metres to the left of the path and behind the first person. */
  group: (Look & { left: number; back: number })[];
  /** A dog on a lead walks beside the first person. */
  dog?: { left: number; back: number };
};
/** A long narrow loop between two points: out on one side, back on the other. */
function there(from: Pt, to: Pt, width: number): Pt[] {
  const dx = to[0] - from[0], dz = to[1] - from[1], l = Math.hypot(dx, dz), ux = dx / l, uz = dz / l, h = width / 2, out: Pt[] = [];
  const at = (s: number, n: number): Pt => [from[0] + ux * s - uz * n, from[1] + uz * s + ux * n];
  for (let s = h; s < l - h; s += 4) out.push(at(s, h));
  for (let i = 0; i <= 8; i++) { const a = Math.PI / 2 - i / 8 * Math.PI; out.push(at(l - h + Math.cos(a) * h, Math.sin(a) * h)); }
  for (let s = l - h; s > h; s -= 4) out.push(at(s, -h));
  for (let i = 0; i <= 8; i++) { const a = -Math.PI / 2 - i / 8 * Math.PI; out.push(at(h + Math.cos(a) * h, Math.sin(a) * h)); }
  return out;
}
const arc = (r: number, a0: number, a1: number, n: number): Pt[] => Array.from({ length: n + 1 }, (_, i) => { const a = a0 + (a1 - a0) * i / n; return [Math.sin(a) * r, Math.cos(a) * r]; });
export const OUTINGS: Outing[] = [
  { id: "jogger", path: there([-9.2, 123], [-9.2, 202], 1.7), speed: 2.75, phone: true, group: [{ person: "nina", outfit: 0, left: 0, back: 0 }] },
  { id: "shore-run", path: [...arc(252, .06, .27, 14), ...arc(249.6, .27, .06, 14)], speed: 2.7, group: [{ person: "leo", outfit: 0, left: 0, back: 0 }, { person: "nina", outfit: 0, left: .1, back: 1.7 }] },
  { id: "family", path: [...arc(252, -.06, -.27, 14), ...arc(249, -.27, -.06, 14)], speed: 1, phone: true, group: [{ person: "grace", outfit: 0, left: .1, back: 0 }, { person: "mia", outfit: 0, left: -.65, back: .2 }, { person: "sam", outfit: 0, left: .5, back: 1.3 }] },
  { id: "dog-walk", path: there([58, 124.5], [104, 124.5], 2.6), speed: 1.05, group: [{ person: "omar", outfit: 2, left: 0, back: 0 }], dog: { left: .75, back: -.35 } },
  { id: "pond-walk", path: there([-98, 15.5], [-46, 15.5], 4), speed: .95, phone: true, group: [{ person: "victor", outfit: 4, left: .4, back: 0 }, { person: "sam", outfit: 0, left: -.35, back: .1 }] },
  ...NEW_STREET_OUTINGS,
];

/** The path as evenly spaced points, so a distance along it is a lookup. */
function measure(path: Pt[]) {
  const steps: number[] = [0];
  for (let i = 0; i < path.length; i++) { const a = path[i], b = path[(i + 1) % path.length]; steps.push(steps[i] + Math.hypot(b[0] - a[0], b[1] - a[1])); }
  const total = steps[path.length];
  const at = (s: number): Pt => {
    const d = ((s % total) + total) % total;
    let i = 0; while (steps[i + 1] < d) i++;
    const a = path[i], b = path[(i + 1) % path.length], t = (d - steps[i]) / (steps[i + 1] - steps[i] || 1);
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  };
  return { total, at };
}
/** `rest`: seconds the group still stands and looks about; `nextRest`: until it does so again. Only for groups that go where they like. */
export type Walk = { outing: Outing; route: { total: number; at: (s: number) => Pt }; trail: Trail | null; rest: number; nextRest: number; rand: () => number; /** How far each walks out to the side, 1 to 0: where it is narrow they fall in behind each other. The dog comes last. */ aside: number[]; s: number; speed: number; wait: number; bodies: Body[]; dog: { x: number; z: number; heading: number; y: number; stride: number } | null };
const place = (w: Walk, left: number, back: number) => {
  const s = w.s - back, [x, z] = w.route.at(s), [ax, az] = w.route.at(s + .6), [bx, bz] = w.route.at(s - .6), heading = Math.atan2(ax - bx, az - bz);
  return { x: x + Math.cos(heading) * left, z: z - Math.sin(heading) * left, heading };
};
function settle(w: Walk) {
  w.outing.group.forEach((g, i) => Object.assign(w.bodies[i], place(w, g.left * w.aside[i], g.back + (1 - w.aside[i]) * .95 * i)));
  for (const b of w.bodies) b.floor = groundHeight(b.x, b.z, 0);
  if (w.dog) { Object.assign(w.dog, place(w, w.outing.dog!.left * w.aside[w.bodies.length], w.outing.dog!.back)); w.dog.y = groundHeight(w.dog.x, w.dog.z, 0); }
}
export function createWalk(outing: Outing, start = 0): Walk {
  const route = measure(outing.path);
  const w: Walk = {
    outing, route, trail: null, rest: 0, nextRest: 20, rand: Math.random, aside: [...outing.group.map(() => 1), 1], s: start * route.total, speed: 0, wait: 0, dog: outing.dog ? { x: 0, z: 0, heading: 0, y: 0, stride: 0 } : null,
    bodies: outing.group.map((g, id) => ({ id, person: g.person, outfit: g.outfit, x: 0, z: 0, heading: 0, stride: 0, gesture: "none", sit: false, look: null, floor: 0 })),
  };
  settle(w);
  return w;
}
/** The part of the island a group keeps to: its first path and a little round it. */
export const outingZone = ({ path }: Outing): Zone => { const x = path.map((p) => p[0]), z = path.map((p) => p[1]); return [Math.min(...x) - 10, Math.min(...z) - 10, Math.max(...x) + 10, Math.max(...z) + 10]; };
/** From here on the group goes where it likes: from one random place to the next by the navmesh, with a rest now and then. No two walks are the same. */
export function setFree(w: Walk, nav: Nav, rand: () => number) {
  const zone = outingZone(w.outing), from = Math.max(0, w.s - 6), start: Pt[] = [];
  for (let s = from; s <= w.s + 2; s += .5) start.push(w.route.at(s));
  const trail = new Trail(start, (at, heading) => errand(nav, zone, at, heading, rand, (x, z, room) => clearOf(x, z, room) && groundHeight(x, z, 0) > SEA_LEVEL));
  trail.reach(w.s - from, 8);
  // Nowhere to go from here (yet): they stay on their path.
  if (trail.end < w.s - from + 6) return false;
  Object.assign(w, { trail, rand, s: w.s - from, route: { total: Infinity, at: (s: number) => trail.at(s) }, nextRest: 15 + rand() * 50 });
  return true;
}
/** They keep to their path, and stop for anybody or any car in front of them. */
export function stepWalk(w: Walk, dt: number, visitor: PlayerInfo, cars: Hazard[] = [], others: readonly { x: number; z: number }[] = []) {
  let want = w.outing.speed;
  if (w.trail) {
    w.trail.reach(w.s, 8);
    // Runners do not stop to look about.
    if (w.rest > 0) { w.rest -= dt; want = 0; } else if (want < 2 && (w.nextRest -= dt) < 0) { w.rest = 3 + w.rand() * 9; w.nextRest = 25 + w.rand() * 70; }
    want = Math.min(want, Math.max(0, w.trail.end - w.s - .8));
    [...w.outing.group, ...(w.outing.dog ? [w.outing.dog] : [])].forEach((g, i) => {
      const room = !g.left || [-2.4, -1.2, 0, .8, 1.6, 2.4, 3.2].every((ahead) => { const p = place({ ...w, s: w.s + ahead }, g.left, g.back); return clearOf(p.x, p.z, .3); });
      w.aside[i] += Math.max(-.9 * dt, Math.min(.5 * dt, (room ? 1 : 0) - w.aside[i]));
    });
  }
  // Nobody stops for a visitor who flies over.
  const player = visitor && visitor.height === undefined ? visitor : null;
  const blocks = [...(player ? [{ x: player.x, z: player.z, radius: .5 }] : []), ...cars, ...others.map((o) => ({ x: o.x, z: o.z, radius: .3 }))];
  const walkers = [...w.bodies, ...(w.dog ? [w.dog] : [])];
  for (const b of walkers) for (const o of blocks) {
    const dx = o.x - b.x, dz = o.z - b.z, ahead = dx * Math.sin(b.heading) + dz * Math.cos(b.heading), aside = Math.abs(dx * Math.cos(b.heading) - dz * Math.sin(b.heading));
    if (ahead < -.2 || aside > o.radius + .45) continue;
    want = Math.min(want, Math.max(0, (ahead - o.radius - .75) * 1.1));
  }
  w.speed += Math.max(-6 * dt, Math.min(1.8 * dt, want - w.speed));
  if (w.speed < .05 && want < .05) w.speed = 0;
  const from = walkers.map((b) => [b.x, b.z]);
  w.s += w.speed * dt;
  settle(w);
  walkers.forEach((b, i) => { b.stride += (Math.hypot(b.x - from[i][0], b.z - from[i][1]) / Math.max(dt, 1e-4) - b.stride) * Math.min(1, dt * 8); });
  w.wait = w.speed < .1 ? w.wait + dt : 0;
  for (const b of w.bodies) {
    const near = player && Math.hypot(player.x - b.x, player.z - b.z) < 5;
    b.look = near ? { x: player.x, y: player.y ?? 1.7, z: player.z } : null;
    b.gesture = near && w.wait > .5 && w.wait < 3.3 && b.id === 0 ? "wave" : "none";
    if (visitor && visitor.height !== undefined) {
      const up = glanceUp(b.id * 3 + w.outing.id.length, w.s / Math.max(w.outing.speed, .1), Math.hypot(visitor.x - b.x, visitor.z - b.z), visitor.height);
      if (up) b.look = { x: visitor.x, y: visitor.y ?? 1.7, z: visitor.z };
    }
  }
}
/** For the tests: whether a person fits here without touching anything. */
export const clearOf = (x: number, z: number, radius = .28) => { const [rx, rz] = resolvePosition(x, z, radius, 0); return Math.hypot(rx - x, rz - z) < .01; };
