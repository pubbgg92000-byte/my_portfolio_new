import { expect, test } from "@playwright/test";
import { ShaderLib } from "three";
import { roomAt, WALLS } from "../components/world/mansion-derive";
import { floorY, ROOMS } from "../components/world/mansion-rooms";
import { inWindowLight, MOST, WINDOW_LIGHT } from "../components/world/window-beam";
import { litPanes, panesOf } from "../components/world/window-light";

test.beforeEach(({}, info) => test.skip(info.project.name === "mobile", "Logic only"));

const west = { x: -.98, y: .2, z: 0 }, front = { x: .1, y: .5, z: .86 };

test("light only comes in by the windows on the side of the sun, nearest first", () => {
  const library = ROOMS.find((r) => r.id === "library")!, [x0, z0, x1, z1] = library.bounds, at = { x: (x0 + x1) / 2, y: floorY(0) + 1.7, z: (z0 + z1) / 2 };
  const evening = litPanes("library", west, at);
  expect(evening.length).toBeGreaterThan(0);
  for (const p of evening) expect([p.axis, p.outward]).toEqual(["z", -1]);
  const far = evening.map((p) => Math.hypot(p.line - at.x, p.c - at.z));
  expect(far).toEqual([...far].sort((a, b) => a - b));
  // From behind the house nothing comes in by the front windows.
  expect(litPanes("library", { ...front, z: -.86, x: 0 }, at).filter((p) => p.axis === "x" && p.outward === 1)).toEqual([]);
});

test("every pane is a real window of an outer wall, and the shader never gets more than it can hold", () => {
  let seen = 0;
  for (const room of ROOMS) {
    const list = panesOf(room.id); seen += list.length;
    for (const p of list) expect(WALLS.some((w) => w.exterior && w.axis === p.axis && w.line === p.line && w.windows.some((o) => o.c === p.c && Math.abs(floorY(w.floor) + o.bottom - p.foot) < .001)), `${room.id} ${p.c}`).toBe(true);
    for (const sun of [west, front]) expect(litPanes(room.id, sun, { x: 0, y: 4, z: -20 }).length).toBeLessThanOrEqual(MOST);
  }
  expect(seen).toBeGreaterThan(40);
});

test("the room a beam falls in is the one the camera stands in", () => {
  expect(roomAt(-36, -15, floorY(0) + 1.7)?.id).toBe("library");
});

test("the light falls on furniture and people as well, wherever three.js keeps its hooks", () => {
  const shader = { vertexShader: ShaderLib.standard.vertexShader, fragmentShader: ShaderLib.standard.fragmentShader, uniforms: {} as Record<string, { value: unknown }> };
  inWindowLight(shader);
  expect(shader.vertexShader).toContain("vBeamAt = (modelMatrix * beamAt).xyz");
  expect(shader.fragmentShader).toContain("windowOpen(vBeamAt)");
  expect(Object.keys(shader.uniforms)).toContain("uWinA");
  expect(WINDOW_LIGHT).not.toMatch(/NaN|undefined/);
});
