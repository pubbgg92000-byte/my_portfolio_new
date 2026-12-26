// Walking round a parked car: the navmesh is baked without the visitor's car, because that stands somewhere else every time.
// Plain TypeScript, so tests/car-walk.spec.ts can load it without a browser.
import type { Pt3 } from "./nav";

export type CarBox = { x: number; z: number; heading: number; width: number; length: number; y?: number };
/** Room kept between a walker's middle and the bodywork (m), and a little less for what counts as touching it. */
export const BERTH = .45;
const TOUCH = .36;

const into = (car: CarBox, x: number, z: number): [number, number] => {
  const s = Math.sin(car.heading), c = Math.cos(car.heading), dx = x - car.x, dz = z - car.z;
  return [dx * c - dz * s, dx * s + dz * c];
};
const outOf = (car: CarBox, x: number, z: number): [number, number] => {
  const s = Math.sin(car.heading), c = Math.cos(car.heading);
  return [car.x + x * c + z * s, car.z - x * s + z * c];
};
/** Whether the straight line between two points in the car's own frame passes through it. */
function crosses(a: [number, number], b: [number, number], hw: number, hl: number) {
  let t0 = 0, t1 = 1;
  for (const [p, d, h] of [[a[0], b[0] - a[0], hw], [a[1], b[1] - a[1], hl]]) {
    if (Math.abs(d) < 1e-9) { if (Math.abs(p) >= h) return false; continue; }
    const u = (-h - p) / d, v = (h - p) / d;
    t0 = Math.max(t0, Math.min(u, v)); t1 = Math.min(t1, Math.max(u, v));
  }
  return t1 - t0 > 1e-6;
}
export const throughCar = (car: CarBox, a: Pt3, b: Pt3) => car.width > 0 && crosses(into(car, a[0], a[2]), into(car, b[0], b[2]), car.width / 2 + .05, car.length / 2 + .05);

/**
 * The same way, led round the car's corners wherever it would go through it. `free` tells whether one can stand at a corner:
 * the side against a hedge is not used.
 */
export function aroundCar(from: Pt3, path: readonly Pt3[], car: CarBox | null, free: (x: number, z: number) => boolean = () => true): Pt3[] {
  if (!car?.width || Math.abs((car.y ?? 0) - from[1]) > 1.5) return [...path];
  const hw = car.width / 2 + TOUCH, hl = car.length / 2 + TOUCH, w = car.width / 2 + BERTH, l = car.length / 2 + BERTH;
  const corners: [number, number][] = [[-w, -l], [w, -l], [w, l], [-w, l]], open = corners.map((p) => free(...outOf(car, ...p)));
  const out: Pt3[] = [];
  let at = from;
  for (const to of path) {
    const a = into(car, at[0], at[2]), b = into(car, to[0], to[2]);
    // Standing closer than TOUCH (at a door) is allowed: only the rest of the way has to be clear.
    const near = (p: [number, number]) => Math.min(hw, Math.max(car.width / 2, Math.abs(p[0]) - .01));
    const side = Math.min(near(a), near(b));
    if (crosses(a, b, side, hl)) {
      let best: { length: number; via: number[] } | null = null;
      for (let first = 0; first < 4; first++) for (const turn of [1, 3]) for (let n = 1; n <= 3; n++) {
        const via = Array.from({ length: n }, (_, i) => (first + turn * i) % 4), stops = [a, ...via.map((i) => corners[i]), b];
        if (via.some((i) => !open[i]) || stops.some((p, i) => i > 0 && crosses(stops[i - 1], p, side, i > 1 && i < stops.length - 1 ? hl : car.length / 2 + .02))) continue;
        const length = stops.reduce((sum, p, i) => i ? sum + Math.hypot(p[0] - stops[i - 1][0], p[1] - stops[i - 1][1]) : 0, 0);
        if (!best || length < best.length - 1e-6) best = { length, via };
      }
      for (const i of best?.via ?? []) { const [x, z] = outOf(car, ...corners[i]); out.push([x, to[1], z]); }
    }
    out.push(to); at = to;
  }
  return out;
}

/** Metres from the middle of the car to somebody standing at the door on either side, and behind the visitor's door. */
export const DOOR_SPOT = 1.75, BEHIND_SPOT = { x: 1.55, z: -1.5 };
/**
 * Where the passenger gets in and out: beside her own door, or, where a hedge or a wall stands against that side, on the visitor's
 * side behind their door. The car's own +X is its left; the passenger sits on +X here.
 */
export function passengerSpot(car: CarBox, clear: (x: number, z: number) => boolean) {
  const [x, z] = outOf(car, DOOR_SPOT, 0);
  if (clear(x, z)) return { x, z, behind: false };
  const [bx, bz] = outOf(car, -BEHIND_SPOT.x, BEHIND_SPOT.z);
  return { x: bx, z: bz, behind: true };
}

/**
 * Which way the camera looks when the visitor has just got out at (x, z): from behind them, along the car and a little in from
 * the road. Straight out from the door it would stand in the cabin.
 */
export function exitView(car: CarBox, x: number, z: number) {
  const side = Math.sign(into(car, x, z)[0]) || 1, turn = 35 * Math.PI / 180;
  const [cx, cz] = outOf({ ...car, x: 0, z: 0 }, side * Math.sin(turn), -Math.cos(turn));
  return Math.atan2(cx, cz);
}
