// Free flight: the camera's motion, its limits and the way down to the ground. No React, so tests/fly.spec.ts runs it without a
// browser. Player.tsx owns the camera and calls these once per frame.
import { Vector3 } from "three";
import { BEACH_RADIUS, EYE_HEIGHT, groundHeight, insideHall, ISLAND_RADIUS, type Place, resolvePosition, SEA_LEVEL } from "./layout";
import { ROOF } from "./mansion-derive";
import { insideSolid, pushOut } from "./solid-bvh";

export type MoveMode = "fly" | "walk";
/** localStorage key for the visitor's last choice. */
export const MOVE_KEY = "world-move";
/** The last choice, and fly when there is none (or no storage). */
export function loadMove(): MoveMode {
  try { return window.localStorage.getItem(MOVE_KEY) === "walk" ? "walk" : "fly"; } catch { return "fly"; }
}
export function saveMove(mode: MoveMode) {
  try { window.localStorage.setItem(MOVE_KEY, mode); } catch { /* private mode: the choice just is not kept */ }
}

/** Player.tsx tells the page which way the visitor moves; anyone can ask for a change with MOVE_REQUEST. */
export const MOVE_EVENT = "world:move-mode";
export const MOVE_REQUEST = "world:move-request";
/** `fly` left out toggles. `persist: false` is for changes the visitor did not choose (the tour, getting out of a car). */
export type MoveRequest = { fly?: boolean; persist?: boolean; note?: string };

export const FLY = {
  /** Metres per second at best, and next to the ground. */
  top: 18, low: 6,
  /** How quickly the velocity follows the keys (1/s): about a quarter of a second to settle. */
  response: 4.5,
  /** The camera is a ball this big, so it never shows the inside of a wall. */
  radius: .6,
  /** Above the water at least this much (m). */
  seaMargin: 1.2,
  /** Soft ceiling and soft wall; the hard limits are a little beyond them. */
  ceiling: 120, ceilingHard: 128, wall: BEACH_RADIUS + 40, wallHard: BEACH_RADIUS + 70,
  /** The first hover, above the avenue (m). */
  hover: 6,
  /** How far ahead of the starting spot the first hover stands (m): past the string of bulbs that hangs across the avenue there. */
  ahead: 5.5,
  /** Largest step the physics takes on its own (s). */
  step: 1 / 45,
};

export type FlyState = { x: number; y: number; z: number; vx: number; vy: number; vz: number };
export const newFly = (x: number, y: number, z: number): FlyState => ({ x, y, z, vx: 0, vy: 0, vz: 0 });
export type FlyInput = {
  /** What the visitor asks for, each -1..1: along the view, to the right, up. */
  forward: number; strafe: number; lift: number;
  /** Where the view points (rad). */
  yaw: number; pitch: number;
  /** Scales the top speed, 0..1. */
  scale?: number;
};

/** The top speed at a height above the ground: slow and careful near it, full out above the roofs. */
export function topSpeed(above: number, scale = 1) {
  const k = Math.min(1, Math.max(0, (above - 2) / 28));
  return (FLY.low + (FLY.top - FLY.low) * k * k * (3 - 2 * k)) * scale;
}

/**
 * Moves the velocity towards the wanted one and the position along with it. Both follow the exact solution of a first-order lag,
 * so the distance covered in a second is the same at 30 or 144 frames a second, and there is no overshoot.
 */
export function ease(s: FlyState, wx: number, wy: number, wz: number, dt: number) {
  const e = Math.exp(-FLY.response * dt), gain = (1 - e) / FLY.response;
  s.x += wx * dt + (s.vx - wx) * gain; s.y += wy * dt + (s.vy - wy) * gain; s.z += wz * dt + (s.vz - wz) * gain;
  s.vx = wx + (s.vx - wx) * e; s.vy = wy + (s.vy - wy) * e; s.vz = wz + (s.vz - wz) * e;
}

const p = new Vector3(), before = new Vector3();
/**
 * One step of flight. Never ends inside a solid, under the ground, below the sea margin, over the ceiling or too far off shore,
 * and never inside the mansion's rooms.
 */
