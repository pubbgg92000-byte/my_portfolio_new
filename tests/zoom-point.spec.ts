import { expect, test } from "@playwright/test";
import { PerspectiveCamera, Raycaster, Vector2, Vector3 } from "three";
import { FLY, newFly, stepFly } from "../components/world/fly";
import { groundHeight } from "../components/world/layout";
import { movementDelta } from "../components/world/motion";
import { SOLIDS } from "../components/world/solid-bvh";
import { pointAhead, ZOOM, zoomPush, zoomStep, zoomTurn } from "../components/world/zoom-point";

const view = (at: [number, number, number], yaw: number, pitch: number) => {
  const c = new PerspectiveCamera(60, 16 / 9, .1, 1000);
  c.position.set(...at); c.rotation.set(pitch, yaw, 0, "YXZ"); c.updateMatrixWorld();
  return c;
};
const through = (c: PerspectiveCamera, x: number, y: number) => { const r = new Raycaster(); r.setFromCamera(new Vector2(x, y), c); return r.ray; };
const still = { forward: 0, strafe: 0, lift: 0 };

/** Flies on with the wheel turned `clicks` times over the same pixel; tells where the first point ended up on the screen. */
function scroll(at: [number, number, number], yaw: number, pitch: number, px: number, py: number, clicks: number, each: number) {
  const c = view(at, yaw, pitch), f = newFly(...at), first = through(c, px, py), away = pointAhead(first.origin, first.direction);
  const point = first.origin.clone().addScaledVector(first.direction, away ?? ZOOM.sky), start = point.distanceTo(c.position);
  const step = () => { stepFly(f, { ...still, yaw, pitch }, 1 / 60); c.position.set(f.x, f.y, f.z); c.updateMatrixWorld(); };
  let drift = 0;
  for (let i = 0; i < clicks; i++) {
    const { origin, direction } = through(c, px, py);
    zoomPush(f, direction, pointAhead(origin, direction), each);
    for (let k = 0; k < 9; k++) step();
    const s = point.clone().project(c); drift = Math.max(drift, Math.hypot(s.x - px, s.y - py));
  }
  for (let k = 0; k < 120; k++) step();
  const s = point.clone().project(c);
  return { start, end: point.distanceTo(c.position), drift: Math.max(drift, Math.hypot(s.x - px, s.y - py)), camera: c, away };
}

test("flying, the wheel closes in on the point under the cursor and keeps it there", () => {
  // From the avenue: the mansion's left wing, its right wing, and the middle.
  for (const [px, py] of [[-.35, .12], [.35, .12], [0, .05]]) {
    const r = scroll([0, 9, 88], 0, 0, px, py, 8, 1);
    expect(r.away, "the house is found").not.toBeNull();
    expect(r.end, `cursor ${px}`).toBeLessThan(r.start * .55);
    expect(r.drift, `cursor ${px}`).toBeLessThan(.02);
    if (px) expect(Math.sign(r.camera.position.x)).toBe(Math.sign(px));
  }
});

test("flying, the wheel turned back goes away from the point, which stays under the cursor", () => {
  const r = scroll([0, 14, 60], 0, -.1, -.3, 0, 4, -1);
  expect(r.end).toBeGreaterThan(r.start + 8);
  expect(r.drift).toBeLessThan(.02);
});

