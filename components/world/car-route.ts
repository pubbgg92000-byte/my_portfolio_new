// Roads, parking bays and the autopilot of the visitor's car. Pure maths: no scene, no DOM.
// Every road is a loop that starts and ends at the junction of the avenue and the ring road, and
// traffic keeps left. A route is the rest of the current road, then whole roads, then the stop.
import { AVENUE, insideHall, MAKER_STREET, pavementGaps, PLACES, PLAZA, RING, resolveCar, ringCurve } from "./layout";
import { drivewayFrom, PORCH_CARS } from "./garage";
import { HILL_PARKING, HILL_ROAD, HILL_ROAD_WIDTH, hillRoadAt, type RoadPoint } from "./hill-road";
import { CAR, type DriveBody, type DriveInputLike } from "./traffic-drive-physics";

type Pt = [number, number];
type End = "N" | "S" | "E" | "W";
type Road = {
  id: "ring-out" | "ring-in" | "avenue" | "plaza";
  x: number[]; z: number[]; heading: number[]; n: number;
  /** Side of the junction the road leaves from and comes back to. */
  from: End; to: End;
  /** Comfortable speed (m/s) and how far left of the lane its bays are (0: stop on the lane). */
  speed: number; bay: number;
};
/** A place to pull over: on `road`, `i` metres along it, `side` metres left of the lane. */
export type Stop = { road: number; i: number; side: number; x: number; z: number; heading: number };

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

/** Points one metre apart along a polyline. */
function resample(points: Pt[], step = 1): Pt[] {
  const out: Pt[] = [points[0]];
  let need = step;
  for (let k = 1; k < points.length; k++) {
    const [ax, az] = points[k - 1], [bx, bz] = points[k];
    const d = Math.hypot(bx - ax, bz - az);
    let at = need;
    for (; at <= d; at += step) out.push([ax + (bx - ax) * at / d, az + (bz - az) * at / d]);
    need = at - d;
  }
  return out;
}
/** Rounds the corners of a path by averaging each point with its neighbours. */
function smooth(points: Pt[], reach: number): Pt[] {
  return points.map((p, i) => {
    const r = Math.min(reach, i, points.length - 1 - i);
    let x = 0, z = 0;
    for (let k = i - r; k <= i + r; k++) { x += points[k][0]; z += points[k][1]; }
    return r ? [x / (2 * r + 1), z / (2 * r + 1)] : p;
  });
}
const headings = (points: Pt[]) => points.map((_, i) => {
  const a = points[Math.max(0, i - 1)], b = points[Math.min(points.length - 1, i + 1)];
  return Math.atan2(b[0] - a[0], b[1] - a[1]);
});

const LANE = 2.4, RING_LANE = 3, CLEAR = 14, SOUTH = 124, NORTH = 100;
/** Where the avenue turns round, just short of the pier rails. */
const TURN = 222;
/** Radius of the drive round the fountain. */
const DRIVE = 14;

/** The ring lane at `offset`, cut open at the junction. */
function ringLane(offset: number, reverse: boolean): Pt[] {
  const points = ringCurve(offset).getSpacedPoints(900).slice(0, -1).map((p): Pt => [p.x, p.z]);
  if (reverse) points.reverse();
  const inside = (p: Pt) => p[1] > 0 && Math.abs(p[0]) < CLEAR;
  const start = points.findIndex((p, i) => !inside(p) && inside(points[(i + points.length - 1) % points.length]));
  return [...points.slice(start), ...points.slice(0, start)].filter((p) => !inside(p));
}
function avenueLoop(): Pt[] {
  const bulb = Array.from({ length: 13 }, (_, k): Pt => [Math.cos(k / 12 * Math.PI) * 4.2, TURN + Math.sin(k / 12 * Math.PI) * 4.2]);
  return smooth(resample([[LANE, SOUTH], [LANE, TURN - 10], ...bulb, [-LANE, TURN - 10], [-LANE, SOUTH]]), 3);
}
function plazaLoop(): Pt[] {
  const round = Array.from({ length: 41 }, (_, k): Pt => { const a = .75 + k / 40 * (Math.PI * 2 - 1.5); return [PLAZA.x - Math.sin(a) * DRIVE, PLAZA.z + Math.cos(a) * DRIVE]; });
  return smooth(resample([[-LANE, NORTH], [-LANE, 54], ...round, [LANE, 54], [LANE, NORTH]]), 4);
}
const road = (id: Road["id"], points: Pt[], from: End, to: End, speed: number, bay: number): Road => {
  const p = resample(points);
  return { id, x: p.map((q) => q[0]), z: p.map((q) => q[1]), heading: headings(p), n: p.length, from, to, speed, bay };
};
export const ROADS: Road[] = [
  road("ring-out", ringLane(RING_LANE, false), "W", "E", 16, 4.4),
  road("ring-in", ringLane(-RING_LANE, true), "E", "W", 16, 4.4),
  road("avenue", avenueLoop(), "S", "S", 13, 3.65),
  road("plaza", plazaLoop(), "N", "N", 10, 3.65),
];

