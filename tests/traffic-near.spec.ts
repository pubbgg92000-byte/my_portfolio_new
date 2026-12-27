import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { NEAR, pickFine } from "../components/world/traffic-near";

test.beforeEach(({}, info) => test.skip(info.project.name === "mobile", "Logic only"));
const at = (...far: number[]) => far.map((z) => ({ x: 0, z })), eye = { x: 0, z: 0 };

test("only the two nearest cars get the fine model", () => {
  expect(pickFine(at(20, 5, 60, 12), eye, [false, false, false, false])).toEqual([false, true, false, true]);
  expect(pickFine(at(60, 80), eye, [false, false])).toEqual([false, false]);
  expect(pickFine([], eye, [])).toEqual([]);
});

test("a car at the edge does not flicker between the two", () => {
  const between = (NEAR.in + NEAR.out) / 2;
  expect(pickFine(at(between), eye, [false])).toEqual([false]);
  expect(pickFine(at(between), eye, [true])).toEqual([true]);
  expect(pickFine(at(NEAR.out + .1), eye, [true])).toEqual([false]);
  // A third car hardly nearer does not take the place of one that is fine.
  expect(pickFine(at(10, 15, 14), eye, [true, true, false])).toEqual([true, true, false]);
  expect(pickFine(at(10, 15, 6), eye, [true, true, false])).toEqual([true, false, true]);
});

test("the near models stay light", () => {
  for (const id of ["ev-coupe-suv", "grand-tourer", "saloon", "roadster"]) {
    const file = readFileSync(`public/models/vehicles/${id}-near-v1.glb`), json = JSON.parse(file.subarray(20, 20 + file.readUInt32LE(12)).toString()) as {
      accessors: { count: number }[]; meshes: { primitives: { indices: number }[] }[]; nodes: { name?: string }[];
    };
    const triangles = json.meshes.flatMap((m) => m.primitives).reduce((n, p) => n + json.accessors[p.indices].count / 3, 0);
    expect(triangles, id).toBeGreaterThan(3500); expect(triangles, id).toBeLessThan(6500);
    expect(file.length, id).toBeLessThan(90_000);
    // Traffic turns the wheels by these names.
    for (const wheel of ["wheel_fl", "wheel_fr", "wheel_rl", "wheel_rr"]) expect(json.nodes.some((n) => n.name?.startsWith(wheel)), `${id} ${wheel}`).toBe(true);
  }
});
