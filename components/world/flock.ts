/**
 * Birds that live together: pigeons on the square, gulls along the pier, starlings over the pond. Pure maths, drawn by birds.tsx.
 *
 * In the air every bird steers by the three rules of a flock (keep apart, fly the same way, stay together) and after a point that
 * wanders round their home. What the flock does is picked from `TREE`, an ordered list of reasons: the first that holds wins.
 */
import { CIRCLE_OBSTACLES, FESTIVE_TREE, groundHeight, OBSTACLES, PIER, PLAZA, POND } from "./layout";
import { mulberry32 } from "./people-crowd";

/** Fired when birds take off together; `detail` is where (x, z) and which kind. For the sound of the wings. */
export const BIRDS_EVENT = "world:birds";
export type Kind = "pigeon" | "gull" | "starling";
export type Spot = { x: number; y: number; z: number; /** Fixed direction on a rail. */ heading?: number };
/** Something in the air to fly round: an upright cylinder. */
type Post = { x: number; z: number; r: number; top: number };
export type FlockPlan = {
  kind: Kind; count: number; home: { x: number; z: number };
  /** The wandering point: how far it goes along x and z, and how high. */
  roam: { x: number; z: number; low: number; high: number; turn: number };
  /** Metres a second in the air. */ pace: [number, number];
  /** Seconds they stay down, and up. */ rest: [number, number]; soar: [number, number];
  /** Places to land, each with a spot for every bird. */ sites: Spot[][];
  /** On a rail or in the reeds they stay on their spot. */ perch: boolean;
  /** They go to sleep hidden (in the reeds) after dark. */ hides: boolean;
  /** Metres at which somebody walking puts them up. */ shy: number;
  posts: Post[];
};

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
/** True where a bird can stand: clear of every wall, trunk, bench and basin. */
export function clear(x: number, z: number, margin = .35) {
  for (const b of OBSTACLES) if (x > b.minX - margin && x < b.maxX + margin && z > b.minZ - margin && z < b.maxZ + margin) return false;
  for (const c of CIRCLE_OBSTACLES) if ((x - c.x) ** 2 + (z - c.z) ** 2 < (c.radius + margin) ** 2) return false;
  return true;
}

/** Poisson disk sampling by throwing darts: spots spread over a disc, none closer than `apart` to another. */
export function scatter(x: number, z: number, radius: number, n: number, apart: number, seed: number): Spot[] {
  const rng = mulberry32(seed), out: Spot[] = [];
  for (let i = 0; i < 4000 && out.length < n; i++) {
    const a = rng() * Math.PI * 2, r = Math.sqrt(rng()) * radius, px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r;
    if (out.some((s) => (s.x - px) ** 2 + (s.z - pz) ** 2 < apart * apart) || !clear(px, pz)) continue;
    out.push({ x: px, y: groundHeight(px, pz), z: pz });
  }
  return out;
}

/** Height of the pier's handrail (terrain.tsx). */
const RAIL = { y: .99, x: PIER.width / 2 - .1 };
const rail = (from: number, side: number, n: number): Spot[] => Array.from({ length: n }, (_, i) => {
  // Two rows facing the water, unevenly spaced as gulls sit.
  const s = i % 2 ? -side : side, z = from + Math.floor(i / 2) * 1.15 + (i * 37 % 10) * .05;
  return { x: PIER.x + s * RAIL.x, y: RAIL.y, z, heading: s * Math.PI / 2 };
});