/** Across the junction: from the end of one road to the start of another. */
function across(from: Road, to: Road): Pt[] {
  const a: Pt = [from.x[from.n - 1], from.z[from.n - 1]], b: Pt = [to.x[0], to.z[0]];
  const along = from.to === "N" || from.to === "S", leaves = to.from === "N" || to.from === "S";
  if (along === leaves) return resample([a, b]);
  const corner: Pt = along ? [a[0], b[1]] : [b[0], a[1]];
  return resample(Array.from({ length: 25 }, (_, k): Pt => {
    const t = k / 24, u = 1 - t;
    return [u * u * a[0] + 2 * u * t * corner[0] + t * t * b[0], u * u * a[1] + 2 * u * t * corner[1] + t * t * b[1]];
  }));
}

const stopAt = (road: number, i: number, side: number): Stop => {
  const r = ROADS[road], h = r.heading[i];
  return { road, i, side, x: r.x[i] + Math.cos(h) * side, z: r.z[i] - Math.sin(h) * side, heading: h };
};
/** The car can stand here without touching anything. */
const fits = (s: { x: number; z: number; heading: number }) => [CAR.circleOffset, 0, -CAR.circleOffset].every((o) => {
  const x = s.x + Math.sin(s.heading) * o, z = s.z + Math.cos(s.heading) * o, [rx, rz] = resolveCar(x, z, CAR.circleRadius);
  return Math.hypot(rx - x, rz - z) < .01;
});
/** In front of the mansion steps, on the drive round the fountain. */
const FRONT: Stop = (() => {
  const road = 3, r = ROADS[road];
  let best = 0;
  for (let i = 0; i < r.n; i++) if (r.z[i] < r.z[best]) best = i;
  return stopAt(road, best, 0);
})();

/** Every spot where the car may pull over: straight kerbs, clear of the junction, the crossing and Maker Street. */
const KERBS: Stop[] = [FRONT, ...ROADS.flatMap((r, road) => {
  const spots: Stop[] = [];
  for (let i = 18; i < r.n - 24; i++) {
    const x = r.x[i], z = r.z[i];
    if (Math.abs(wrap(r.heading[i + 6] - r.heading[i - 6])) > .02) continue;
    if (r.id === "plaza" && (z < 77 || z > 90)) continue;
    if (r.id === "avenue" && (x > 0 && Math.abs(z - MAKER_STREET.z) < 14 || z > TURN - 12)) continue;
    if (r.id.startsWith("ring") && Math.abs(x) < 30 && z > 0) continue;
    const s = stopAt(road, i, r.bay);
    if (fits(s)) spots.push(s);
  }
  return spots;
})];
/** The kerb nearest to a point. Inside the mansion that is the front steps. */
export function nearestStop(x: number, z: number, from: readonly Stop[] = KERBS): Stop {
  if (insideHall(x, z)) return FRONT;
  let best = from[0], least = Infinity;
  for (const s of from) { const d = Math.hypot(s.x - x, s.z - z); if (d < least) { least = d; best = s; } }
  return best;
}

