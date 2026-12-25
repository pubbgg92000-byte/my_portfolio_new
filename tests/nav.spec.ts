import { readFileSync, statSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { expect, test } from "@playwright/test";
import { groundHeight, PLACES, resolvePosition } from "@/components/world/layout";
import { floorY, ROOMS } from "@/components/world/mansion-rooms";
import { Nav, type Pt3, unpackNav } from "@/components/world/nav";
import { navStamp } from "@/components/world/nav-source";
import { onRoad } from "@/components/world/people-crowd";

const FILE = "public/models/world/navmesh-v1.json";
const data = JSON.parse(readFileSync(FILE, "utf8")), nav = new Nav(unpackNav(data)), PLAZA: Pt3 = [0, .1, 40];

test("the navmesh belongs to the present layout", () => {
  // Fails after a change to the world: run `npm run navmesh`.
  expect(data.stamp).toBe(navStamp());
  expect(statSync(FILE).size).toBeLessThan(420_000);
  expect(gzipSync(readFileSync(FILE)).length).toBeLessThan(120_000);
});

/** Walks a route in small steps and returns how far it ever goes into something solid. */
function walk(from: Pt3, path: Pt3[]) {
  let [x, y, z] = from, deepest = 0, road = 0, length = 0;
  for (const p of path) {
    const n = Math.max(1, Math.ceil(Math.hypot(p[0] - x, p[2] - z) / .12)), x0 = x, z0 = z;
    for (let i = 1; i <= n; i++) {
      const nx = x0 + (p[0] - x0) * i / n, nz = z0 + (p[2] - z0) * i / n;
      y = groundHeight(nx, nz, y);
      const [rx, rz] = resolvePosition(nx, nz, .3, y);
      deepest = Math.max(deepest, Math.hypot(rx - nx, rz - nz)); length += Math.hypot(nx - x, nz - z);
      if (y < .6 && onRoad(nx, nz)) road += Math.hypot(nx - x, nz - z);
      x = nx; z = nz;
    }
  }
  return { deepest, y, road, length };
}
test("there is a way on foot from the plaza to every place and every room, clear of walls and furniture", () => {
  const goals: [string, Pt3][] = [
    // The roof is reached with the lift prompt only.
    ...PLACES.filter((p) => p.id !== "rooftop").map((p): [string, Pt3] => [p.id, [p.position[0], groundHeight(...p.position, p.floor ?? 0), p.position[1]]]),
    ...ROOMS.filter((r) => !r.empty).map((r): [string, Pt3] => [r.id, [(r.bounds[0] + r.bounds[2]) / 2, floorY(r.floor), (r.bounds[1] + r.bounds[3]) / 2]]),
  ];
  for (const [name, goal] of goals) {
    const to = nav.nearest(goal, 4);
    expect(to, name).not.toBeNull();
    const path = nav.route(PLAZA, to!);
    expect(path, name).not.toBeNull();
    const { deepest, y } = walk(PLAZA, path!);
    expect(deepest, name).toBeLessThan(.05);
    expect(Math.abs(y - to![1]), `${name}: ends on its own floor`).toBeLessThan(.6);
  }
});
test("people keep to the pavement along the avenue", () => {
  const path = nav.route([9, 0, 70], nav.nearest([9, 0, 200], 2)!)!, { road, length } = walk([9, 0, 70], path);
  expect(road / length).toBeLessThan(.2);
});
test("walls stand between people: a straight line is only clear where one could walk it", () => {
  expect(nav.clear([-30, 0, 172], [-60, 0, 172])).toBe(true);
  // From Lantern Street to the clockmaker's room, behind two rows of houses.
  expect(nav.clear([-58, 0, 172], [-70, 0, 150.3])).toBe(false);
  // Either side of the gallery wall.
  expect(nav.clear([-13.4, floorY(0), -18.5], [-10.6, floorY(0), -18.5])).toBe(false);
});
