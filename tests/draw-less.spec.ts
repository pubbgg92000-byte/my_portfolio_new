import { expect, test } from "@playwright/test";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { BoxGeometry, type BufferGeometry, PerspectiveCamera } from "three";
import { createPatch } from "../components/world/env-grass";
import { buildExterior, type Face, faceInView, sortByFace } from "../components/world/mansion-exterior-geo";
import { createCone } from "../components/world/view-cone";

test.beforeEach(({}, info) => test.skip(info.project.name === "mobile", "Logic only"));

const drawn = (g: BufferGeometry) => Math.min(g.drawRange.count, g.index!.count) / 3;
/** Triangles as sorted lists of positions, so two geometries can be compared whatever their order. */
const triangles = (g: BufferGeometry, count: number) => {
  const p = g.attributes.position, out: string[] = [];
  for (let i = 0; i < count; i += 3) out.push([0, 1, 2].map((k) => { const v = g.index ? g.index.getX(i + k) : i + k; return [p.getX(v), p.getY(v), p.getZ(v)].map((n) => n.toFixed(3)).join(); }).join(" "));
  return out.sort();
};

test("the facade keeps every triangle, and drops the sides that face away", () => {
  const { stone } = buildExterior(), before = triangles(stone, stone.index ? stone.index.count : stone.attributes.position.count);
  const show = sortByFace(stone);
  show(() => true);
  expect(triangles(stone, stone.drawRange.count)).toEqual(before);
  const from = (x: number, y: number, z: number) => { show((f) => faceInView(f, { x, y, z })); return drawn(stone); };
  expect(from(0, 3, 90)).toBeLessThan(before.length * .68);
  expect(from(0, 40, 90), "every side counts from high up").toBe(before.length);
});

test("nothing outside the house is hidden with a side", () => {
  // A fence panel in line with the west wall, but far in front of it.
  const wall = new BoxGeometry(.2, 4, 4).translate(-47.6, 2, -25), fence = new BoxGeometry(.2, 2, 4).translate(-47.6, 1, 66);
  const both = mergeGeometries([wall, fence])!, show = sortByFace(both, wall.index!.count);
  show(() => false);
  expect(drawn(both)).toBe(12);
  show((f: Face) => f === "west");
  expect(drawn(both)).toBe(24);
});

test("grass is drawn in front of the camera only, and thins evenly", () => {
  const camera = new PerspectiveCamera(50, 16 / 9), cone = createCone(), patch = createPatch("grass");
  camera.position.set(33, 2, -71); camera.rotation.set(0, .8, 0); camera.updateMatrixWorld(); cone.aim(camera);
  const full = patch.update(cone, 33, -71, 1), ids = [...(patch.ids.array as Float32Array).slice(0, full)];
  expect(full).toBeGreaterThan(500);
  expect(full).toBeLessThan(2800);
  expect(new Set(ids).size).toBe(full);
  // Every cell whose centre is in the picture is there.
  const size = 4, wrap = (v: number, c: number) => c + (((v - c + 20) % 40) + 40) % 40 - 20, have = new Set(ids.map((i) => Math.floor(i / 50)));
  for (let i = 0; i < 100; i++) {
    const x = wrap((i % 10 + .5) * size, 33), z = wrap((Math.floor(i / 10) + .5) * size, -71);
    const d = Math.hypot(x - 33, z + 71), ahead = ((x - 33) * -Math.sin(.8) + (z + 71) * -Math.cos(.8)) / d;
    if (d < 20 && ahead > Math.cos(.69)) expect(have.has(i), `cell ${i}`).toBe(true);
  }
  expect(patch.update(cone, 33, -71, .5) / full).toBeCloseTo(.5, 2);
});
