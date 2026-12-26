// Arcade driving model for the visitor's car. Pure maths: no three.js scene, no DOM.
// Easy, forgiving and stable: speed-sensitive steering, strong grip that scrubs side slip back into
// forward speed, and a handbrake that lowers rear grip for a slide you can hold with the steering.
import { hillHeight } from "./hills";
import { HILL_ROAD_WIDTH, hillRoadAt, padCut } from "./hill-road";
import { insideHall, resolveCar } from "./layout";

/** Fired on window by the HUD (tap) or the E key: toggles driving when allowed. */
export const DRIVE_TOGGLE_EVENT = "world:drive-toggle";
/** Fired with detail `{ near: boolean; driving: boolean; label: string }` whenever the prompt changes. */
export const DRIVE_PROMPT_EVENT = "world:drive-prompt";

/** Shared input. Keyboard writes into it; the touch HUD may write too (throttle -1..1, steer -1 left..1 right). */
export const driveInput = { throttle: 0, steer: 0, handbrake: false };
/** Extra obstacles for the traffic simulation (the player's car circles); read by Traffic. */
export const driveObstacles: { x: number; z: number; radius: number }[] = [];

export const CAR = { wheelbase: 2.6, length: 4.35, width: 1.9, maxSpeed: 28, reverseSpeed: 8, circleOffset: 1.35, circleRadius: 1.0 };
/** Nose, tail and middle: together the circles cover the body with no hole a post could slip into. */
const CIRCLES = [CAR.circleOffset, -CAR.circleOffset, 0];
/** The car's own bay beside the avenue, where visitors arrive (HOME in car-route.ts). */
export const PARKED = { x: -5.7, z: 80, heading: Math.PI } as const;

export type DriveBody = {
  x: number; z: number; heading: number;
  vx: number; vz: number;
  /** Forward and sideways (to the right) speed, refreshed each step. */
  vf: number; vl: number;
  yawRate: number; steer: number; accel: number;
  slip: number; impact: number; distance: number;
};

export const newBody = (x: number, z: number, heading: number): DriveBody => ({ x, z, heading, vx: 0, vz: 0, vf: 0, vl: 0, yawRate: 0, steer: 0, accel: 0, slip: 0, impact: 0, distance: 0 });

export type DriveInputLike = { throttle: number; steer: number; handbrake: boolean };
export type Resolver = (x: number, z: number, radius: number) => [number, number];
/** `grade` is how steeply the ground rises ahead (metres up per metre along, the way the car faces); a world without hills leaves it out. */
export type World = { resolve: Resolver; blocked: (x: number, z: number) => boolean; grade?: (x: number, z: number, sin: number, cos: number) => number };

/** Whether (x, z) is on the road up the hill, which is empty until the hill is built. */
const onHillRoad = (x: number, z: number, slack = .8) => hillRoadAt(x, z).d < HILL_ROAD_WIDTH / 2 + slack;
/** Whether (x, z) is on the level ground of the car park at the top (its bays and turning circle, which the road runs into). */
const onCarPark = (x: number, z: number) => padCut(x, z).d < 0;
/** The ground under a car's wheels: the road surface on the hill road, otherwise the hills (which are flat, 0, in town). */
export function terrainY(x: number, z: number) {
  const r = hillRoadAt(x, z);
  if (r.d < HILL_ROAD_WIDTH / 2 + .6) return r.y;
  const pad = padCut(x, z);
  return pad.d < 0 ? pad.y : hillHeight(x, z);
}
/** The steepest slope a car can climb (rise over run). */
export const MAX_GRADE = .35;

export const worldFromLayout: World = {
  resolve: resolveCar,
  // A road car gives up where the hills begin to climb, apart from the road up them.
  blocked: (x, z) => insideHall(x, z) || (hillHeight(x, z) > 1.5 && !onHillRoad(x, z) && !onCarPark(x, z)),
  grade: (x, z, sin, cos) => (terrainY(x + sin * 1.3, z + cos * 1.3) - terrainY(x - sin * 1.3, z - cos * 1.3)) / 2.6,
};

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

export const STEP = 1 / 120;

