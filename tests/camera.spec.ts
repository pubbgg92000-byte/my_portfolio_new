import { expect, test } from "@playwright/test";
import { Ray, Vector3, DoubleSide } from "three";
import { MeshBVH } from "three-mesh-bvh";
import { groundHeight, insideHall, resolvePosition } from "../components/world/layout";
import { ROOMS } from "../components/world/mansion-derive";
import { cameraBlocked } from "../components/world/camera-walls";
import { floorY } from "../components/world/mansion-rooms";
import { buildExterior } from "../components/world/mansion-exterior-geo";
import { buildRoomGeometry } from "../components/world/mansion-room-geo";
import { castArm, clearPivot, shoulderRoom, type Env } from "../components/world/people-player";
import { mulberry32 } from "../components/world/people-crowd";
const env: Env = { ground: groundHeight, resolve: resolvePosition, indoor: insideHall, blocked: cameraBlocked };
test("the camera stays out of walls, curtains, ceilings and stairs all over the mansion", () => {
  const all: [string, MeshBVH][] = [];
  const add = (name: string, parts: Record<string, import("three").BufferGeometry>) => { for (const [k, g] of Object.entries(parts)) { if (/glow|card|glass|lamp|light/.test(k)) continue; all.push([name + ":" + k, new MeshBVH(g.index ? g.toNonIndexed() : g)]); } };
  add("ext", buildExterior()); for (const r of ROOMS) add(r.id, buildRoomGeometry(r));
  const rnd = mulberry32(4), by: Record<string, number> = {}, eg: Record<string, string> = {}; let n = 0, bad = 0, short = 0;
  const ray = new Ray();
  const spots: [number, number, number, string][] = [];
  for (const r of ROOMS) for (let i = 0; i < 40; i++) { const [x0, z0, x1, z1] = r.bounds; const x = x0 + rnd() * (x1 - x0), z = z0 + rnd() * (z1 - z0); const [rx, rz] = resolvePosition(x, z, .3, floorY(r.floor)); spots.push([rx, rz, floorY(r.floor), r.id]); }
  for (let i = 0; i < 500; i++) { const x = -60 + rnd() * 120, z = rnd() < .7 ? -4 + rnd() * 14 : -62 + rnd() * 10; const [rx, rz] = resolvePosition(x, z, .32, 0); spots.push([rx, rz, 0, "outside"]); }
  for (const [x, z, f, id] of spots) { const y = groundHeight(x, z, f); if (Math.abs(y - f) > 1.6) continue;
    for (let k = 0; k < 12; k++) {
      const yaw = rnd() * 6.283, pitch = -.6 + rnd() * 1.5; const cp = Math.cos(pitch), fx = -Math.sin(yaw) * cp, fy = Math.sin(pitch), fz = -Math.cos(yaw) * cp;
      const [qx, qz] = clearPivot(env, x, y + 1.55, z, .28, y); const side = shoulderRoom(env, qx, qz, yaw, .35, .28, y); const p0: [number, number, number] = [qx + Math.cos(yaw) * side, y + 1.55, qz - Math.sin(yaw) * side];
      const len = castArm(env, p0, [-fx, -fy, -fz], insideHall(x, z) ? 3 : 5, .28, .2, y, Infinity); n++; if (len < .8) short++;
      ray.origin.set(qx, y + 1.55, qz); const end = new Vector3(p0[0] - fx * len, p0[1] - fy * len, p0[2] - fz * len); const d = end.distanceTo(ray.origin); ray.direction.copy(end).sub(ray.origin).normalize();
      let hit = ""; for (const [name, b] of all) { const h = b.raycastFirst(ray, DoubleSide); if (h && h.distance < d + .08) { hit = name; break; } }
      if (hit) { bad++; const key = id + " <- " + hit; by[key] = (by[key] ?? 0) + 1; eg[key] ??= `p ${x.toFixed(1)},${y.toFixed(1)},${z.toFixed(1)} cam ${end.x.toFixed(1)},${end.y.toFixed(1)},${end.z.toFixed(1)}`; }
    } }
  expect(n).toBeGreaterThan(20000);
  // A handful of grazing angles at stair ends are left; it was 1 in 80 before the camera knew about heights.
  expect(bad / n, Object.entries(by).map(([k, v]) => `${v} ${k} ${eg[k]}`).join("\n")).toBeLessThan(.0015);
  expect(short / n, "the camera is not pulled in all the time").toBeLessThan(.25);
});
