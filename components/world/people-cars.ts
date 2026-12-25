// What people do about cars, and about a visitor overhead. Pure maths and small state machines, no three.js scene and no React,
// so tests/people-cars.spec.ts can run the town for ten minutes in seconds.
//   - CarWatch turns the circles in `driveObstacles` into cars with a velocity (the circles carry none).
//   - senseCars: look before stepping on to a carriageway, keep walking on the zebra, step out of the way of a car on course.
//   - detourAround: a new way round a car that has stopped in the path.
//   - glanceUp: now and then somebody looks up, or waves, at a visitor flying low overhead.
import { signal } from "./env-state";
import type { Nav, Pt3 } from "./nav";
import { onRoad, ZEBRA } from "./people-crowd";
import type { Walker } from "./walker";

/** A walker that can look at things: the people of the town. */
export type Sensing = Walker & { look: { x: number; y: number; z: number } | null };

/** A car as people see it: a circle, and where it is going. A circle without `vx` and `vz` has no known course. */
export type Car = { x: number; z: number; radius: number; speed: number; vx?: number; vz?: number; /** The one the visitor drives. */ own?: boolean; /** Seconds it has stood still. */ still?: number };
export type DriveLike = { active: boolean; moving: boolean; x: number; z: number; heading: number; speed: number };

/** Moving at all, for a pedestrian to care. */
export const MOVING = 1.5;
/** A car this fast, on course for somebody, makes them step aside. */
export const FAST = 3;

/** Seconds until the circle, going straight on, first comes within `reach` of the point: 0 when it already is, Infinity when never, or later than `horizon`. */
export function arrival(c: Car, x: number, z: number, reach: number, horizon: number) {
  const vx = c.vx ?? 0, vz = c.vz ?? 0, v2 = vx * vx + vz * vz, dx = x - c.x, dz = z - c.z, c2 = dx * dx + dz * dz - reach * reach;
  if (c2 <= 0) return 0;
  if (v2 < .04) return Infinity;
  const b = dx * vx + dz * vz, disc = b * b - v2 * c2;
  if (disc < 0) return Infinity;
  const t = (b - Math.sqrt(disc)) / v2;
  return t >= 0 && t <= horizon ? t : Infinity;
}

const toSeg = (px: number, pz: number, ax: number, az: number, bx: number, bz: number) => {
  const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz, t = l2 ? Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / l2)) : 0;
  return Math.hypot(px - ax - dx * t, pz - az - dz * t);
};
const side = (ax: number, az: number, bx: number, bz: number, px: number, pz: number) => (bx - ax) * (pz - az) - (bz - az) * (px - ax);
/** Shortest distance between two segments. */
export function segGap(ax: number, az: number, bx: number, bz: number, cx: number, cz: number, dx: number, dz: number) {
  if (side(ax, az, bx, bz, cx, cz) * side(ax, az, bx, bz, dx, dz) < 0 && side(cx, cz, dx, dz, ax, az) * side(cx, cz, dx, dz, bx, bz) < 0) return 0;
  return Math.min(toSeg(ax, az, cx, cz, dx, dz), toSeg(bx, bz, cx, cz, dx, dz), toSeg(cx, cz, ax, az, bx, bz), toSeg(dx, dz, ax, az, bx, bz));
}

/* ------------------------------------------------------------------ seeing the cars */

/** One moment of every circle, so the next one can tell how it moved. */
type Mark = { x: number; z: number; vx: number; vz: number; still: number };
/**
 * Cars with a velocity, from the circles in `driveObstacles` (which have none): each circle is matched with the nearest one a moment ago.
 * The visitor's own car is known better, from `driveState`. Nothing is allocated once the largest number of circles has been seen.
 */
export class CarWatch {
  readonly cars: Car[] = [];
  private old: Mark[] = []; private now: Mark[] = [];
  private at = -1;
  update(circles: readonly { x: number; z: number; radius: number }[], time: number, drive: DriveLike | null = null): readonly Car[] {
    const dt = time - this.at;
    // The same frame asked twice (two people views).
    if (dt <= 0 && this.cars.length === circles.length) return this.cars;
    [this.old, this.now] = [this.now, this.old];
    const old = this.old, next = this.now, n = circles.length, oldN = this.cars.length, fresh = dt > 0 && dt < .5;
    while (this.cars.length < n) this.cars.push({ x: 0, z: 0, radius: 1, speed: 0 });
    while (next.length < n) next.push({ x: 0, z: 0, vx: 0, vz: 0, still: 0 });
    const reach = 1.2 + 32 * Math.min(.2, Math.max(dt, 0));
    for (let i = 0; i < n; i++) {
      const o = circles[i], m = next[i];
      let best = -1, near = reach;
      if (fresh) for (let j = 0; j < oldN; j++) { const d = Math.hypot(o.x - old[j].x, o.z - old[j].z); if (d < near) { near = d; best = j; } }
      let vx = 0, vz = 0, still = 0;
      if (best >= 0) { const q = old[best]; vx = q.vx * .6 + (o.x - q.x) / dt * .4; vz = q.vz * .6 + (o.z - q.z) / dt * .4; still = q.still; }
      const own = !!drive && (drive.active || drive.moving) && Math.hypot(o.x - drive.x, o.z - drive.z) < 3.4;
      if (own) { vx = Math.sin(drive.heading) * drive.speed; vz = Math.cos(drive.heading) * drive.speed; }
      const speed = Math.hypot(vx, vz);
      still = speed < .3 && fresh ? still + dt : speed < .3 ? still : 0;
      m.x = o.x; m.z = o.z; m.vx = vx; m.vz = vz; m.still = still;
      const c = this.cars[i];
      c.x = o.x; c.z = o.z; c.radius = o.radius; c.vx = vx; c.vz = vz; c.speed = speed; c.own = own; c.still = still;
    }
    this.cars.length = n; next.length = Math.max(next.length, n);
    this.at = time;
    return this.cars;
  }
}

