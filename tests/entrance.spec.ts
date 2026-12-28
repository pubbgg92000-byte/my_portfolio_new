import { expect, test } from "@playwright/test";
import type { BufferGeometry } from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { ENTRANCE_HEDGES, ENTRANCE_TRUNKS, entrance, entranceBlocked, entranceTrunks, FREE_INSIDE, STEM } from "@/components/world/entrance-avenue";
import { bareGeometry, entranceGeometry } from "@/components/world/entrance-avenue-view";
import { buildGrounds, GATE_ORNAMENT, PAVILION } from "@/components/world/gate";
import { BENCH_SPOTS, FESTIVE_TREE, FIXED_CIRCLES, GATE, MARKET_HUTS, OBSTACLES, PLANTERS, PLAZA_LAMPS, resolvePosition } from "@/components/world/layout";

test.skip(({ isMobile }) => !!isMobile, "logic only");

const triangles = (g: BufferGeometry) => (g.index ? g.index.count : g.attributes.position.count) / 3;
/** Vertices of the gold geometry inside a window around a pier face. */
function goldNear(x: number, side: 1 | -1) {
  const p = gold().attributes.position, out: [number, number, number][] = [];
  for (let i = 0; i < p.count; i++) {
    const [vx, vy, vz] = [p.getX(i), p.getY(i), p.getZ(i)];
    if (Math.abs(vx - x) < .9 && vy > 3 && vy < 5.2 && (side > 0 ? vz > GATE.z + .7 : vz < GATE.z - .7)) out.push([vx, vy, vz]);
  }
  return out;
}
const gold = () => mergeGeometries(buildGrounds(false).gold);
const span = (v: number[]) => Math.max(...v) - Math.min(...v);

test("each inner pier carries one raised gold letter on both faces, read as A then R by an arriving visitor", () => {
  const inner = GATE.piers[2];
  // [pier x, face, letter]: from the south A is on the left (west) pier; from the plaza A is on the east pier.
  for (const [x, side, letter] of [[-inner, 1, "A"], [inner, 1, "R"], [inner, -1, "A"], [-inner, -1, "R"]] as const) {
    const v = goldNear(x, side);
    expect(v.length, `${letter} at ${x} face ${side}`).toBeGreaterThan(20);
    const h = span(v.map((p) => p[1])), w = span(v.map((p) => p[0]));
    expect(h).toBeGreaterThan(1.1); expect(h).toBeLessThan(1.4);
    expect(w).toBeGreaterThan(.9); expect(w).toBeLessThan(1.3);
    expect(Math.min(...v.map((p) => p[1]))).toBeGreaterThan(3.2);
    expect(Math.max(...v.map((p) => p[1]))).toBeLessThan(4.9);
    if (letter === "R") {
      // The stem of an R is on the reader's left: the west edge from the south, the east edge from the north. Not mirrored.
      const xs = v.map((p) => p[0]), lo = Math.min(...xs), hi = Math.max(...xs);
      const edge = (from: number, to: number) => { const e = v.filter((p) => p[0] >= from && p[0] <= to); return span(e.map((p) => p[1])); };
      const stem = side > 0 ? edge(lo, lo + .08) : edge(hi - .08, hi), far = side > 0 ? edge(hi - .08, hi) : edge(lo, lo + .08);
      expect(stem).toBeGreaterThan(1.1); expect(far).toBeLessThan(.4);
    }
  }
});

test("nothing but the ornament sits above the middle of the overthrow, and it is an emblem, not a name", () => {
  const p = gold().attributes.position, { halfWidth, minY, maxY } = GATE_ORNAMENT;
  let n = 0;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i);
    if (Math.abs(x) < 5 && y > 8) { n++; expect(Math.abs(x)).toBeLessThanOrEqual(halfWidth); expect(y).toBeGreaterThanOrEqual(minY); expect(y).toBeLessThanOrEqual(maxY); }
  }
  expect(n).toBeGreaterThan(50);
  // The old name was 1.35 m tall and about 7 m wide; the ornament is narrower than any word.
  expect(halfWidth * 2).toBeLessThan(6);
});

test("the rows are symmetrical about the avenue", () => {
  const { trees, screens, hedges } = entrance();
  expect(trees.filter((t) => t.row === "outside").length).toBeGreaterThanOrEqual(6);
  expect(trees.filter((t) => t.row === "inside").length).toBeGreaterThanOrEqual(4);
  for (const t of trees) expect(trees.some((u) => u.x === -t.x && u.z === t.z && u.row === t.row)).toBe(true);
  for (const s of screens) expect(screens.some((u) => u.x === -s.x && u.z0 === s.z0 && u.z1 === s.z1)).toBe(true);
  for (const h of hedges) expect(hedges.some((u) => u.minX === -h.maxX && u.maxX === -h.minX && u.minZ === h.minZ && u.maxZ === h.maxZ)).toBe(true);
  for (const row of ["outside", "inside"] as const) {
    const zs = [...new Set(trees.filter((t) => t.row === row && t.x > 0).map((t) => t.z))].sort((a, b) => a - b);
    for (let i = 0; i + 1 < zs.length; i++) { const gap = zs[i + 1] - zs[i]; if (gap < 9) { expect(gap).toBeGreaterThanOrEqual(6); expect(gap).toBeLessThanOrEqual(8); } }
  }
});

