import type { SignalLamp } from "./env-state";
import { COAST, COAST_GAP, COAST_GLSL, coastDistance } from "./coast-road";
import { NOISE } from "./env-glsl";
import { AVENUE, CROSSING, MAKER_STREET, PLAZA, RING, ringDistance } from "./layout";
import { QUARTER } from "./quarter";

/** Ground that shines when it is wet: [x0, z0, x1, z1] and [x, z, radius]. The ring road and the coast road are added below. Lawn never mirrors a lamp. */
const STRIPS = [
  [-AVENUE.width / 2 - 2.1, AVENUE.from - 6, AVENUE.width / 2 + 2.1, AVENUE.to],
  [-40, 2, 40, 16],
  [MAKER_STREET.from - 3, MAKER_STREET.z - MAKER_STREET.halfWidth - 1.1, MAKER_STREET.to, MAKER_STREET.z + MAKER_STREET.halfWidth + 1.1],
  [QUARTER.street.to, QUARTER.street.z - QUARTER.street.half, QUARTER.street.from, QUARTER.street.z + QUARTER.street.half],
], ROUNDS = [[PLAZA.x, PLAZA.z, PLAZA.radius], [MAKER_STREET.square.x, MAKER_STREET.square.z, MAKER_STREET.square.radius]];
const RING_HALF = RING.roadWidth / 2 + 2.6, /** Inside this circle there is no coast road. */ INLAND = 190;
/** The same rule as the shader, for the tests: how far a point lies inside ground that shines (m, negative outside). */
export const shines = (x: number, z: number) => Math.max(RING_HALF - Math.abs(ringDistance(x, z)), Math.hypot(x, z) > INLAND ? COAST.width / 2 - Math.abs(coastDistance(x, z)) : -Infinity,
  ...STRIPS.map(([x0, z0, x1, z1]) => Math.min(x - x0, x1 - x, z - z0, z1 - z)), ...ROUNDS.map(([cx, cz, r]) => r - Math.hypot(x - cx, z - cz)));
const n = (v: number) => v.toFixed(2);
const SHINES = /* glsl */ `${COAST_GLSL}
float offRing(vec2 g){
  vec2 q = abs(g) - vec2(${n(RING.halfWidth - RING.corner)}, ${n(RING.halfDepth - RING.corner)});
  return abs(length(max(q, 0.)) + min(max(q.x, q.y), 0.) - ${n(RING.corner)});
}
float shines(vec2 g){
  float d = ${n(RING_HALF)} - offRing(g), afar = length(g);
  if (afar > ${n(INLAND)}) d = max(d, ${n(COAST.width / 2)} - abs(afar - coastRadius(g)));
  ${STRIPS.map(([x0, z0, x1, z1]) => `d = max(d, min(min(g.x - (${n(x0)}), ${n(x1)} - g.x), min(g.y - (${n(z0)}), ${n(z1)} - g.y)));`).join("\n  ")}
  ${ROUNDS.map(([x, z, r]) => `d = max(d, ${n(r)} - distance(g, vec2(${n(x)}, ${n(z)})));`).join("\n  ")}
  return smoothstep(0., .5, d);
}`;

/** Where the kerbs of the avenue stand above the asphalt, with the gaps of `avenueSurface`. */
export const ON_KERB = /* glsl */ `
bool onKerb(vec2 g){
  float across = abs(g.x), street = g.x < 0. ? ${n(QUARTER.street.z)} : ${n(MAKER_STREET.z)}, side = g.x < 0. ? 4. : 5.;
  return across > ${n(AVENUE.width / 2)} && across < ${n(AVENUE.width / 2 + 2.1)} && g.y > ${n(AVENUE.from)} && g.y < ${n(AVENUE.to)} && abs(g.y - ${n(RING.halfDepth)}) > ${n(RING.roadWidth / 2 + 2)}
    && abs(g.y - street) > side && (g.y < ${n(COAST_GAP.from)} || g.y > ${n(COAST_GAP.to)});
}`;

