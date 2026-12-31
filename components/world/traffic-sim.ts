import { passing, type Passing } from "./beauty-passing";
/**
 * Deterministic road-traffic simulation (no three.js, no DOM, no Math.random).
 *
 * Model: every car follows a closed lane by arc length `s`. Longitudinal motion uses the
 * Intelligent Driver Model (IDM). Each car also reacts to
 *   - corners (comfortable lateral acceleration, looked up ahead),
 *   - a stop line on a signal cycle (zebra crossing where the avenue meets the ring),
 *   - obstacles standing on the lane (the visitor on foot, or any other object).
 * A hard constraint after each step guarantees cars never overlap and never pass a stop line
 * that is closed for them, even if the IDM output is too soft.
 *
 * Public API for other files (e.g. a player-driven car, or minimap markers):
 *   const sim = new TrafficSim(lanes, { gates, signal, cars });
 *   sim.update(frameSeconds);               // fixed 1/60 s steps; dt clamped after a hidden tab
 *   sim.cars                                // read x, z, heading, speed, accel, steer, distance, brake
 *   sim.setObstacles([{ x, z, radius }]);   // call every frame with the visitor when on foot
 *   const mine = sim.spawn({ lane, s, external: true, ... });
 *       // external cars are not integrated here: the host sets mine.s / mine.v each frame and
 *       // calls sim.refresh(mine) to update x/z/heading. Other cars follow them like any leader.
 *   sim.remove(mine.id);
 *   sim.signal(sim.time)                    // "green" | "amber" | "red" for the ring road
 */

import { goRound, ROUND, ROUND_ROOM } from "./traffic-round";
import { BAYS, HOME, planRoute, ROADS, type Stop } from "./car-route";
import { CAR_HORN_EVENT, carEvent } from "./car-events";
import { CROSSING, RING, U_TURNS } from "./layout";

export type Lane = {
  length: number;
  n: number;
  ds: number;
  x: Float32Array;
  z: Float32Array;
  heading: Float32Array;
  curvature: Float32Array;
};

const TAU = Math.PI * 2;
const wrapAngle = (a: number) => a - TAU * Math.round(a / TAU);
const mod = (a: number, m: number) => ((a % m) + m) % m;

/** Resample a closed polyline into a uniform lane (about `ds` metres between samples). */
export function makeLane(points: readonly (readonly [number, number])[], ds = 1): Lane {
  const m = points.length;
  const cum = new Float64Array(m + 1);
  for (let i = 0; i < m; i++) {
    const a = points[i];
    const b = points[(i + 1) % m];
    cum[i + 1] = cum[i] + Math.hypot(b[0] - a[0], b[1] - a[1]);
  }
  const total = cum[m];
  const n = Math.max(8, Math.round(total / ds));
  const step = total / n;
  const x = new Float32Array(n);
  const z = new Float32Array(n);
  let seg = 0;
  for (let i = 0; i < n; i++) {
    const d = i * step;
    while (seg < m - 1 && cum[seg + 1] < d) seg++;
    const a = points[seg];
    const b = points[(seg + 1) % m];
    const t = (d - cum[seg]) / Math.max(1e-9, cum[seg + 1] - cum[seg]);
    x[i] = a[0] + (b[0] - a[0]) * t;
    z[i] = a[1] + (b[1] - a[1]) * t;
  }
  const heading = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const p = (i + n - 1) % n;
    const q = (i + 1) % n;
    heading[i] = Math.atan2(x[q] - x[p], z[q] - z[p]);
  }
  const raw = new Float32Array(n);
  const k = Math.max(1, Math.round(4 / step));
  for (let i = 0; i < n; i++) raw[i] = wrapAngle(heading[(i + k) % n] - heading[(i - k + n * 4) % n]) / (2 * k * step);
  const curvature = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    let sum = 0;
    for (let j = -k; j <= k; j++) sum += raw[(i + j + n * 4) % n];
    curvature[i] = sum / (2 * k + 1);
  }
  return { length: total, n, ds: step, x, z, heading, curvature };
}

export type LanePoint = { x: number; z: number; heading: number; curvature: number };

export function laneAt(lane: Lane, s: number, out: LanePoint): LanePoint {
  const f = mod(s, lane.length) / lane.ds;
  const i = Math.floor(f) % lane.n;
  const j = (i + 1) % lane.n;
  const t = f - Math.floor(f);
  out.x = lane.x[i] + (lane.x[j] - lane.x[i]) * t;
  out.z = lane.z[i] + (lane.z[j] - lane.z[i]) * t;
  out.heading = lane.heading[i] + wrapAngle(lane.heading[j] - lane.heading[i]) * t;
  out.curvature = lane.curvature[i] + (lane.curvature[j] - lane.curvature[i]) * t;
  return out;
}

export type SignalState = "green" | "amber" | "red";
export type SignalPlan = { cycle: number; green: number; amber: number; offset?: number };

/** Ring-road signal: green, then amber, then red while pedestrians cross. */
export function signalAt(plan: SignalPlan, t: number): SignalState {
  const c = mod(t + (plan.offset ?? 0), plan.cycle);
  if (c < plan.green) return "green";
  if (c < plan.green + plan.amber) return "amber";
  return "red";
}

/** A stop line on `lane`, `s` metres along it (where the car's front must halt). */
export type Gate = { lane: number; s: number };
export type Obstacle = { x: number; z: number; radius: number };

export type Car = Passing & {
  id: number;
  lane: number;
  s: number;
  v: number;
  a: number;
  v0: number;
  length: number;
  width: number;
  wheelbase: number;
  wheelRadius: number;
  /** Total distance rolled, metres. wheel angle = distance / wheelRadius. */
  distance: number;
  x: number;
  z: number;
  heading: number;
  curvature: number;
  /** 0..1 brake-light intensity. */
  brake: number;
  /** Front wheel steering angle (rad), from lane curvature. */
  steer: number;
  external: boolean;
  /** Free slot for the renderer (paint, body type...). */
  tag: number;
  // IDM parameters, per driver.
  accel: number;
  headway: number;
  // internal
  limitS: number;
  leaderV: number;
};

