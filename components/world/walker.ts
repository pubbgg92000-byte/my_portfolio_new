// Somebody (or a pet) who finds their own way: a yuka vehicle that follows a navmesh route with the shared collision and ground.
// No three.js and no React, so tests/townsfolk.spec.ts can simulate hours in seconds.
import { type GameEntity, SteeringBehavior, Vehicle, type Vector3 } from "yuka";
import { groundHeight, resolvePosition } from "./layout";
import type { Nav, Pt3 } from "./nav";
import { detourAround } from "./people-cars";

export type Standing = { x: number; z: number; floor?: number; /** Left out of the picture just now. */ gone?: boolean };
/** Circles to stay clear of: `reach` is where people begin to give way. */
export type Round = { x: number; z: number; radius: number; reach: number; /** Seconds a car has stood still, when it is one. */ still?: number };
export const wrapPi = (a: number) => ((a + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;
/** How close two people come (m, centre to centre). */
export const ELBOWS = .6;
const SPACE = 1.9;

/** Towards the next corner of the route, slower in bends and before the end. */
class FollowRoute extends SteeringBehavior {
  calculate(v: Vehicle, force: Vector3) {
    const w = v as Walker, next = w.route[0];
    let vx = 0, vz = 0;
    if (next) {
      const dx = next[0] - w.position.x, dz = next[2] - w.position.z, d = Math.hypot(dx, dz), last = w.route.length === 1;
      const turn = Math.abs(wrapPi(Math.atan2(dx, dz) - w.heading));
      const speed = w.paused ? 0 : Math.min(w.pace, last ? .3 + d * 1.3 : w.pace) * Math.max(.3, 1 - turn / 2.4);
      vx = dx / (d || 1) * speed; vz = dz / (d || 1) * speed;
    }
    return force.set((vx - w.velocity.x) * 6, 0, (vz - w.velocity.z) * 6);
  }
}
/** Room for others: lean away, and pass whoever comes the other way on the right. */
class KeepApart extends SteeringBehavior {
  calculate(v: Vehicle, force: Vector3) {
    const w = v as Walker, hx = Math.sin(w.heading), hz = Math.cos(w.heading);
    let fx = 0, fz = 0;
    if (!w.route.length || w.paused) return force.set(0, 0, 0);
    const from = (x: number, z: number, reach: number, strength: number) => {
      const dx = w.position.x - x, dz = w.position.z - z, d = Math.hypot(dx, dz);
      if (d > reach || d < 1e-4) return;
      const k = (reach - d) / reach * strength;
      fx += dx / d * k; fz += dz / d * k;
      if (-(dx * hx + dz * hz) / d > .2) { fx -= hz * k; fz += hx * k; }
    };
    for (const o of w.neighbors) if (o !== w.company && Math.abs(o.position.y - w.position.y) < 1.2) from(o.position.x, o.position.z, SPACE, 4);
    for (const o of w.others) if (o !== w.own && Math.abs((o.floor ?? 0) - w.position.y) < 1.2) from(o.x, o.z, SPACE, 4);
    for (const o of w.rounds) from(o.x, o.z, o.reach, 12);
    return force.set(fx, 0, fz);
  }
}

export class Walker extends Vehicle {
  heading = 0;
  /** Speed the feet show (m/s): how fast the body really moved. */
  stride = 0;
  /** Corners still to walk by. */
  route: Pt3[] = [];
  /** Walking speed wanted (m/s). */
  pace = 1.25;
  /** Where to face while standing. */
  faceTo: number | null = null;
  /** Somebody to walk beside, so not to be kept away from. */
  company: GameEntity | null = null;
  /** People and cars about, set by whoever steps the world. */
  others: readonly Standing[] = [];
  rounds: readonly Round[] = [];
  /** Their own entry among `others`, which is not somebody else. */
  own: Standing | null = null;
  /** Sitting, or stepping onto a seat: the furniture no longer pushes. */
  settled = false;
  /** Stopped for a moment; the way is kept. */
  paused = false;
  private goal: Pt3 | null = null;
  private stuckFor = 0; private mark = { x: 0, z: 0 };
  private from = { x: 0, y: 0, z: 0 };
  constructor(x: number, y: number, z: number, heading = 0, readonly girth = .3) {
    super();
    this.position.set(x, y, z); this.heading = heading;
    this.updateOrientation = false; this.maxForce = 14; this.maxSpeed = 4;
    this.updateNeighborhood = true; this.neighborhoodRadius = SPACE;
    this.steering.add(new FollowRoute()).add(new KeepApart());
  }
  get at(): Pt3 { return [this.position.x, this.position.y, this.position.z]; }
  get arrived() { return !this.route.length; }
  /** Where they are going, whatever corner they are at. */
  get target() { return this.goal; }
  goTo(nav: Nav, to: Pt3) {
    const path = nav.route(this.at, to);
    if (!path) return false;
    this.route = this.detour(path); this.goal = to; this.stuckFor = 0; this.mark = { x: this.position.x, z: this.position.z };
    return true;
  }
  /** A chance to lead the way round something the navmesh does not know. */
  protected detour(path: Pt3[]) { return path; }
  halt() { this.route = []; this.goal = null; }
  /** Put somewhere else at once, for when nobody can see it. */
  place(x: number, y: number, z: number) { this.halt(); this.position.set(x, y, z); this.velocity.set(0, 0, 0); this.stride = 0; }
  /** Before yuka moves everybody. */
  before() { const f = this.from; f.x = this.position.x; f.y = this.position.y; f.z = this.position.z; }
  /** After it: walls, the ground, and turning the way the feet go. */
  after(dt: number, nav: Nav | null) {
    const p = this.position, f = this.from;
    if (dt <= 0) return;
    let x = p.x, z = p.z;
    if (!this.settled) {
      [x, z] = resolvePosition(x, z, this.girth, f.y);
      for (const list of [this.neighbors.map((o) => ({ x: o.position.x, z: o.position.z, floor: o.position.y })), this.others]) for (const o of list) {
        const dx = x - o.x, dz = z - o.z, d = Math.hypot(dx, dz);
        if (o !== this.own && d < ELBOWS && d > 1e-4 && Math.abs((o.floor ?? 0) - f.y) < 1.2) { x += dx / d * Math.min(ELBOWS - d, 1.2 * dt); z += dz / d * Math.min(ELBOWS - d, 1.2 * dt); }
      }
      // Out of the way of whoever walks into them, and never under a car.
      for (const o of this.rounds) {
        const dx = x - o.x, dz = z - o.z, d = Math.hypot(dx, dz), room = o.radius + this.girth + .25, inside = o.radius + this.girth;
        // Never inside it, whatever the speed: put out at once.
        if (d < inside) { const k = d > 1e-4 ? inside / d : 0; x = o.x + (d > 1e-4 ? dx * k : inside); z = o.z + dz * k; continue; }
        if (d < room && d > 1e-4) { x += dx / d * Math.min(room - d, 1.6 * dt); z += dz / d * Math.min(room - d, 1.6 * dt); }
      }
      [x, z] = resolvePosition(x, z, this.girth, f.y);
    }
    let y = this.settled ? f.y : groundHeight(x, z, f.y);
    if (Math.abs(y - f.y) > .75) { x = f.x; y = f.y; z = f.z; }
    p.set(x, y, z);
    const mx = x - f.x, mz = z - f.z, v = Math.hypot(mx, mz) / dt;
    this.velocity.set(mx / dt, 0, mz / dt);
    this.stride += (Math.min(v, 4) - this.stride) * Math.min(1, dt * 10);
    if (v < .02 && this.stride < .05) this.stride = 0;
    const turn = (to: number, rate: number) => { const off = wrapPi(to - this.heading); this.heading = wrapPi(this.heading + Math.sign(off) * Math.min(Math.abs(off), rate * dt)); };
    if (v > .15) {
      const to = Math.atan2(mx, mz), off = Math.abs(wrapPi(to - this.heading));
      // Never glide sideways: the body follows the feet at once when they are far apart.
      turn(to, off > .5 ? Math.max(5, (off - .5) / dt) : 5);
    } else if (this.faceTo !== null && (!this.route.length || this.paused)) turn(this.faceTo, 3.4);
    this.rotation.fromEuler(0, this.heading, 0);
    // Corners passed.
    while (this.route.length) {
      const n = this.route[0], d = Math.hypot(n[0] - x, n[2] - z);
      if (d < (this.route.length === 1 ? .14 : .32)) this.route.shift(); else break;
    }
    if (!this.route.length) return;
    // Held up by people or a corner: look for the way again, and give up in the end.
    if (!this.paused) this.stuckFor += dt;
    if (Math.hypot(x - this.mark.x, z - this.mark.z) > .5) { this.stuckFor = 0; this.mark = { x, z }; }
    else if (this.stuckFor > 2.5) {
      this.stuckFor = 0;
      // A car that has stopped in the way: round it, not the same way again.
      const round = nav && this.goal ? detourAround(this, nav) : null;
      if (round) { this.route = round; return; }
      if (!nav || !this.goal || !this.goTo(nav, this.goal)) this.halt(); else if (Math.hypot(this.goal[0] - x, this.goal[2] - z) < 1.6) this.halt(); }
  }
}