export function stepFly(s: FlyState, input: FlyInput, dt: number) {
  // The wheel can push faster than the keys fly: then in finer steps, each shorter than the camera's ball, so nothing is passed through.
  const n = Math.max(1, Math.ceil(dt / FLY.step), Math.ceil(dt * Math.hypot(s.vx, s.vy, s.vz) / (FLY.radius * .9))), h = dt / n;
  for (let i = 0; i < n; i++) substep(s, input, h);
}

function substep(s: FlyState, input: FlyInput, dt: number) {
  const cp = Math.cos(input.pitch), sp = Math.sin(input.pitch), sy = Math.sin(input.yaw), cy = Math.cos(input.yaw);
  // Forward follows where the view points, sideways stays level, lift is straight up.
  let ax = -sy * cp * input.forward + cy * input.strafe, ay = sp * input.forward + input.lift, az = -cy * cp * input.forward - sy * input.strafe;
  const want = Math.hypot(ax, ay, az);
  if (want > 1) { ax /= want; ay /= want; az /= want; }
  const top = topSpeed(s.y - groundHeight(s.x, s.z, 0), input.scale ?? 1);
  let wx = ax * top, wy = ay * top, wz = az * top;
  // The soft limits: asking to go further out or higher fades away before the hard ones are reached.
  const out = Math.hypot(s.x, s.z), edge = Math.min(1, Math.max(0, (out - FLY.wall) / (FLY.wallHard - FLY.wall)));
  if (edge > 0 && out > 0) {
    const rx = s.x / out, rz = s.z / out, away = Math.max(0, wx * rx + wz * rz);
    wx -= rx * away * edge; wz -= rz * away * edge;
    // And a gentle push back once past the wall.
    wx -= rx * edge * 4; wz -= rz * edge * 4;
  }
  const roof = Math.min(1, Math.max(0, (s.y - FLY.ceiling) / (FLY.ceilingHard - FLY.ceiling)));
  if (roof > 0) wy = Math.min(wy, 0) - roof * 4;
  before.set(s.x, s.y, s.z);
  ease(s, wx, wy, wz, dt);
  keepIn(s);
  // Out of whatever it ran into, and the velocity that pushed into it is gone.
  p.set(s.x, s.y, s.z);
  if (pushOut(p, FLY.radius)) {
    const nx = p.x - s.x, ny = p.y - s.y, nz = p.z - s.z, len = Math.hypot(nx, ny, nz) || 1;
    const into = (s.vx * nx + s.vy * ny + s.vz * nz) / len;
    if (into < 0) { s.vx -= nx / len * into; s.vy -= ny / len * into; s.vz -= nz / len * into; }
    s.x = p.x; s.y = p.y; s.z = p.z;
  }
  keepIn(s);
  // The rooms are for walking. The mansion's block is solid up to its roof, so this only catches what slipped past.
  if (insideHall(s.x, s.z, s.y)) { s.y = ROOF.y + 2; s.vy = Math.max(0, s.vy); }
}

/** The hard limits: the sea, the ceiling, the island's air space. */
function keepIn(s: FlyState) {
  const floor = SEA_LEVEL + FLY.seaMargin;
  if (s.y < floor) { s.y = floor; if (s.vy < 0) s.vy = 0; }
  if (s.y > FLY.ceilingHard) { s.y = FLY.ceilingHard; if (s.vy > 0) s.vy = 0; }
  const out = Math.hypot(s.x, s.z);
  if (out > FLY.wallHard) { const k = FLY.wallHard / out; s.x *= k; s.z *= k; s.vx = s.vz = 0; }
}

/** Whether somebody can stand at (x, z): dry land, outside every obstacle and outside the mansion's rooms. */
export function standable(x: number, z: number) {
  if (Math.hypot(x, z) > BEACH_RADIUS - 6 || Math.hypot(x, z) > ISLAND_RADIUS + 20) return false;
  const g = groundHeight(x, z, 0);
  if (insideHall(x, z, g) || g < SEA_LEVEL + .05) return false;
  const [rx, rz] = resolvePosition(x, z, .45, 0);
  return Math.hypot(rx - x, rz - z) < .03 && !insideSolid(x, g + .1, z);
}

