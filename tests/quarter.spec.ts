import { expect, test } from "@playwright/test";
import type { BufferGeometry } from "three";
import { cameraBlocked } from "../components/world/camera-walls";
import { SEATS } from "../components/world/hero-actions";
import { AVENUE, PLACES, PROJECT_SLOTS, resolveCar, resolvePosition, RING, ringDistance } from "../components/world/layout";
import { INTERACTABLES } from "../components/world/places";
import { FINDS, FITTINGS, hiddenByTown, HOUSES, laneAt, LANES, QUARTER, QUARTER_BENCHES, QUARTER_SEATS, SIGNS } from "../components/world/quarter";
import { buildQuarter, DIALS } from "../components/world/quarter-build";

const free = (x: number, z: number, r = .45) => { const [rx, rz] = resolvePosition(x, z, r, 0); return Math.hypot(rx - x, rz - z) < .001; };
/** Every half-metre cell a visitor can reach on foot from the avenue. */
function reachable() {
  const key = (i: number, j: number) => `${i},${j}`, seen = new Set<string>(), queue: [number, number][] = [[-20, QUARTER.street.z * 2]];
  seen.add(key(...queue[0]));
  while (queue.length) {
    const [i, j] = queue.pop()!;
    for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const x = i + a, z = j + b, k = key(x, z);
      if (seen.has(k) || x / 2 < -116 || x / 2 > -6 || z / 2 < 121 || z / 2 > 218 || !free(x / 2, z / 2, .4)) continue;
      seen.add(k); queue.push([x, z]);
    }
  }
  return (x: number, z: number, near = 1) => { for (let i = Math.floor((x - near) * 2); i <= (x + near) * 2; i++) for (let j = Math.floor((z - near) * 2); j <= (z + near) * 2; j++) if (seen.has(key(i, j)) && Math.hypot(i / 2 - x, j / 2 - z) <= near) return true; return false; };
}

test("quarter: houses keep off the lanes, the road, the avenue and each other", () => {
  const bad: string[] = [];
  for (const h of HOUSES) {
    for (const o of HOUSES) if (o !== h && h.minX < o.maxX - .01 && o.minX < h.maxX - .01 && h.minZ < o.maxZ - .01 && o.minZ < h.maxZ - .01) bad.push(`${h.id} in ${o.id}`);
    for (const l of LANES) if (!h.over && h.minX < l.maxX - .01 && l.minX < h.maxX - .01 && h.minZ < l.maxZ - .01 && l.minZ < h.maxZ - .01 && l.id !== "square") bad.push(`${h.id} on ${l.id}`);
    for (const x of [h.minX, h.maxX]) for (const z of [h.minZ, h.maxZ]) if (ringDistance(x, z) < RING.roadWidth / 2 + 3 || x > -AVENUE.width / 2 - 8 || Math.hypot(x, z) > 226) bad.push(`${h.id} at ${x},${z}`);
    for (const s of PROJECT_SLOTS) if (Math.hypot(Math.max(h.minX - s.x, 0, s.x - h.maxX), Math.max(h.minZ - s.z, 0, s.z - h.maxZ)) < 6) bad.push(`${h.id} hides a display`);
  }
  expect(bad).toEqual([]);
});

test("quarter: every lane, courtyard, room, find and prompt can be reached on foot", () => {
  const reach = reachable(), bad: string[] = [];
  for (const l of LANES) if (!reach((l.minX + l.maxX) / 2, (l.minZ + l.maxZ) / 2, l.id === "square" ? 5 : l.id === "well-yard" ? 2.6 : 1)) bad.push(l.id);
  for (const f of FINDS) if (!reach(f.at[0], f.at[1]) || !(f.at[0] > f.area.minX && f.at[0] < f.area.maxX && f.at[1] > f.area.minZ && f.at[1] < f.area.maxZ)) bad.push(f.id);
  for (const h of HOUSES) if (h.room && !reach((h.room.minX + h.room.maxX) / 2, (h.room.minZ + h.room.maxZ) / 2, 2)) bad.push(h.room.id);
  const mine = INTERACTABLES.filter((i) => i.x < -50 && i.z > 125 && i.z < 210);
  expect(mine.length).toBe(11);
  for (const i of mine) if (!reach(i.x, i.z, .8)) bad.push(i.label);
  expect(bad).toEqual([]);
});