/** Parking bays: the car's own beside the avenue, then one near every place outdoors (neighbours share). */
export const HOME: Stop = nearestStop(-6, 80);
const byPlace = new Map<string, Stop[]>();
export const BAYS: Stop[] = [HOME];
const bay = (near: Stop) => {
  const shared = BAYS.find((b) => b.road === near.road && Math.abs(b.i - near.i) < 12);
  if (!shared) BAYS.push(near);
  return shared ?? near;
};
for (const place of PLACES) {
  const [x, z] = place.position;
  const near = insideHall(x, z, place.floor) ? FRONT : nearestStop(x, z);
  if (near === FRONT) { byPlace.set(place.id, [FRONT]); continue; }
  const stops = [bay(near)];
  // Each side of the ring road runs one way only. A bay across the road can save a long way round.
  if (near.road < 2) {
    const other = nearestStop(x, z, KERBS.filter((s) => s.road === 1 - near.road));
    if (Math.hypot(other.x - near.x, other.z - near.z) < 30) stops.push(bay(other));
  }
  byPlace.set(place.id, stops);
}
/** Bays cut into the kerb (all but the front of the mansion), drawn by env-roads: centre, heading, and length and width in metres. */
export const KERB_BAYS = BAYS.filter((b) => b.side).map((b) => {
  const r = ROADS[b.road], side = b.road < 2 ? RING.roadWidth / 2 + 1.35 - RING_LANE : AVENUE.width / 2 + 1.05 - LANE;
  return { x: r.x[b.i] + Math.cos(b.heading) * side, z: r.z[b.i] - Math.sin(b.heading) * side, heading: b.heading, length: 8.6, width: b.road < 2 ? 2.7 : 2.1 };
});
/** Metres along and across the nearest bay's own axes, or null away from all of them. */
export function bayAt(x: number, z: number, reach = 0) {
  for (const b of KERB_BAYS) {
    const dx = x - b.x, dz = z - b.z, s = Math.sin(b.heading), c = Math.cos(b.heading);
    if (Math.abs(dx * s + dz * c) < b.length / 2 + reach && Math.abs(dx * c - dz * s) < b.width / 2 + .3) return b;
  }
  return null;
}
pavementGaps.push((x, z) => !!bayAt(x, z, 1.3));
/** Where the car may stop for a place, nearest first. */
export const stopsFor = (id: string): readonly Stop[] => (id === "observatory" && HILL_STOPS.length ? HILL_STOPS : byPlace.get(id)) ?? [FRONT];
/** The best stop for a place from here: the drive counts by the metre, the walk at the end ten times as much. */
export function routeTo(id: string, from: { x: number; z: number; heading: number }) {
  const place = PLACES.find((p) => p.id === id);
  return stopsFor(id).map((stop) => ({ stop, route: routeFor(from, stop) }))
    .reduce((a, b) => {
      const cost = ({ stop, route }: typeof a) => route.n + (place ? 10 * Math.hypot(stop.x - place.position[0], stop.z - place.position[1]) : 0);
      return cost(b) < cost(a) ? b : a;
    });
}

export type Route = {
  x: number[]; z: number[]; n: number;
  /** Top speed at each metre, for bends, the road and the stop at the end. */
  limit: number[];
  /** Metres along the route of the crossing's stop lines. */
  lines: number[];
};

const PULL = 15;
/** The nearest lane point that runs the way the car faces. */
function join(x: number, z: number, heading: number) {
  let best = { road: 0, i: 0, d: Infinity };
  ROADS.forEach((r, road) => {
    for (let i = 0; i < r.n; i++) {
      if (Math.cos(r.heading[i] - heading) < .2) continue;
      const d = Math.hypot(r.x[i] - x, r.z[i] - z);
      if (d < best.d) best = { road, i, d };
    }
  });
  return best;
}
/** Whether the car stands close enough to a lane to drive off by itself. */
export const onRoad = (b: { x: number; z: number; heading: number }) => join(b.x, b.z, b.heading).d < 6 || hillRoadAt(b.x, b.z).d < HILL_ROAD_WIDTH / 2 + 3;