export type SpawnOptions = {
  lane: number;
  s: number;
  v?: number;
  v0?: number;
  length?: number;
  width?: number;
  wheelbase?: number;
  wheelRadius?: number;
  accel?: number;
  headway?: number;
  external?: boolean;
  tag?: number;
};

export type SimOptions = {
  gates?: Gate[];
  signal?: SignalPlan;
  /** Maximum lateral acceleration used to slow for bends (m/s^2). */
  lateral?: number;
};

export const STEP = 1 / 60;
export const MAX_FRAME = 0.25;
const MIN_GAP = 1.2; // bumper to bumper, hard limit
const COMFORT_BRAKE = 3;
const MAX_BRAKE = 9;
const STOP_MARGIN = 0.4;

export const wheelSpin = (distance: number, radius: number) => distance / radius;

type Lead = { gap: number; v: number; margin: number };

export class TrafficSim {
  readonly lanes: Lane[];
  readonly cars: Car[] = [];
  time = 0;
  private acc = 0;
  private nextId = 1;
  private readonly gates: Gate[];
  private readonly plan: SignalPlan;
  private readonly lateral: number;
  private obstacles: { lane: number; s: number; radius: number }[] = [];
  private order: number[][];
  private readonly tmp: LanePoint = { x: 0, z: 0, heading: 0, curvature: 0 };
  private readonly lead: Lead = { gap: 0, v: 0, margin: 0 };

  constructor(lanes: Lane[], options: SimOptions = {}) {
    this.lanes = lanes;
    this.gates = options.gates ?? [];
    this.plan = options.signal ?? { cycle: 36, green: 20, amber: 3 };
    this.lateral = options.lateral ?? 2.2;
    this.order = lanes.map(() => []);
  }

  /** Seconds of simulated time not yet stepped; render at position + heading * speed * lag for smooth motion. */
  get lag() { return this.acc; }

  signal(t = this.time): SignalState {
    return signalAt(this.plan, t);
  }

  spawn(o: SpawnOptions): Car {
    const car: Car = {
      id: this.nextId++, lane: o.lane, s: mod(o.s, this.lanes[o.lane].length), v: o.v ?? 0, a: 0, v0: o.v0 ?? 12,
      length: o.length ?? 4.4, width: o.width ?? 1.8, wheelbase: o.wheelbase ?? 2.7, wheelRadius: o.wheelRadius ?? 0.33,
      distance: 0, x: 0, z: 0, heading: 0, curvature: 0, brake: 0, steer: 0, external: Boolean(o.external), tag: o.tag ?? 0,
      accel: o.accel ?? 1.9, headway: o.headway ?? 1.4, limitS: Infinity, leaderV: 0,
    };
    this.cars.push(car);
    this.refresh(car);
    this.reorder();
    return car;
  }

  remove(id: number) {
    const i = this.cars.findIndex((c) => c.id === id);
    if (i >= 0) this.cars.splice(i, 1);
    this.reorder();
  }

  /** Recompute x, z, heading from lane and s (call after moving an external car). */
  refresh(car: Car) {
    const p = laneAt(this.lanes[car.lane], car.s, this.tmp);
    car.x = p.x;
    car.z = p.z;
    car.heading = p.heading;
    car.curvature = p.curvature;
    car.steer = Math.max(-0.49, Math.min(0.49, Math.atan(car.wheelbase * p.curvature)));
  }

  private reorder() {
    this.order = this.lanes.map((lane, li) =>
      this.cars.map((c, i) => ({ c, i })).filter(({ c }) => c.lane === li).sort((a, b) => a.c.s - b.c.s).map(({ i }) => i),
    );
  }

  /** Obstacles on foot or otherwise; cars brake for any that stand on their lane. */
  setObstacles(list: readonly Obstacle[]) {
    this.obstacles.length = 0;
    for (const o of list) {
      this.lanes.forEach((lane, li) => {
        let best = Infinity;
        let bestS = 0;
        for (let i = 0; i < lane.n; i += 2) {
          const d = Math.hypot(lane.x[i] - o.x, lane.z[i] - o.z);
          if (d < best) { best = d; bestS = i * lane.ds; }
        }
        // Cars are about 1.9 m wide; add a margin so we stop before clipping.
        if (best < o.radius + 1.7) this.obstacles.push({ lane: li, s: bestS, radius: o.radius });
      });
    }
  }

  /** Advance by a frame time. Uses fixed steps and clamps long gaps (hidden tab). */
  update(dt: number) {
    this.acc += Math.min(Math.max(dt, 0), MAX_FRAME);
    let guard = 20;
    while (this.acc >= STEP && guard-- > 0) {
      this.step(STEP);
      this.acc -= STEP;
    }
    if (guard <= 0) this.acc = 0;
  }

  /** Free gap in front of `car`, from the nearest of leader car, obstacle or closed stop line. */
  private leader(car: Car, pos: number, out: Lead) {
    const lane = this.lanes[car.lane];
    const L = lane.length;
    out.gap = Infinity;
    out.v = 0;
    out.margin = 0;
    const order = this.order[car.lane];
    if (order.length > 1) {
      const lead = this.cars[order[(pos + 1) % order.length]];
      if (lead !== car) {
        out.gap = mod(lead.s - car.s, L) - (lead.length + car.length) / 2;
        out.v = lead.v;
        out.margin = MIN_GAP;
      }
    }
    const front = car.s + car.length / 2;
    for (const o of this.obstacles) {
      if (o.lane !== car.lane) continue;
      const ahead = mod(o.s - front, L);
      const d = ahead - o.radius;
      if (ahead < L / 2 && d < out.gap) { out.gap = d; out.v = 0; out.margin = 1; }
    }
    const signal = this.signal();
    if (signal !== "green") {
      for (const gate of this.gates) {
        if (gate.lane !== car.lane) continue;
        let d = mod(gate.s - front, L);
        if (d > L - 0.3) d = 0;
        if (d > 90) continue;
        // On amber, only stop when a comfortable braking distance remains.
        if (signal === "amber" && d > 0.5 && (car.v * car.v) / (2 * d) > COMFORT_BRAKE * 1.4) continue;
        if (d < out.gap) { out.gap = d; out.v = 0; out.margin = STOP_MARGIN; }
      }
    }
  }