test("quarter: cars can drive in, and the street arrives in view", () => {
  for (let x = -6; x > -92; x -= .5) { const [rx, rz] = resolveCar(x, QUARTER.street.z, 1); expect(Math.hypot(rx - x, rz - QUARTER.street.z), `drive at x ${x}`).toBeLessThan(.01); }
  const p = PLACES.find((q) => q.id === "quarter")!;
  expect(free(...p.position)).toBe(true);
  expect(laneAt(...p.position)).toBe("street");
});

test("quarter: seats are free to walk up to, and signs exist for every shop", () => {
  for (const b of QUARTER_BENCHES) expect(laneAt(b.x, b.z), `bench at ${b.x},${b.z}`).toBeDefined();
  expect(QUARTER_SEATS.filter((s) => SEATS.some((q) => q.x === s.x && q.z === s.z)).length).toBe(QUARTER_SEATS.length - 3);
  for (const h of HOUSES) if (h.shop) expect(SIGNS[h.shop.sign], h.id).toBeDefined();
  for (const f of FITTINGS) expect(f.maxX - f.minX, f.id).toBeGreaterThan(.2);
});

test("quarter: the camera is stopped by ceilings, lintels and the house over the alley", () => {
  expect(cameraBlocked(-58, 1.8, 165.6, .25, 0), "in the chai shop").toBe(false);
  expect(cameraBlocked(-58, 3.6, 165.6, .25, 0), "in its ceiling").toBe(true);
  expect(cameraBlocked(-65.6, 2.5, 164, .25, 0), "under the arch").toBe(false);
  expect(cameraBlocked(-65.6, 4.4, 164, .25, 0), "in the house above").toBe(true);
  expect(cameraBlocked(-65.6, 2.5, 150, .25, 0), "in the alley").toBe(false);
});

test("quarter: geometry stays within its budget, and phones get less", () => {
  const count = (phone: boolean) => { const p = buildQuarter(phone); return Object.fromEntries((Object.entries(p) as [string, BufferGeometry][]).filter(([k]) => k !== "cells").map(([k, g]) => [k, (g.index ? g.index.count : g.attributes.position.count) / 3])); };
  const full = count(false), lite = count(true);
  console.log("quarter triangles", JSON.stringify({ full, lite }));
  expect(full.shell).toBeLessThan(6500);
  expect(full.detail).toBeLessThan(42000);
  expect(lite.detail).toBeLessThan(full.detail * .8);
  expect(DIALS.length).toBeGreaterThan(8);
});

test("quarter: the details are sorted by place, with nothing lost or drawn twice", () => {
  const { detail, cells } = buildQuarter(true), p = detail.attributes.position;
  expect(cells.reduce((n, c) => n + c.count, 0)).toBe(p.count);
  let next = 0, far = 0;
  for (const c of cells) {
    expect(c.from).toBe(next); next += c.count;
    for (let i = c.from; i < next; i++) if (Math.hypot(p.getX(i) - c.x, p.getZ(i) - c.z) > 13) far++;
  }
  expect(far, "corners far from the middle of their square").toBe(0);
  expect(new Set(cells.flatMap((c) => c.room ?? [])).size).toBe(4);
});

test("quarter: the mansion is skipped only where the houses hide all of it", () => {
  const block = { minX: -50, maxX: 50, minZ: -50.4, maxZ: 36, top: 29 };
  let hidden = 0, wrong = 0;
  for (const l of LANES) for (let x = l.minX + .5; x < l.maxX; x += 2) for (let z = l.minZ + .5; z < l.maxZ; z += 2) {
    if (!hiddenByTown(x, 2.4, z, block)) continue;
    hidden++;
    // Rays to points all over it, each of which has to meet a house.
    for (let k = 0; k < 40; k++) {
      const tx = -50 + (k * 37 % 41) / 41 * 100, ty = 1 + (k * 17 % 29), tz = -50 + (k * 23 % 40) / 40 * 86;
      let met = false;
      for (let s = 0; s < 1 && !met; s += .002) { const px = x + (tx - x) * s, py = 2.4 + (ty - 2.4) * s, pz = z + (tz - z) * s; met = HOUSES.some((h) => !h.over && py < h.h && px > h.minX && px < h.maxX && pz > h.minZ && pz < h.maxZ); }
      if (!met) wrong++;
    }
  }
  expect(wrong).toBe(0);
  expect(hidden).toBeGreaterThan(60);
  expect(hiddenByTown(-20, 2, 172, block)).toBe(false);
});