/**
 * Where a landing from above (x, z) ends: right below when that can be stood on, else the nearest spot that can, searching
 * outwards in rings. The ground height there comes with it.
 */
export function landingSpot(x: number, z: number): { x: number; z: number; y: number } {
  const at = (px: number, pz: number) => ({ x: px, z: pz, y: groundHeight(px, pz, 0) });
  if (standable(x, z)) return at(x, z);
  for (let ring = 1; ring <= 120; ring++) {
    const r = ring * 1.5, count = Math.max(8, Math.round(r * 1.2));
    let best: [number, number] | null = null, bestSpread = Infinity;
    for (let i = 0; i < count; i++) {
      const a = i / count * Math.PI * 2, px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r;
      // Among equals, the one nearest the island's middle: the open land, not the shore.
      const spread = Math.hypot(px, pz);
      if (spread < bestSpread && standable(px, pz)) { best = [px, pz]; bestSpread = spread; }
    }
    if (best) return at(best[0], best[1]);
  }
  return at(0, 88);
}

/** Slow off, slow in. */
export const smooth = (k: number) => { const t = Math.min(1, Math.max(0, k)); return t * t * (3 - 2 * t); };
/** How long a glide to the ground or up takes (s), longer for a longer way. */
export const glideSeconds = (metres: number) => Math.min(1.8, .55 + metres * .02);

/** A short eased move of the camera, to the ground or up from it. */
export type Glide = { from: Vector3; to: Vector3; /** A point to bend through, so that a landing beside a roof does not cut across it. */ via?: Vector3; t: number; seconds: number; fromPitch: number; toPitch: number; land: boolean };
/** Where the glide is at `k` (0..1, already eased). */
export function glideAt(g: Glide, k: number, out: Vector3) {
  if (!g.via) return out.lerpVectors(g.from, g.to, k);
  const m = 1 - k;
  return out.set(m * m * g.from.x + 2 * m * k * g.via.x + k * k * g.to.x, m * m * g.from.y + 2 * m * k * g.via.y + k * k * g.to.y, m * m * g.from.z + 2 * m * k * g.via.z + k * k * g.to.z);
}

/** Where flight starts after standing at (x, z) on ground height g: a few metres above the visitor's eyes, kept clear of things. */
export function takeOffSpot(x: number, g: number, z: number, rise = 3): Vector3 {
  const spot = new Vector3(x, g + EYE_HEIGHT + rise, z);
  pushOut(spot, FLY.radius);
  return spot;
}

export type Vantage = { spot: [number, number, number]; yaw: number; pitch: number; look: [number, number, number] };
/** The hover that places are flown to: their own, or behind the place (its `yaw` is how the view ends up), above it, looking at it. `g` is the ground there. */
export function vantageSpot({ position: [x, z], yaw, hover, pitch }: Pick<Place, "position" | "yaw" | "hover" | "pitch">, g: number, blocked: (x: number, y: number, z: number) => boolean): Vantage {
  if (hover) {
    const [dx, dy, dz] = hover.at.map((v, i) => v - hover.from[i]);
    return { spot: hover.from, yaw: Math.atan2(-dx, -dz), pitch: Math.atan2(dy, Math.hypot(dx, dz)), look: hover.at };
  }
  const look: Vantage["look"] = [x, g + 1.5, z];
  for (const [back, up] of [[12, 7], [8, 8], [16, 12], [6, 14], [0, 24]]) {
    const sx = x + Math.sin(yaw) * back, sz = z + Math.cos(yaw) * back, sy = g + up;
    if (!blocked(sx, sy, sz) && Math.hypot(sx, sz) < FLY.wall && !insideHall(sx, sz, sy)) {
      p.set(sx, sy, sz);
      pushOut(p, FLY.radius);
      const down = Math.atan2(-(p.y - (g + 1.5)), Math.max(back, 3));
      return { spot: [p.x, p.y, p.z], yaw, pitch: Math.max(down, pitch ?? down), look };
    }
  }
  return { spot: [x, g + 30, z], yaw, pitch: Math.max(-.6, pitch ?? -.6), look };
}
