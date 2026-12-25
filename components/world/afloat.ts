// Swimming and the motorboat, without React or three.js, so tests/afloat.spec.ts can run them against the real layout.
// <Player> steps both; swimmer.tsx moves the arms and legs, boat-view.tsx draws the boat, the page shows the prompt.
import { groundHeight, PIER, resolvePosition, SEA_LEVEL, SEA_REACH } from "./layout";
import { damp, dampAngle } from "./people-player";

/** Where the sea bed is this far down (m), feet leave the ground, and where they find it again. */
export const SWIM = { start: 1.25, end: 1.1, /** Height of the shoulders on the body, which lie at the surface. */ shoulders: 1.42, speed: 1.35, fast: 2.3, radius: .45 } as const;
/** Height of a swimmer's feet while upright in the water. */
export const SWIM_Y = SEA_LEVEL - SWIM.shoulders + .04;
/** The tropical island off the pier (terrain.tsx): nobody lands on it. */
const ISLET = { x: -80, z: 318, radius: 45 } as const;
/** Boats that sail by: written by traffic.tsx, so that nobody goes through them. */
export const passingBoats: { x: number; z: number; radius: number }[] = [];

/** Water above the ground here; 0 on land, on the pier and in the pond. */
export const seaDepth = (x: number, z: number) => (Math.hypot(x, z) < 250 ? 0 : Math.max(0, SEA_LEVEL - groundHeight(x, z, 0)));

/** Out of the pier (posts and deck) and of what lies or sails in the sea, and not beyond its edge. */
function clearWater(x: number, z: number, radius: number): [number, number] {
  const far = Math.hypot(x, z);
  if (far > SEA_REACH) { x *= SEA_REACH / far; z *= SEA_REACH / far; }
  for (const o of [ISLET, ...passingBoats]) {
    const d = Math.hypot(x - o.x, z - o.z), reach = o.radius + radius;
    if (d < reach) { x = o.x + (d ? (x - o.x) / d : 1) * reach; z = o.z + (d ? (z - o.z) / d : 0) * reach; }
  }
  const half = PIER.width / 2 + radius, end = PIER.to + radius;
  if (Math.abs(x - PIER.x) < half && z < end && z > PIER.from) {
    const side = Math.sign(x - PIER.x) || 1;
    if (end - z < half - Math.abs(x - PIER.x)) z = end; else x = PIER.x + side * half;
  }
  return [x, z];
}

/* ------------------------------------------------------------------ the boat */

/** Where it lies: on the east side of the pier, bow out to sea. */
export const MOORING = { x: 5, z: 289, heading: 0 } as const;
export const BOAT = { length: 5.2, beam: 1.9, top: 11, back: 2.6, /** From how close one can get in (m). */ reach: 3.6, /** Where the driver sits, in the boat's own frame. */ seat: { y: .2, z: -.35 } } as const;
export const boat = { ...MOORING as { x: number; z: number; heading: number }, vx: 0, vz: 0, speed: 0, yawRate: 0, throttle: 0, aboard: false, near: false };
export type Boat = typeof boat;
/** `detail: { near, aboard, slow }` whenever what the page should offer changes. */
export const BOAT_EVENT = "world:boat";
/** Fired by the prompt's button: get in or out. */
export const BOAT_TOGGLE = "world:boat-toggle";
export const moor = (b: Boat) => Object.assign(b, MOORING, { vx: 0, vz: 0, speed: 0, yawRate: 0, throttle: 0 });

/** Three circles along the keel. */
const KEEL = [-1.6, 0, 1.6], HULL = .98;
/** The nearest place where the whole boat floats free. */
export function clearBoat(x: number, z: number, heading: number): [number, number] {
  const s = Math.sin(heading), c = Math.cos(heading);
  for (let pass = 0; pass < 3; pass++) for (const o of KEEL) {
    const px = x + s * o, pz = z + c * o;
    let [qx, qz] = clearWater(px, pz, HULL);
    // Not aground: the keel needs about a metre of water.
    const r = Math.hypot(qx, qz);
    if (r < 283) { qx *= 283 / r; qz *= 283 / r; }
    x += qx - px; z += qz - pz;
  }
  return [x, z];
}
/** What a swimmer or somebody wading bumps into. */
export const hullCircles = (b: Boat) => KEEL.map((o) => ({ x: b.x + Math.sin(b.heading) * o, z: b.z + Math.cos(b.heading) * o, radius: HULL }));

/** One frame of the boat. `throttle` and `steer` are -1 to 1, steer right positive. It answers the wheel only while it moves, and slides a little. */
export function stepBoat(b: Boat, throttle: number, steer: number, dt: number) {
  const s = Math.sin(b.heading), c = Math.cos(b.heading);
  let along = b.vx * s + b.vz * c, across = b.vx * c - b.vz * s;
  const want = throttle > 0 ? throttle * BOAT.top : throttle * BOAT.back;
  along += Math.max(-3.4 * dt, Math.min(3.4 * dt, want - along));
  across = damp(across, 0, 1.7, dt);
  b.yawRate = damp(b.yawRate, -steer * .85 * Math.min(1, Math.abs(along) / 3.5) * (along < -.1 ? -1 : 1), 3, dt);
  b.heading += b.yawRate * dt;
  b.vx = s * along + c * across; b.vz = c * along - s * across;
  const wx = b.x + b.vx * dt, wz = b.z + b.vz * dt, [x, z] = clearBoat(wx, wz, b.heading);
  if (Math.hypot(x - wx, z - wz) > 1e-4 && dt > 0) {
    // Against something: only what goes along it is left, and not more than there was.
    const vx = (x - b.x) / dt, vz = (z - b.z) / dt, v = Math.hypot(vx, vz), cap = Math.min(1, Math.hypot(b.vx, b.vz) / (v || 1));
    b.vx = vx * cap * .96; b.vz = vz * cap * .96;
  }
  b.x = x; b.z = z; b.speed = Math.hypot(b.vx, b.vz); b.throttle = throttle;
}