export function plans(phone: boolean): FlockPlan[] {
  const pigeons = phone ? 10 : 20, gulls = phone ? 7 : 12, starlings = phone ? 18 : 40;
  const feeding = [[-9.5, 50], [11, 51], [-3, 57], [15, 38], [-15, 35]];
  return [
    {
      kind: "pigeon", count: pigeons, home: { x: PLAZA.x, z: 46 }, roam: { x: 27, z: 17, low: 7, high: 12, turn: .3 }, pace: [6.5, 11],
      rest: [26, 55], soar: [14, 24], perch: false, hides: false, shy: 2.6,
      sites: feeding.map(([x, z], i) => scatter(x, z, 3.1, pigeons, .5, 11 + i)),
      posts: [{ x: FESTIVE_TREE.x, z: FESTIVE_TREE.z, r: 5, top: 18 }, { x: 42, z: 30, r: 7, top: 30 }],
    },
    {
      kind: "gull", count: gulls, home: { x: PIER.x, z: 272 }, roam: { x: 23, z: 21, low: 5, high: 11, turn: .17 }, pace: [5, 8.5],
      rest: [20, 40], soar: [30, 60], perch: true, hides: false, shy: 2.2,
      sites: [rail(258, 1, gulls), rail(276, -1, gulls), rail(247, 1, gulls)], posts: [],
    },
    {
      kind: "starling", count: starlings, home: { x: POND.x + 4, z: POND.z + 2 }, roam: { x: 19, z: 17, low: 8, high: 17, turn: .42 }, pace: [8, 13],
      rest: [0, 0], soar: [1e9, 1e9], perch: true, hides: true, shy: 0,
      // The reeds round the water, where starlings do spend the night.
      sites: [Array.from({ length: starlings }, (_, i) => { const a = i / starlings * Math.PI * 2, r = POND.radius + .6; return { x: POND.x + Math.cos(a) * r, y: .7, z: POND.z + Math.sin(a) * r }; })],
      posts: [],
    },
  ];
}

export type Bird = {
  x: number; y: number; z: number; vx: number; vy: number; vz: number;
  heading: number; pitch: number; bank: number;
  mode: "down" | "up" | "landing";
  /** Seconds until it does what comes next: takes off, or changes from pecking to walking. */
  wait: number; /** Seconds in the present mode. */ since: number;
  /** On the ground: head down, on the move, or looking round. */ act: "peck" | "walk" | "look"; /** Direction it walks in. */ aim: number;
  /** Where the wings are: the stroke (radians into it), how strongly they beat, and 1 for folded. */
  stroke: number; beat: number; fold: number;
  /** Head down, 0 to 1. */ peck: number; /** Legs out, 0 to 1. */ legs: number;
  /** Frightened: it leaves when `wait` is over. */ scared: boolean;
  spot: number; rate: number; hidden: boolean;
};
export type Threat = { x: number; z: number; /** Metres around it that a bird clears. */ reach: number };
type Mood = "down" | "up";

/** Wing beats a second, and how much of the time the wings are held still. */
const WING: Record<Kind, { rate: number; glide: number }> = { pigeon: { rate: 6.2, glide: .12 }, gull: { rate: 2.5, glide: .72 }, starling: { rate: 9, glide: .3 } };

/** Reasons in order of weight. The first that holds decides what the flock does next. */
const TREE: { why: string; holds: (f: Flock, night: boolean) => boolean; then: Mood }[] = [
  { why: "frightened", holds: (f) => f.mood === "down" && f.fright > .3, then: "up" },
  { why: "night", holds: (f, night) => night && f.mood === "up" && f.clock > 9 && f.landable(), then: "down" },
  { why: "rested", holds: (f, night) => !night && f.mood === "down" && f.clock > f.until, then: "up" },
  { why: "tired", holds: (f) => f.mood === "up" && f.clock > f.until && f.landable(), then: "down" },
];

export class Flock {
  readonly birds: Bird[];
  mood: Mood; why = "start"; clock = 0; until: number; site = 0;
  /** Share of the birds on the ground that are frightened. */ fright = 0;
  /** Counts take-offs of several at once, for the sound of the wings. */ bursts = 0;
  /** Where the last of those was. */ burst = { x: 0, z: 0 };
  private threats: readonly Threat[] = [];
  private angle: number;
  private readonly goal = { x: 0, y: 0, z: 0 };
  private readonly rng: () => number;
  private quiet = 9;

  constructor(readonly plan: FlockPlan, night: boolean, seed = 7) {
    this.rng = mulberry32(seed);
    this.angle = this.rng() * 6;
    this.mood = plan.hides && !night ? "up" : "down";
    this.until = this.between(this.mood === "down" ? plan.rest : plan.soar);
    this.birds = Array.from({ length: plan.count }, (_, i) => {
      const s = plan.sites[0][i], a = this.rng() * 6.28, r = this.rng() * 5;
      const up = this.mood === "up";
      return {
        x: up ? plan.home.x + Math.cos(a) * r : s.x, y: up ? (plan.roam.low + plan.roam.high) / 2 + this.rng() * 3 : s.y, z: up ? plan.home.z + Math.sin(a) * r : s.z,
        vx: up ? plan.pace[0] : 0, vy: 0, vz: 0, heading: s.heading ?? a, pitch: 0, bank: 0, mode: this.mood, wait: this.rng() * 2, since: 9, act: "look", aim: 0,
        stroke: this.rng() * 6, beat: up ? 1 : 0, fold: up ? 0 : 1, peck: 0, legs: up ? 0 : 1, scared: false, spot: i, rate: .9 + this.rng() * .2, hidden: plan.hides && !up,
      } satisfies Bird;
    });
  }