/** Drive from where the car stands to a stop, by the shortest way that needs no U-turn. */
export function planRoute(from: { x: number; z: number; heading: number }, stop: Stop): Route {
  const { points, speeds } = planPoints(from, stop);
  return finishRoute(points, speeds);
}
type Leg = { points: Pt[]; speeds: number[] };
/** The way along the roads, with the pull out of the bay at one end and into the next at the other. */
function planPoints(from: { x: number; z: number; heading: number }, stop: Stop): Leg {
  const start = join(from.x, from.z, from.heading);
  // Shortest list of roads after the current one. Roads never lead straight back into themselves from the same side.
  type Way = { roads: number[]; length: number };
  let ways: Way[] = [{ roads: [start.road], length: ROADS[start.road].n - start.i }], best: Way | null = null;
  if (stop.road === start.road && stop.i > start.i + 8) best = { roads: [start.road], length: stop.i - start.i };
  for (let hop = 0; hop < 3; hop++) {
    const next: Way[] = [];
    for (const way of ways) {
      const last = ROADS[way.roads[way.roads.length - 1]];
      ROADS.forEach((r, i) => {
        if (r.from === last.to) return;
        if (i === stop.road) { const length = way.length + stop.i + 20; if (!best || length < best.length) best = { roads: [...way.roads, i], length }; }
        next.push({ roads: [...way.roads, i], length: way.length + r.n + 20 });
      });
    }
    ways = next;
  }
  const { roads } = best!;
  const points: Pt[] = [], speeds: number[] = [];
  roads.forEach((id, k) => {
    const r = ROADS[id], a = k ? 0 : start.i, b = k === roads.length - 1 ? stop.i : r.n - 1;
    if (k) for (const p of across(ROADS[roads[k - 1]], r).slice(1, -1)) { points.push(p); speeds.push(8); }
    for (let i = a; i <= b; i++) { points.push([r.x[i], r.z[i]]); speeds.push(r.id === "plaza" && r.z[i] < 62 ? 7.5 : r.speed); }
  });
  // Pull out of the bay at one end and into it at the other, both with a smooth sideways shift.
  const h = headings(points), ease = (t: number) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
  const off = (from.x - points[0][0]) * Math.cos(h[0]) - (from.z - points[0][1]) * Math.sin(h[0]);
  const last = points.length - 1;
  const shifted = points.map(([x, z], i): Pt => {
    const side = off * ease(1 - i / PULL) + stop.side * ease(1 - (last - i - 2) / PULL);
    return [x + Math.cos(h[i]) * side, z - Math.sin(h[i]) * side];
  });
  return { points: shifted, speeds };
}
/** Speeds for the bends and the stop at the end, and where the crossing's stop lines are. */
export function finishRoute(shifted: Pt[], speeds: number[]): Route {
  const last = shifted.length - 1;
  const limit = [...speeds], turn = headings(shifted);
  for (let i = 0; i <= last; i++) {
    const bend = Math.abs(wrap(turn[Math.min(last, i + 3)] - turn[Math.max(0, i - 3)])) / 6;
    if (bend > .004) limit[i] = Math.min(limit[i], Math.max(3, Math.sqrt(2.4 / bend)));
  }
  limit[last] = 0;
  for (let i = last - 1; i >= 0; i--) limit[i] = Math.min(limit[i], Math.sqrt(limit[i + 1] ** 2 + 2 * 2.6));
  const lines: number[] = [];
  shifted.forEach(([x, z], i) => {
    const next = shifted[i + 1];
    if (!next || Math.abs(x) > 5) return;
    if (z > STOP_SOUTH && next[1] <= STOP_SOUTH || z < STOP_NORTH && next[1] >= STOP_NORTH) lines.push(i);
  });
  return { x: shifted.map((p) => p[0]), z: shifted.map((p) => p[1]), n: shifted.length, limit, lines };
}
/** Stop lines of the avenue crossing, as drawn by env-roads (ZEBRA). */
const STOP_SOUTH = 104.4, STOP_NORTH = 99.3;