export type Ashore = { x: number; z: number; to: "pier" | "beach" | "water" };
/** Where one ends up getting out: the pier's deck if it is beside it, the shallows if they are near, otherwise the water. */
export function getOut(b: Boat): Ashore {
  const side = Math.sign(b.x - PIER.x) || 1;
  if (Math.abs(b.x - PIER.x) < PIER.width / 2 + 3 && b.z > 240 && b.z < PIER.to + 2.5) return { x: PIER.x + side * 2.1, z: Math.min(PIER.to - .8, b.z), to: "pier" };
  const r = Math.hypot(b.x, b.z);
  if (r < 287) { const [x, z] = resolvePosition(b.x / r * 278, b.z / r * 278, .32, 0); return { x, z, to: "beach" }; }
  const [x, z] = clearWater(b.x + Math.cos(b.heading) * 1.9, b.z - Math.sin(b.heading) * 1.9, SWIM.radius);
  return { x, z, to: "water" };
}

/* ------------------------------------------------------------------ swimming */

/** `lie`: 0 upright and treading water, 1 stretched out. `stroke` counts strokes. `climb` runs from 0 to 1 up the ladder of the pier. */
export const swim = { on: false, lie: 0, stroke: 0, climb: -1 };
type Swimmer = { x: number; y: number; z: number; vx: number; vz: number; vy: number; speed: number; heading: number; grounded: boolean; floor: number };

/** Whether the visitor's feet leave the ground here. */
export const mustSwim = (b: { x: number; y: number; z: number }) => b.y < SEA_LEVEL - 1.05 && seaDepth(b.x, b.z) > SWIM.start;
/** On the west side of the pier, before the contact booth: up from the water and over the rail. */
export const LADDER = { x: PIER.x - PIER.width / 2, z: 290.5, half: .8, /** Feet clear the rail. */ rail: 1.02, inside: PIER.x - 2.15, seconds: 2.2 } as const;

/** One frame in the water. `dx`, `dz`: where to, length 0 to 1. Returns "out" once there is ground to stand on. */
export function stepSwim(b: Swimmer, dx: number, dz: number, fast: boolean, dt: number, still = false): "in" | "out" {
  if (swim.climb >= 0) {
    swim.climb = still ? 1 : Math.min(1, swim.climb + dt / LADDER.seconds);
    const t = swim.climb, up = Math.min(1, t / .62), over = Math.min(1, Math.max(0, (t - .62) / .24)), down = Math.max(0, (t - .86) / .14), outside = LADDER.x - SWIM.radius;
    b.y = SWIM_Y + (LADDER.rail - SWIM_Y) * up - (LADDER.rail - .4) * down * down;
    b.x = outside + (LADDER.inside - outside) * over; b.z = damp(b.z, LADDER.z, 6, dt);
    b.vx = b.vz = b.speed = 0; b.heading = dampAngle(b.heading, Math.PI / 2, 10, dt); swim.lie = damp(swim.lie, 0, 8, dt);
    if (t < 1) return "in";
    swim.climb = -1; b.floor = b.y = .4;
    return "out";
  }
  const top = fast ? SWIM.fast : SWIM.speed, ease = 1 - Math.exp(-2.6 * dt);
  b.vx += (dx * top - b.vx) * ease; b.vz += (dz * top - b.vz) * ease;
  const wx = b.x + b.vx * dt, wz = b.z + b.vz * dt;
  let [x, z] = clearWater(wx, wz, SWIM.radius);
  if (!boat.aboard) for (const o of hullCircles(boat)) {
    const d = Math.hypot(x - o.x, z - o.z), reach = o.radius + SWIM.radius;
    if (d < reach) { x = o.x + (d ? (x - o.x) / d : 1) * reach; z = o.z + (d ? (z - o.z) / d : 0) * reach; }
  }
  if (dt > 0 && Math.hypot(x - wx, z - wz) > 1e-4) {
    const cap = Math.min(1, Math.hypot(b.vx, b.vz) / (Math.hypot(x - b.x, z - b.z) / dt || 1));
    b.vx = (x - b.x) / dt * cap; b.vz = (z - b.z) / dt * cap;
  }
  // Swimming at the ladder leads up it.
  if (dx > .4 && Math.abs(z - LADDER.z) < LADDER.half && x < LADDER.x && x > LADDER.x - SWIM.radius - .08) swim.climb = 0;
  b.x = x; b.z = z; b.speed = Math.hypot(b.vx, b.vz);
  if (b.speed > .2) b.heading = dampAngle(b.heading, Math.atan2(b.vx, b.vz), 4, dt);
  b.y = damp(b.y, SWIM_Y, 5, dt); b.vy = 0; b.grounded = true; b.floor = b.y;
  swim.lie = damp(swim.lie, Math.min(1, b.speed / 1.1), 2.6, dt);
  swim.stroke += dt * (.42 + .3 * Math.min(1.4, b.speed / SWIM.speed));
  return seaDepth(x, z) < SWIM.end ? "out" : "in";
}