  private cornerSpeed(car: Car) {
    const lane = this.lanes[car.lane];
    let limit = Infinity;
    for (let d = 0; d <= 70; d += 5) {
      const p = laneAt(lane, car.s + d, this.tmp);
      const k = Math.abs(p.curvature);
      const vc = k > 1e-4 ? Math.sqrt(this.lateral / k) : Infinity;
      limit = Math.min(limit, Math.sqrt(vc * vc + 2 * COMFORT_BRAKE * d));
    }
    return limit;
  }

  private step(dt: number) {
    this.time += dt;
    const lead = this.lead;
    // Pass 1: accelerations from the current state.
    for (let li = 0; li < this.lanes.length; li++) {
      const order = this.order[li];
      for (let k = 0; k < order.length; k++) {
        const car = this.cars[order[k]];
        if (car.external) continue;
        this.leader(car, k, lead);
        const v0 = Math.max(1, Math.min(car.v0, this.cornerSpeed(car)));
        const free = 1 - Math.pow(car.v / v0, 4);
        let a = car.accel * free;
        if (lead.gap < Infinity) {
          const gap = Math.max(0.05, lead.gap);
          const dv = car.v - lead.v;
          const want = lead.margin + 1 + car.v * car.headway + (car.v * dv) / (2 * Math.sqrt(car.accel * COMFORT_BRAKE));
          a = car.accel * (free - Math.pow(Math.max(0, want) / gap, 2));
          car.limitS = car.s + Math.max(0, lead.gap - lead.margin);
        } else car.limitS = Infinity;
        car.a = Math.max(-MAX_BRAKE, Math.min(car.accel, a));
        car.leaderV = lead.v;
      }
    }
    // Pass 2: integrate, then enforce hard limits (no overlap, no running a closed line).
    for (const car of this.cars) {
      if (car.external) { car.brake = 0; continue; }
      const v0 = car.v;
      let v1 = Math.max(0, v0 + car.a * dt);
      let ds = ((v0 + v1) / 2) * dt;
      if (car.s + ds > car.limitS) {
        ds = Math.max(0, car.limitS - car.s);
        v1 = Math.min(v1, car.leaderV, ds / dt);
      }
      car.v = v1;
      car.a = (v1 - v0) / dt;
      car.s = mod(car.s + ds, this.lanes[car.lane].length);
      car.distance += ds;
      this.refresh(car);
      const held = car.v < 0.3 && car.leaderV === 0 && car.limitS < Infinity;
      const target = held ? 0.6 : car.a < -0.6 ? Math.min(1, 0.45 - car.a / 4) : 0;
      car.brake += (target - car.brake) * Math.min(1, dt * 12);
    }
    // Cars never overtake each other, so the cyclic order is stable; external cars can.
    if (this.cars.some((c) => c.external)) this.reorder();
  }
}

// ---------------------------------------------------------------------------------------------
// Ambient road traffic: cars with a destination.
//
// Every car in the pool arrives at a portal (the turning circle at the far end of the avenue), drives along the roads of
// car-route.ts to a free marked bay, parks for a while, then drives to another bay or back out through the portal. Its
// route is a polyline (`planRoute`) and its speed follows the same intelligent-driver rule as `TrafficSim`. Only the ring
// road and the avenue south of it are used: nothing ever drives on the plaza, the fountain drive or the mansion forecourt.
// Cars stop for the car ahead, for a red light at a stop line, for anybody on a marked crossing, and for people on the road.
// Where roads meet, one car at a time uses the junction. Still deterministic: no Math.random, no DOM.
// ---------------------------------------------------------------------------------------------

/** Every car is drawn as a chain of circles this wide when looking for something in the way. */
const RADIUS = 0.95;
const NEVER = 1e5;

/** A marked crossing: the stop line is at (x, z); cars that drive along (dx, dz) halt before it, and the crossing runs `depth` metres beyond. */
export type Crossing = { x: number; z: number; dx: number; dz: number; half: number; depth: number };
/** The zebra on the avenue, north of the ring road, as drawn by env-roads (ZEBRA). Ambient cars never reach it, but the plan covers it. */
export const ZEBRA_CROSSINGS: Crossing[] = [
  { x: 0, z: CROSSING.stopNorth, dx: 0, dz: 1, half: 5, depth: 5.1 },
  { x: 0, z: CROSSING.stopSouth, dx: 0, dz: -1, half: 5, depth: 5.1 },
];
/** Where ambient cars must never be: the plaza and fountain drive, the avenue to the mansion, and the forecourt in front of the steps. */
export const keepOut = (x: number, z: number) => Math.hypot(x, z - 30) < 33 || (Math.abs(x) < 11 && z > -12 && z < 102) || (Math.abs(x) < 20 && z > -12 && z < 12);
/** The junction of the avenue and the ring road, where cars take turns. */
export const inJunction = (x: number, z: number) => Math.abs(x) < 13.6 && z > 102 && z < 131;

type Pt = { x: number; z: number };
export type Person = { x: number; z: number; floor?: number };
type Path = {
  n: number; x: number[]; z: number[]; cum: number[]; hd: number[]; cv: number[]; limit: number[]; len: number;
  /** Where the stop lines of crossings lie along the route, in metres: the crossing's index and the distance. */
  lines: { c: number; s: number }[];
  /** The stretches where cars take turns: the junction (zone 0) and U-turns through an opening in the divider (from 1). */
  spans: { zone: number; enter: number; exit: number }[];
  portal: boolean;
};
export type AmbientSpec = { tag: number; length: number; width: number; wheelbase: number; wheelRadius: number; accel: number; headway: number; v0: number };
export type AmbientOptions = {
  cars: AmbientSpec[];
  seed?: number;
  crossings?: Crossing[];
  signal?: SignalPlan;
  /** How many cars stand in bays when the world opens (the rest arrive one by one). */
  parked?: number;
};
type Phase = "away" | "drive" | "parked";
type Agent = {
  car: Car; index: number; phase: Phase; timer: number;
  path: Path | null; s: number; at: number;
  bay: number; leaving: number; visits: number;
  holds: boolean; span: number; go: Set<number>;
  // What the car sees, refreshed a few times a second.
  gap: number; seen: number; gapAt: number; lead: number; margin: number; why: string; cap: number; limitS: number;
  still: number; honk: number;
  /** On its way round something that stands in the lane, until this far along its path (m); 0 otherwise. `back`: reversing for the room to swing out. */
  round: number; back: boolean; tryAt: number;
};