export type Pilot = { route: Route; at: number; stuck: number; ghost: number };
export const newPilot = (route: Route): Pilot => ({ route, at: 0, stuck: 0, ghost: 0 });
export const remaining = (p: Pilot) => Math.max(0, p.route.n - 1 - p.at);

/** Something to stop for: a circle, with the speed of whatever it belongs to along its heading. */
export type Ahead = { x: number; z: number; radius: number; vx: number; vz: number };

/**
 * Steering, gas and brake for the next frame. `hold` is true while the crossing shows red or amber.
 * Returns null once the car has stopped at the end of the route.
 */
export function pilot(p: Pilot, b: DriveBody, dt: number, ahead: readonly Ahead[], hold: boolean): DriveInputLike | null {
  const { route: r } = p, last = r.n - 1;
  // Progress only moves forward, so a road that passes close to itself cannot pull the car back.
  let least = Infinity, at = p.at;
  for (let i = Math.floor(p.at); i <= Math.min(last, p.at + 12); i++) {
    const d = Math.hypot(r.x[i] - b.x, r.z[i] - b.z);
    if (d < least) { least = d; at = i; }
  }
  p.at = at;
  const v = Math.max(0, b.vf), left = last - at;
  if (left < 1.5 && v < .5) return null;

  let want = r.limit[Math.min(last, at + 1)];
  if (left < 6) want = Math.min(want, Math.max(.8, left * .8));
  const roomFor = (gap: number, speed = 0) => { want = Math.min(want, speed + Math.sqrt(Math.max(0, 2 * 3 * (gap - 1.6)))); };
  let waiting = false;
  if (hold) for (const line of r.lines) {
    const gap = line - at - CAR.length / 2;
    // Too late to stop comfortably: drive on.
    if (gap > -.5 && gap < 60 && v * v / (2 * Math.max(.1, gap)) < 7) { roomFor(gap + 1); waiting ||= gap < 6; }
  }
  p.ghost = Math.max(0, p.ghost - dt);
  if (!p.ghost) for (const o of ahead) {
    for (let i = at + 1; i <= Math.min(last, at + 32); i++) {
      if (Math.hypot(r.x[i] - o.x, r.z[i] - o.z) > o.radius + 1.05) continue;
      const nx = r.x[i] - r.x[i - 1], nz = r.z[i] - r.z[i - 1];
      roomFor(i - at - CAR.length / 2, Math.max(0, o.vx * nx + o.vz * nz));
      break;
    }
  }
  // Two cars can wait for each other. After a while this one goes.
  p.stuck = v < .4 && !waiting && left > 2 ? p.stuck + dt : 0;
  if (p.stuck > 5) { p.ghost = 5; p.stuck = 0; }

  const reach = 2.1 + v * .5;
  const j = Math.min(last, Math.round(at + reach));
  // Past the end of the route, keep pointing the way it ends.
  const over = Math.max(0, at + reach - last), dx = r.x[last] - r.x[last - 2], dz = r.z[last] - r.z[last - 2], len = Math.hypot(dx, dz) || 1;
  const tx = r.x[j] + dx / len * over, tz = r.z[j] + dz / len * over;
  const angle = wrap(Math.atan2(tx - b.x, tz - b.z) - b.heading);
  const wheel = Math.atan2(2 * CAR.wheelbase * Math.sin(angle), Math.hypot(tx - b.x, tz - b.z));
  const authority = .68 / (1 + Math.pow(v / 10, 1.5));
  const error = want - v;
  return {
    steer: clamp(-wheel / authority, -1, 1),
    throttle: want < .15 && v < 1 ? (v > .1 ? -.3 : 0) : clamp(error > 0 ? .12 + error * .45 : error * .28, -1, .85),
    handbrake: false,
  };
}

// ---- Out of the row in front of the mansion, and up the hill ------------------------------------------------------------------
type Spot = { x: number; z: number; heading: number };
/** The bay of the row the car stands in, or null elsewhere. */
export const porchBay = (b: Spot) => PORCH_CARS.find((c) => Math.hypot(c.x - b.x, c.z - b.z) < 2.2 && Math.abs(wrap(c.heading - b.heading)) < .6) ?? null;