/* ------------------------------------------------------------------ what one walker does */

export type Mode = "none" | "kerb" | "dodge" | "look";
/** A walker's dealings with cars. Lives on the person; the world steps it. */
export class CarSense {
  mode: Mode = "none";
  until = 0;
  /** Where they were going, to go on afterwards, and how fast. */
  goal: Pt3 | null = null; pace = 0;
  aim = { x: 0, y: 1, z: 0 };
  /** Seconds waited at this kerb or crossing, and the seconds in which they no longer wait. */
  kerbFor = 0; kerbGrace = 0; crossFor = 0;
  /** A horn behind them: a car to hurry away from. */
  force: Car | null = null;
  /** Looking at something for a moment: a horn, a passing car, a visitor overhead. */
  glanceAt = { x: 0, y: 1.4, z: 0 }; glanceUntil = 0; waving = false;
  reset() { this.mode = "none"; this.kerbFor = 0; this.crossFor = 0; this.force = null; }
}

const inCrossing = (x: number, z: number) => Math.abs(z - ZEBRA.z) <= ZEBRA.depth / 2 + .2 && Math.abs(x) <= ZEBRA.halfWidth + 1.5;
/** Longest wait at a kerb, and at a zebra for a car coming close (s). */
const KERB_LIMIT = 12, CROSS_LIMIT = 4;
/** What they would walk into: how far ahead, and for how long the car's line is looked at. */
const STEP_AHEAD = 1.5, LOOK_SECONDS = 3, LINE = 11;

/** A step out of the way: the nearest clear ground beside the car's line, preferably not on the carriageway. */
function aside(w: Walker, c: Car, nav: Nav, cars: readonly Car[]): Pt3[] | null {
  const vx = c.vx ?? 0, vz = c.vz ?? 0, sp = Math.hypot(vx, vz) || 1, nx = -vz / sp, nz = vx / sp;
  const p = w.position, rel = (p.x - c.x) * nx + (p.z - c.z) * nz, sg = rel >= 0 ? 1 : -1;
  for (const open of [true, false]) for (const dist of [3.4, 5]) for (const s of [sg, -sg]) {
    const tx = p.x + nx * s * dist, tz = p.z + nz * s * dist, at = nav.nearest([tx, p.y, tz], 1.6);
    if (!at || open && onRoad(at[0], at[2])) continue;
    if (Math.abs((at[0] - c.x) * nx + (at[2] - c.z) * nz) < c.radius + w.girth + .9) continue;
    if (cars.some((o) => o !== c && Math.hypot(o.x - at[0], o.z - at[2]) < o.radius + w.girth + .3)) continue;
    const way = nav.route(w.at, at);
    if (way && way.length < 5) return way;
  }
  return null;
}