const mulberry = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

const MAX_HONK = 20;
const WAIT_TO_HONK = 6;
/** After this long (s) something in the lane is taken to have been left there. */
const LEFT_THERE = 4;

function buildPath(route: { x: number[]; z: number[]; n: number; limit: number[] }, crossings: readonly Crossing[], portal: boolean): Path {
  const { n, x, z } = route;
  const cum = [0];
  for (let i = 1; i < n; i++) cum.push(cum[i - 1] + Math.hypot(x[i] - x[i - 1], z[i] - z[i - 1]));
  const hd = x.map((_, i) => { const a = Math.max(0, i - 3), b = Math.min(n - 1, i + 3); return Math.atan2(x[b] - x[a], z[b] - z[a]); });
  const cv = x.map((_, i) => {
    const a = Math.max(0, i - 4), b = Math.min(n - 1, i + 4), d = cum[b] - cum[a];
    return d > 0.1 ? wrapAngle(hd[b] - hd[a]) / d : 0;
  });
  const limit = [...route.limit];
  // A car that leaves does not stop at the end of the road: it carries on at a gentle speed into the turning circle.
  if (portal) for (let i = 0; i < n; i++) limit[i] = Math.max(limit[i], 5);
  const lines: Path["lines"] = [];
  crossings.forEach((c, k) => {
    for (let i = 0; i < n - 1; i++) {
      const a = (x[i] - c.x) * c.dx + (z[i] - c.z) * c.dz, b = (x[i + 1] - c.x) * c.dx + (z[i + 1] - c.z) * c.dz;
      if (a >= 0 || b < 0) continue;
      const t = -a / (b - a), px = x[i] + (x[i + 1] - x[i]) * t, pz = z[i] + (z[i + 1] - z[i]) * t;
      const side = Math.abs((px - c.x) * c.dz - (pz - c.z) * c.dx);
      if (side < c.half && Math.sin(hd[i]) * c.dx + Math.cos(hd[i]) * c.dz > 0.5) lines.push({ c: k, s: cum[i] + (cum[i + 1] - cum[i]) * t });
    }
  });
  lines.sort((p, q) => p.s - q.s);
  const spans: Path["spans"] = [];
  for (let i = 0, from = -1; i < n; i++) {
    const inside = inJunction(x[i], z[i]);
    if (inside && from < 0) from = i;
    if ((!inside || i === n - 1) && from >= 0) { spans.push({ zone: 0, enter: cum[from], exit: cum[inside ? i : i - 1] }); from = -1; }
  }
  // Two cars that turn back through the same opening from both sides would meet head-on in it.
  U_TURNS.forEach((u, k) => {
    const across = (i: number) => (Math.abs(u.x) === RING.halfWidth ? x[i] - u.x : z[i] - u.z), away = (i: number) => Math.hypot(x[i] - u.x, z[i] - u.z);
    for (let i = 1; i < n; i++) {
      if (away(i) > u.half || across(i - 1) * across(i) > 0) continue;
      let from = i, to = i;
      while (from > 0 && away(from - 1) < 14 && Math.abs(cv[from - 1]) > .015) from--;
      while (to < n - 1 && away(to + 1) < 14 && Math.abs(cv[to + 1]) > .015) to++;
      spans.push({ zone: k + 1, enter: cum[from], exit: cum[to] });
      i = to;
    }
  });
  spans.sort((a, b) => a.enter - b.enter);
  return { n, x, z, cum, hd, cv, limit, len: cum[n - 1], lines, spans, portal };
}

/** The index of the path point at or before arc length `s`, searching forward from `from`. */
function indexAt(path: Path, s: number, from: number) {
  let i = Math.min(Math.max(0, from), path.n - 2);
  while (i > 0 && path.cum[i] > s) i--;
  while (i < path.n - 2 && path.cum[i + 1] <= s) i++;
  return i;
}
function pointAt(path: Path, s: number, i: number, out: LanePoint) {
  const span = path.cum[i + 1] - path.cum[i] || 1;
  const t = Math.min(1, Math.max(0, (s - path.cum[i]) / span));
  out.x = path.x[i] + (path.x[i + 1] - path.x[i]) * t;
  out.z = path.z[i] + (path.z[i + 1] - path.z[i]) * t;
  out.heading = path.hd[i] + wrapAngle(path.hd[i + 1] - path.hd[i]) * t;
  out.curvature = path.cv[i] + (path.cv[i + 1] - path.cv[i]) * t;
  return out;
}

/** Traffic with somewhere to go. It is a `TrafficSim` to everybody else (the same `cars`, `update`, `signal` and `lag`). */
export class AmbientTraffic extends TrafficSim {
  private readonly agents: Agent[] = [];
  private readonly crossings: Crossing[];
  private readonly rng: () => number;
  private readonly signalPlan: SignalPlan;
  private readonly portalStop: Stop;
  private readonly portalPose: { x: number; z: number; heading: number };
  private readonly spots: number[];
  private clock = 0;
  private tick = 0;
  /** The car that has the junction, and each opening in the divider, to itself. -1 when free. */
  private locks = Array.from({ length: U_TURNS.length + 1 }, () => -1);
  private lastHorn = -Infinity;
  private people: readonly Person[] = [];
  private small: Pt[] = [];
  private solids: { x: number; z: number; r: number; /** Where it first stood still, and since when. */ ax: number; az: number; since: number }[] = [];
  private kept: Pt[] = [];
  private readonly scratch: LanePoint = { x: 0, z: 0, heading: 0, curvature: 0 };
  private readonly ring: Float64Array;

