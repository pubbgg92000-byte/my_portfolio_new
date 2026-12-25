// The cars the visitor can get into: what each one is (a CarSpec, the same fields as the JSON beside a Blender model), where the
// four luxury cars stand in front of the mansion, and the driveway out. Pure data and maths, so tests can read it.
// Car space: metres, +Y up, the car faces +Z, the origin on the ground under the middle. Right-hand drive: the driver sits at -X
// (traffic keeps left in this world), `fl` is the left door at +X and `fr` the driver's door at -X.
import type { BodySpec } from "./traffic-vehicles";

type V3 = [number, number, number];
export type CarSpec = {
  id: string; name: string; electric: boolean;
  length: number; width: number; height: number; wheelbase: number; track: number; wheelRadius: number;
  /** The hips on the seat. `seatPassenger` is null for a car with one seat (the original concept car). */
  seatDriver: V3; seatPassenger: V3 | null; eyeDriver: V3;
  /** The middle of the steering wheel, and how far the top of it leans away from the driver (radians). */
  steering: { at: V3; tilt: number };
  /** Each door turns about a vertical line at its front edge. */
  doorFl: { hinge: V3 }; doorFr: { hinge: V3 };
  /** From the hips up to the roof lining (m). An open car has no lining: a number nobody reaches. */
  roofDriver: number; roofPassenger: number;
  triangles: number;
  /** A Blender model to use in place of the shape built in code (see the node contract in 3D_PORTFOLIO_PLAN.md). */
  url?: string;
  paint: string;
};

/** The sizes of the shapes built in code. `open` has no roof or rear window. */
export type CarShape = BodySpec & { open?: boolean };
export const SHAPES: Record<string, CarShape> = {
  "ev-coupe-suv": { length: 4.78, width: 1.95, wheelbase: 2.95, wheelRadius: .37, belt: 1.02, roof: 1.62, hood: .92, nose: .62, trunk: 1.12, gFrontBase: 1.0, gFrontTop: .3, gRearTop: -1.35, gRearBase: -2.1 },
  "grand-tourer": { length: 4.8, width: 1.96, wheelbase: 2.9, wheelRadius: .35, belt: .88, roof: 1.36, hood: .76, nose: .5, trunk: .92, gFrontBase: .95, gFrontTop: .15, gRearTop: -1.15, gRearBase: -1.9 },
  saloon: { length: 4.95, width: 1.89, wheelbase: 2.95, wheelRadius: .35, belt: .95, roof: 1.48, hood: .88, nose: .62, trunk: .96, gFrontBase: 1.0, gFrontTop: .3, gRearTop: -1.05, gRearBase: -1.6 },
  roadster: { length: 4.15, width: 1.88, wheelbase: 2.5, wheelRadius: .34, belt: .8, roof: 1.04, hood: .66, nose: .46, trunk: .78, gFrontBase: .62, gFrontTop: .2, gRearTop: -.3, gRearBase: -.6, open: true },
};

/** The door opening along the car: from the back edge to the hinge at the front, clear of both wheel arches. */
export const doorZone = (s: CarShape) => { const reach = s.wheelbase / 2 - (s.wheelRadius + .09); return { back: -reach + .05, front: reach - .05 }; };
/** The sill below the doors and the thickness of a door (m). */
export const SILL = .3, DOOR_THICK = .09;
/** The hinge line of the doors: at the front edge of the opening, in the middle of the door's thickness. */
const hinge = (s: CarShape, side: 1 | -1): V3 => [side * (s.width / 2 - DOOR_THICK / 2 - .005), SILL, doorZone(s).front];

function make(id: string, name: string, electric: boolean, paint: string, hip: number, hipZ: number, lining: number | null): CarSpec {
  const s = SHAPES[id], x = .38, steerAt: V3 = [-x, hip + .5, hipZ + .64];
  return {
    id, name, electric, length: s.length, width: s.width, height: s.roof + .02, wheelbase: s.wheelbase, track: s.width - .22, wheelRadius: s.wheelRadius,
    seatDriver: [-x, hip, hipZ], seatPassenger: [x, hip, hipZ], eyeDriver: [-x, hip + .72, hipZ + .1],
    steering: { at: steerAt, tilt: .5 }, doorFl: { hinge: hinge(s, 1) }, doorFr: { hinge: hinge(s, -1) },
    roofDriver: lining === null ? 9 : lining - hip, roofPassenger: lining === null ? 9 : lining - hip,
    triangles: 6500, paint,
  };
}
export const CAR_SPECS: CarSpec[] = [
  make("ev-coupe-suv", "Electric coupé SUV", true, "#2b4560", .55, -.35, 1.52),
  make("grand-tourer", "Grand tourer", false, "#6a2128", .34, -.4, 1.28),
  make("saloon", "Saloon", false, "#1a1c20", .45, -.35, 1.4),
  make("roadster", "Roadster", false, "#b9a68b", .3, -.2, null),
];
/** The visitor's own car beside the avenue, in its model (traffic-vehicles.ts, GLB_CARS.sports). One seat, in the middle. */
export const CONCEPT_SPEC: CarSpec = {
  id: "concept", name: "Concept car", electric: true, length: 4.4, width: 2.04, height: 1.2, wheelbase: 2.83, track: 1.78, wheelRadius: .387,
  seatDriver: [0, .5, -.3], seatPassenger: null, eyeDriver: [0, 1.17, -.3],
  steering: { at: [0, .95, .3], tilt: .5 }, doorFl: { hinge: [1, .4, .8] }, doorFr: { hinge: [-1, .4, .8] },
  roofDriver: 9, roofPassenger: 9, triangles: 0, paint: "#ffffff",
};
export const ALL_SPECS: CarSpec[] = [CONCEPT_SPEC, ...CAR_SPECS];
export const specOf = (id: string) => ALL_SPECS.find((s) => s.id === id) ?? CONCEPT_SPEC;

