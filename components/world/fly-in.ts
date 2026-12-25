// The camera's flight to a place picked from the map or the list: up over the island, then down behind the visitor who already
// stands there. No three.js, so tests/fly-in.spec.ts can check that no flight goes through anything.
import { ROOF, TOWERS } from "./mansion-derive";
import { HOUSES, QUARTER } from "./quarter";
import { ALL_GROUND_OBSTACLES, BUILDINGS, FIXED_CIRCLES, groundHeight, LANDMARKS, LIGHTHOUSE, POND_DEEP } from "./layout";
import { castArm, clearPivot, type Env, shoulderRoom } from "./people-player";

export type Spot = readonly [x: number, y: number, z: number];
export type Flight = { points: readonly [Spot, Spot, Spot, Spot]; seconds: number; /** It starts in the sky near the place, not where the visitor was. */ cut: boolean; };

/** How fast the camera is flying: 0 at rest and at the end of a flight, 1 halfway, or from the start when it begins with a cut. `Outdoors` skips more small things then. */
export const flying = { pace: 0 };
/** Checks that run a few times a second call this too, so that they run at once when the camera cuts to another place. */
export function jumpWatch(metres: number) {
  let x = 0, y = 0, z = 0;
  return {
    /** Whether the camera is that far from where the last check left it. */
    far: (p: { x: number; y: number; z: number }) => Math.abs(p.x - x) + Math.abs(p.y - y) + Math.abs(p.z - z) > metres,
    mark: (p: { x: number; y: number; z: number }) => { x = p.x; y = p.y; z = p.z; },
  };
}

export type Block = { minX: number; maxX: number; minZ: number; maxZ: number; top: number };
const around = (x: number, z: number, half: number, top: number): Block => ({ minX: x - half, maxX: x + half, minZ: z - half, maxZ: z + half, top });
/** The tall things on the island, a little larger than they are. */
export const TALL: Block[] = [
  { minX: -50, maxX: 50, minZ: -50.4, maxZ: 1, top: 28 }, around(0, -41, 12, 48), // the mansion and its dome
  ...TOWERS.at.map(([x, z]) => around(x, z, TOWERS.half + 1, ROOF.y + TOWERS.top)),
  ...BUILDINGS.map((b) => ({ minX: b.x - b.width / 2 - 1.5, maxX: b.x + b.width / 2 + 1.5, minZ: b.z - b.depth / 2 - 1.5, maxZ: b.z + b.depth / 2 + 1.5, top: b.height + 8 })),
  around(LANDMARKS.tower.x, LANDMARKS.tower.z, 16, LANDMARKS.tower.height + 3), around(LANDMARKS.simple.x, LANDMARKS.simple.z, 11, LANDMARKS.simple.height + 3),
  around(LANDMARKS.office.x, LANDMARKS.office.z, 15, 30), around(LANDMARKS.store.x, LANDMARKS.store.z, 25, 17),
  ...HOUSES.map((h) => ({ minX: h.minX - 1, maxX: h.maxX + 1, minZ: h.minZ - 1, maxZ: h.maxZ + 1, top: h.h + 3.5 })), around(QUARTER.square.x, QUARTER.square.z, 7, 15),
  around(42, 30, 4.5, 34), around(LIGHTHOUSE.x, LIGHTHOUSE.z, 5, 32),
];
/** The round things a camera could fly into: the fountain, the lighthouse's base, pavilions, benches and trunks. Not thin posts, and not the pond's deep middle, which is only water. */
const BULKY = FIXED_CIRCLES.filter((c) => c !== POND_DEEP && c.radius >= .4);
/** Whether the camera would be inside something, or in the ground. */
export function blockedAt(x: number, y: number, z: number) {
  if (y < groundHeight(x, z, 0) + .2) return true;
  if (TALL.some((b) => y < b.top && x > b.minX && x < b.maxX && z > b.minZ && z < b.maxZ)) return true;
  if (y >= 7) return false;
  if (ALL_GROUND_OBSTACLES.some((b) => x > b.minX - .1 && x < b.maxX + .1 && z > b.minZ - .1 && z < b.maxZ + .1)) return true;
  return BULKY.some((c) => Math.hypot(x - c.x, z - c.z) < c.radius + .1);
}

export type Arm = { pivot: number; shoulder: number; reach: number; radius: number; margin: number };
/** Where the follow camera settles behind somebody who stands still at (x, z), and how long its arm is there. */
export function restingCamera(env: Env, arm: Arm, x: number, z: number, floor: number, yaw: number, pitch: number) {
  const y = floor + arm.pivot, [px, pz] = clearPivot(env, x, y, z, arm.radius, floor), cp = Math.cos(pitch);
  const fx = -Math.sin(yaw) * cp, fy = Math.sin(pitch), fz = -Math.cos(yaw) * cp, side = shoulderRoom(env, px, pz, yaw, arm.shoulder, arm.radius, floor);
  const from: [number, number, number] = [px + Math.cos(yaw) * side, y, pz - Math.sin(yaw) * side];
  const length = castArm(env, from, [-fx, -fy, -fz], arm.reach, arm.radius, arm.margin, floor, Infinity);
  return { spot: [from[0] - fx * length, from[1] - fy * length, from[2] - fz * length] as Spot, length, side };
}