/** The road up the hill, one metre apart. Empty until the hill is built. */
const hillPoints = (road: readonly RoadPoint[]): Pt[] => (road.length > 1 ? resample(road.map((p): Pt => [p.x, p.z])) : []);
/** The bays at the top as stops (`road` -1: no road of the ring system leads to them). */
export const HILL_STOPS: Stop[] = HILL_PARKING.map((b) => ({ road: -1, i: 0, side: 0, x: b.x, z: b.z, heading: b.heading }));
const isHill = (stop: Stop) => stop.road < 0;

/** Where the hill road leaves the ring: the nearest point of either lane to its foot. */
function junction(foot: Pt): Stop {
  let best = { road: 0, i: 0, d: Infinity };
  for (let road = 0; road < 2; road++) for (let i = 0; i < ROADS[road].n; i++) {
    const d = Math.hypot(ROADS[road].x[i] - foot[0], ROADS[road].z[i] - foot[1]);
    if (d < best.d) best = { road, i, d };
  }
  return stopAt(best.road, best.i, 0);
}
const toward = (a: Pt, b: Pt, speed: number): Leg => {
  const points = resample([a, b]);
  return { points, speeds: points.map(() => speed) };
};
/** From the ring to the bay: along the hill road, then a few metres straight into the bay. */
function climb(foot: Stop, stop: Stop, road: Pt[]): Leg {
  const bayLead: Pt = [stop.x - Math.sin(stop.heading) * 4, stop.z - Math.cos(stop.heading) * 4];
  const legs = [toward([foot.x, foot.z], road[0], 7), { points: road, speeds: road.map(() => 6) }, toward(road[road.length - 1], bayLead, 4), toward(bayLead, [stop.x, stop.z], 2.5)];
  return { points: legs.flatMap((l, k) => (k ? l.points.slice(1) : l.points)), speeds: legs.flatMap((l, k) => (k ? l.speeds.slice(1) : l.speeds)) };
}

/**
 * The route to a stop from anywhere: from a bay in the row in front of the mansion the car first takes the driveway, from the top of
 * the hill it first comes down the hill road; the stop may be a bay up the hill, which the way leads to through the ring road.
 */
export function routeFor(from: Spot, stop: Stop): Route {
  const road = hillPoints(HILL_ROAD);
  let start = from, before: Leg | null = null;
  const bay = porchBay(from);
  if (bay) {
    const way = drivewayFrom(bay);
    for (let z = 65; z <= 70; z++) way.push([2.4, z]);
    before = { points: way, speeds: way.map(() => 5) };
    start = { x: 2.4, z: 70, heading: 0 };
  } else if (road.length && hillRoadAt(from.x, from.z).d < HILL_ROAD_WIDTH / 2 + 3 && Math.hypot(from.x - road[0][0], from.z - road[0][1]) > 8) {
    let near = 0;
    road.forEach((p, i) => { if (Math.hypot(p[0] - from.x, p[1] - from.z) < Math.hypot(road[near][0] - from.x, road[near][1] - from.z)) near = i; });
    const down = road.slice(0, near + 1).reverse(), foot = junction(road[0]);
    const lead = toward(down[down.length - 1], [foot.x, foot.z], 7);
    before = { points: [...down, ...lead.points.slice(1)], speeds: [...down.map(() => 6), ...lead.speeds.slice(1)] };
    start = { x: foot.x, z: foot.z, heading: foot.heading };
  }
  let main: Leg;
  if (isHill(stop) && road.length) {
    const foot = junction(road[0]), first = planPoints(start, foot), up = climb(foot, stop, road);
    main = { points: [...first.points, ...up.points.slice(1)], speeds: [...first.speeds, ...up.speeds.slice(1)] };
  } else main = planPoints(start, stop);
  if (!before) return finishRoute(main.points, main.speeds);
  return finishRoute([...before.points, ...main.points.slice(1)], [...before.speeds, ...main.speeds.slice(1)]);
}
