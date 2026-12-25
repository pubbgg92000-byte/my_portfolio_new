// Roads, parking bays and the autopilot of the visitor's car. Pure maths: no scene, no DOM.
// Every road is a loop that starts and ends at the junction of the avenue and the ring road, and
// traffic keeps left. A route is the rest of the current road, then whole roads, then the stop.
// No road goes through the estate gate: the plaza behind it belongs to people, so the way north turns round outside.
import { AVENUE, CROSSING, insideHall, MAKER_STREET, pavementGaps, PLACES, RING, RING_LANES, resolveCar, ringCurve } from "./layout";
import { drivewayFrom, PORCH_CARS } from "./garage";
import { HILL_PARKING, HILL_ROAD, HILL_ROAD_WIDTH, hillRoadAt, padCut, type RoadPoint } from "./hill-road";
import { CAR, type DriveBody, type DriveInputLike } from "./traffic-drive-physics";

type Pt = [number, number];
type End = "N" | "S" | "E" | "W";
type Road = {
  id: "ring-out" | "ring-in" | "avenue" | "gate";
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

const LANE = 2.4, RING_LANE = RING_LANES.outer, CLEAR = 14, SOUTH = 126, NORTH = 100;
/** Where the avenue turns round, just short of the pier rails. */
const TURN = 222;
/**
 * The turning circle in front of the estate gate (z 65). The carriageway is 10 m wide there and the car has to stay on it, so it is
 * driven at walking pace, and its middle is a little to the left because a car runs wide on the way out.
 */
const CIRCLE = { x: -.4, z: 70.5, radius: 4.1, speed: 2.5 };
/** From here south the lane that comes back from the gate runs straight: the driveway and a car leaving the bay join it. */
const MERGE = 85;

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
/** The last stretch north: past the visitor's bay (z 80), round in front of the gate and back. */
function gateLoop(): Pt[] {
  const bulb = Array.from({ length: 13 }, (_, k): Pt => [CIRCLE.x - Math.cos(k / 12 * Math.PI) * CIRCLE.radius, CIRCLE.z - Math.sin(k / 12 * Math.PI) * CIRCLE.radius]);
  return smooth(resample([[-LANE, NORTH], [-LANE, 76], ...bulb, [LANE, MERGE - 3], [LANE, NORTH]]), 3);
}
const road = (id: Road["id"], points: Pt[], from: End, to: End, speed: number, bay: number): Road => {
  const p = resample(points);
  return { id, x: p.map((q) => q[0]), z: p.map((q) => q[1]), heading: headings(p), n: p.length, from, to, speed, bay };
};
export const ROADS: Road[] = [
  road("ring-out", ringLane(RING_LANE, false), "W", "E", 16, 3.65),
  road("ring-in", ringLane(-RING_LANE, true), "E", "W", 16, 3.65),
  road("avenue", avenueLoop(), "S", "S", 13, 3.65),
  road("gate", gateLoop(), "N", "N", 10, 3.65),
];
const GATE = 3;

/** Across the junction: from the end of one road to the start of another. */
function across(from: Road, to: Road): Pt[] {
  const a: Pt = [from.x[from.n - 1], from.z[from.n - 1]], b: Pt = [to.x[0], to.z[0]];
  const along = from.to === "N" || from.to === "S", leaves = to.from === "N" || to.from === "S";
  if (along === leaves) return resample([a, b]);
  const corner: Pt = along ? [a[0], b[1]] : [b[0], a[1]];
  // A turn across the other carriageway stays straight on the ring until it is past the rounded end of the median (8.7 m from the middle).
  const c: Pt = [...a], d: Pt = [...b], ring = along ? d : c, far = Math.abs(a[0] - b[0]) - 11;
  if (far > 2) ring[0] -= Math.sign(ring[0]) * far;
  return resample([a, ...Array.from({ length: 25 }, (_, k): Pt => {
    const t = k / 24, u = 1 - t;
    return [u * u * c[0] + 2 * u * t * corner[0] + t * t * d[0], u * u * c[1] + 2 * u * t * corner[1] + t * t * d[1]];
  }), b]);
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
/** The visitor's own bay, on the left of the way to the gate. It serves the mansion and everything behind the gate. */
const gateStop = (at: number) => stopAt(GATE, ROADS[GATE].z.findIndex((z) => Math.abs(z - at) < .5), ROADS[GATE].bay);
export const HOME: Stop = gateStop(80);
/** The place behind it, for the second of the visitor's cars. */
export const SPARE: Stop = gateStop(89);

/** Every spot where the car may pull over: straight kerbs, clear of the junction, the crossing and Maker Street. */
const KERBS: Stop[] = [HOME, ...ROADS.flatMap((r, road) => {
  const spots: Stop[] = [];
  if (road === GATE) return spots;
  for (let i = 18; i < r.n - 24; i++) {
    const x = r.x[i], z = r.z[i];
    if (Math.abs(wrap(r.heading[i + 6] - r.heading[i - 6])) > .02) continue;
    if (r.id === "avenue" && (x > 0 && Math.abs(z - MAKER_STREET.z) < 14 || z > TURN - 12)) continue;
    if (r.id.startsWith("ring") && Math.abs(x) < 30 && z > 0) continue;
    const s = stopAt(road, i, r.bay);
    if (fits(s)) spots.push(s);
  }
  return spots;
})];
/** The kerb nearest to a point. Inside the mansion that is the bay outside the gate. */
export function nearestStop(x: number, z: number, from: readonly Stop[] = KERBS): Stop {
  if (insideHall(x, z)) return HOME;
  let best = from[0], least = Infinity;
  for (const s of from) { const d = Math.hypot(s.x - x, s.z - z); if (d < least) { least = d; best = s; } }
  return best;
}

/** Parking bays: the car's own beside the avenue, then one near every place outdoors (neighbours share). */
const byPlace = new Map<string, Stop[]>();
export const BAYS: Stop[] = [HOME];
const bay = (near: Stop) => {
  const shared = BAYS.find((b) => b.road === near.road && Math.abs(b.i - near.i) < 12);
  if (!shared) BAYS.push(near);
  return shared ?? near;
};
for (const place of PLACES) {
  const [x, z] = place.position;
  const near = insideHall(x, z, place.floor) ? HOME : nearestStop(x, z);
  const stops = [bay(near)];
  // Each side of the ring road runs one way only. A bay across the road can save a long way round.
  if (near.road < 2) {
    const other = nearestStop(x, z, KERBS.filter((s) => s.road === 1 - near.road));
    if (Math.hypot(other.x - near.x, other.z - near.z) < 30) stops.push(bay(other));
  }
  byPlace.set(place.id, stops);
}
BAYS.push(SPARE);
/** Where a car comes to for somebody at (x, z): the nearest kerb, or the painted bay when there is one within a few steps of it. */
export function kerbNear(x: number, z: number): Stop {
  const kerb = nearestStop(x, z);
  return BAYS.find((b) => b !== SPARE && b.road === kerb.road && Math.abs(b.i - kerb.i) < 10) ?? kerb;
}
/** `stop` while none of the visitor's other cars stands there. Else the place behind their bay, and if that is taken too the nearest free kerb of the avenue. */
export function freeStop(stop: Stop, others: readonly { x: number; z: number }[]): Stop {
  const taken = (s: Stop) => others.some((o) => Math.hypot(o.x - s.x, o.z - s.z) < 5.5);
  if (!taken(stop)) return stop;
  if (stop === HOME && !taken(SPARE)) return SPARE;
  const near = (s: Stop) => Math.hypot(s.x - stop.x, s.z - stop.z);
  return KERBS.filter((s) => s.road !== GATE && !taken(s)).reduce((a, b) => (near(b) < near(a) ? b : a));
}
/** Bays cut into the kerb, drawn by env-roads: centre, heading, and length and width in metres. The visitor's is longer at the front, where the car turns out of it. */
export const KERB_BAYS = BAYS.map((b) => {
  const r = ROADS[b.road], side = b.road < 2 ? RING.roadWidth / 2 + 1.35 - RING_LANE : AVENUE.width / 2 + 1.05 - LANE, more = b === HOME ? 2.2 : b === SPARE ? .4 : 0;
  const x = r.x[b.i] + Math.cos(b.heading) * side + Math.sin(b.heading) * more / 2, z = r.z[b.i] - Math.sin(b.heading) * side + Math.cos(b.heading) * more / 2;
  return { x, z, heading: b.heading, length: 8.6 + more, width: b.road < 2 ? 2.7 : 2.1 };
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
export const stopsFor = (id: string): readonly Stop[] => (id === "observatory" && HILL_STOPS.length ? HILL_STOPS : byPlace.get(id)) ?? [HOME];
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
  /** `back[i]`: the car reverses from point i to the next (out of a bay, say). Absent when the whole way is forwards. */
  back?: boolean[];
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
/** Whether the car stands close enough to a lane to drive off by itself. Behind the gate no lane counts. */
export const onRoad = (b: { x: number; z: number; heading: number }) => {
  const near = join(b.x, b.z, b.heading);
  return near.d < 6 && !(near.road === GATE && b.z < 65) || hillRoadAt(b.x, b.z).d < HILL_ROAD_WIDTH / 2 + 3;
};
/**
 * The way out of the visitor's bay: one turn to the right across the carriageway into the lane going south, wide at first so that the tail
 * keeps off the hedge. Null for a car that does not stand at the kerb on the left, facing the gate.
 */
function turnOut(from: { x: number; z: number; heading: number }): Pt[] | null {
  if (from.x > -4.6 || from.x < -7 || from.z < 76 || from.z > 91 || Math.abs(wrap(from.heading - Math.PI)) > .3) return null;
  const wide = 12, first = .26, x = from.x + wide * (1 - Math.cos(first)), r = (LANE - x) / (1 + Math.cos(first));
  const lead = Array.from({ length: 7 }, (_, k): Pt => { const a = first * k / 6; return [from.x + wide * (1 - Math.cos(a)), from.z - wide * Math.sin(a)]; });
  const cx = LANE - r, cz = from.z - (wide - r) * Math.sin(first);
  const turn = Array.from({ length: 40 }, (_, k): Pt => { const a = first + (Math.PI - first) * (k + 1) / 40; return [cx - r * Math.cos(a), cz - r * Math.sin(a)]; });
  return resample([...lead, ...turn, [LANE, Math.max(MERGE, cz + 4)]]);
}

/** Drive from where the car stands to a stop, by the shortest way that needs no U-turn. */
export function planRoute(from: { x: number; z: number; heading: number }, stop: Stop): Route {
  const { points, speeds } = planPoints(from, stop);
  return finishRoute(points, speeds);
}
type Leg = { points: Pt[]; speeds: number[]; back?: boolean[] };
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
  const out = start.road === GATE && roads.length > 1 ? turnOut(from) : null;
  if (out) for (const p of out) { points.push(p); speeds.push(5); }
  roads.forEach((id, k) => {
    const r = ROADS[id], a = k ? 0 : out ? r.z.findLastIndex((z) => z <= out[out.length - 1][1]) + 1 : start.i, b = k === roads.length - 1 ? stop.i : r.n - 1;
    if (k) for (const p of across(ROADS[roads[k - 1]], r).slice(1, -1)) { points.push(p); speeds.push(8); }
    for (let i = a; i <= b; i++) { points.push([r.x[i], r.z[i]]); speeds.push(id === GATE && r.z[i] < 76 ? CIRCLE.speed : r.speed); }
  });
  // Pull out of the bay at one end and into it at the other, both with a smooth sideways shift.
  const h = headings(points), ease = (t: number) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
  const off = (from.x - points[0][0]) * Math.cos(h[0]) - (from.z - points[0][1]) * Math.sin(h[0]);
  // A stop only a few metres on leaves less room to pull in.
  const last = points.length - 1, pull = Math.min(PULL, last - 2);
  const shifted = points.map(([x, z], i): Pt => {
    const side = off * ease(1 - i / pull) + stop.side * ease(1 - (last - i - 2) / pull);
    return [x + Math.cos(h[i]) * side, z - Math.sin(h[i]) * side];
  });
  return { points: shifted, speeds };
}
/** With less road than this before the bay the car cannot pull in forwards: it drives past and reverses in. */
const PULL_IN = PULL + 9;
/** Along the lane past a bay close ahead, then back into it on the curve a car takes when it pulls out. */
function reverseIn(start: Stop, stop: Stop): Leg & { back: boolean[] } {
  const r = ROADS[stop.road], far = Math.min(r.n - 1, stop.i + PULL + 2), points: Pt[] = [], speeds: number[] = [], back: boolean[] = [];
  for (let i = start.i; i < far; i++) { points.push([r.x[i], r.z[i]]); speeds.push(r.speed); back.push(false); }
  for (let i = far; i >= stop.i; i--) {
    const t = clamp((far - i) / PULL, 0, 1), side = stop.side * t * t * (3 - 2 * t);
    points.push([r.x[i] + Math.cos(r.heading[i]) * side, r.z[i] - Math.sin(r.heading[i]) * side]); speeds.push(2.5); back.push(true);
  }
  return { points, speeds, back };
}
/** Speeds for the bends and the stop at the end, and where the crossing's stop lines are. */
export function finishRoute(shifted: Pt[], speeds: number[], back?: boolean[]): Route {
  const last = shifted.length - 1;
  const limit = [...speeds], turn = headings(shifted);
  for (let i = 0; i <= last; i++) {
    const bend = Math.abs(wrap(turn[Math.min(last, i + 3)] - turn[Math.max(0, i - 3)])) / 6;
    if (bend > .004) limit[i] = Math.min(limit[i], Math.max(3, Math.sqrt(2.4 / bend)));
  }
  limit[last] = 0;
  // Where the car changes between forwards and reverse it comes to a stop first.
  if (back) for (let i = 1; i < last; i++) if (back[i] !== back[i - 1]) limit[i] = 0;
  for (let i = last - 1; i >= 0; i--) limit[i] = Math.min(limit[i], Math.sqrt(limit[i + 1] ** 2 + 2 * 2.6));
  const lines: number[] = [];
  shifted.forEach(([x, z], i) => {
    const next = shifted[i + 1];
    if (!next || Math.abs(x) > 5) return;
    if (z > STOP_SOUTH && next[1] <= STOP_SOUTH || z < STOP_NORTH && next[1] >= STOP_NORTH) lines.push(i);
  });
  return { x: shifted.map((p) => p[0]), z: shifted.map((p) => p[1]), n: shifted.length, limit, lines, ...(back?.some(Boolean) ? { back: back.slice(0, last) } : {}) };
}
/** Stop lines of the avenue crossing, as drawn by env-roads (ZEBRA). */
const { stopSouth: STOP_SOUTH, stopNorth: STOP_NORTH } = CROSSING;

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
  // Reverse and forwards parts are followed one after the other: the search stops at the point where the car changes gear.
  const gear = (i: number) => !!r.back?.[Math.min(i, last - 1)];
  let turn = last;
  if (r.back) for (let i = Math.floor(p.at) + 1; i < last; i++) if (gear(i) !== gear(Math.floor(p.at))) { turn = i; break; }
  for (let i = Math.floor(p.at); i <= Math.min(turn, p.at + 12); i++) {
    const d = Math.hypot(r.x[i] - b.x, r.z[i] - b.z);
    if (d < least) { least = d; at = i; }
  }
  // Stopped just short of the point where it changes gear: that is where it was going.
  if (turn < last && at < turn && Math.abs(b.vf) < .4 && Math.hypot(r.x[turn] - b.x, r.z[turn] - b.z) < 1.8) at = turn;
  p.at = at;
  const back = gear(at), sign = back ? -1 : 1;
  const v = Math.max(0, sign * b.vf), left = last - at;
  if (left < 1.5 && Math.abs(b.vf) < .5) return null;

  let want = r.limit[Math.min(last, at + 1)];
  if (left < 6) want = Math.min(want, Math.max(.8, left * .8));
  const roomFor = (gap: number, speed = 0) => { want = Math.min(want, speed + Math.sqrt(Math.max(0, 2 * 3 * (gap - 1.6)))); };
  let waiting = false;
  if (hold) for (const line of r.lines) {
    const gap = line - at - CAR.length / 2;
    // Too late to stop comfortably: drive on. A car that rolls up to the line at walking pace always stops, even with its nose on it.
    const slow = v < 2.5;
    if (gap > (v < .3 ? -1.5 : -.5) && gap < 60 && (slow || v * v / (2 * Math.max(.1, gap)) < 7)) { roomFor(gap + 1); waiting ||= gap < 6; }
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
  // In reverse the car's tail leads: steer as a car facing the other way would, and turn the wheel the opposite way.
  const angle = wrap(Math.atan2(tx - b.x, tz - b.z) - b.heading - (back ? Math.PI : 0));
  const wheel = Math.atan2(2 * CAR.wheelbase * Math.sin(angle), Math.hypot(tx - b.x, tz - b.z));
  const authority = .68 / (1 + Math.pow(v / 10, 1.5));
  const error = want - v;
  const gas = want < .15 && v < 1 ? (v > .1 ? -.3 : 0) : clamp(error > 0 ? .12 + error * .45 : error * .28, -1, .85);
  return { steer: sign * clamp(-wheel / authority, -1, 1), throttle: sign * gas, handbrake: false };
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
/** A smooth curve from `a` leaving along `ta` to `b` arriving along `tb` (headings as unit vectors), a metre apart. */
function arc(a: Pt, ta: Pt, b: Pt, tb: Pt, pull: number): Pt[] {
  const k = Math.hypot(b[0] - a[0], b[1] - a[1]) * pull;
  const c1: Pt = [a[0] + ta[0] * k, a[1] + ta[1] * k], c2: Pt = [b[0] - tb[0] * k, b[1] - tb[1] * k];
  const dense = Array.from({ length: 41 }, (_, i): Pt => {
    const t = i / 40, u = 1 - t, w = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t];
    return [w[0] * a[0] + w[1] * c1[0] + w[2] * c2[0] + w[3] * b[0], w[0] * a[1] + w[1] * c1[1] + w[2] * c2[1] + w[3] * b[1]];
  });
  const out = resample(dense);
  if (Math.hypot(out[out.length - 1][0] - b[0], out[out.length - 1][1] - b[1]) > .05) out.push(b);
  return out;
}
/** The tightest bend of a path as a radius in metres. */
function tightest(points: Pt[]) {
  const h = headings(points);
  let worst = Infinity;
  for (let i = 2; i < points.length - 2; i++) worst = Math.min(worst, 4 / Math.max(1e-4, Math.abs(wrap(h[i + 2] - h[i - 2]))));
  return worst;
}
const unit = (heading: number): Pt => [Math.sin(heading), Math.cos(heading)];
/** The road point nearest (x, z). */
function nearestAt(road: Pt[], x: number, z: number) {
  let near = 0;
  road.forEach((p, i) => { if (Math.hypot(p[0] - x, p[1] - z) < Math.hypot(road[near][0] - x, road[near][1] - z)) near = i; });
  return near;
}
/** The tangent of the road at point i, in the direction of travel up the hill. */
const roadDir = (road: Pt[], i: number): Pt => {
  const a = road[Math.max(0, i - 2)], b = road[Math.min(road.length - 1, i + 2)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  return [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
};
/**
 * From the ring to the bay: along the hill road only as far as the bay, then one arc off the road and straight into it. The
 * point where the arc leaves the road is the one that gives the widest bend.
 */
function climb(foot: Stop, stop: Stop, road: Pt[]): Leg {
  const abreast = nearestAt(road, stop.x, stop.z), end = unit(stop.heading), B: Pt = [stop.x, stop.z];
  const tries: { i: number; path: Pt[] }[] = [];
  for (let back = 4; back <= 16; back += 2) {
    const i = Math.max(1, abreast - back);
    tries.push({ i, path: arc(road[i], roadDir(road, i), B, end, .5) });
  }
  const best = tries.reduce((a, c) => (tightest(c.path) > tightest(a.path) ? c : a));
  const up = toward([foot.x, foot.z], road[0], 8), onRoad = road.slice(0, best.i + 1);
  const points = [...up.points, ...onRoad.slice(1), ...best.path.slice(1)];
  const speeds = [...up.speeds, ...onRoad.slice(1).map(() => 10), ...best.path.slice(1).map(() => 4)];
  return { points, speeds };
}
/**
 * From a bay (or anywhere on the car park or road) down to the foot of the hill. A car standing in a bay first reverses out in one
 * arc onto the road and ends pointing downhill, then drives down forwards.
 */
function descend(from: Spot, road: Pt[], bay: boolean): Leg & { back: boolean[] } {
  let near = nearestAt(road, from.x, from.z);
  if (!bay) {
    const down = road.slice(0, near + 1).reverse();
    return { points: down, speeds: down.map(() => 10), back: down.map(() => false) };
  }
  const start: Pt = [from.x, from.z], tail = unit(from.heading + Math.PI);
  const tries: { i: number; path: Pt[] }[] = [];
  for (let ahead = 3; ahead <= 18; ahead += 3) {
    const i = Math.min(road.length - 2, near + ahead);
    tries.push({ i, path: arc(start, tail, road[i], roadDir(road, i), .5) });
  }
  const best = tries.reduce((a, c) => (tightest(c.path) > tightest(a.path) ? c : a));
  near = best.i;
  const down = road.slice(0, near + 1).reverse();
  const points = [...best.path, ...down.slice(1)];
  const back = points.map((_, i) => i < best.path.length - 1);
  return { points, speeds: [...best.path.map(() => 2.5), ...down.slice(1).map(() => 10)], back };
}

/** On the hill road or its car park. At the foot, beside the ring road, a car counts when it stands above the junction or faces down the hill. */
function onHill(from: Spot, road: Pt[]) {
  if (hillRoadAt(from.x, from.z).d >= HILL_ROAD_WIDTH / 2 + 3 && padCut(from.x, from.z).d >= 0) return false;
  const [ux, uz] = roadDir(road, 0), above = (from.x - road[0][0]) * ux + (from.z - road[0][1]) * uz;
  return above > 1 || Math.abs(wrap(from.heading - Math.atan2(-ux, -uz))) < .6;
}
/**
 * The route to a stop from anywhere: from a bay in the row in front of the mansion the car first takes the driveway, from the top of
 * the hill it first comes down the hill road; the stop may be a bay up the hill, which the way leads to through the ring road.
 */
export function routeFor(from: Spot, stop: Stop): Route {
  const road = hillPoints(HILL_ROAD);
  let start = from, before: Leg | null = null, joined: Stop | null = null;
  const bay = porchBay(from);
  if (bay) {
    const way = drivewayFrom(bay);
    for (let z = way[way.length - 1][1] + 1; z <= MERGE; z++) way.push([LANE, z]);
    before = { points: way, speeds: way.map(() => 5) };
    start = { x: LANE, z: MERGE, heading: 0 };
  } else if (road.length && onHill(from, road)) {
    const inBay = HILL_STOPS.some((s) => Math.hypot(s.x - from.x, s.z - from.z) < 2.5 && Math.abs(wrap(s.heading - from.heading)) < .6);
    const down = descend(from, road, inBay), foot = junction(road[0]);
    const lead = toward(down.points[down.points.length - 1], [foot.x, foot.z], 8);
    before = { points: [...down.points, ...lead.points.slice(1)], speeds: [...down.speeds, ...lead.speeds.slice(1)], back: [...down.back, ...lead.points.slice(1).map(() => false)] };
    start = joined = foot;
  }
  let main: Leg;
  if (isHill(stop) && road.length) {
    const foot = junction(road[0]), first = planPoints(start, foot), up = climb(foot, stop, road);
    main = { points: [...first.points, ...up.points.slice(1)], speeds: [...first.speeds, ...up.speeds.slice(1)] };
  } else if (joined && stop.road === joined.road && stop.i > joined.i && stop.i - joined.i < PULL_IN) main = reverseIn(joined, stop);
  else main = planPoints(start, stop);
  if (!before) return finishRoute(main.points, main.speeds);
  const points = [...before.points, ...main.points.slice(1)];
  const back = [...(before.back ?? before.points.map(() => false)), ...(main.back ?? main.points.map(() => false)).slice(1)];
  return finishRoute(points, [...before.speeds, ...main.speeds.slice(1)], back);
}