/**
 * Lights in a wet road. A mirror would show a lamp where the line to its image meets the road; a rough wet road draws that point
 * out along the view. `wetStreak` places a flat quad there. `q` runs from -1 to 1 across and along it, `tall` is how high the lamp hangs.
 */
export const WET_STREAK = /* glsl */ `
uniform float uWet;
vec3 wetStreak(vec3 head, float tall, vec2 q, float slim, out float wide, out float strength){
  vec2 to = head.xz - cameraPosition.xz; float far = length(to), up = cameraPosition.y - head.y;
  vec2 along = to / max(far, .01); float meet = far * up / (up + tall), reach = clamp((far - meet) * .8, .5, 7.), at = meet + q.y * reach;
  wide = .06 + max(at, 0.) * .021 * slim;
  strength = smoothstep(.2, .9, uWet) * smoothstep(.2, 1., up) * smoothstep(2., 5., far) * (1. - smoothstep(8., 26., up));
  return vec3(cameraPosition.x + along.x * at - along.y * q.x * wide, head.y, cameraPosition.z + along.y * at + along.x * q.x * wide);
}`;
/** How bright the streak is at `q`, broken up by the grain of the asphalt and the moving water on it. */
export const WET_SHINE = /* glsl */ `${NOISE}${SHINES}
uniform float uTime;
float wetShine(vec2 q, vec2 ground){
  float ripple = eNoise(ground * vec2(3.1, 3.7) + uTime * .35) * .6 + eNoise(ground * 11. - uTime * .6) * .4;
  return pow(max(0., 1. - q.x * q.x), 2.) * pow(max(0., 1. - q.y * q.y), 1.5) * (.3 + .9 * smoothstep(.2, .8, ripple)) * shines(ground);
}`;

type Car = { x: number; z: number; heading: number; width: number; length: number; brake: number; lit: boolean };
/** Writes one light: x, height of the road, z, height of the lamp, then its colour. */
export type Put = (x: number, y: number, z: number, tall: number, r: number, g: number, b: number) => void;

/** The two lamps of a car that look at the visitor: white from the front, red from behind, stronger while it brakes. */
export function carLights(car: Car, eye: { x: number; z: number }, road: number, put: Put) {
  const s = Math.sin(car.heading), c = Math.cos(car.heading), dx = eye.x - car.x, dz = eye.z - car.z, facing = (dx * s + dz * c) / (Math.hypot(dx, dz) || 1);
  const front = facing > 0, k = Math.min(1, Math.max(0, (Math.abs(facing) - .12) / .5)) * (front ? (car.lit ? 1 : 0) : (car.lit ? .55 : 0) + car.brake * .9);
  if (k < .02) return;
  const end = (front ? .5 : -.5) * car.length;
  for (const side of [-1, 1]) {
    const across = side * (car.width / 2 - .3);
    put(car.x + s * end + c * across, road, car.z + c * end - s * across, front ? .62 : .78, k, front ? k * .9 : k * .07, front ? k * .72 : k * .04);
  }
}

const LAMP: Record<SignalLamp, [number, [number, number, number]]> = { red: [3.9, [1, .07, .04]], amber: [3.55, [1, .5, .06]], green: [3.2, [.1, 1, .32]] };
/** The lit lamp of each signal pole that looks at the visitor. */
export function signalLights(now: SignalLamp, eye: { x: number; z: number }, road: number, put: Put) {
  const [tall, [r, g, b]] = LAMP[now];
  for (const [z, face] of [[CROSSING.stopNorth - 1.2, -1], [CROSSING.stopSouth + 1.2, 1]] as const) {
    if ((eye.z - z) * face < 1) continue;
    for (const side of [-1, 1]) put(side * CROSSING.poles, road, z + face * .2, tall, r * .8, g * .8, b * .8);
  }
}