  private between([a, b]: readonly [number, number]) { return a + (b - a) * this.rng(); }
  private near(x: number, z: number, more = 0) { return this.threats.some((t) => (t.x - x) ** 2 + (t.z - z) ** 2 < (t.reach + more) ** 2); }
  /** Looks for a place to land with nobody near it, starting after the last one. */
  landable() {
    const { sites } = this.plan;
    for (let i = 1; i <= sites.length; i++) {
      const at = (this.site + i) % sites.length, s = sites[at];
      const mid = s[Math.floor(s.length / 2)];
      if (!this.near(mid.x, mid.z, 5) || sites.length === 1) { this.next = at; return true; }
    }
    return false;
  }
  private next = 0;

  tick(delta: number, threats: readonly Threat[], night: boolean) {
    this.threats = threats;
    // Long frames are cut into short steps, so that nobody overshoots the rail.
    const steps = Math.min(4, Math.max(1, Math.ceil(delta / .034))), dt = Math.min(delta / steps, .05);
    for (let i = 0; i < steps; i++) this.step(dt, night);
  }

  private step(dt: number, night: boolean) {
    this.clock += dt; this.quiet += dt;
    let down = 0, scared = 0;
    for (const b of this.birds) if (b.mode === "down") { down++; if (b.scared) scared++; }
    this.fright = down ? scared / down : 0;
    const reason = TREE.find((r) => r.holds(this, night));
    if (reason) {
      this.mood = reason.then; this.why = reason.why; this.clock = 0;
      this.until = this.between(this.mood === "down" ? this.plan.rest : this.plan.soar);
      if (this.mood === "down") this.site = this.next;
      // One goes, and the rest follow within the second.
      else for (const b of this.birds) if (b.mode !== "up") { b.scared = true; b.wait = Math.min(b.wait, this.rng() * (reason.why === "frightened" ? .55 : 1.6)); }
    }
    const { home, roam } = this.plan;
    this.angle += dt * roam.turn;
    const a = this.angle;
    this.goal.x = home.x + Math.cos(a) * roam.x; this.goal.z = home.z + Math.sin(a) * roam.z + Math.sin(a * 2.3) * roam.z * .2;
    this.goal.y = roam.low + (roam.high - roam.low) * (.5 + .5 * Math.sin(a * 1.7 + 1));
    let left = 0, lx = 0, lz = 0;
    for (const b of this.birds) {
      b.since += dt;
      if (b.mode === "down") { if (this.stand(b, dt, night)) { left++; lx += b.x; lz += b.z; } }
      else this.fly(b, dt);
      this.wings(b, dt);
    }
    if (left && this.quiet > .5) { this.quiet = 0; this.bursts++; this.burst.x = lx / left; this.burst.z = lz / left; }
  }

