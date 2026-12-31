// How the park deer decide to walk, graze and look up, and where they go. Pure maths, tested in tests/deer.spec.ts.
import { mulberry32 } from "./people-crowd";
import { brookWidth, brookX } from "./beauty-pond";
import { PLINTH, pavedHeight, POND, resolvePosition, STEPS } from "./layout";
import { type Pt, ramble, Trail, turnBetween } from "./roam";

/** Metres per second. */
export const DEER_SPEED = .8;
/** Closest two deer may stand, middle to middle, in metres. */
export const DEER_GAP = 3.2;
/** A deer stops and watches a visitor who comes this close. */
export const DEER_SHY = 4.5;
export type DeerClip = "Idle" | "Graze" | "Look";
export type Deer = {
  trail: Trail; /** Metres walked along its own trail. */ s: number; x: number; z: number; heading: number; v: number;
  mode: "walk" | "graze" | "look"; left: number; rest: DeerClip; /** Seconds it has stood behind another. */ held: number;
};
export type Herd = { deer: Deer[]; random: () => number; ok: (x: number, z: number) => boolean };

/** Every deer has a way of its own, made up as it goes: the ground it may use is where `ok` says so. The first of `starts` leads, the others keep near it. */
export function createHerd(starts: readonly Pt[], ok: Herd["ok"], seed = 7): Herd {
  const random = mulberry32(seed), herd: Herd = { deer: [], random, ok };
  starts.forEach(([x, z], i) => {
    const heading = random() * 6.28;
    const d: Deer = { trail: null!, s: 0, x, z, heading, v: 0, mode: i % 2 ? "graze" : "walk", left: 4 + random() * 10, rest: i % 2 ? "Graze" : "Idle", held: 0 };
    d.trail = newTrail(herd, d); herd.deer.push(d);
  });
  return herd;
}
function newTrail(herd: Herd, d: Deer) {
  const { random, ok } = herd;
  return new Trail([[d.x, d.z]], (from, heading) => {
    const lead = herd.deer[0], away = lead && lead !== d ? Math.hypot(lead.x - from[0], lead.z - from[1]) : 0;
    // One that has strayed takes the way out of three that ends nearest to the leader.
    const ways = Array.from({ length: away > 12 ? 3 : 1 }, () => ramble(from, heading, ok, random)?.way).filter((w) => !!w);
    return ways.sort((a, b) => Math.hypot(a[a.length - 1][0] - lead.x, a[a.length - 1][1] - lead.z) - Math.hypot(b[b.length - 1][0] - lead.x, b[b.length - 1][1] - lead.z))[0] ?? null;
  });
}
/** Turns a deer that cannot go on: a new way in the first direction, from a random one on, in which there is room. */
function turnAway(herd: Herd, d: Deer) {
  const first = herd.random() * 6.28;
  for (let k = 0; k < 12; k++) {
    const heading = first + k * .524, found = ramble([d.x, d.z], heading, (x, z) => herd.ok(x, z) && herd.deer.every((o) => o === d || Math.hypot(o.x - x, o.z - z) > DEER_GAP), herd.random);
    if (!found) continue;
    const next = newTrail(herd, d); d.trail = next; d.s = 0;
    next.begin([[d.x, d.z], ...found.way]); return;
  }
}

/** The park round the pond: lawn with room for a body on every side, clear of the water, the brook, the paths and the west flight of the mansion. */
export function inPark(x: number, z: number) {
  if (x < -106 || x > PLINTH.minX - 3.4 || z < -56 || z > -1.5 || Math.hypot(x - POND.x, z - POND.z) < POND.radius + 1.6 || pavedHeight(x, z) > 0) return false;
  if (x > PLINTH.minX - STEPS.west.run - 2.2 && Math.abs(z - STEPS.west.at) < STEPS.west.half + 2.5) return false;
  if (z > -12 && Math.abs(x - brookX(z)) < brookWidth(z) + 1.4) return false;
  const [rx, rz] = resolvePosition(x, z, 1, 0); return Math.hypot(rx - x, rz - z) < .01;
}
/** The lawn beside the west road, where the big bird struts about. */
export function onBirdLawn(x: number, z: number) {
  if (Math.hypot(x + 74, z - 58) > 19 || pavedHeight(x, z) > 0) return false;
  const [rx, rz] = resolvePosition(x, z, .8, 0); return Math.hypot(rx - x, rz - z) < .01;
}
/** Places to begin: the first anywhere with room to walk, the others some steps from it. */
export function startsIn(ok: Herd["ok"], [x, z]: Pt, radius: number, count: number, random: () => number): Pt[] {
  const out: Pt[] = [];
  for (let k = 0; k < 4000 && out.length < count; k++) {
    const c = out[0] ?? [x, z], r = out.length ? 14 : radius, p: Pt = [c[0] + (random() * 2 - 1) * r, c[1] + (random() * 2 - 1) * r];
    if (ok(...p) && out.every((o) => Math.hypot(o[0] - p[0], o[1] - p[1]) > DEER_GAP + 1) && ramble(p, random() * 6.28, ok, random)) out.push(p);
  }
  return out;
}

/** `near(i)` is the distance from deer `i` to the visitor. */
export function stepHerd(herd: Herd, dt: number, near: (i: number) => number) {
  const { deer, random } = herd;
  deer.forEach((d, i) => {
    d.left -= dt;
    if (d.left <= 0) {
      d.mode = d.mode === "walk" ? "graze" : d.mode === "graze" ? (random() < .6 ? "look" : "walk") : (random() < .7 ? "walk" : "graze");
      d.left = d.mode === "walk" ? 8 + random() * 20 : d.mode === "graze" ? 7 + random() * 14 : 4 + random() * 4;
    }
    d.trail.reach(d.s, 5);
    const [ax, az] = d.trail.at(d.s + .5), aim = Math.hypot(ax - d.x, az - d.z) > .05 ? Math.atan2(ax - d.x, az - d.z) : d.heading, off = turnBetween(d.heading, aim);
    const shy = near(i) < DEER_SHY, ended = d.trail.end < d.s + 1;
    const blocked = deer.some((o) => { if (o === d) return false; const l = Math.hypot(o.x - d.x, o.z - d.z); return l < DEER_GAP + .6 && Math.abs(turnBetween(aim, Math.atan2(o.x - d.x, o.z - d.z))) < 1.4; });
    d.held = d.mode === "walk" && !shy && (blocked || ended) && d.v < .05 ? d.held + dt : 0;
    if (d.held > 1.5) { d.held = 0; turnAway(herd, d); }
    // Turned well away from its way, it steps round on the spot first.
    const want = d.mode === "walk" && !shy && !blocked && !ended ? DEER_SPEED * Math.max(0, 1 - Math.abs(off) / 1.2) : 0;
    d.v += Math.max(-1.6 * dt, Math.min(.7 * dt, want - d.v));
    if (d.mode === "walk" && !shy) d.heading += Math.max(-1.1 * dt, Math.min(1.1 * dt, off));
    d.s = Math.min(d.s + d.v * dt, d.trail.end); [d.x, d.z] = d.trail.at(d.s);
    d.rest = shy ? "Look" : d.mode === "graze" ? "Graze" : d.mode === "look" ? "Look" : "Idle";
  });
}
