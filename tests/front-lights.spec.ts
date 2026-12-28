import { expect, test } from "@playwright/test";
import { FRONT_LIGHTS } from "../components/world/front-lights";
import { BUILDINGS, pavedHeight } from "../components/world/layout";
import { NORTH_ROWS } from "../components/world/north-row";
import { TERRACES, WALK_TOP } from "../components/world/terrace";

test.beforeEach(({}, info) => test.skip(info.project.name === "mobile", "Logic only"));

test("every town house and every city block lights the ground before it", () => {
  const houses = [...TERRACES, ...NORTH_ROWS].flatMap((t) => t.houses).length, blocks = BUILDINGS.filter((b) => !b.was);
  expect(FRONT_LIGHTS.length).toBeGreaterThan(houses + blocks.length * 2);
  expect(FRONT_LIGHTS.length, "six triangles each, drawn all night").toBeLessThan(220);
  for (const b of blocks) expect(FRONT_LIGHTS.filter((f) => Math.abs(f.x - b.x) < b.width / 2 + .1 && Math.abs(f.z - b.z) < b.depth / 2 + .1).length, `${b.x},${b.z}`).toBeGreaterThan(1);
});

test("the light starts at a wall, lies on the pavement up to its edge, and never inside a building", () => {
  for (const f of FRONT_LIGHTS) {
    const at = (d: number) => [f.x + f.dx * d, f.z + f.dz * d] as const, name = `${f.x.toFixed(1)},${f.z.toFixed(1)}`;
    expect(Math.hypot(f.dx, f.dz)).toBe(1); expect(f.half).toBeGreaterThan(.5); expect(f.edge).toBeLessThanOrEqual(f.depth);
    for (let d = .2; d < f.edge - .1; d += .2) expect(pavedHeight(...at(d)), `${name} at ${d}`).toBeCloseTo(WALK_TOP, 5);
    const [x, z] = at(.5); for (const b of BUILDINGS.filter((o) => o.was)) expect(Math.abs(x - b.x) < b.width / 2 && Math.abs(z - b.z) < b.depth / 2, name).toBe(false);
  }
});