/** Advance the car by one fixed step. */
export function stepDrive(b: DriveBody, input: DriveInputLike, dt: number, world: World) {
  const sinH = Math.sin(b.heading), cosH = Math.cos(b.heading);
  // Decompose the world velocity on the current axes: forward f=(sin,cos), right r=(-cos,sin).
  let vf = b.vx * sinH + b.vz * cosH;
  let vl = -b.vx * cosH + b.vz * sinH;
  const hand = input.handbrake;
  const throttle = clamp(input.throttle, -1, 1);

  // Longitudinal: engine, brakes, drag.
  const grade = world.grade ? world.grade(b.x, b.z, sinH, cosH) : 0;
  // Up to a fifth the engine does not notice the hill; at MAX_GRADE it has nothing left and the car stalls.
  const power = grade > .2 ? clamp(1 - (grade - .2) / (MAX_GRADE - .2), 0, 1) : 1;
  let a = 0;
  if (throttle > 0.02) {
    if (vf < -0.5) a = 17 * throttle;
    else a = 9.5 * throttle * power * Math.max(0, 1 - Math.pow(vf / CAR.maxSpeed, 2));
  } else if (throttle < -0.02) {
    if (vf > 0.5) a = -17 * -throttle;
    else a = -5.5 * -throttle * Math.max(0, 1 - Math.pow(-vf / CAR.reverseSpeed, 2));
  } else {
    a = -Math.sign(vf) * Math.min(Math.abs(vf) / dt, 1.1 + 0.0018 * vf * vf);
  }
  if (hand) a -= Math.sign(vf) * Math.min(Math.abs(vf) / dt, 7);
  // Gravity along the slope, softened for the game: a hill slows the car and a descent runs it on.
  if (grade) a -= 9.81 * .55 * grade / Math.sqrt(1 + grade * grade);
  vf += a * dt;
  b.accel += (a - b.accel) * Math.min(1, dt * 10);

  // Steering: speed sensitive, eased to the target so keys feel smooth.
  const speed = Math.abs(vf);
  const authority = 0.68 / (1 + Math.pow(speed / 10, 1.5));
  const target = -clamp(input.steer, -1, 1) * authority;
  const rate = Math.abs(target) > Math.abs(b.steer) ? 5 : 8;
  b.steer += clamp(target - b.steer, -rate * dt, rate * dt);
  // Low speed: steer as if at crawling pace is faster, so parking and tight turns are easy.
  const yawSpeed = Math.sign(vf) * Math.min(1, speed / 1.2) * Math.max(speed, 3.4);
  let yawTarget = (yawSpeed * Math.tan(b.steer)) / CAR.wheelbase;
  if (hand && speed > 3) yawTarget *= 1.7;
  b.yawRate += (yawTarget - b.yawRate) * Math.min(1, dt * 9);
  b.heading += b.yawRate * dt;

  // Re-express the (unchanged) world velocity on the rotated axes: what is left sideways is slip.
  const s2 = Math.sin(b.heading), c2 = Math.cos(b.heading);
  const worldX = vf * sinH - vl * cosH;
  const worldZ = vf * cosH + vl * sinH;
  vf = worldX * s2 + worldZ * c2;
  vl = -worldX * c2 + worldZ * s2;

  // Grip: sideways speed decays; most of its energy is returned as forward speed so turns do not scrub speed. Energy, not speed:
  // adding the speeds up would make the car faster in every bend, with no gas at all.
  const grip = hand && speed > 2 ? 1.6 : 18;
  const before = vl;
  vl *= Math.exp(-grip * dt);
  vf = Math.sign(vf || 1) * Math.sqrt(vf * vf + (before * before - vl * vl) * (hand ? 0.15 : 0.85));
  vl = clamp(vl, -14, 14);
  vf = clamp(vf, -CAR.reverseSpeed - 1, CAR.maxSpeed);
  b.vf = vf;
  b.vl = vl;
  b.slip = Math.abs(vl);

  b.vx = vf * s2 - vl * c2;
  b.vz = vf * c2 + vl * s2;
  const px = b.x, pz = b.z;
  b.x += b.vx * dt;
  b.z += b.vz * dt;
  b.impact *= Math.exp(-dt * 6);

  // Solid world: slide along obstacles and lose speed. Three circles cover the body.
  const startX = px, startZ = pz;
  for (const offset of CIRCLES) {
    const cx = b.x + s2 * offset, cz = b.z + c2 * offset;
    const [rx, rz] = world.resolve(cx, cz, CAR.circleRadius);
    const dx = rx - cx, dz = rz - cz;
    const d = Math.hypot(dx, dz);
    if (d > 1e-5) {
      b.x += dx; b.z += dz;
      // A glancing hit turns the car along the obstacle instead of leaving its nose pinned there.
      if (offset) b.heading += clamp((dx * c2 - dz * s2) / offset, -0.02, 0.02);
      const nx = dx / d, nz = dz / d;
      const vn = b.vx * nx + b.vz * nz;
      if (vn < 0) {
        b.vx -= 1.15 * vn * nx; b.vz -= 1.15 * vn * nz; // small bounce
        // Scraping loses speed by how hard the car presses, so it can slide along instead of sticking.
        const keep = 1 - Math.min(0.07, -vn * 0.02);
        b.vx *= keep; b.vz *= keep;
        b.impact = Math.max(b.impact, -vn);
      }
    }
  }
  // Never end up inside a forbidden volume or jump far (e.g. past the pier end): undo the move.
  if (world.blocked(b.x, b.z) || Math.hypot(b.x - startX, b.z - startZ) > 3) {
    b.x = startX; b.z = startZ; b.vx = 0; b.vz = 0; b.impact = 6;
  }
  b.distance += Math.hypot(b.x - startX, b.z - startZ) * Math.sign(b.vf || 1);
  b.vf = b.vx * s2 + b.vz * c2;
  b.vl = -b.vx * c2 + b.vz * s2;
}

