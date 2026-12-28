import { expect, test } from "@playwright/test";
import { ShaderLib } from "three";
import { bakeRoomShade, hidden, ROOM_OPEN, SHADE_SIZE, standing } from "../components/world/room-shade";
import { PLACED, propFootprint } from "../components/world/mansion-derive";
import { ROOMS } from "../components/world/mansion-rooms";
import { nearShades, SHADES_MOST, shadesOf } from "../components/world/window-shade";

test.beforeEach(({}, info) => test.skip(info.project.name === "mobile", "Logic only"));

const data = bakeRoomShade(), start = performance.now(); bakeRoomShade(); const took = performance.now() - start;
/** x and z in metres, floor 0 to 2, layer 0 to 2. */
const read = (x: number, z: number, floor = 0, layer = 0) => {
  const i = Math.floor((x + 48) * 4), j = Math.floor((z + 50) * 4), at = (((floor * 3 + layer) * 176 + j) * SHADE_SIZE.w + i) * 4;
  return { side: data[at] / 510, front: data[at + 1] / 510, floor: data[at + 2] > 0, ceiling: data[at + 3] > 0 };
};

test("a corner is darker than the wall beside it, and the middle of a room is clear", () => {
  // Inside a wall that runs north to south only its own side counts, so nothing leaks onto its face.
  expect(read(-47.9, -30)).toMatchObject({ side: .5, front: 0 });
  // The music room: x -48 to -24, z -36 to -24.
  const corner = read(-47.4, -35.6), wall = read(-47.4, -30), middle = read(-36, -30);
  expect(corner.side).toBeGreaterThan(.15); expect(corner.front).toBeGreaterThan(.15);
  expect(wall.side).toBeGreaterThan(.15); expect(wall.front).toBeLessThan(.02);
  expect(middle.side + middle.front).toBeLessThan(.02);
  expect(hidden(0)).toBeLessThanOrEqual(.5); expect(hidden(3)).toBeLessThan(.02);
});

test("a doorway stays clear below, and the wall above it counts", () => {
  const over = standing().filter((r) => r.from > 0);
  expect(over.length).toBeGreaterThan(10);
  const d = over.find((r) => r.floor === 0 && r.from < 5 && r.x1 - r.x0 > 2)!, x = (d.x0 + d.x1) / 2, z = d.z1 + .15;
  if (z < -6.2) expect(read(x, z, 0, 0).front).toBeLessThan(read(x, z, 0, 2).front);
  // A wall in three pieces, left of the door, over it and right of it, hides nothing of its own face.
  expect(read(-41.5, -24.4, 0, 2).side).toBeLessThan(.03); expect(read(-32, -24.4, 0, 2).side).toBeLessThan(.03);
});

test("tall rooms have a floor below and a ceiling above, and nothing in between", () => {
  expect(read(0, -24, 0)).toMatchObject({ floor: true, ceiling: false });
  expect(read(0, -24, 1)).toMatchObject({ floor: false, ceiling: true });
  expect(read(-36, -30, 0)).toMatchObject({ floor: true, ceiling: true });
});

test("a row of bookcases is one case that shades the room but not its own books", () => {
  const cases = shadesOf("library").filter((s) => s.hollow), placed = PLACED.filter((p) => p.room === "library" && p.m === "bookcase");
  expect(cases.length).toBeGreaterThan(0); expect(cases.length).toBeLessThan(placed.length);
  for (const p of placed) {
    const f = propFootprint(p)!;
    expect(cases.some((s) => { const dx = f.x - s.x, dz = f.z - s.z; return Math.abs(dx * s.cos - dz * s.sin) + f.hw < s.hx + .01 && Math.abs(dx * s.sin + dz * s.cos) + f.hd < s.hz + .01; }), `${p.x}, ${p.z}`).toBe(true);
  }
  // The end of a long row is near, though its middle is far.
  const long = cases.reduce((a, b) => (a.hx > b.hx ? a : b)), end = { x: long.x + long.cos * long.hx, z: long.z - long.sin * long.hx };
  expect(nearShades("library", end, SHADES_MOST)[0].hollow).toBe(true);
  for (const room of ROOMS) for (const s of shadesOf(room.id)) if (s.hollow) expect(s.hz, room.id).toBeLessThan(.5);
});

test("the shader fits three.js, and the picture is quick to make", () => {
  for (const hook of ["#include <aomap_fragment>", "#include <emissivemap_fragment>"]) expect(ShaderLib.standard.fragmentShader).toContain(hook);
  expect(ROOM_OPEN).not.toMatch(/NaN|undefined/);
  console.log(`baked in ${took.toFixed(0)} ms`);
  expect(took).toBeLessThan(300);
});
