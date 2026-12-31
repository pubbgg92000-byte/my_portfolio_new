// Ways that never repeat: a trail that grows ahead of whoever follows it, and a glider for what flies or sails from one random
// place to the next. Pure maths, no three.js and no React; tests/roam.spec.ts runs them for an hour.
import { onRoad } from "./people-crowd";
import type { Nav, Pt3 } from "./nav";
import { groundHeight } from "./layout";

export type Pt = [number, number];
type Rand = () => number;
/** Metres between two points of a trail. */
const STEP = .25;
export const turnBetween = (from: number, to: number) => Math.atan2(Math.sin(to - from), Math.cos(to - from));

/** The points of a way at even distances. */
export function evenly(points: readonly Pt[], step = STEP): Pt[] {
  const out: Pt[] = [points[0]]; let left = step;
  for (let i = 1; i < points.length; i++) {
    let [ax, az] = points[i - 1]; const [bx, bz] = points[i];
    for (let d = Math.hypot(bx - ax, bz - az); d >= left; d = Math.hypot(bx - ax, bz - az)) { ax += (bx - ax) * left / d; az += (bz - az) * left / d; out.push([ax, az]); left = step; }
    left -= Math.hypot(bx - ax, bz - az);
  }
  return out;
}

/**
 * A way that goes on for as long as somebody walks it. `grow` gives the next stretch from its end, where it points along `heading`;
 * the part long walked is forgotten. Without a next stretch the way ends there, and whoever walks it waits.
 */
export class Trail {
  private pts: Pt[]; private dropped = 0; private pause = 0;
  constructor(start: readonly Pt[], private readonly grow: (from: Pt, heading: number) => readonly Pt[] | null) { this.pts = evenly(start); }
  /** Starts afresh along `points`, from 0. */
  begin(points: readonly Pt[]) { this.pts = evenly(points); this.dropped = this.pause = 0; }
  get end() { return (this.dropped + this.pts.length - 1) * STEP; }
  /** Makes sure that there is way for `ahead` metres beyond `s`. */
  reach(s: number, ahead: number) {
    // Looking for a way takes time: when there is none, the next try is some twenty frames later.
    if (this.pause > 0) { this.pause--; return; }
    for (let k = 0; k < 4 && this.end < s + ahead; k++) {
      const n = this.pts.length, last = this.pts[n - 1], before = this.pts[Math.max(0, n - 2)];
      const next = this.grow(last, Math.atan2(last[0] - before[0], last[1] - before[1]));
      if (!next || !next.length) { this.pause = 20; return; }
      this.pts.push(...evenly([last, ...next]).slice(1));
    }
    const old = Math.floor(s / STEP) - this.dropped - 40;
    if (old > 200) { this.pts.splice(0, old); this.dropped += old; }
  }
  at(s: number): Pt {
    const u = Math.max(0, Math.min(this.pts.length - 1.0001, s / STEP - this.dropped)), i = Math.floor(u), a = this.pts[i], b = this.pts[Math.min(i + 1, this.pts.length - 1)];
    return [a[0] + (b[0] - a[0]) * (u - i), a[1] + (b[1] - a[1]) * (u - i)];
  }
}

/** Rounds the corners of a way, cutting each no further than a quarter of its shorter side. */
function rounded(points: readonly Pt[], times = 2): Pt[] {
  let p = [...points];
  for (let k = 0; k < times; k++) {
    const out: Pt[] = [p[0]];
    for (let i = 1; i < p.length - 1; i++) for (const q of [p[i - 1], p[i + 1]]) {
      const d = Math.hypot(q[0] - p[i][0], q[1] - p[i][1]), t = Math.min(.25, .9 / (d || 1));
      out.push([p[i][0] + (q[0] - p[i][0]) * t, p[i][1] + (q[1] - p[i][1]) * t]);
    }
    out.push(p[p.length - 1]); p = out;
  }
  return p;
}

