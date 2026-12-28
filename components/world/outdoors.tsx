"use client";
/**
 * Everything outside the mansion goes in here. From outside, objects fully behind the house are skipped. Inside, only what can be seen through an
 * open outside door is drawn: rays to the doorway are tested against the walls, then each object is compared
 * with the angle the doorway covers. Specks and characters behind the camera are always skipped. Hidden meshes lose their layer, so components keep control of `visible`.
 */
import { useFrame } from "@react-three/fiber";
import { useMemo, useRef, type ReactNode } from "react";
import { type BatchedMesh, Sphere, type Group, type InstancedMesh, type Mesh, type Object3D, type SkinnedMesh } from "three";
import { flying, jumpWatch } from "./fly-in";
import { DOORS, WALLS, roomAt } from "./mansion-derive";
import { isPhone } from "./quality";
import { withinReach } from "./squares";
import { createCone } from "./view-cone";

type Gap = { angle: number; half: number };
type Hole = { rooms: (string | null)[]; floor: number; axis: "x" | "z"; line: number; c: number; w: number };
const OUT: Hole[] = DOORS.filter((d) => d.to === "out" || d.to === "terrace" || d.room === "terrace")
  .map((d) => ({ rooms: [d.room, d.to], floor: d.floor, axis: d.axis, line: d.line, c: d.c, w: d.w }));
const PANES: Hole[] = [...OUT, ...WALLS.flatMap((s) => s.windows.map((o) => ({ rooms: s.rooms, floor: s.floor, axis: s.axis, line: s.line, c: o.c, w: o.w })))];
const PAD = 0.12;
/** The solid block of the house (the portico is left out) and a height that is safely below its roof line. */
const HOUSE = { minX: -47.5, maxX: 47.5, minZ: -49.5, maxZ: -6.5, top: 26 };
const turn = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/** True when a straight line on one floor crosses no wall (doorways are gaps). */
function clear(x: number, z: number, tx: number, tz: number, floor: number) {
  for (const w of WALLS) {
    if (w.floor !== floor) continue;
    const from = w.axis === "x" ? z : x, to = w.axis === "x" ? tz : tx;
    if ((from - w.line) * (to - w.line) >= -1e-4) continue;
    const t = (w.line - from) / (to - from);
    const c = w.axis === "x" ? x + (tx - x) * t : z + (tz - z) * t;
    if (c < w.a || c > w.b) continue;
    if (!w.doors.some((d) => Math.abs(c - d.c) < d.w / 2 + 0.3)) return false;
  }
  return true;
}

/** The angles two doorways have in common, or null. */
function overlap(a: Gap, b: Gap): Gap | null {
  const d = turn(b.angle - a.angle), lo = Math.max(-a.half, d - b.half), hi = Math.min(a.half, d + b.half);
  return lo < hi ? { angle: a.angle + (lo + hi) / 2, half: (hi - lo) / 2 } : null;
}
/** Points across a doorway that are tried for a clear line. */
const LOOKS = [0, .12, -.12, .24, -.24, .36, -.36, .48, -.48];
/** From outside: what lies behind the house shows only in at one ground-floor doorway and out at another on a different side, with no wall between. */
export function through(x: number, z: number): Gap[] {
  const near: (Gap & { hole: Hole })[] = [], far: typeof near = [];
  for (const d of OUT) {
    if (d.floor !== 0) continue;
    const cx = d.axis === "x" ? d.c : d.line, cz = d.axis === "x" ? d.line : d.c, distance = Math.hypot(cx - x, cz - z);
    // Which way the doorway faces, and whether we stand on that side of it (or in it).
    const out = d.axis === "x" ? Math.sign(d.line - (HOUSE.minZ + HOUSE.maxZ) / 2) * (z - d.line) : Math.sign(d.line) * (x - d.line);
    const gap = { angle: Math.atan2(cx - x, cz - z), half: distance < 1.2 ? Math.PI : Math.atan2(d.w / 2 + 0.6, distance), hole: d };
    if (out < -1.5) { if (LOOKS.some((f) => (d.axis === "x" ? clear(x, z, cx + f * d.w, cz, 0) : clear(x, z, cx, cz + f * d.w, 0)))) far.push(gap); }
    else if (distance < 60) near.push(gap);
  }
  return near.flatMap((a) => far.flatMap((b) => overlap(a, b) ?? []));
}

