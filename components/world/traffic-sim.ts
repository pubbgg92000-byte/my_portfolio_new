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

export type Car = {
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
