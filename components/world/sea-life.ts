// Crabs on the wet sand and fish that leap beside the pier. Pure maths: sea-life-view.tsx draws it, tests/sea-life.spec.ts runs it.
import { beachHeight, PIER, SEA_LEVEL } from "./layout";

export type Crab = { home: number; r0: number; a: number; r: number; dir: number; wait: number; speed: number; x: number; z: number; heading: number; y: number };
/** Between the dry sand and the first ankle-deep water, clear of the pier. */
export const CRAB_BAND = [254.5, 259.5] as const;
const noise = (i: number, k: number) => { const v = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return v - Math.floor(v); };

export function createCrabs(count: number): Crab[] {
  return Array.from({ length: count }, (_, i) => {
    const home = (i % 2 ? 1 : -1) * (.055 + (Math.floor(i / 2) + noise(i, 1) * .6) / Math.ceil(count / 2) * .16), r = CRAB_BAND[0] + 1 + noise(i, 2) * 3;
    return settle({ home, r0: r, a: home, r, dir: i % 3 ? 1 : -1, wait: noise(i, 3) * 4, speed: 0, x: 0, z: 0, heading: 0, y: 0 });
  });
}
function settle(c: Crab) {
  c.x = Math.sin(c.a) * c.r; c.z = Math.cos(c.a) * c.r; c.y = beachHeight(c.r);
  c.heading = c.a; // facing the sea, so that along the shore is sideways
  return c;
}
/** They scuttle sideways along the shore, rest, and hurry off when the visitor comes close. */
export function stepCrabs(crabs: Crab[], dt: number, time: number, player: { x: number; z: number }) {
  crabs.forEach((c, i) => {
    const near = Math.hypot(player.x - c.x, player.z - c.z) < 3;
    if (near) { c.dir = Math.sin(c.a - Math.atan2(player.x, player.z)) >= 0 ? 1 : -1; c.wait = 0; }
    c.wait -= dt;
    let want = near ? 1.5 : c.wait < 0 ? .32 : 0;
    if (!near && c.wait < -(1.2 + noise(i, 4) * 2)) { c.wait = 1.5 + noise(i, Math.floor(time)) * 5; c.dir = c.a > c.home ? -1 : 1; want = 0; }
    c.speed += (want - c.speed) * Math.min(1, dt * 9);
    const room = Math.abs(c.a) > .035 || c.a * c.dir > 0; // never under the pier
    if (room) c.a += c.dir * c.speed * dt / c.r;
    settle(c);
  });
}

export type Leap = { x: number; y: number; z: number; pitch: number; heading: number; /** 0..1 for the ring where it came out or went in, or -1. */ ring: number; ringX: number; ringZ: number; out: boolean };
const AIR = .95, RING = 1.4, REACH = 1.7, HEIGHT = .85;
/** Where fish number i is: under water most of the time, now and then one leap in an arc beside the pier. */
export function leap(i: number, time: number): Leap {
  const every = 7 + noise(i, 5) * 8, t = time + noise(i, 6) * every, n = Math.floor(t / every), s = t - n * every;
  const side = noise(i, 10 + n) < .5 ? -1 : 1, heading = noise(i, 40 + n) * Math.PI * 2;
  const x0 = side * (PIER.width / 2 + 3 + noise(i, 70 + n) * 7), z0 = 272 + noise(i, 100 + n) * 26;
  const k = s / AIR, out = k < 1, dx = Math.sin(heading) * REACH, dz = Math.cos(heading) * REACH, ending = s > AIR;
  const age = ending ? (s - AIR) / RING : s / RING;
  return {
    out, heading, x: x0 + dx * (k - .5), z: z0 + dz * (k - .5), y: SEA_LEVEL - .15 + Math.sin(Math.min(k, 1) * Math.PI) * HEIGHT,
    pitch: Math.atan2(Math.cos(Math.min(k, 1) * Math.PI) * Math.PI * HEIGHT, REACH),
    ring: age < 1 ? age : -1, ringX: x0 + dx * (ending ? .5 : -.5), ringZ: z0 + dz * (ending ? .5 : -.5),
  };
}