const boxDistance = (b: { minX: number; maxX: number; minZ: number; maxZ: number }, x: number, z: number) => Math.hypot(Math.max(b.minX - x, 0, x - b.maxX), Math.max(b.minZ - z, 0, z - b.maxZ));
const CLEARS = [[], [{ minX: -3, maxX: 3, minZ: 60, maxZ: 80 }], [{ minX: 8, maxX: 11, minZ: 70, maxZ: 100 }, { minX: 12, maxX: 40, minZ: 60, maxZ: 68 }]];
test("no stem or hedge breaks the rules, with and without a clear box", () => {
  for (const clear of CLEARS) {
    const { trees, hedges } = entrance(clear);
    for (const { x, z } of trees) {
      const at = `tree ${x},${z}`;
      expect(Math.abs(x), at).toBeGreaterThan(6.2);
      expect(Math.abs(x) > 6.6 && Math.abs(x) < 13 && Math.abs(z - GATE.z) < 5, `${at} on a footpath`).toBe(false);
      expect(Math.abs(x) < 15.5 && z > 8 && z < 60, `${at} on the walk`).toBe(false);
      expect(z > 8.4 || z < 2, `${at} on the steps`).toBe(true);
      expect(Math.abs(x) < FREE_INSIDE.halfWidth && z > FREE_INSIDE.minZ && z < FREE_INSIDE.maxZ, `${at} in the free 12 m`).toBe(false);
      for (const o of OBSTACLES) expect(boxDistance(o, x, z), `${at} near an obstacle`).toBeGreaterThanOrEqual(1.5);
      // The stems themselves are in the shared list (layout.ts takes them from ENTRANCE_TRUNKS): every other circle keeps its distance.
      for (const c of FIXED_CIRCLES) if (!ENTRANCE_TRUNKS.some((t) => t.x === c.x && t.z === c.z)) expect(Math.hypot(x - c.x, z - c.z) - c.radius, `${at} near a circle`).toBeGreaterThanOrEqual(1.5);
      const keep: [number, number][] = [[PAVILION.at[0], PAVILION.at[2]], [FESTIVE_TREE.x, FESTIVE_TREE.z], ...PLANTERS.map((p): [number, number] => [p.x, p.z]), ...PLAZA_LAMPS.map((p): [number, number] => [p.x, p.z]), ...BENCH_SPOTS.map((p): [number, number] => [p.x, p.z]), ...MARKET_HUTS.map((p): [number, number] => [p.x, p.z])];
      for (const [kx, kz] of keep) expect(Math.hypot(x - kx, z - kz), `${at} near ${kx},${kz}`).toBeGreaterThanOrEqual(4.5);
      for (const b of clear) expect(x + STEM.crown > b.minX && x - STEM.crown < b.maxX && z + STEM.crown > b.minZ && z - STEM.crown < b.maxZ, `${at} inside a clear box`).toBe(false);
    }
    for (const h of hedges) {
      expect(Math.abs(h.minX) >= 14 && Math.abs(h.maxX) >= 14).toBe(true);
      expect(Math.max(Math.abs(h.minX), Math.abs(h.maxX))).toBeLessThanOrEqual(36);
      expect(h.maxZ).toBeLessThan(GATE.z); expect(h.minZ).toBeGreaterThan(GATE.z - 3);
      for (const b of clear) expect(h.maxX > b.minX && h.minX < b.maxX && h.maxZ > b.minZ && h.minZ < b.maxZ).toBe(false);
    }
  }
  expect(entrance().hedges.length).toBe(2);
});

test("the exported colliders are the default rows, and a clear box removes its trees and no others", () => {
  expect(ENTRANCE_TRUNKS).toEqual(entranceTrunks());
  expect(ENTRANCE_HEDGES).toEqual(entrance().hedges);
  const full = entrance().trees.length;
  expect(entrance([{ minX: 8, maxX: 11, minZ: 76, maxZ: 78 }]).trees.length).toBe(full - 1);
  expect(entrance([{ minX: -100, maxX: 100, minZ: -100, maxZ: 300 }]).trees.length).toBe(0);
});