  constructor(options: AmbientOptions) {
    const plan = options.signal ?? { cycle: 40, green: 24, amber: 3 };
    super([], { signal: plan });
    this.signalPlan = plan;
    this.crossings = options.crossings ?? ZEBRA_CROSSINGS;
    this.rng = mulberry(options.seed ?? 7);
    // The portal: the turning circle at the far end of the avenue. Cars leave just before its tip and arrive just after it.
    const avenue = ROADS[2];
    let tip = 0;
    for (let i = 0; i < avenue.n; i++) if (avenue.z[i] > avenue.z[tip]) tip = i;
    this.portalStop = { road: 2, i: tip - 4, side: 0, x: avenue.x[tip - 4], z: avenue.z[tip - 4], heading: avenue.heading[tip - 4] };
    this.portalPose = { x: avenue.x[tip + 4], z: avenue.z[tip + 4], heading: avenue.heading[tip + 4] };
    this.spots = BAYS.map((b, k) => (b.road < 3 && b !== HOME ? k : -1)).filter((k) => k >= 0);
    this.ring = new Float64Array(options.cars.length * 6);
    options.cars.forEach((spec, index) => {
      const car: Car = {
        id: index + 1, lane: 0, s: 0, v: 0, a: 0, v0: spec.v0, length: spec.length, width: spec.width, wheelbase: spec.wheelbase, wheelRadius: spec.wheelRadius,
        distance: 0, x: NEVER, z: NEVER, heading: 0, curvature: 0, brake: 0, steer: 0, external: false, tag: spec.tag, accel: spec.accel, headway: spec.headway,
        limitS: Infinity, leaderV: 0,
      };
      this.cars.push(car);
      this.agents.push({
        car, index, phase: "away", timer: 1 + index * 3.5, path: null, s: 0, at: 0, bay: -1, leaving: -1, visits: 0, holds: false, span: 0, go: new Set(),
        gap: Infinity, seen: 0, gapAt: 0, lead: 0, margin: 0, why: "", cap: Infinity, limitS: Infinity, still: 0, honk: 0, round: 0, back: false, tryAt: 0,
      });
    });
    // Some cars are already parked when the world opens, so the kerbs are not empty.
    const parked = Math.min(options.cars.length, options.parked ?? Math.round(options.cars.length * 0.4));
    for (let i = 0; i < parked; i++) {
      const a = this.agents[i], k = this.freeBay();
      if (k < 0) break;
      this.park(a, k);
      a.timer = 6 + this.random() * 50;
    }
  }

  private random() { return this.rng(); }

  override get lag() { return this.clock; }

  /** Whether the car is away from the island, driving, or standing in a bay. */
  state(car: Car): Phase { return this.agents[car.id - 1].phase; }
  /** Why the car is waiting right now: "car", "person", "obstacle", "light", "junction", or "" when it is free. */
  why(car: Car) { return this.agents[car.id - 1].why; }
  /** The bay the car stands in (or is driving to), or null. */
  bayOf(car: Car): Stop | null { const k = this.agents[car.id - 1].bay; return k < 0 ? null : BAYS[k]; }
  /** How many cars are on the island, driving or parked. */
  get present() { return this.agents.filter((a) => a.phase !== "away").length; }

  /** People on foot, with the visitor first when on foot. Cars stop for anybody on a crossing and slow beside anybody on the road. */
  setPeople(people: readonly Person[]) { this.people = people; }
  /** Bays near these points are kept free (the visitor's own car and where it is heading). */
  keepFree(points: readonly Pt[]) { this.kept = points as Pt[]; }

  /** Round things in the way: small ones (up to 0.7 m) are people, bigger ones, such as the visitor's car, are solid. */
  override setObstacles(list: readonly Obstacle[]) {
    const before = this.solids;
    this.small.length = 0;
    this.solids = [];
    for (const o of list) {
      if (o.radius < 0.7) this.small.push(o);
      else {
        // How long it has stood there: the same thing a moment ago is the one that was in the same place.
        const was = before.find((q) => Math.hypot(q.ax - o.x, q.az - o.z) < .3);
        this.solids.push({ x: o.x, z: o.z, r: o.radius, ax: was?.ax ?? o.x, az: was?.az ?? o.z, since: was?.since ?? this.time });
      }
    }
  }

  override update(dt: number) {
    this.clock += Math.min(Math.max(dt, 0), MAX_FRAME);
    let guard = 20;
    while (this.clock >= STEP && guard-- > 0) { this.advance(); this.clock -= STEP; }
    if (guard <= 0) this.clock = 0;
  }

  // ---- bays and routes ----

  private taken(k: number) { return this.agents.some((a) => a.bay === k || a.leaving === k); }
  /** A bay nobody uses, away from the visitor's car, or -1. */
  private freeBay(): number {
    const ok = this.spots.filter((k) => {
      const b = BAYS[k];
      if (this.taken(k)) return false;
      if (this.agents.some((a) => [a.bay, a.leaving].some((q) => q >= 0 && Math.hypot(BAYS[q].x - b.x, BAYS[q].z - b.z) < 10))) return false;
      if (this.solids.some((o) => Math.hypot(o.x - b.x, o.z - b.z) < o.r + 6)) return false;
      if (this.kept.some((p) => Math.hypot(p.x - b.x, p.z - b.z) < 10)) return false;
      return Math.hypot(HOME.x - b.x, HOME.z - b.z) > 10;
    });
    return ok.length ? ok[Math.floor(this.random() * ok.length)] : -1;
  }
  private park(a: Agent, k: number) {
    const b = BAYS[k], c = a.car;
    a.bay = k; a.phase = "parked"; a.path = null; a.holds = false; a.why = "";
    c.x = b.x; c.z = b.z; c.heading = b.heading; c.v = 0; c.a = 0; c.brake = 0; c.curvature = 0; c.steer = 0;
    a.timer = 20 + this.random() * 50;
  }
  /** A route from where the car stands to a bay (or the portal) that keeps off the plaza, or null. */
  private planFor(a: Agent, goal: number): Path | null {
    const c = a.car;
    const route = planRoute({ x: c.x, z: c.z, heading: c.heading }, goal < 0 ? this.portalStop : BAYS[goal]);
    if (route.n < 12) return null;
    for (let i = 0; i < route.n; i++) if (keepOut(route.x[i], route.z[i])) return null;
    return buildPath(route, this.crossings, goal < 0);
  }
  private start(a: Agent, path: Path) {
    a.car.pass = undefined; a.car.checkedAt = undefined;
    a.path = path; a.s = 0; a.at = 0; a.phase = "drive"; a.holds = false; a.span = 0; a.go.clear(); a.still = 0; a.honk = 0; a.why = "";
    a.gap = Infinity; a.limitS = Infinity; a.round = 0; a.back = false;
  }
  private leave(a: Agent) {
    const c = a.car;
    c.x = c.z = NEVER; c.v = 0; c.a = 0; c.brake = 0;
    a.car.pass = undefined;
    a.phase = "away"; a.path = null; a.bay = -1; a.leaving = -1; a.holds = false; a.why = ""; a.visits = 0;
    a.timer = 8 + this.random() * 20;
    this.locks.forEach((index, zone) => { if (index === a.index) this.locks[zone] = -1; });
  }