export type Zone = readonly [x0: number, z0: number, x1: number, z1: number];
const inside = ([x0, z0, x1, z1]: Zone, x: number, z: number, more = 0) => x > x0 - more && x < x1 + more && z > z0 - more && z < z1 + more;

/**
 * The next errand of people on foot: somewhere at random within `zone`, by the navmesh. They would rather go on than turn back, stay out
 * of the carriageway but for a crossing, and turn round on a small curve when they must.
 */
export function errand(nav: Nav, zone: Zone, from: Pt, heading: number, rand: Rand, clear: (x: number, z: number, room: number) => boolean): Pt[] | null {
  const y = groundHeight(from[0], from[1], 0), here: Pt3 = [from[0], y, from[1]];
  for (let k = 0; k < 28; k++) {
    const x = zone[0] + (zone[2] - zone[0]) * rand(), z = zone[1] + (zone[3] - zone[1]) * rand();
    if (Math.hypot(x - from[0], z - from[1]) < (k < 20 ? 12 : 4)) continue;
    const goal = nav.nearest([x, groundHeight(x, z, 0), z], 2.5), way = goal && nav.route(here, goal);
    // Not into a corner: there is room to turn round where they end up.
    if (!way || onRoad(goal[0], goal[2]) || !clear(goal[0], goal[2], k < 22 ? 1.3 : .8)) continue;
    const flat = way.map((p): Pt => [p[0], p[2]]), ahead = flat.find((p) => Math.hypot(p[0] - from[0], p[1] - from[1]) > .8);
    if (!ahead) continue;
    const turn = turnBetween(heading, Math.atan2(ahead[0] - from[0], ahead[1] - from[1]));
    if (Math.abs(turn) > 1.7 && k < 16) continue;
    const start: Pt[] = [from], on = flat.slice(flat.indexOf(ahead));
    if (Math.abs(turn) > .9) {
      // A curve on the side they turn to: a corner this sharp would throw the one who walks beside them across the way.
      const r = .8, side = Math.sign(turn), cx = from[0] + Math.cos(heading) * r * side, cz = from[1] - Math.sin(heading) * r * side;
      for (let a = .3; a < Math.abs(turn); a += .3) start.push([cx - Math.cos(heading + side * a) * r * side, cz + Math.sin(heading + side * a) * r * side]);
    }
    // The navmesh leads close round every corner: where a rounded way would brush it, they take the corner as it is.
    let road = 0;
    const fits = (line: Pt[]) => { road = 0; return line.every(([px, pz]) => { if (onRoad(px, pz)) road++; return inside(zone, px, pz, 14) && clear(px, pz, .3); }); };
    const whole = [...start, ...on], soft = evenly(rounded(whole)), line = fits(soft) ? soft : evenly(whole);
    if (line.length * STEP > 200 || line.length * STEP < 3 || line !== soft && !fits(line) || road * STEP > (k < 24 ? 11 : 60)) continue;
    // They cross now and then, but most errands are on this side of the road.
    if (road && k < 24 && rand() < .85) continue;
    return line.slice(1);
  }
  return null;
}

/**
 * The next few metres of an animal in the open: a bend at random over ground where `ok` says it fits, and from whose end it could go on.
 * Null when it is boxed in.
 */
export function ramble(from: Pt, heading: number, ok: (x: number, z: number) => boolean, rand: Rand, bend = 2.2): { way: Pt[]; heading: number } | null {
  const arc = (a: Pt, h: number, curve: number, length: number) => {
    const way: Pt[] = []; let [x, z] = a;
    for (let s = 0; s < length; s += STEP) { h += curve * STEP; x += Math.sin(h) * STEP; z += Math.cos(h) * STEP; if (!ok(x, z)) return null; way.push([x, z]); }
    return { way, heading: h };
  };
  for (let k = 0; k < 40; k++) {
    // Gentle bends first, tighter and shorter ones when those do not fit.
    const tight = .25 + .75 * k / 40, found = arc(from, heading, (rand() * 2 - 1) / bend * tight, (4 + rand() * 8) * (1.2 - .7 * k / 40));
    if (found && [-1, -.5, 0, .5, 1].some((c) => arc(found.way[found.way.length - 1], found.heading, c / bend, 3.5))) return found;
  }
  return null;
}