/** Doorways to the outside that can be seen from here; null means "outside, draw everything". */
export function openings(x: number, y: number, z: number, windows = false): Gap[] | null {
  if (x < -47.6 || x > 47.6 || z > -6.4 || z < -49.6) return null;
  const here = roomAt(x, z, y - 1.7);
  if (!here || (here.open && !here.parent)) return null;
  const own = here.parent ?? here.id, gaps: Gap[] = [];
  for (const d of windows ? PANES : OUT) {
    const mine = d.rooms.includes(own);
    if (!mine && d.floor !== here.floor) continue;
    const at = (f: number) => (d.axis === "x" ? [d.c + f * d.w, d.line] : [d.line, d.c + f * d.w]);
    if (!mine && ![-0.45, -0.25, 0, 0.25, 0.45].some((f) => { const [tx, tz] = at(f); return clear(x, z, tx, tz, d.floor); })) continue;
    const [ax, az] = at(-0.5), [bx, bz] = at(0.5), [cx, cz] = at(0);
    const near = Math.hypot(cx - x, cz - z);
    // A doorway shows at most the half of the world on its outer side.
    const side = [1, -1].filter((k) => { const r = d.axis === "x" ? roomAt(d.c, d.line + k, y - 1.7) : roomAt(d.line + k, d.c, y - 1.7); return !r || (r.open && !r.parent); });
    const beyond = side.length === 1 ? { angle: d.axis === "x" ? (side[0] > 0 ? 0 : Math.PI) : side[0] * Math.PI / 2, half: Math.PI / 2 + PAD } : null;
    if (near < 1.2) {
      if (!beyond) return null;
      gaps.push(beyond);
      continue;
    }
    const angle = Math.atan2(cx - x, cz - z);
    const half = Math.max(Math.abs(turn(Math.atan2(ax - x, az - z) - angle)), Math.abs(turn(Math.atan2(bx - x, bz - z) - angle)));
    const gap = { angle, half: half + PAD + 0.6 / near }, cut = beyond && gap.half > 0.8 ? overlap(beyond, gap) : gap;
    if (cut) gaps.push(cut);
  }
  return gaps;
}

const sphere = new Sphere();
/** Angles the house covers from outside, or null when the camera is above the roof or inside the block. */
export function shadowOfHouse(x: number, y: number, z: number): Gap | null {
  const { minX, maxX, minZ, maxZ, top } = HOUSE;
  if (y > top || (x > minX && x < maxX && z > minZ && z < maxZ)) return null;
  const angle = Math.atan2((minX + maxX) / 2 - x, (minZ + maxZ) / 2 - z);
  let lo = 0, hi = 0;
  for (const cx of [minX, maxX]) for (const cz of [minZ, maxZ]) { const a = turn(Math.atan2(cx - x, cz - z) - angle); lo = Math.min(lo, a); hi = Math.max(hi, a); }
  return { angle: angle + (lo + hi) / 2, half: (hi - lo) / 2 };
}
/** Where a ray from (x, z) towards (tx, tz) enters the house, 0..1, or null when it stops short or misses. */
function entry(x: number, z: number, tx: number, tz: number) {
  let t0 = 0, t1 = 1;
  for (const [p, d, lo, hi] of [[x, tx - x, HOUSE.minX, HOUSE.maxX], [z, tz - z, HOUSE.minZ, HOUSE.maxZ]]) {
    if (Math.abs(d) < 1e-6) { if (p < lo || p > hi) return null; continue; }
    const a = (lo - p) / d, b = (hi - p) / d;
    t0 = Math.max(t0, Math.min(a, b)); t1 = Math.min(t1, Math.max(a, b));
  }
  return t0 < t1 && t1 < 1 ? t0 : null;
}

/**
 * Whether a ball at (cx, cy, cz) is wholly behind the house and below its roof line for a camera outside at (x, y, z).
 * For the parts of a batch, which `Outdoors` can only hide all together.
 */
export function behindHouse(cx: number, cy: number, cz: number, r: number, x: number, y: number, z: number) {
  const house = shadowOfHouse(x, y, z), d = Math.hypot(cx - x, cz - z);
  if (!house || !(d > r)) return false;
  if (Math.abs(turn(Math.atan2(cx - x, cz - z) - house.angle)) + Math.asin(r / d) > house.half) return false;
  const t = entry(x, z, cx, cz);
  return t !== null && y + ((cy + r - y) / (d - r)) * t * d <= HOUSE.top;
}