  private signalLeft(t = this.time) {
    const p = this.signalPlan, c = (((t + (p.offset ?? 0)) % p.cycle) + p.cycle) % p.cycle;
    return p.green + p.amber - c;
  }

  /** Whether somebody stands on the crossing or at its edge, about to step on. */
  private occupied(cr: Crossing) {
    const test = (p: Pt) => {
      const rx = p.x - cr.x, rz = p.z - cr.z, along = rx * cr.dx + rz * cr.dz, across = Math.abs(rx * cr.dz - rz * cr.dx);
      return along > -1.4 && along < cr.depth + 1.4 && across < cr.half + 2.5;
    };
    for (const p of this.small) if (test(p)) return true;
    for (const p of this.people) if ((p.floor ?? 0) < 1 && test(p)) return true;
    return false;
  }

  // ---- one fixed step ----

  private advance() {
    this.time += STEP;
    if (++this.tick % 3 === 0) this.perceive();
    for (const a of this.agents) {
      if (a.phase === "away") {
        if ((a.timer -= STEP) <= 0) this.arrive(a);
      } else if (a.phase === "parked") {
        if ((a.timer -= STEP) <= 0) this.depart(a);
      } else this.drive(a);
    }
  }

  private arrive(a: Agent) {
    const c = a.car, pose = this.portalPose;
    a.timer = 2;
    if (this.agents.some((o) => o.phase !== "away" && Math.hypot(o.car.x - pose.x, o.car.z - pose.z) < 12)) return;
    const k = this.freeBay();
    if (k < 0) return;
    c.x = pose.x; c.z = pose.z; c.heading = pose.heading;
    const path = this.planFor(a, k);
    if (!path) { c.x = c.z = NEVER; a.timer = 5; return; }
    a.bay = k;
    c.v = 6;
    this.start(a, path);
    this.place(a);
  }

  private depart(a: Agent) {
    const c = a.car;
    a.timer = 2;
    // Wait for a gap in the traffic and for nobody to be walking about close by.
    if (this.agents.some((o) => o !== a && o.phase === "drive" && Math.hypot(o.car.x - c.x, o.car.z - c.z) < 45)) return;
    if (this.people.some((p) => Math.hypot(p.x - c.x, p.z - c.z) < 3.5) || this.small.some((p) => Math.hypot(p.x - c.x, p.z - c.z) < 3.5)) return;
    const again = a.visits < 2 && this.random() < 0.3;
    let goal = -1, path: Path | null = null;
    if (again) {
      const was = a.bay;
      a.bay = -1;
      goal = this.freeBay();
      a.bay = was;
      if (goal === was) goal = -1;
      if (goal >= 0) path = this.planFor(a, goal);
    }
    if (!path) { goal = -1; path = this.planFor(a, -1); }
    // Not out of the bay into the back of something that stands just ahead: there would be no room to go round it.
    const ahead = path && path.cum.findIndex((s) => s > ROUND_ROOM + 24);
    if (!path || this.solids.some((o) => path.x.slice(0, ahead!).some((x, i) => Math.hypot(x - o.x, path.z[i] - o.z) < RADIUS + o.r + .3))) { a.timer = 6; return; }
    a.leaving = a.bay;
    a.bay = goal;
    a.visits++;
    this.start(a, path);
  }

  // ---- looking ahead ----

  private perceive() {
    const list = this.agents;
    // Everybody's circles, for the others to look at.
    for (const a of list) {
      const c = a.car, o = c.length / 2 - RADIUS, sx = Math.sin(c.heading) * o, sz = Math.cos(c.heading) * o, i = a.index * 6;
      this.ring[i] = c.x + sx; this.ring[i + 1] = c.z + sz; this.ring[i + 2] = c.x; this.ring[i + 3] = c.z; this.ring[i + 4] = c.x - sx; this.ring[i + 5] = c.z - sz;
    }
    this.junction();
    for (const a of list) if (a.phase === "drive") this.look(a);
  }

  /** The junction and the openings take one car at a time: the nearest car that wants one gets it. */
  private junction() {
    const list = this.agents;
    for (const a of list) {
      // Past a stretch it never had to ask for, such as one it started in.
      const span = a.phase === "drive" && !a.holds ? a.path?.spans[a.span] : undefined;
      if (span && a.s - a.car.length / 2 > span.exit) a.span++;
    }
    this.locks.forEach((index, zone) => {
      if (index >= 0) {
        const h = list[index], span = h.path?.spans[h.span];
        if (h.phase !== "drive" || !span) h.holds = false;
        if (!h.holds || span?.zone !== zone) this.locks[zone] = -1;
        else if (h.s - h.car.length / 2 > span.exit) { h.holds = false; h.span++; this.locks[zone] = -1; }
        else return;
      }
      let best: Agent | null = null, least = 30;
      for (const a of list) {
        const span = a.phase === "drive" ? a.path?.spans[a.span] : undefined;
        if (span?.zone !== zone) continue;
        const d = span.enter - (a.s + a.car.length / 2);
        // Not one that has to wait for the car in front of it before it gets there.
        if (d > -0.5 && d < least && (a.why === "junction" || a.gap > d) && this.exitFree(a, span.exit)) { least = d; best = a; }
      }
      if (best) { best.holds = true; this.locks[zone] = best.index; }
    });
  }