export type Place = [x: number, y: number, z: number];
/** Something that flies or sails: it turns towards one place after the other, never faster than `turn` (rad/s), leaning into the bend. */
export class Glider {
  heading: number; bank = 0; speed: number; private rate = 0; private goal: Place; private since = 0; private pace: number;
  constructor(public at: Place, private readonly o: { speed: readonly [number, number]; turn: number; /** Metres up or down a second. */ climb: number; next: (at: Place, rand: Rand) => Place }, private readonly rand: Rand) {
    this.at = [...at]; this.goal = o.next(at, rand); this.heading = Math.atan2(this.goal[0] - at[0], this.goal[2] - at[2]);
    this.speed = this.pace = o.speed[0] + (o.speed[1] - o.speed[0]) * rand();
  }
  step(dt: number) {
    const { o, at } = this, d = Math.hypot(this.goal[0] - at[0], this.goal[2] - at[2]);
    this.since += dt;
    // Near enough is when the bend it can fly would miss the place anyway.
    if (d < this.speed / o.turn * 1.3 + .3 || this.since > 60) { this.goal = o.next(at, this.rand); this.since = 0; this.pace = o.speed[0] + (o.speed[1] - o.speed[0]) * this.rand(); }
    const off = turnBetween(this.heading, Math.atan2(this.goal[0] - at[0], this.goal[2] - at[2])), want = Math.max(-o.turn, Math.min(o.turn, off * .8));
    this.rate += (want - this.rate) * Math.min(1, dt * 1.6);
    this.speed += (this.pace - this.speed) * Math.min(1, dt * .5);
    this.heading += this.rate * dt; this.bank = -this.rate / o.turn;
    at[0] += Math.sin(this.heading) * this.speed * dt; at[2] += Math.cos(this.heading) * this.speed * dt;
    at[1] += Math.max(-o.climb, Math.min(o.climb, (this.goal[1] - at[1]) * .3)) * dt;
  }
}
/** Somewhere within a ring round (x, z), between two heights; in a full circle by chance, or at most `swing` (rad) further round from where it is. */
export const ring = (x: number, z: number, r0: number, r1: number, y0: number, y1: number, swing = Math.PI) => (at: Place, rand: Rand): Place => {
  const a = Math.atan2(at[0] - x, at[2] - z) + (rand() * 2 - 1) * swing, r = Math.sqrt(r0 * r0 + (r1 * r1 - r0 * r0) * rand());
  return [x + Math.sin(a) * r, y0 + (y1 - y0) * rand(), z + Math.cos(a) * r];
};

/**
 * Boats on the open sea round the island: each sails to and fro in a belt of water of its own, so that no two can meet. The belts lie
 * outside the tropical island off the pier, and which boat gets which is drawn afresh for every visit.
 */
export const SEA_BELTS = { from: 374, width: 14, gap: 7 } as const;
export function sailings(boats: readonly { speed: number }[], rand: Rand): Glider[] {
  const belts = boats.map((_, i) => i).sort(() => rand() - .5);
  return boats.map(({ speed }, i) => {
    const r0 = SEA_BELTS.from + belts[i] * (SEA_BELTS.width + SEA_BELTS.gap), a = rand() * 6.28, r = r0 + SEA_BELTS.width / 2;
    const way = rand() < .5 ? 1 : -1;
    // Short legs, so that the straight line between two places stays in the belt. There is no room to go about.
    const next = (at: Place): Place => { const b = Math.atan2(at[0], at[2]) + way * (.16 + rand() * .1), q = r0 + 4 + rand() * (SEA_BELTS.width - 8); return [Math.sin(b) * q, 0, Math.cos(b) * q]; };
    return new Glider([Math.sin(a) * r, 0, Math.cos(a) * r], { speed: [speed * .75, speed * 1.2], turn: .22, climb: 0, next }, rand);
  });
}
