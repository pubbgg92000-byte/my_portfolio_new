// The cars the visitor can get into: what each one is (a CarSpec, the same fields as the JSON beside a Blender model), where the
// four luxury cars stand in front of the mansion, and the driveway out. Pure data and maths, so tests can read it.
// Car space: metres, +Y up, the car faces +Z, the origin on the ground under the middle. Right-hand drive: the driver sits at -X
// (traffic keeps left in this world), `fl` is the left door at +X and `fr` the driver's door at -X.
import type { BodySpec } from "./traffic-vehicles";
import suv from "../../public/models/vehicles/ev-coupe-suv-v1.json";
import gt from "../../public/models/vehicles/grand-tourer-v1.json";
import saloon from "../../public/models/vehicles/saloon-v1.json";
import roadster from "../../public/models/vehicles/roadster-v1.json";
import { pavedHeight, SURFACE } from "./layout";

type V3 = [number, number, number];
export type CarSpec = {
  id: string; name: string; electric: boolean;
  length: number; width: number; height: number; wheelbase: number; track: number; wheelRadius: number;
  /** The hips on the seat. `seatPassenger` is null for a car with one seat (the original concept car). */
  seatDriver: V3; seatPassenger: V3 | null; eyeDriver: V3;
  /** Where the seat view looks from instead of the eyes, for a car whose windows cannot be seen through. */
  view?: V3;
  /** The middle of the steering wheel, and how far the top of it leans away from the driver (radians). */
  steering: { at: V3; tilt: number };
  /** Each door turns about a vertical line at its front edge. */
  doorFl: { hinge: V3 }; doorFr: { hinge: V3 };
  /** Height of the roof lining above the ground at each seat (m), as in the JSON beside the models. An open car has no lining. */
  roofDriver: number; roofPassenger: number;
  triangles: number;
  /** The Blender model (see the node contract in scripts/blender/cars/check.py). */
  url?: string;
  paint: string;
};
/** Light versions of a model: for the parked row from afar and on phones close by (`lod`), for the row close by (`near`), and for phones (`far`). */
export type ModelUrls = { full: string; lod: string; far: string | null; near: string | null };

const DIR = "/models/vehicles/";
/** Cars that have no roof. */
export const OPEN_CARS = new Set(["roadster"]);

/** The Blender cars, straight from the JSON files written with them: no number is typed twice. */
function fromJson(j: typeof suv, paint: string): CarSpec {
  return {
    id: j.id, name: j.name, electric: j.electric, length: j.length, width: j.width, height: j.height, wheelbase: j.wheelbase, track: j.track, wheelRadius: j.wheelRadius,
    seatDriver: j.seatDriver as V3, seatPassenger: j.seatPassenger as V3, eyeDriver: j.eyeDriver as V3,
    steering: { at: j.steering.at as V3, tilt: j.steering.tilt }, doorFl: { hinge: j.doorFl.hinge as V3 }, doorFr: { hinge: j.doorFr.hinge as V3 },
    roofDriver: j.roofDriver, roofPassenger: j.roofPassenger, triangles: j.triangles, url: `${DIR}${j.id}-v2.glb`, paint,
  };
}
/** The driver's head room: from the hips to the roof lining (an open car has none to speak of). */
export const headroom = (spec: CarSpec, seat: V3 | null = spec.seatPassenger) => (OPEN_CARS.has(spec.id) || !seat ? 9 : spec.roofPassenger - seat[1]);

/** The visitor's own car is the first one: a deep sapphire. The others differ from it and from the red concept car. */
export const CAR_SPECS: CarSpec[] = [
  fromJson(suv, "#12305c"), fromJson(gt, "#c6cbd2"), fromJson(saloon, "#202328"), fromJson(roadster, "#e2d3a6"),
];
export const HOME_CAR = "ev-coupe-suv";
export const MODEL_URLS: Record<string, ModelUrls> = Object.fromEntries([
  ...[suv, gt, saloon, roadster].map((j) => [j.id, { full: `${DIR}${j.id}-v2.glb`, lod: j.lod.url, far: j.far.url, near: `${DIR}${j.id}-near-v2.glb` }] as const),
  ["concept", { full: "/models/vehicles/concept-car-v1.glb", lod: "/models/vehicles/concept-car-lod-v1.glb", far: null, near: null }],
]);

