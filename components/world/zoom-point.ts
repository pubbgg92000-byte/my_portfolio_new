// The mouse wheel goes towards the point under the cursor, not the middle of the screen. No React, so tests/zoom-point.spec.ts
// runs it without a browser. Player.tsx owns the camera and calls these from its wheel handler.
import { Vector3 } from "three";
import { FLY } from "./fly";
import { groundHeight } from "./layout";
import { sightBlock } from "./solid-bvh";

type V3 = { x: number; y: number; z: number };
export const ZOOM = {
  /** One click of a mouse wheel, in wheel pixels. A trackpad sends many small parts of it. */
  click: 100,
  /** A click covers this share of the way to the point, between these limits (m). */
  share: .12, least: .45, most: 8,
  /** Never closer to the point than this (m). */
  stop: 2.5,
  /** Fastest the wheel makes a flight (m/s). */
  speed: 45,
  /** Where the cursor is on the sky: as if the point were this far away (m). */
  sky: 45,
  /** How far to look for the point (m). */
  reach: 420,
};

const far = new Vector3();
/** Distance from `from` along the unit vector `dir` to the first solid thing or the ground, or null for the sky. */
export function pointAhead(from: Vector3, dir: Vector3, blocked?: (x: number, y: number, z: number) => boolean): number | null {
  const wall = blocked ? null : sightBlock(from, far.copy(from).addScaledVector(dir, ZOOM.reach));
  const under = (t: number) => { const x = from.x + dir.x * t, y = from.y + dir.y * t, z = from.z + dir.z * t; return y < groundHeight(x, z, from.y) || !!blocked?.(x, y, z); };
  // Short steps near by, longer ones far off, then halving in on the crossing.
  for (let t = 0, next = .2; t < (wall ?? ZOOM.reach); t = next, next = t + Math.max(.2, t * .04)) {
    if (!under(next)) continue;
    let lo = t, hi = next;
    for (let i = 0; i < 12; i++) { const m = (lo + hi) / 2; if (under(m)) hi = m; else lo = m; }
    return Math.min(hi, wall ?? Infinity);
  }
  return wall;
}

/**
 * Flying: pushes the velocity `v` along `dir`, the unit vector from the camera through the cursor. Going straight along that line
 * keeps the point under the cursor in its place on the screen. `clicks` is positive towards it. The push eases off by itself (`stepFly`).
 */
export function zoomPush(v: { vx: number; vy: number; vz: number }, dir: V3, distance: number | null, clicks: number) {
  const step = Math.min(ZOOM.most, Math.max(ZOOM.least, (distance ?? ZOOM.sky) * ZOOM.share)) * clicks * FLY.response;
  v.vx += dir.x * step; v.vy += dir.y * step; v.vz += dir.z * step;
  if (clicks > 0 && distance !== null) {
    // What is left of the push would carry the camera velocity / response metres on: not past the stop.
    const along = v.vx * dir.x + v.vy * dir.y + v.vz * dir.z, over = along - Math.max(0, distance - ZOOM.stop) * FLY.response;
    if (over > 0) { v.vx -= dir.x * over; v.vy -= dir.y * over; v.vz -= dir.z * over; }
  }
  const speed = Math.hypot(v.vx, v.vy, v.vz);
  if (speed > ZOOM.speed) { const k = ZOOM.speed / speed; v.vx *= k; v.vy *= k; v.vz *= k; }
}

/**
 * On foot, third person: the arm shortens from `from` to `to`, and the view turns to `point` by the same share of what is left,
 * so the point is in the middle when the arm is at its shortest. Moving away does not turn.
 */
export function zoomTurn(view: { yaw: number; pitch: number }, eye: V3, point: V3, from: number, to: number, shortest: number) {
  const dx = point.x - eye.x, dy = point.y - eye.y, dz = point.z - eye.z, flat = Math.hypot(dx, dz);
  if (to >= from || flat < 1.5) return view;
  const share = Math.min(1, (from - to) / Math.max(from - shortest, 1e-6)), turn = Math.atan2(-dx, -dz) - view.yaw;
  return { yaw: view.yaw + Math.atan2(Math.sin(turn), Math.cos(turn)) * share, pitch: view.pitch + (Math.atan2(dy, flat) - view.pitch) * share };
}

/** On foot, first person: a step of `metres` along the ground towards the cursor, as the part ahead and the part to the right. */
export function zoomStep(dir: V3, yaw: number, metres: number): { forward: number; strafe: number } {
  const flat = Math.hypot(dir.x, dir.z);
  // Straight up or down has no direction along the ground.
  if (flat < .05) return { forward: metres, strafe: 0 };
  return { forward: (-Math.sin(yaw) * dir.x - Math.cos(yaw) * dir.z) / flat * metres, strafe: (Math.cos(yaw) * dir.x - Math.sin(yaw) * dir.z) / flat * metres };
}