const smooth = (a: number, b: number, t: number) => { const k = Math.min(1, Math.max(0, (t - a) / (b - a))); return k * k * (3 - 2 * k); };
/** Where the camera is at `t` (0..1): slow off, slow in. */
export function flightAt({ points: [a, b, c, d] }: Flight, t: number): Spot {
  const k = smooth(0, 1, t), m = 1 - k, w = [m * m * m, 3 * m * m * k, 3 * m * k * k, k * k * k];
  return [0, 1, 2].map((i) => a[i] * w[0] + b[i] * w[1] + c[i] * w[2] + d[i] * w[3]) as unknown as Spot;
}
const near = (a: number, b: number) => b + Math.atan2(Math.sin(a - b), Math.cos(a - b)); // `a`, turned by whole circles to lie next to `b`
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
export type View = { yaw: number; pitch: number };
const STEPS = 72, BLUR = 9;
/**
 * Where the camera looks on the way: it turns steadily from the first view to the last one and leans towards the place while that
 * is some way off. The turning is worked out beforehand and smoothed, so passing over the place never makes it spin.
 */
export function viewTrack(f: Flight, from: View, look: Spot, to: View) {
  const start = f.cut ? to : from, end = near(to.yaw, start.yaw);
  let track = Array.from({ length: STEPS + 1 }, (_, i): View => {
    const t = i / STEPS, [x, y, z] = flightAt(f, t), dx = look[0] - x, dz = look[2] - z, away = Math.hypot(dx, dz);
    const lean = (f.cut ? 1 : smooth(0, .35, t)) * (1 - smooth(.6, .95, t)), yaw = start.yaw + (end - start.yaw) * smooth(.03, .92, t);
    const pitch = start.pitch + (to.pitch - start.pitch) * t, down = clamp(Math.atan2(look[1] - y, away), -.8, .3);
    return { yaw: yaw + clamp(near(Math.atan2(-dx, -dz), yaw) - yaw, -.45, .45) * lean * smooth(8, 30, away), pitch: pitch + (down - pitch) * lean };
  });
  for (let pass = 0; pass < 2; pass++) track = track.map((v, i, all) => {
    const reach = Math.min(BLUR, i, STEPS - i), part = all.slice(i - reach, i + reach + 1);
    return reach ? { yaw: part.reduce((n, p) => n + p.yaw, 0) / part.length, pitch: part.reduce((n, p) => n + p.pitch, 0) / part.length } : v;
  });
  return (t: number): View => {
    const k = clamp(t, 0, 1) * STEPS, i = Math.min(STEPS - 1, Math.floor(k)), m = k - i, p = track[i], q = track[i + 1];
    return { yaw: p.yaw + (q.yaw - p.yaw) * m, pitch: p.pitch + (q.pitch - p.pitch) * m };
  };
}

/** Checked more closely at the end, where the path is low and could brush the corner of something. */
const clear = (f: Flight, from: number) => { for (let t = from; t <= .986; t += t < .75 ? .004 : .0005) if (blockedAt(...flightAt(f, t))) return false; return true; };

/**
 * A flight from the camera's spot to its spot behind the visitor. `yaw` is the view on arrival. `outside` is false when the
 * visitor starts indoors: then it begins in the sky behind the place. Null when nothing is clear; the caller then just arrives.
 */
export function planFlight(from: Spot, to: Spot, yaw: number, outside: boolean, light = false): Flight | null {
  const backX = Math.sin(yaw), backZ = Math.cos(yaw), distance = Math.hypot(to[0] - from[0], to[2] - from[2]);
  if (outside) for (const rise of [.3, .45, .65, .9, 1.2]) for (const [back, up] of [[.3, .3], [.2, .5], [.08, .7], [0, 1]]) for (const side of [0, .5, -.5]) {
    const top = Math.min(light ? 60 : 95, 12 + distance * rise), reach = back && Math.min(60, 8 + distance * back);
    const flight: Flight = {
      cut: false, seconds: Math.min(3.2, 2.1 + distance / 220),
      points: [from, [from[0], from[1] + top, from[2]], [to[0] + (backX + backZ * side) * reach, to[1] + 6 + top * up, to[2] + (backZ - backX * side) * reach], to],
    };
    if (clear(flight, 0)) return flight;
  }
  // Phones start nearer and lower, where less of the island is in the picture.
  const starts = [[42, 24, 1.6], [30, 30, 2.5], [20, 40, 6], [10, 55, 12], [-26, 26, 12]];
  for (const [back, up, lift] of light ? [[30, 15, 1.6], ...starts] : starts) for (const side of [0, .5, -.5, 1, -1]) {
    const x = to[0] + (backX + backZ * side) * back, z = to[2] + (backZ - backX * side) * back;
    const flight: Flight = { cut: true, seconds: 2, points: [[x, to[1] + up, z], [x + (to[0] - x) * .35, to[1] + up * .55, z + (to[2] - z) * .35], [to[0] + backX * 5 * Math.sign(back), to[1] + lift, to[2] + backZ * 5 * Math.sign(back)], to] };
    if (clear(flight, 0)) return flight;
  }
  return null;
}