/** 1 when they have just been startled into stepping aside. Call once a frame for somebody who is up and about. */
export function senseCars(w: Sensing, s: CarSense, now: number, dt: number, cars: readonly Car[], nav: Nav): 0 | 1 {
  const p = w.position;
  if (s.mode === "dodge") {
    if (w.arrived || now > s.until) { s.mode = "look"; s.until = now + 1.1; w.faceTo = Math.atan2(s.aim.x - p.x, s.aim.z - p.z); w.pace = s.pace; }
    return 0;
  }
  if (s.mode === "look") {
    w.faceTo = Math.atan2(s.aim.x - p.x, s.aim.z - p.z); w.look = s.aim;
    if (now > s.until) {
      s.mode = "none"; w.look = null;
      if (s.goal) { if (!w.goTo(nav, s.goal)) w.halt(); } else w.route = [];
      s.goal = null;
    }
    return 0;
  }
  // A car on course for them: out of its way, and a look at it.
  let danger: Car | null = s.force;
  s.force = null;
  if (!danger) for (const c of cars) {
    if (c.vx === undefined || c.speed < (c.own ? MOVING : FAST)) continue;
    if (arrival(c, p.x, p.z, c.radius + w.girth + .4, 1.5) < 1.5) { danger = c; break; }
  }
  if (danger) {
    const way = aside(w, danger, nav, cars);
    if (way) {
      s.mode = "dodge"; s.until = now + 3; s.goal = w.target; s.pace = w.pace; s.kerbFor = 0; s.crossFor = 0;
      s.aim.x = danger.x; s.aim.z = danger.z; s.aim.y = p.y + 1;
      w.pace = 2.6; w.route = way;
      return 1;
    }
  }
  // Before the kerb: nothing coming, or wait.
  let hold = false;
  const next = w.route[0], here = inCrossing(p.x, p.z);
  if (next) {
    const dx = next[0] - p.x, dz = next[2] - p.z, d = Math.hypot(dx, dz);
    if (d > .05) {
      const ux = dx / d, uz = dz / d, ax = p.x + ux * STEP_AHEAD, az = p.z + uz * STEP_AHEAD;
      if (here) {
        // The right of way is theirs; they stop only for a car right on them, and not for long.
        for (const c of cars) if (c.speed > 2 && Math.hypot(c.x - p.x, c.z - p.z) - c.radius < 3) { hold = s.crossFor < CROSS_LIMIT; break; }
        s.crossFor += hold ? dt : 0;
      } else if (s.kerbGrace <= 0 && p.y < .8) {
        const road = !onRoad(p.x, p.z) && onRoad(ax, az), light = !here && inCrossing(ax, az) && !signal.walk && signal.cars === "green";
        if (road || light) {
          const len = Math.min(LINE, light ? 3.4 : LINE), bx = ax + ux * len, bz = az + uz * len;
          for (const c of cars) {
            if (c.speed < MOVING) continue;
            const vx = c.vx ?? 0, vz = c.vz ?? 0;
            if (segGap(ax, az, bx, bz, c.x, c.z, c.x + vx * LOOK_SECONDS, c.z + vz * LOOK_SECONDS) < c.radius + w.girth + .5) { hold = true; break; }
          }
          if (hold) w.faceTo = Math.atan2(ux, uz);
        }
      }
    }
  }
  if (!here) s.crossFor = 0;
  if (hold) {
    s.mode = "kerb"; s.kerbFor += dt;
    if (s.kerbFor > KERB_LIMIT) { s.kerbGrace = 8; s.kerbFor = 0; s.mode = "none"; }
  } else { s.mode = "none"; s.kerbFor = 0; s.kerbGrace = Math.max(0, s.kerbGrace - dt); }
  return 0;
}

/** A way round whatever has stopped in the path (a car standing there), or null when nothing is in the way. */
export function detourAround(w: Walker, nav: Nav): Pt3[] | null {
  const goal = w.target, next = w.route[0];
  if (!goal || !next) return null;
  const p = w.position, dx = next[0] - p.x, dz = next[2] - p.z, d = Math.hypot(dx, dz) || 1, ux = dx / d, uz = dz / d;
  let block = null as null | (typeof w.rounds)[number];
  for (const o of w.rounds) {
    const ox = o.x - p.x, oz = o.z - p.z, gap = Math.hypot(ox, oz);
    if ((o.still ?? 0) < 2 && o.still !== undefined || gap > o.radius + w.girth + 2.6 || ox * ux + oz * uz < 0) continue;
    if (!block || gap < Math.hypot(block.x - p.x, block.z - p.z)) block = o;
  }
  if (!block) return null;
  const r = block.radius + w.girth + 1.1;
  let best: Pt3[] | null = null, bestLen = Infinity;
  for (const s of [-1, 1]) {
    const wx = block.x + -uz * s * r, wz = block.z + ux * s * r, at = nav.nearest([wx, p.y, wz], 1.2);
    if (!at || w.rounds.some((o) => Math.hypot(o.x - at[0], o.z - at[2]) < o.radius + w.girth)) continue;
    const a = nav.route(w.at, at), b = a && nav.route(at, goal);
    if (!a || !b) continue;
    const way = [...a, ...b], len = way.reduce((n, q, i) => n + Math.hypot(q[0] - (i ? way[i - 1][0] : p.x), q[2] - (i ? way[i - 1][2] : p.z)), 0);
    if (len < bestLen) { best = way; bestLen = len; }
  }
  return best;
}

/* ------------------------------------------------------------------ somebody flying low overhead */

/** Below this height and inside this reach (m) a flying visitor draws a look. */
export const SKY = { height: 14, reach: 18 };
/** 0: nothing; 1: looks up; 2: waves. Staggered by `who` so not everybody looks at once: each looks for 3 s in 19, and a quarter of them wave for 2 s in 61. */
export function glanceUp(who: number, time: number, dist: number, height: number): 0 | 1 | 2 {
  if (height >= SKY.height || dist >= SKY.reach) return 0;
  if (who % 4 === 1 && (time + who * 7.3) % 61 < 2.2) return 2;
  return (time + who * 5.9) % 19 < 3 ? 1 : 0;
}

/** The one watch of the circles in `driveObstacles` for every view in the frame. */
export const carWatch = new CarWatch();