  /** Whether there is room for a car past the end of a stretch: nobody stands there or is about to, so it will not stop in the middle of it. */
  private exitFree(a: Agent, exit: number) {
    const p = a.path!, out = pointAt(p, Math.min(p.len, exit + a.car.length / 2 + 1), indexAt(p, exit, a.at), this.scratch), x = out.x, z = out.z;
    return !this.agents.some((o) => o !== a && o.phase === "drive" && (o.car.v < 1 || o.car.v < 5 && o.gap < 9) && Math.hypot(o.car.x - x, o.car.z - z) < (o.car.length + a.car.length) / 2 + .5);
  }

  private look(a: Agent) {
    const c = a.car, p = a.path!, L = c.length, v = c.v;
    passing(c, p, a.at, c, v, c.v0, this.cars, p.lines, this.solids);
    const reach = Math.min(70, 16 + v * 3.2), front = a.s + L / 2;
    let gap = Infinity, lead = 0, margin = 0, why = "", cap = Infinity;
    const take = (g: number, speed: number, m: number, w: string) => { if (g < gap) { gap = g; lead = speed; margin = m; why = w; } };

    // Stop lines: red light, amber that can be stopped for, somebody on the crossing.
    const light = this.signal();
    p.lines.forEach((line, k) => {
      const d = line.s - front;
      if (d < -0.2 || d > reach + 20) return;
      let hold = this.occupied(this.crossings[line.c]), w = hold ? "person" : "";
      if (!hold && light !== "green" && !a.go.has(k)) {
        const need = (v * v) / (2 * Math.max(d, 0.1));
        if (light === "red") hold = true;
        else if (need <= 3.5) hold = true;
        else if (d / Math.max(v, 0.5) <= this.signalLeft() + 0.4 || need > 7) a.go.add(k);
        else hold = true;
        if (hold) w = "light";
      }
      if (hold) take(Math.max(0, d), 0, 0.3, w);
    });

    // The junction.
    const span = p.spans[a.span];
    if (span && !a.holds) {
      const d = span.enter - front - 0.6;
      if (d > -0.5 && d < reach + 20) take(Math.max(0, d), 0, 0.3, "junction");
    }

    // The road ahead: sample where the front of the car will be, metre by metre.
    const near: number[] = [];
    for (const o of this.agents) if (o !== a && o.phase !== "away" && Math.abs(o.car.x - c.x) < reach + 8 && Math.abs(o.car.z - c.z) < reach + 8) near.push(o.index);
    const walkers: { x: number; z: number; r: number; solid: boolean; since?: number }[] = [];
    for (const q of this.small) if (Math.abs(q.x - c.x) < reach + 6 && Math.abs(q.z - c.z) < reach + 6) walkers.push({ x: q.x, z: q.z, r: 0.45, solid: false });
    for (const q of this.people) if ((q.floor ?? 0) < 1 && Math.abs(q.x - c.x) < reach + 6 && Math.abs(q.z - c.z) < reach + 6) walkers.push({ x: q.x, z: q.z, r: 0.45, solid: false });
    for (const q of this.solids) if (Math.abs(q.x - c.x) < reach + 8 && Math.abs(q.z - c.z) < reach + 8) walkers.push({ x: q.x, z: q.z, r: q.r, solid: true, since: q.since });
    const pt = this.scratch, carHit = (2 * RADIUS + 0.2) ** 2;
    const claimed: { x: number; z: number; h: number; any: boolean }[] = [];
    if (!a.round) for (const j of near) { const o = this.agents[j], q = o.path; if (!q) continue;
      if (o.round) for (let i = o.at; i < q.n && q.cum[i] < o.round + 3; i += 2) claimed.push({ x: q.x[i], z: q.z[i], h: q.hd[i], any: false });
      // And the bend of a car that turns back through the divider, once it is in it: it comes out in the lane of the others.
      const turn = o.holds ? q.spans[o.span] : undefined;
      if (turn?.zone && !a.holds && o.s + o.car.length / 2 > turn.enter) for (let i = o.at + 3; i < q.n && q.cum[i] < turn.exit + 1; i += 2) claimed.push({ x: q.x[i], z: q.z[i], h: q.hd[i], any: true });
    }
    let i = a.at, standing = false;
    scan: for (let k = 0; k <= reach && k < gap + 1; k++) {
      const s = a.s + L / 2 - RADIUS + k;
      if (s > p.len) break;
      i = indexAt(p, s, i);
      pointAt(p, s, i, pt);
      for (const j of near) {
        const o = this.agents[j].car, base = j * 6;
        for (let m = 0; m < 6; m += 2) {
          const dx = this.ring[base + m] - pt.x, dz = this.ring[base + m + 1] - pt.z;
          if (dx * dx + dz * dz < carHit) {
            take(Math.max(0, k - 1), Math.max(0, o.v * Math.cos(o.heading - pt.heading)), 1, "car");
            break scan;
          }
        }
      }
      // The way another car needs to come round something on this side of the road and get back to its own.
      if (k > 3 && claimed.some((q) => (q.any || Math.cos(q.h - pt.heading) < 0) && Math.hypot(q.x - pt.x, q.z - pt.z) < ROUND.near)) { take(k - 1, 0, 1, "car"); break; }
      for (const w of walkers) {
        const dx = w.x - pt.x, dz = w.z - pt.z, d2 = dx * dx + dz * dz, hit = RADIUS + w.r + (w.solid ? 0.3 : 0.6);
        if (d2 < hit * hit) {
          // Something that has stood in the lane for a while: far enough back to swing out round it.
          standing = w.solid && !a.round && this.time - w.since! > LEFT_THERE;
          take(Math.max(0, k - 1), 0, standing ? ROUND_ROOM : w.solid ? 0.7 : 0.9, w.solid ? "obstacle" : "person");
          break scan;
        }
        if (!w.solid && k < 16 && d2 < (RADIUS + w.r + 1.4) ** 2) cap = 4.5;
      }
    }
    if (a.round && a.s > a.round) a.round = 0;
    if (!standing || gap >= ROUND_ROOM - .5) a.back = false;
    if (standing && why === "obstacle" && gap < 26 && !c.pass && this.time >= a.tryAt) {
      a.tryAt = this.time + .4;
      const way = goRound(p, a.at, front, L, this.solids, this.agents.filter((o) => o !== a && o.phase !== "away").map((o) => {
        const ahead: { x: number; z: number; h: number }[] = [], q = o.phase === "drive" ? o.path : null;
        if (q) for (let i = o.at; i < q.n && q.cum[i] < o.s + ROUND.sight; i += 2) ahead.push({ x: q.x[i], z: q.z[i], h: q.hd[i] });
        return { x: o.car.x, z: o.car.z, heading: o.car.heading, length: o.car.length, moving: !!q, ahead };
      }));
      if (way) {
        a.round = p.cum[way.end];
        if (way.overtakes) c.pass = { start: way.start, merge: way.back, end: way.end };
        this.look(a);
        return;
      }
      // Its own bay is just past it, too near to come back in for: on to another one, or to the way out.
      if (a.still > 12 && a.bay >= 0 && p.len - a.s < 60) {
        const still = a.still, other = this.freeBay(), goal = other >= 0 && this.random() < .7 ? other : -1, path = this.planFor(a, goal);
        if (path && path.len > 70) { a.bay = goal; this.start(a, path); a.still = still; return; }
      }
      // Stopped too close behind it: back a little, if nobody is there.
      if (gap < ROUND_ROOM - .5 && v < .1 && a.still > 2) a.back = true;
    }
    if (a.back && !this.freeBehind(a)) a.back = false;
    a.gap = gap; a.seen = a.s; a.lead = lead; a.margin = margin; a.why = why; a.cap = cap; a.limitS = a.s + Math.max(0, gap - margin);
  }

