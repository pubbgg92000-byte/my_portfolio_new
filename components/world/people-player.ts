// Pure player physics and camera collision: acceleration, camera-relative movement, jumping, and a sphere-cast spring arm.
// No React and no three.js scene, so tests/people.spec.ts can drive it against the real colliders.
export type Env = {
  ground: (x: number, z: number, previous: number) => number;
  /** `feet` is given while in the air: the height of the feet, over things lower than that. */
  resolve: (x: number, z: number, radius: number, previous: number, reach?: number, feet?: number) => [number, number];
  /** The low wall or planter ahead that a jump can clear (layout.ts vaultAhead). */
  vault?: (x: number, z: number, dx: number, dz: number, radius: number) => { top: number; dx: number; dz: number; span: number } | null;
  indoor: (x: number, z: number, y?: number) => boolean;
  /** Whether a camera at this height would be inside something. Without it, everything counts as full height. */
  blocked?: (x: number, y: number, z: number, radius: number, floor: number) => boolean;
};
const camHit = (env: Env, x: number, y: number, z: number, radius: number, floor: number) => {
  if (env.blocked) return env.blocked(x, y, z, radius, floor);
  const [rx, rz] = env.resolve(x, z, radius, floor);
  return Math.hypot(rx - x, rz - z) > .01;
};

/** Metres per second. `walk` is a brisk walk and the default pace. `run` needs Shift, or the touch stick pushed all the way. */
export const MOVE = {
  outdoor: { walk: 1.65, run: 7.4, accel: 9, decel: 16, radius: .32 },
  indoor: { walk: 1.55, run: 4.8, accel: 8, decel: 13, radius: .3 },
  /** First person covers the island, so it is a little quicker. */
  first: { walk: 3.8, run: 8 },
  jump: 4.6, gravity: 15, airControl: .35, step: .22,
} as const;

/** Speed across a hedge wall and across a planter (m/s). */
const VAULT = { near: 3.4, wide: 4.8 } as const;

export type Body = {
  x: number; y: number; z: number; vx: number; vz: number; vy: number;
  grounded: boolean; /** Height of the storey the body last stood on. */ floor: number;
  heading: number; speed: number; landed: number; jumped: boolean;
  /** On the way over something low: the speed that carries the body across, whatever the keys say (m/s). */ over: { vx: number; vz: number } | null;
};
export const newBody = (x: number, y: number, z: number, heading = 0): Body =>
  ({ x, y, z, vx: 0, vz: 0, vy: 0, grounded: true, floor: y, heading, speed: 0, landed: 0, jumped: false, over: null });

export type MoveInput = {
  /** Desired direction in world space, length 0..1. */
  dx: number; dz: number;
  /** Top speed to aim for at full deflection, in m/s; 0 uses the walk or run speed. */
  top?: number; run: boolean; jump: boolean; fast?: boolean;
};