test("a body walks the approach, the side arches and between neighbouring trees without being turned aside", () => {
  const walk = (route: [number, number][]) => {
    let [x, z] = route[0], worst = 0;
    for (const [tx, tz] of route.slice(1)) {
      const n = Math.ceil(Math.hypot(tx - x, tz - z) / .1);
      for (let i = 1; i <= n; i++) {
        const px = x + (tx - x) * i / n, pz = z + (tz - z) * i / n;
        const [rx, rz] = resolvePosition(px, pz, .45);
        const d = Math.hypot(rx - px, rz - pz); if (d > 1e-6 && !worst) console.log("turned at", px.toFixed(2), pz.toFixed(2));
        worst = Math.max(worst, d);
        expect(entranceBlocked(px, pz, .45), `blocked at ${px.toFixed(1)},${pz.toFixed(1)}`).toBe(false);
      }
      [x, z] = [tx, tz];
    }
    return worst;
  };
  // Down the carriageway, through the gate, round the fountain, up to the steps.
  expect(walk([[0, 92], [0, 60], [11, 50], [11, 10]])).toBeLessThan(1e-6);
  for (const k of [-1, 1]) {
    expect(walk([[k * 8.65, 95], [k * 8.65, 62]])).toBeLessThan(1e-6); // the footpath through the side arch, between wall and stems
    expect(walk([[k * 10.3, 74], [k * 8.65, 74]])).toBeLessThan(1e-6); // between two neighbouring trees of the outer row
    expect(walk([[k * 15.6, 29.5], [k * 21.5, 29.5]])).toBeLessThan(1e-6); // between two trees of an inner row
  }
});

test("every stem and hedge is reported blocked, and the gaps are not", () => {
  for (const t of entrance().trees) { expect(entranceBlocked(t.x, t.z, 0)).toBe(true); expect(entranceBlocked(t.x + STEM.radius + .01, t.z, 0)).toBe(false); }
  for (const h of entrance().hedges) { expect(entranceBlocked((h.minX + h.maxX) / 2, (h.minZ + h.maxZ) / 2, 0)).toBe(true); expect(entranceBlocked((h.minX + h.maxX) / 2, h.maxZ + .01, 0)).toBe(false); }
});

test("the drawing stays within three draw calls and the triangle budget", () => {
  for (const [phone, budget] of [[false, 22_000], [true, 9_000]] as const) {
    const e = entrance(), g = entranceGeometry(phone, e), n = e.trees.length;
    const total = triangles(g.stem) * n + triangles(g.crown) * n + triangles(g.fixed);
    expect(total, phone ? "phone" : "desktop").toBeLessThan(budget);
    expect(g.fixed.attributes.color).toBeTruthy();
    // The foliage carries the leaf drawing at one scale on every face; the stems and their grates are plain.
    for (const leafy of [g.crown, g.fixed]) {
      const uv = leafy.attributes.uv, p = leafy.attributes.position;
      expect(uv.count).toBe(p.count);
      for (let i = 0; i < p.count; i += 3) {
        const side = Math.hypot(p.getX(i + 1) - p.getX(i), p.getY(i + 1) - p.getY(i), p.getZ(i + 1) - p.getZ(i)), drawn = Math.hypot(uv.getX(i + 1) - uv.getX(i), uv.getY(i + 1) - uv.getY(i)) * 1.7;
        expect(Math.abs(drawn - side)).toBeLessThan(side * .35 + .02);
      }
    }
    expect(g.stem.attributes.uv).toBeUndefined();
    console.log(phone ? "phone" : "desktop", "triangles", total, "trees", n);
  }
});

test("in winter the bare crowns keep the outline and the budget, and the hedge stays", () => {
  for (const [phone, budget] of [[false, 9_000], [true, 6_000]] as const) {
    const e = entrance(), g = entranceGeometry(phone, e, true), twigs = bareGeometry(e), green = entranceGeometry(phone, { ...e, screens: [] });
    // Stems, twigs and hedge: three draw calls, as in summer.
    expect(triangles(g.stem) * e.trees.length + triangles(twigs) + triangles(g.fixed), phone ? "phone" : "desktop").toBeLessThan(budget);
    expect(triangles(g.fixed)).toBe(triangles(green.fixed));
    twigs.computeBoundingBox(); g.stem.computeBoundingBox();
    const b = twigs.boundingBox!, reach = Math.max(...e.trees.map((t) => Math.abs(t.x))) + STEM.crown;
    expect(b.min.y).toBeGreaterThanOrEqual(STEM.from - 1e-6); expect(b.max.y).toBeLessThanOrEqual(STEM.to + 1e-6);
    expect(Math.max(-b.min.x, b.max.x)).toBeLessThanOrEqual(reach + 1e-6);
    expect(g.stem.boundingBox!.max.y).toBeLessThan(STEM.to); expect(g.stem.boundingBox!.max.x).toBeLessThanOrEqual(STEM.crown);
  }
});
