import { expect, test } from "@playwright/test";
import { PLACED } from "../components/world/mansion-derive";
import { floorY, ROOMS, STOREY } from "../components/world/mansion-rooms";
import { BODY, nearShades, personShades, SHADED, SHADES_MOST, shadesOf } from "../components/world/window-shade";

test.beforeEach(({}, info) => test.skip(info.project.name === "mobile", "Logic only"));

test("every shape stands inside its room and on its floor", () => {
  let seen = 0;
  for (const room of ROOMS) for (const s of shadesOf(room.id)) {
    seen++;
    const [x0, z0, x1, z1] = room.bounds, foot = floorY(room.floor);
    expect(s.x > x0 && s.x < x1 && s.z > z0 && s.z < z1, `${room.id} ${s.x}, ${s.z}`).toBe(true);
    expect(s.y - s.hy, room.id).toBeGreaterThan(foot - .05);
    expect(s.y + s.hy, room.id).toBeLessThan(foot + STOREY * (room.storeys ?? 1) + .5);
    expect(Math.min(s.hx, s.hy, s.hz), room.id).toBeGreaterThan(.02);
  }
  expect(seen).toBeGreaterThan(60);
});

test("a sofa is a seat and a back, and only bookcases and wardrobes stand taller", () => {
  const sofa = PLACED.find((p) => p.m === "sofa")!, near = shadesOf(sofa.room).filter((s) => Math.hypot(s.x - sofa.x, s.z - sofa.z) < .6).sort((a, b) => a.y - b.y);
  expect(near.length).toBe(2);
  // The back stands behind the seat: against the way the sofa faces.
  expect((near[1].x - near[0].x) * Math.sin(sofa.rotY) + (near[1].z - near[0].z) * Math.cos(sofa.rotY)).toBeLessThan(-.1);
  for (const room of ROOMS) for (const s of shadesOf(room.id)) if (!s.hollow) expect(s.hy, room.id).toBeLessThan(1.4);
});

test("the shader is never given more shapes than it holds", () => {
  for (const room of ROOMS) expect(nearShades(room.id, { x: 0, z: -20 }, SHADES_MOST - BODY * 2).length).toBeLessThanOrEqual(SHADES_MOST - BODY * 2);
  const [head, , legs] = personShades(1, 3, 2, .5);
  expect(personShades(0, 0, 0, 0)).toHaveLength(BODY);
  expect(head.y + head.hy).toBeCloseTo(3 + 1.77, 2); expect(legs.y - legs.hy).toBeLessThan(3.01);
  expect(SHADED).not.toMatch(/NaN|undefined/);
});