const wrapPi = (a: number) => ((a + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;
export const damp = (a: number, b: number, rate: number, dt: number) => b + (a - b) * Math.exp(-rate * dt);
export const dampAngle = (a: number, b: number, rate: number, dt: number) => a + wrapPi(b - a) * (1 - Math.exp(-rate * dt));

/** Advance the body by `dt` seconds. */
export function stepBody(b: Body, input: MoveInput, rawDt: number, env: Env, fast = false) {
  const dt = Math.min(rawDt, .05);
  const inside = env.indoor(b.x, b.z, b.y);
  const set = inside ? MOVE.indoor : MOVE.outdoor;
  const top = input.top ?? (fast ? (input.run ? MOVE.first.run : MOVE.first.walk) : input.run ? set.run : set.walk);
  const mag = Math.min(1, Math.hypot(input.dx, input.dz));
  const tx = mag ? input.dx / Math.hypot(input.dx, input.dz) * top * mag : 0;
  const tz = mag ? input.dz / Math.hypot(input.dx, input.dz) * top * mag : 0;
  const control = b.grounded ? 1 : MOVE.airControl;
  const rate = (mag > .01 ? set.accel : set.decel) * control;
  let ex = tx - b.vx, ez = tz - b.vz;
  const len = Math.hypot(ex, ez), maxChange = rate * dt;
  if (len > maxChange) { ex *= maxChange / len; ez *= maxChange / len; }
  b.vx += ex; b.vz += ez;
  if (b.over) { b.vx = b.over.vx; b.vz = b.over.vz; }

  const wantX = b.vx * dt, wantZ = b.vz * dt;
  const steps = Math.max(1, Math.ceil(Math.hypot(wantX, wantZ) / .25));
  const ox = b.x, oz = b.z;
  let x = b.x, z = b.z;
  for (let i = 0; i < steps; i++) [x, z] = env.resolve(x + wantX / steps, z + wantZ / steps, set.radius, b.grounded ? b.y : b.floor, undefined, b.grounded ? 0 : b.y);
  const moved = Math.hypot(x - ox, z - oz), intended = Math.hypot(wantX, wantZ);
  if (intended > 1e-6 && moved < intended * .98) {
    // Slide along the wall: keep only the velocity that actually produced motion.
    const k = dt > 0 ? 1 / dt : 0;
    b.vx = (x - ox) * k; b.vz = (z - oz) * k;
  }
  b.x = x; b.z = z;
  b.speed = Math.hypot(b.vx, b.vz);
  if (b.speed > .25) b.heading = dampAngle(b.heading, Math.atan2(b.vx, b.vz), 10, dt);

  b.landed = Math.max(0, b.landed - dt * 4);
  b.jumped = false;
  if (b.grounded) {
    const g = env.ground(b.x, b.z, b.y);
    if (b.y - g > .5) { b.grounded = false; b.vy = 0; b.floor = g; }
    else {
      b.y = Math.abs(g - b.y) > MOVE.step * 2 ? g : damp(b.y, g, 22, dt);
      b.floor = g;
      if (input.jump && !inside) {
        b.grounded = false; b.vy = MOVE.jump; b.jumped = true;
        // Facing something low, the jump is as high and as fast as it takes to come down behind it.
        const keys = Math.hypot(input.dx, input.dz), way = keys > .05 ? [input.dx / keys, input.dz / keys] : [Math.sin(b.heading), Math.cos(b.heading)];
        const low = env.vault?.(b.x, b.z, way[0], way[1], set.radius);
        if (low) {
          const pace = Math.max(b.speed, low.span < 2 ? VAULT.near : VAULT.wide), spare = MOVE.gravity * (low.span / pace + .06) ** 2 / 8;
          b.vy = Math.max(MOVE.jump, Math.sqrt(2 * MOVE.gravity * (Math.max(0, low.top - b.y) + spare)));
          b.over = { vx: low.dx * pace, vz: low.dz * pace };
        }
      }
    }
  }
  if (!b.grounded) {
    b.vy -= MOVE.gravity * dt;
    b.y += b.vy * dt;
    const g = env.ground(b.x, b.z, b.floor);
    if (b.y <= g && b.vy <= 0) { b.y = g; b.vy = 0; b.grounded = true; b.floor = g; b.landed = 1; b.over = null; }
  }
}

/** How far the camera may sit to the right of the body before it would enter a wall there (0 to `want`). */
export function shoulderRoom(env: Env, x: number, z: number, yaw: number, want: number, radius: number, floor: number, height = 1.55) {
  for (let side = want; side > .01; side -= want / 7) {
    if (!camHit(env, x + Math.cos(yaw) * side, floor + height, z - Math.sin(yaw) * side, radius, floor)) return side;
  }
  return 0;
}

/** The camera's pivot, moved off a wall or curtain the visitor is leaning against. */
export function clearPivot(env: Env, x: number, y: number, z: number, radius: number, floor: number): [number, number] {
  if (!camHit(env, x, y, z, radius, floor)) return [x, z];
  for (let d = .12; d < .75; d += .12) for (let i = 0; i < 8; i++) {
    const a = i / 8 * Math.PI * 2, px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d;
    if (!camHit(env, px, y, pz, radius, floor)) return [px, pz];
  }
  return [x, z];
}

/**
 * Sphere-cast along the spring arm from the pivot. Returns the longest safe arm length (at most `max`), stopping `margin` before
 * a wall, the floor or the ceiling.
 */
export function castArm(env: Env, pivot: [number, number, number], dir: [number, number, number], max: number, radius: number, margin: number, floor: number, ceiling: number) {
  const n = Math.ceil(max / .12);
  let safe = max;
  for (let i = 1; i <= n; i++) {
    const s = Math.min(max, i * max / n);
    const x = pivot[0] + dir[0] * s, y = pivot[1] + dir[1] * s, z = pivot[2] + dir[2] * s;
    const hitWall = camHit(env, x, y, z, radius, floor);
    const hitFloor = y < env.ground(x, z, floor) + .25;
    const hitCeiling = y > ceiling - .25;
    if (hitWall || hitFloor || hitCeiling) { safe = Math.max(0, s - margin); break; }
  }
  return safe;
}