/**
 * Push the car out of circles (traffic cars, each given as x, z, radius triplets). Returns the impact speed.
 */
export function collideCircles(b: DriveBody, circles: ArrayLike<number>, count: number) {
  const s = Math.sin(b.heading), c = Math.cos(b.heading);
  let impact = 0;
  for (const offset of CIRCLES) {
    const cx = b.x + s * offset, cz = b.z + c * offset;
    for (let i = 0; i < count; i++) {
      const ox = circles[i * 3], oz = circles[i * 3 + 1], or = circles[i * 3 + 2];
      const dx = cx - ox, dz = cz - oz;
      const min = or + CAR.circleRadius;
      const d2 = dx * dx + dz * dz;
      if (d2 >= min * min) continue;
      const d = Math.sqrt(d2) || 1e-3;
      const nx = dx / d, nz = dz / d;
      b.x += nx * (min - d); b.z += nz * (min - d);
      const vn = b.vx * nx + b.vz * nz;
      if (vn < 0) { b.vx -= 1.1 * vn * nx; b.vz -= 1.1 * vn * nz; b.vx *= 0.9; b.vz *= 0.9; impact = Math.max(impact, -vn); }
    }
  }
  if (impact > 0) b.impact = Math.max(b.impact, impact);
  return impact;
}

/**
 * A clear spot beside the car for the visitor to step out: tries the left, right, back and front,
 * 2.7 m from the centre, and returns the first that is unobstructed (not pushed by the layout, not blocked).
 */
export function exitSpot(b: Pick<DriveBody, "x" | "z" | "heading">, world: World = worldFromLayout, taken: (x: number, z: number) => boolean = () => false) {
  const s = Math.sin(b.heading), c = Math.cos(b.heading);
  // right = (-cos, sin); the left kerb side is preferred (driver side).
  const options: [number, number, number][] = [[c, -s, 2.7], [-c, s, 2.7], [-s, -c, 3.6], [s, c, 3.6], [c, -s, 4.5], [-c, s, 4.5]];
  for (const [dx, dz, dist] of options) {
    const x = b.x + dx * dist, z = b.z + dz * dist;
    const [rx, rz] = world.resolve(x, z, 0.6);
    if (Math.hypot(rx - x, rz - z) < 0.01 && !world.blocked(x, z) && !taken(x, z)) return { x, z, yaw: Math.atan2(-dx, -dz) };
  }
  // Fall back to the nearest valid point around the car.
  const [rx, rz] = world.resolve(b.x + c * 2.7, b.z - s * 2.7, 0.6);
  return { x: rx, z: rz, yaw: b.heading + Math.PI };
}

/**
 * Where a visitor steps out of the car on one side: first 1.75 m from the middle of the car (a door's width and a step), then
 * further, then the other side. `side` is -1 for the driver's door (right-hand drive) and 1 for the passenger's.
 */
export function exitBeside(b: Pick<DriveBody, "x" | "z" | "heading">, side: 1 | -1, world: World = worldFromLayout, taken: (x: number, z: number) => boolean = () => false) {
  const s = Math.sin(b.heading), c = Math.cos(b.heading);
  // The car's own +X, the left, is (cos, -sin).
  const options: [number, number][] = [[side, 1.75], [side, 2.6], [side, 3.4], [-side, 1.75], [-side, 2.6]];
  for (const [k, dist] of options) {
    const x = b.x + c * k * dist, z = b.z - s * k * dist;
    const [rx, rz] = world.resolve(x, z, 0.5);
    if (Math.hypot(rx - x, rz - z) < 0.01 && !world.blocked(x, z) && !taken(x, z)) return { x, z, yaw: Math.atan2(-c * k, s * k) };
  }
  const [rx, rz] = world.resolve(b.x + c * side * 2.6, b.z - s * side * 2.6, 0.5);
  return { x: rx, z: rz, yaw: Math.atan2(-c * side, s * side) };
}