  /** On the ground or a rail. True when it has just taken off. */
  private stand(b: Bird, dt: number, night: boolean) {
    const spot = this.plan.sites[this.site][b.spot];
    b.wait -= dt;
    if (!b.scared && !b.hidden && this.near(b.x, b.z)) { b.scared = true; b.wait = this.rng() * .22; }
    if (b.scared && b.wait <= 0) {
      const away = this.threats.reduce((n, t) => { const d = Math.hypot(b.x - t.x, b.z - t.z); return d < n.d ? { d, x: (b.x - t.x) / (d || 1), z: (b.z - t.z) / (d || 1) } : n; }, { d: 14, x: Math.sin(b.heading), z: Math.cos(b.heading) });
      b.mode = "up"; b.since = 0; b.scared = false; b.hidden = false;
      b.vx = away.x * 2.6 + (this.rng() - .5); b.vz = away.z * 2.6 + (this.rng() - .5); b.vy = 3.1 + this.rng() * .8;
      return true;
    }
    b.pitch += (0 - b.pitch) * Math.min(1, dt * 9); b.bank += (0 - b.bank) * Math.min(1, dt * 9);
    if (b.wait <= 0 && !b.scared) {
      const r = this.rng();
      b.act = this.plan.perch ? "look" : night ? (r < .2 ? "peck" : "look") : r < .5 ? "peck" : r < .85 ? "walk" : "look";
      b.wait = b.act === "walk" ? .5 + this.rng() * 1.6 : .8 + this.rng() * 2.4;
      if (b.act === "walk") {
        // Back towards its own spot once it has strayed, otherwise a turn to either side.
        const dx = spot.x - b.x, dz = spot.z - b.z;
        b.aim = dx * dx + dz * dz > 1.2 ? Math.atan2(dx, dz) : b.heading + (this.rng() - .5) * 2.4;
      }
    }
    b.peck += ((b.act === "peck" ? .55 + .45 * Math.sin(b.since * 11 * b.rate) : 0) - b.peck) * Math.min(1, dt * 14);
    if (this.plan.perch) { if (spot.heading !== undefined) b.heading += Math.sin(b.since * .4 + b.spot) * dt * .05; return false; }
    if (b.act === "walk") {
      b.heading += clamp(Math.atan2(Math.sin(b.aim - b.heading), Math.cos(b.aim - b.heading)), -4 * dt, 4 * dt);
      const x = b.x + Math.sin(b.heading) * .34 * dt, z = b.z + Math.cos(b.heading) * .34 * dt;
      // The nod that goes with every step of a pigeon.
      b.peck = Math.max(b.peck, .1 + .1 * Math.sin(b.since * 19));
      if (clear(x, z, .2)) { b.x = x; b.z = z; b.y = groundHeight(x, z); } else b.wait = 0;
    }
    return false;
  }