test("flying, no amount of scrolling goes through the point or faster than the physics can follow", () => {
  for (const [px, py] of [[-.35, .12], [.2, -.7], [.5, .1]]) {
    const r = scroll([0, 9, 88], 0, 0, px, py, 60, 3);
    expect(r.end).toBeGreaterThan(1);
    expect(r.end).toBeLessThan(12);
    expect(r.camera.position.y).toBeGreaterThan(groundHeight(r.camera.position.x, r.camera.position.z, 0) + FLY.radius - .01);
  }
  const v = newFly(0, 0, 0);
  for (let i = 0; i < 30; i++) zoomPush(v, { x: 0, y: 0, z: -1 }, null, 3);
  expect(Math.hypot(v.vx, v.vy, v.vz)).toBeLessThanOrEqual(ZOOM.speed + 1e-9);
  // At that speed, and at a slow 20 frames a second, a tree trunk still stops the camera.
  const trunk = SOLIDS.filter((s) => s.maxX - s.minX < 1.2 && s.y1 > 4 && Math.hypot(s.minX, s.minZ) < 200).slice(0, 40);
  expect(trunk.length).toBeGreaterThan(10);
  for (const s of trunk) {
    const x = (s.minX + s.maxX) / 2, z = (s.minZ + s.maxZ) / 2, f = { ...newFly(x, 2, z + 6), vz: -ZOOM.speed };
    for (let i = 0; i < 40; i++) { stepFly(f, { ...still, yaw: 0, pitch: 0 }, .05); const inside = f.x > s.minX && f.x < s.maxX && f.z > s.minZ && f.z < s.maxZ && f.y < s.y1; expect(inside).toBe(false); if (Math.abs(f.x - x) < .3 && f.y < s.y1) expect(f.z).toBeGreaterThan(s.maxZ); }
  }
});

test("a trackpad's many small parts add up to a click of the wheel", () => {
  const a = newFly(0, 0, 0), b = newFly(0, 0, 0), dir = { x: -.6, y: 0, z: -.8 };
  zoomPush(a, dir, 30, 1);
  for (let i = 0; i < 20; i++) zoomPush(b, dir, 30, .05);
  expect(b.vx).toBeCloseTo(a.vx, 6); expect(b.vz).toBeCloseTo(a.vz, 6);
});

test("on foot, the view turns to the point as the arm shortens, by the short way round, and not on the way back", () => {
  const eye = { x: 0, y: 1.6, z: 40 }, point = { x: -40, y: 10, z: -5 }, want = Math.atan2(40, 45);
  let v = { yaw: 0, pitch: 0 }, arm = 5, last = 0;
  while (arm > 2.2) { const next = Math.max(2.2, arm - .6); v = zoomTurn(v, eye, point, arm, next, 2.2); expect(v.yaw).toBeGreaterThan(last); last = v.yaw; arm = next; }
  expect(v.yaw).toBeCloseTo(want, 5); expect(v.pitch).toBeCloseTo(Math.atan2(8.4, Math.hypot(40, 45)), 5);
  expect(zoomTurn(v, eye, point, 2.2, 4, 2.2)).toBe(v);
  // From the far side of half a turn: a little on, not the whole way back.
  expect(zoomTurn({ yaw: Math.PI - .1, pitch: 0 }, { x: 0, y: 0, z: 0 }, { x: Math.sin(.1) * 9, y: 0, z: Math.cos(.1) * 9 }, 5, 2.2, 2.2).yaw).toBeCloseTo(Math.PI + .1, 5);
});

test("on foot in first person, the step goes where the cursor points", () => {
  for (const yaw of [0, 1.2, -2.5]) {
    const c = view([0, 1.6, 40], yaw, -.1), { direction } = through(c, -.6, .1), s = zoomStep(direction, yaw, 1.2), flat = Math.hypot(direction.x, direction.z);
    expect(s.strafe).toBeLessThan(0);
    const d = movementDelta(yaw, s.forward / 1.2, s.strafe / 1.2, 1.2);
    expect(d.x).toBeCloseTo(direction.x / flat * 1.2, 5); expect(d.z).toBeCloseTo(direction.z / flat * 1.2, 5);
  }
  expect(zoomStep({ x: 0, y: -1, z: 0 }, 1, 1.2)).toEqual({ forward: 1.2, strafe: 0 });
});

test("the point is found on the ground, on a wall and not in the sky", () => {
  const from = new Vector3(0, 6, 100);
  expect(pointAhead(from, new Vector3(0, -1, 0))).toBeCloseTo(6 - groundHeight(0, 100, 0), 1);
  expect(pointAhead(from, new Vector3(0, .8, .6))).toBeNull();
  const wall = pointAhead(from, new Vector3(0, 0, -1).applyAxisAngle(new Vector3(0, 1, 0), .25), (x, _y, z) => z < 90);
  expect(wall).toBeCloseTo(10 / Math.cos(.25), 1);
});