/** The sizes of the shapes built in code, the fallback while a model loads. `open` has no roof or rear window. */
export type CarShape = BodySpec & { open?: boolean };
export const SHAPES: Record<string, CarShape> = {
  "ev-coupe-suv": { length: 4.78, width: 1.95, wheelbase: 2.95, wheelRadius: .37, belt: 1.02, roof: 1.62, hood: .92, nose: .62, trunk: 1.12, gFrontBase: 1.0, gFrontTop: .3, gRearTop: -1.35, gRearBase: -2.1 },
  "grand-tourer": { length: 4.8, width: 1.96, wheelbase: 2.9, wheelRadius: .35, belt: .88, roof: 1.36, hood: .76, nose: .5, trunk: .92, gFrontBase: .95, gFrontTop: .15, gRearTop: -1.15, gRearBase: -1.9 },
  saloon: { length: 4.95, width: 1.89, wheelbase: 2.95, wheelRadius: .35, belt: .95, roof: 1.48, hood: .88, nose: .62, trunk: .96, gFrontBase: 1.0, gFrontTop: .3, gRearTop: -1.05, gRearBase: -1.6 },
  roadster: { length: 4.15, width: 1.88, wheelbase: 2.5, wheelRadius: .34, belt: .8, roof: 1.04, hood: .66, nose: .46, trunk: .78, gFrontBase: .62, gFrontTop: .2, gRearTop: -.3, gRearBase: -.6, open: true },
};
// The fallback follows the real sizes.
for (const c of CAR_SPECS) Object.assign(SHAPES[c.id], { length: c.length, width: c.width, wheelbase: c.wheelbase, wheelRadius: c.wheelRadius, roof: OPEN_CARS.has(c.id) ? c.height - .06 : c.height - .02 });

/** The door opening along the car: from the back edge to the hinge at the front, clear of both wheel arches. */
export const doorZone = (s: CarShape) => { const reach = s.wheelbase / 2 - (s.wheelRadius + .09); return { back: -reach + .05, front: reach - .05 }; };
/** The sill below the doors and the thickness of a door (m), of the shapes built in code. */
export const SILL = .3, DOOR_THICK = .09;

/**
 * The original red concept car, in its model (traffic-vehicles.ts, GLB_CARS.sports). One seat, in the middle: nobody rides beside the driver.
 * Its canopy is 1.05 m high inside, so the driver sits right on the floor pan, or the head would come out through the roof.
 */
export const CONCEPT_SPEC: CarSpec = {
  id: "concept", name: "Concept car", electric: true, length: 4.4, width: 2.04, height: 1.2, wheelbase: 2.83, track: 1.78, wheelRadius: .387,
  seatDriver: [0, .13, -.5], seatPassenger: null, eyeDriver: [0, .84, -.4], view: [0, 1.27, -.2],
  steering: { at: [0, .7, 0], tilt: .5 }, doorFl: { hinge: [1, .4, .8] }, doorFr: { hinge: [-1, .4, .8] },
  roofDriver: 1.05, roofPassenger: 1.05, triangles: 0, paint: "#ffffff",
};
export const ALL_SPECS: CarSpec[] = [...CAR_SPECS, CONCEPT_SPEC];
export const specOf = (id: string) => ALL_SPECS.find((s) => s.id === id) ?? CAR_SPECS[0];

// ---- The row in front of the mansion ------------------------------------------------------------------------------------------
/** Where the four cars stand: nose out, in a row on the east forecourt in front of the pavilion, outside the plaza where visitors stroll.
 *  The red concept car stands first; the electric coupé SUV is the visitor's own and waits in its bay beside the avenue. */
export const PORCH_CARS = [
  { id: "concept", x: 36, z: 6.8, heading: 0, radius: 1.1 },
  { id: "grand-tourer", x: 40.5, z: 6.8, heading: 0, radius: 1.1 },
  { id: "saloon", x: 45, z: 6.8, heading: 0, radius: 1.1 },
  { id: "roadster", x: 49.5, z: 6.8, heading: 0, radius: 1.1 },
] as const;
export type Spot = { x: number; z: number; heading: number };
/** Three circles cover a parked car: nose, middle and tail, so that nothing walks or drives through the ends. */
export const carCircles = (c: Spot, radius = 1.05) => [1.45, 0, -1.45].map((o) => ({ x: c.x + Math.sin(c.heading) * o, z: c.z + Math.cos(c.heading) * o, radius }));