  private fly(b: Bird, dt: number) {
    const { plan, goal } = this, [slow, fast] = plan.pace;
    const spot = plan.sites[this.site][b.spot];
    if (b.mode === "up" && this.mood === "down" && b.since > 2.5 + b.spot * .16 && !this.near(spot.x, spot.z, 1.5)) { b.mode = "landing"; b.since = 0; }
    if (b.mode === "landing" && (this.mood === "up" || this.near(spot.x, spot.z, .6))) { b.mode = "up"; b.since = 0; }
    let ax = 0, ay = 0, az = 0;
    if (b.mode === "landing") {
      const dx = spot.x - b.x, dz = spot.z - b.z, flat = Math.hypot(dx, dz), left = Math.hypot(flat, spot.y - b.y);
      if (left < .07 || (left < .3 && b.since > 25)) {
        b.x = spot.x; b.y = spot.y; b.z = spot.z; b.vx = b.vy = b.vz = 0; b.mode = "down"; b.since = 0; b.act = "look"; b.wait = .4 + this.rng(); b.scared = false; b.hidden = plan.hides;
        return;
      }
      // Down a slope that levels out, slower and slower, and straight down for the last hand's breadth.
      const speed = clamp(left * .95, .75, fast), over = spot.y + Math.min(6, flat * .34);
      const wy = clamp((over - b.y) * 1.4, -4, 2), k = Math.min(1, dt * (left < 3 ? 7 : 2.6));
      b.vx += (dx / (flat || 1) * Math.min(speed, flat * 3) - b.vx) * k; b.vz += (dz / (flat || 1) * Math.min(speed, flat * 3) - b.vz) * k;
      b.vy += ((left < .6 ? clamp((spot.y - b.y) * 3, -1.1, 1.1) : wy) - b.vy) * k;
    } else {
      let n = 0, mx = 0, my = 0, mz = 0, cx = 0, cy = 0, cz = 0;
      const apart = plan.kind === "gull" ? 3.2 : plan.kind === "pigeon" ? 1.3 : .95, sight = apart * 4.5;
      for (const o of this.birds) {
        if (o === b || o.mode === "down") continue;
        const dx = b.x - o.x, dy = b.y - o.y, dz = b.z - o.z, d2 = dx * dx + dy * dy + dz * dz;
        if (d2 > sight * sight) continue;
        n++; mx += o.vx; my += o.vy; mz += o.vz; cx += o.x; cy += o.y; cz += o.z;
        if (d2 < apart * apart) { const d = Math.sqrt(d2) || .01, push = (apart - d) / apart * 26 / d; ax += (dx || .01) * push; ay += dy * push; az += dz * push; }
      }
      if (n) { ax += (mx / n - b.vx) * 1.3 + (cx / n - b.x) * .55; ay += (my / n - b.vy) * 1.3 + (cy / n - b.y) * .55; az += (mz / n - b.vz) * 1.3 + (cz / n - b.z) * .55; }
      const gx = goal.x - b.x, gy = goal.y - b.y, gz = goal.z - b.z, far = Math.hypot(gx, gy, gz) || 1;
      // Turns towards the point rather than being pulled at it, which would leave a stray circling round it for good.
      const keen = Math.min(1, far / 9) * 1.15, cruise = (slow + fast) / 2;
      ax += (gx / far * cruise - b.vx) * keen; ay += (gy / far * cruise - b.vy) * keen; az += (gz / far * cruise - b.vz) * keen;
      for (const p of plan.posts) {
        const dx = b.x - p.x, dz = b.z - p.z, d = Math.hypot(dx, dz) || .01;
        if (b.y < p.top && d < p.r + 5) { const push = (p.r + 5 - d) * 5; ax += dx / d * push; az += dz / d * push; }
      }
      const power = Math.hypot(ax, ay, az), most = 13;
      if (power > most) { ax *= most / power; ay *= most / power; az *= most / power; }
      // Well above heads and lamps: a dive is caught before it gets there.
      const low = groundHeight(b.x, b.z) + 5.5 - b.y - Math.min(0, b.vy) * .6;
      if (low > 0) ay += low * 12;
      b.vx += ax * dt; b.vy += ay * dt; b.vz += az * dt;
      // Up to speed over the first second and a half of a climb.
      const v = Math.hypot(b.vx, b.vy, b.vz) || 1, least = slow * clamp(b.since / 1.6, .4, 1), to = clamp(v, least, fast) / v;
      b.vx *= to; b.vy = clamp(b.vy * to, -4.5, 4.2); b.vz *= to;
    }
    b.x += b.vx * dt; b.z += b.vz * dt;
    b.y = Math.max(b.y + b.vy * dt, groundHeight(b.x, b.z) + (b.mode === "landing" ? 0 : .1));
    const flat = Math.hypot(b.vx, b.vz);
    if (flat > .25) {
      const turn = Math.atan2(b.vx, b.vz) - b.heading, d = Math.atan2(Math.sin(turn), Math.cos(turn)), step = d * Math.min(1, dt * 7);
      b.heading += step;
      b.bank += (clamp(-step / dt * .55, -.95, .95) - b.bank) * Math.min(1, dt * 5);
    }
    // Chest up to brake over the spot; nose along the path otherwise.
    const near = b.mode === "landing" ? clamp(1 - Math.hypot(spot.x - b.x, spot.y - b.y, spot.z - b.z) / 2.6, 0, 1) : 0;
    b.pitch += ((near > 0 ? .75 * near : clamp(Math.atan2(b.vy, flat + 1) * .8, -.5, .6)) - b.pitch) * Math.min(1, dt * 7);
    b.peck += (0 - b.peck) * Math.min(1, dt * 10);
  }

  private wings(b: Bird, dt: number) {
    const w = WING[this.plan.kind], air = b.mode !== "down";
    // Beats when it climbs, brakes or has just left; holds the wings out in between.
    const hard = b.vy > .8 || b.since < 1.4 || (b.mode === "landing" && b.pitch > .2);
    const cycle = (this.clock * .23 + b.spot * .37) % 1;
    const want = !air ? 0 : hard ? 1 : cycle < w.glide ? .06 : .62;
    b.beat += (want - b.beat) * Math.min(1, dt * 7);
    b.stroke += dt * Math.PI * 2 * w.rate * b.rate * (hard ? 1.25 : 1);
    b.fold += ((air ? 0 : 1) - b.fold) * Math.min(1, dt * (air ? 16 : 7));
    b.legs += ((!air || (b.mode === "landing" && b.pitch > .15) ? 1 : 0) - b.legs) * Math.min(1, dt * 6);
  }
}