  /** Whether a car can back up: nobody on foot and no car within a few metres of its tail. */
  private freeBehind(a: Agent) {
    const c = a.car, sin = Math.sin(c.heading), cos = Math.cos(c.heading), tail = c.length / 2;
    if (a.s < 14) return false;
    const near = (x: number, z: number, r: number) => { const d = -((x - c.x) * sin + (z - c.z) * cos) - tail; return d > -1 && d < r + 3 && Math.abs((x - c.x) * cos - (z - c.z) * sin) < r + 1.4; };
    return !this.agents.some((o) => o !== a && o.phase !== "away" && near(o.car.x, o.car.z, o.car.length / 2)) && !this.small.some((q) => near(q.x, q.z, .5)) && !this.people.some((q) => (q.floor ?? 0) < 1 && near(q.x, q.z, .5));
  }

  // ---- driving ----

  private place(a: Agent) {
    const c = a.car, p = a.path!;
    a.at = indexAt(p, a.s, a.at);
    const pt = pointAt(p, a.s, a.at, this.scratch);
    c.x = pt.x; c.z = pt.z; c.heading = pt.heading; c.curvature = pt.curvature;
    c.steer = Math.max(-0.49, Math.min(0.49, Math.atan(c.wheelbase * pt.curvature)));
    c.s = a.s;
  }

  private drive(a: Agent) {
    const c = a.car, p = a.path!;
    if (a.back) {
      c.v = Math.max(-1.2, c.v - .8 * STEP); c.a = -.8;
      a.s += c.v * STEP; a.seen = Math.min(a.seen, a.s); c.distance += c.v * STEP;
      this.place(a);
      return;
    }
    if (c.v < 0) c.v = 0;
    // Free speed: what the road and its bends allow, the driver's liking, then the stop at the end of a bay route.
    let vFree = Math.min(c.pass ? 16 : c.v0, p.limit[Math.min(p.n - 1, a.at + 2)], a.cap);
    if (!p.portal) vFree = Math.min(vFree, Math.max(0.35, Math.sqrt(2 * 1.8 * Math.max(0, p.len - a.s))));
    const free = 1 - Math.pow(c.v / Math.max(0.5, vFree), 4);
    let acc = c.accel * free;
    if (a.gap < Infinity) {
      const gap = Math.max(0.05, a.gap - (a.s - a.seen)), dv = c.v - a.lead;
      const want = a.margin + 1 + c.v * c.headway + (c.v * dv) / (2 * Math.sqrt(c.accel * COMFORT_BRAKE));
      acc = c.accel * (free - Math.pow(Math.max(0, want) / gap, 2));
    }
    acc = Math.max(-MAX_BRAKE, Math.min(c.accel, acc));
    const v0 = c.v;
    let v1 = Math.max(0, v0 + acc * STEP), ds = ((v0 + v1) / 2) * STEP;
    // Hard limits: never past the thing in the way, never past the end of the road.
    const room = Math.min(a.limitS - a.s, p.len - a.s);
    if (ds > room) { ds = Math.max(0, room); v1 = Math.min(v1, ds / STEP); }
    c.v = v1; c.a = (v1 - v0) / STEP;
    a.s += ds; c.distance += ds;
    this.place(a);
    const held = c.v < 0.3 && a.gap < Infinity;
    const target = held ? 0.6 : c.a < -0.6 ? Math.min(1, 0.45 - c.a / 4) : 0;
    c.brake += (target - c.brake) * Math.min(1, STEP * 12);

    if (a.leaving >= 0 && a.s > 10) a.leaving = -1;
    // Waiting behind something for long: say so, but not everywhere at once.
    if (c.v < 0.2 && (a.why === "car" || a.why === "person" || a.why === "obstacle") && a.gap < 14) a.honk += STEP; else a.honk = 0;
    if (a.honk > WAIT_TO_HONK && this.time - this.lastHorn > MAX_HONK) {
      this.lastHorn = this.time;
      a.honk = 0;
      carEvent(CAR_HORN_EVENT, { x: c.x, z: c.z, own: false });
    }
    // A last resort for a jam nobody planned for: the car goes home and another arrives later.
    a.still = c.v < 0.1 ? a.still + STEP : 0;
    if (a.still > 90) { this.leave(a); return; }
    if (p.portal) { if (a.s >= p.len - 0.6) this.leave(a); return; }
    if (p.len - a.s < 0.25 && c.v < 0.5) { a.s = p.len; this.place(a); this.park(a, a.bay); a.timer = 20 + this.random() * 50; }
  }
}