/** The driveway: from the end of the row south along the lawn's edge, between the market huts and the clock tower (37 m east, a car's width and more clear of both), round the plaza and into the avenue's lane (2.4 m east of its middle). */
const TRUNK: [number, number][] = [[37, 17], [37, 24], [37, 34], [35.6, 41], [34, 47], [33.5, 51.5], [26, 54], [18, 54.2], [10.5, 54.2], [5.2, 55.2], [2.4, 58.5], [2.4, 62], [2.4, 65]];
/** The way out of one bay, one metre apart, ending in the avenue lane. */
export function drivewayFrom(c: Spot): [number, number][] {
  const lead: [number, number][] = [[c.x, c.z], [c.x, c.z + 4.6]];
  for (let x = c.x - 3; x > 36; x -= 4.5) lead.push([x, 14]);
  const pts = [...lead, ...TRUNK];
  const out: [number, number][] = [pts[0]];
  for (let k = 1; k < pts.length; k++) {
    const [ax, az] = pts[k - 1], [bx, bz] = pts[k], d = Math.hypot(bx - ax, bz - az);
    for (let at = 1; at <= d; at++) out.push([ax + (bx - ax) * at / d, az + (bz - az) * at / d]);
  }
  // Round every corner by averaging with the neighbours.
  return out.map((p, i) => {
    const r = Math.min(4, i, out.length - 1 - i);
    if (!r) return p;
    let x = 0, z = 0;
    for (let k = i - r; k <= i + r; k++) { x += out[k][0]; z += out[k][1]; }
    return [x / (2 * r + 1), z / (2 * r + 1)] as [number, number];
  });
}

/** Height of the asphalt the row stands on. Nearer the door the forecourt's pavers lie a little above it. */
export const APRON = .03;
/** The paving lies this far above any pavers under it. */
const OVER = .008;
/** Longest step (m) between two corners of the driveway. */
const STEP = 2.2;
/**
 * The paving the row stands on, as flat triangles with a colour each: the apron, the driveway as far as the avenue's lane, and a bay
 * line round each car. Every triangle is wound to face up: a face seen from behind is lit from below and comes out nearly black.
 * The driveway is one strip whose quads share their edges, so a bend has no notches.
 */
export function forecourtMesh() {
  const position: number[] = [], color: number[] = [];
  /**
   * Height of a corner: a little above the pavers if there are some within a step of the strip, or the two would flicker through each
   * other. The road itself is higher: the driveway ends under it.
   */
  const lie = (x: number, z: number) => {
    let h = APRON;
    for (const dx of [-STEP, 0, STEP]) for (const dz of [-STEP, 0, STEP]) { const p = pavedHeight(x + dx, z + dz); if (p < SURFACE.road / 1.5) h = Math.max(h, p + OVER); }
    return h;
  };
  type P = [number, number];
  /** a → b → c → e must run anticlockwise seen from above (north up). */
  const quad = (a: P, b: P, c: P, e: P, at: (x: number, z: number) => number, rgb: [number, number, number]) => {
    for (const [x, z] of [a, b, c, a, c, e]) { position.push(x, at(x, z), z); color.push(...rgb); }
  };
  const asphalt: [number, number, number] = [.2, .21, .23], paint: [number, number, number] = [.82, .8, .72];
  const first = PORCH_CARS[0], last = PORCH_CARS[PORCH_CARS.length - 1];
  // The apron: from just in front of the porch to a little beyond the way out of the row.
  const x0 = first.x - 2.7, x1 = last.x + 2.7, z0 = first.z - 2.9, z1 = first.z + 8.3;
  // The pavers end at x 40: a piece on them and a piece beside them.
  const xm = 40;
  quad([x0, z0], [x0, z1], [xm, z1], [xm, z0], () => SURFACE.forecourt + OVER, asphalt);
  quad([xm, z0], [xm, z1], [x1, z1], [x1, z0], () => APRON, asphalt);
  // The driveway: a ribbon along the way out as far as the lane of the avenue, wider than a car.
  const way = drivewayFrom(last).filter((p, i) => i % 2 === 0 && p[1] > z1 - 1 && p[0] > 8);
  const edges = way.map(([x, z], i) => {
    const [ax, az] = way[Math.max(0, i - 1)], [bx, bz] = way[Math.min(way.length - 1, i + 1)], l = Math.hypot(bx - ax, bz - az) || 1;
    const nx = -(bz - az) / l * 2.1, nz = (bx - ax) / l * 2.1;
    return { left: [x - nx, z - nz] as P, right: [x + nx, z + nz] as P };
  });
  for (let i = 1; i < edges.length; i++) quad(edges[i - 1].left, edges[i - 1].right, edges[i].right, edges[i].left, lie, asphalt);
  const line = (x: number, z: number) => lie(x, z) + .015;
  // Bay lines: both sides and the back of each bay.
  for (const c of PORCH_CARS) {
    const half = specOf(c.id).width / 2 + .35, front = c.z - 2.6, back = c.z + 2.9;
    for (const side of [-1, 1]) quad([c.x + side * half - .05, front], [c.x + side * half - .05, back], [c.x + side * half + .05, back], [c.x + side * half + .05, front], line, paint);
    quad([c.x - half, front - .1], [c.x - half, front], [c.x + half, front], [c.x + half, front - .1], line, paint);
  }
  return { position, color, way };
}