/** Marks what a shader spreads round the camera or over the whole island (rain, lamp light): its own bounds say nothing about where it shows. */
export const EVERYWHERE = { everywhere: true };
export function seen(mesh: Mesh, gaps: Gap[], house: Gap | null, x: number, y: number, z: number) {
  if (mesh.userData.everywhere) return true;
  const many = isMany(mesh);
  // Moving fleets opt out of culling because their stored bounds go stale.
  if (many && !mesh.frustumCulled) return true;
  const own = many ? (mesh as InstancedMesh).boundingSphere : mesh.geometry.boundingSphere;
  if (!own) { if (!mesh.geometry.boundingSphere) mesh.geometry.computeBoundingSphere(); return true; }
  sphere.copy(own).applyMatrix4(mesh.matrixWorld);
  // Skinned and swaying meshes move past their resting bounds.
  return ballSeen(sphere, sphere.radius * 1.3 + 0.5, gaps, house, x, y, z);
}
function ballSeen({ center: { x: cx, y: cy, z: cz } }: Sphere, r: number, gaps: Gap[], house: Gap | null, x: number, y: number, z: number) {
  const d = Math.hypot(cx - x, cz - z);
  if (!(d > r)) return true;
  const a = Math.atan2(cx - x, cz - z), w = Math.asin(r / d);
  if (gaps.some((g) => Math.abs(turn(a - g.angle)) < g.half + w)) return true;
  if (!house) return false;
  // Outside: hidden only when the whole object is behind the block and below its roof line.
  if (Math.abs(turn(a - house.angle)) + w > house.half) return true;
  const t = entry(x, z, cx, cz);
  return t === null || y + ((cy + r - y) / (d - r)) * t * d > HOUSE.top;
}

const isMany = (mesh: Mesh) => "isInstancedMesh" in mesh || "isBatchedMesh" in mesh;
/** Objects whose radius covers less than this fraction of their distance are only a few pixels tall. In flight the limit rises to about twice that, and nearly three times on phones. */
const SPECK = 0.008, PHONE_SPECK = 0.012;
/** False for things that cannot matter to the picture: specks, and characters behind the camera (three.js cannot cull those itself). */
function counts(mesh: Mesh, cone: ReturnType<typeof createCone>, y: number, speck: number) {
  if (isMany(mesh)) return true;
  const drawn = mesh.layers.isEnabled(0), least = speck * (drawn ? 1 : 1.2) * (1 + flying.pace * (speck > SPECK ? 1.8 : 1.2));
  const bone = (mesh as SkinnedMesh).skeleton?.bones[0];
  if (bone) {
    const e = bone.matrixWorld.elements;
    return cone.sees(e[12], e[14], 4) && (mesh.userData.size ?? 0.75) > least * cone.distance(e[12], e[14]);
  }
  // A thing that reaches further than it shows, or a cloud of points, says for itself how big it looks.
  if (mesh.userData.size) {
    const e = mesh.matrixWorld.elements;
    return mesh.userData.size > least * Math.hypot(cone.distance(e[12], e[14]), e[13] - y);
  }
  // Points, sky and other things that manage their own bounds.
  if (!mesh.isMesh || !mesh.frustumCulled) return true;
  const own = mesh.geometry.boundingSphere;
  if (!own) { mesh.geometry.computeBoundingSphere(); return true; }
  sphere.copy(own).applyMatrix4(mesh.matrixWorld);
  return sphere.radius > least * Math.hypot(cone.distance(sphere.center.x, sphere.center.z), sphere.center.y - y);
}

/** `windows`: also keep what shows through windows (land and sky); the busy city is only drawn through doors. */
export function Outdoors({ children, windows = false }: { children: ReactNode; windows?: boolean }) {
  const root = useRef<Group>(null);
  const state = useRef({ wait: 0, cone: createCone(), watch: jumpWatch(8) });
  const speck = useMemo(() => isPhone() ? PHONE_SPECK : SPECK, []);
  useFrame(({ camera }, dt) => {
    const s = state.current, group = root.current;
    if (!group || (s.wait -= dt) > 0 && !s.watch.far(camera.position)) return;
    s.wait = 0.08; s.watch.mark(camera.position);
    const { x, y, z } = camera.position;
    const inside = openings(x, y, z, windows), house = inside ? null : shadowOfHouse(x, y, z);
    group.visible = !inside || inside.length > 0;
    if (!group.visible) return;
    const cull = !!inside || !!house, gaps = cull ? inside ?? through(x, z) : [];
    s.cone.aim(camera);
    const visit = (o: Object3D) => {
      if ("isBone" in o) return;
      const m = o as Mesh;
      const squares = m.userData.squares as Sphere[] | undefined;
      if (squares) squares.forEach((ball, i) => { sphere.copy(ball).applyMatrix4(m.matrixWorld); (o as BatchedMesh).setVisibleAt(i, withinReach(sphere, m.userData.reach[i], x, y, z) && (!cull || ballSeen(sphere, sphere.radius + .5, gaps, house, x, y, z))); });
      else if (m.geometry) { if (counts(m, s.cone, y, speck) && (!cull || seen(m, gaps, house, x, y, z))) m.layers.enable(0); else m.layers.disable(0); }
      for (const child of o.children) visit(child);
    };
    visit(group);
  });
  return <group ref={root}>{children}</group>;
}