// ---- The row in front of the mansion ------------------------------------------------------------------------------------------
/** Where the four cars stand: nose out, in a row on the east forecourt in front of the pavilion, outside the plaza where visitors stroll. */
export const PORCH_CARS = [
  { id: "ev-coupe-suv", x: 36, z: 6.8, heading: 0, radius: 1.1 },
  { id: "grand-tourer", x: 40.5, z: 6.8, heading: 0, radius: 1.1 },
  { id: "saloon", x: 45, z: 6.8, heading: 0, radius: 1.1 },
  { id: "roadster", x: 49.5, z: 6.8, heading: 0, radius: 1.1 },
] as const;
export type Spot = { x: number; z: number; heading: number };
/** Three circles cover a parked car: nose, middle and tail, so that nothing walks or drives through the ends. */
export const carCircles = (c: Spot, radius = 1.05) => [1.45, 0, -1.45].map((o) => ({ x: c.x + Math.sin(c.heading) * o, z: c.z + Math.cos(c.heading) * o, radius }));

/** The driveway: from the end of the row south along the lawn's edge, round the plaza and into the avenue's lane (2.4 m east of its middle). */
const TRUNK: [number, number][] = [[34, 17], [34, 24], [34, 32], [34, 47], [33.5, 51.5], [26, 54], [18, 54.2], [10.5, 54.2], [5.2, 55.2], [2.4, 58.5], [2.4, 62], [2.4, 65]];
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

// ---- Where every car is -----------------------------------------------------------------------------------------------------
/** A car's place now. The row gives the four their starting places; the concept car starts in its bay (PARKED in traffic-drive-physics.ts). */
export type Whereabouts = Spot & { y: number; away: boolean };
const place = new Map<string, Whereabouts>(PORCH_CARS.map((c) => [c.id, { x: c.x, z: c.z, heading: c.heading, y: 0, away: false }]));
export const whereabouts = (id: string) => place.get(id);
/** `current` is the car the driving code moves and draws itself (the last one the visitor drove); the row draws all the others. `revision` counts moves. */
export const fleet = { current: "concept", revision: 0 };
export function setWhereabouts(id: string, at: Spot & { y?: number }) {
  fleet.revision++;
  const w = place.get(id);
  if (w) { w.x = at.x; w.z = at.z; w.heading = at.heading; w.y = at.y ?? w.y; const bay = PORCH_CARS.find((c) => c.id === id); w.away = !!bay && Math.hypot(at.x - bay.x, at.z - bay.z) > 1.5; }
  else place.set(id, { x: at.x, z: at.z, heading: at.heading, y: at.y ?? 0, away: true });
}

// ---- Getting in -------------------------------------------------------------------------------------------------------------
/** From a seated person's hips down to the sole of the feet when the figure stands on its origin: the "Sit" pose of the people (people-human.tsx). */
export const SIT_HIP = .48;
/**
 * Where the visitor's body goes in car space to get in by the driver's door (and, backwards, out): standing beside the door, then
 * seated at the doorway with the hips just over the sill, then on the seat. `y` is where the soles of the feet would be.
 */
export function boardingPoints(spec: CarSpec, side: 1 | -1 = -1) {
  const [sx, sy, sz] = spec.seatDriver, shape = SHAPES[spec.id];
  const half = (shape?.width ?? spec.width) / 2;
  const hips = Math.max(sy, SILL + .04);
  return {
    outside: { x: side * (half + .7), y: 0, z: sz },
    doorway: { x: side * (half - .2), y: hips - SIT_HIP, z: sz },
    seat: { x: sx, y: sy - SIT_HIP, z: sz },
    /** Seated, how far the head top stands above the hips (m). */
    head: .88,
  };
}