// ---- Where every car is -----------------------------------------------------------------------------------------------------
/** A car's place now. The row gives the four their starting places; the concept car starts in its bay (PARKED in traffic-drive-physics.ts). */
export type Whereabouts = Spot & { y: number; away: boolean };
const place = new Map<string, Whereabouts>(PORCH_CARS.map((c) => [c.id, { x: c.x, z: c.z, heading: c.heading, y: Math.max(APRON, pavedHeight(c.x, c.z)), away: false }]));
export const whereabouts = (id: string) => place.get(id);
/** `current` is the car the driving code moves and draws itself (the last one the visitor drove); the row draws all the others. `revision` counts moves. */
export const fleet = { current: HOME_CAR as string, revision: 0 };
export function setWhereabouts(id: string, at: Spot & { y?: number }) {
  fleet.revision++;
  const w = place.get(id);
  if (w) { w.x = at.x; w.z = at.z; w.heading = at.heading; w.y = at.y ?? w.y; const bay = PORCH_CARS.find((c) => c.id === id); w.away = !!bay && Math.hypot(at.x - bay.x, at.z - bay.z) > 1.5; }
  else place.set(id, { x: at.x, z: at.z, heading: at.heading, y: at.y ?? 0, away: true });
}

/** Places in the row nobody stands in, the car's own first. Five cars share five places (the row and the visitor's bay), so one is always free. */
export function freeRowPlace(id: string): Spot | null {
  const taken = (p: Spot) => ALL_SPECS.some((c) => { const w = c.id === id ? null : place.get(c.id); return !!w && Math.hypot(w.x - p.x, w.z - p.z) < 3.5; });
  return [...PORCH_CARS].sort((a, b) => Number(b.id === id) - Number(a.id === id)).find((p) => !taken(p)) ?? null;
}

// ---- Getting in -------------------------------------------------------------------------------------------------------------
/** How far the pelvis of the "Sit" pose (people-human.tsx) is above the figure's origin (m), measured on the seated body in the running world. */
export const SIT_HIP = .59;
/** The top of the cabin floor in front of the driver's seat (m), measured on each model: where the soles of the shoes go. */
export const CABIN_FLOOR: Record<string, number> = { "ev-coupe-suv": .25, "grand-tourer": .19, saloon: .24, roadster: .18, concept: .12 };
/**
 * Where the visitor's body goes in car space to get in by the driver's door (and, backwards, out): standing beside the door, then
 * seated at the doorway with the hips just over the sill, then on the seat. `y` is where the soles of the feet would be.
 */
export function boardingPoints(spec: CarSpec, side: 1 | -1 = -1) {
  const [sx, sy, sz] = spec.seatDriver;
  const half = spec.width / 2;
  const hips = Math.max(sy, SILL + .04);
  return {
    outside: { x: side * (half + .7), y: 0, z: sz },
    doorway: { x: side * (half - .2), y: hips - SIT_HIP, z: sz },
    seat: { x: sx, y: sy - SIT_HIP, z: sz },
    /** Seated, how far the head top stands above the hips (m). */
    head: .88,
  };
}

/** Where nothing may stand for good: the carriageway of the avenue from the ring road to the gate, the plaza in front of the steps, and the steps. */
export const blocksEntrance = (x: number, z: number) => (Math.abs(x) < 4.6 && z > 44 && z < 125) || Math.hypot(x, z - 30) < 17.5 || (Math.abs(x) < 18 && z < 18);
