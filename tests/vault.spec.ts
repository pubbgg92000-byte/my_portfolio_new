import { PARKED, STANDING_CARS } from "../components/world/street-parking";
import { expect, test } from "@playwright/test";
import { groundHeight, LOW_TOPS, resolvePosition, SURFACE, vaultAhead } from "../components/world/layout";
import { type Env, MOVE, newBody, stepBody } from "../components/world/people-player";

// Pure logic: jumping over the low hedge walls and planters. No browser.
test.skip(({ isMobile }) => !!isMobile, "logic only");

const env: Env = {
  ground: groundHeight, indoor: () => false, blocked: () => false, vault: vaultAhead,
  resolve: (x, z, radius, previous, _reach, feet) => resolvePosition(x, z, radius, previous, undefined, feet),
};
const radius = MOVE.outdoor.radius;
/** Both sides of the middle of a low thing, half a metre off its long side, facing it. */
const sides = [...LOW_TOPS.keys()].flatMap((o) => [-1, 1].map((side) => {
  const alongX = o.maxX - o.minX <= o.maxZ - o.minZ, cx = (o.minX + o.maxX) / 2, cz = (o.minZ + o.maxZ) / 2, off = radius + .5;
  const at = (k: number) => ({ o, dx: alongX ? -side : 0, dz: alongX ? 0 : -side, x: alongX ? (side < 0 ? o.minX - off : o.maxX + off) : cx + k, z: alongX ? cz + k : side < 0 ? o.minZ - off : o.maxZ + off });
  // Where a parked car stands in front of the middle, the nearest place beside it with room to walk up to the wall.
  const room = (s: ReturnType<typeof at>) => !PARKED.some((c) => Math.hypot(c.x - s.x, c.z - s.z) < 3.6), long = Math.max(o.maxX - o.minX, o.maxZ - o.minZ) / 2 - 1;
  for (let k = 0; k < long; k += .5) for (const way of [1, -1]) if (room(at(k * way))) return at(k * way);
  return at(0);
}));
const inside = (o: (typeof sides)[number]["o"], x: number, z: number) => x > o.minX && x < o.maxX && z > o.minZ && z < o.maxZ;
function go(s: (typeof sides)[number], jump: boolean) {
  const b = newBody(s.x, groundHeight(s.x, s.z, 0), s.z, Math.atan2(s.dx, s.dz));
  let clipped = 0;
  for (let i = 0; i < 90; i++) {
    stepBody(b, { dx: s.dx, dz: s.dz, run: false, jump: jump && i === 0 }, 1 / 60, env);
    if (inside(s.o, b.x, b.z)) clipped = Math.max(clipped, LOW_TOPS.get(s.o)! - b.y);
  }
  return { b, clipped, across: (b.x - s.x) * s.dx + (b.z - s.z) * s.dz };
}

test("every low wall and planter with room behind it is cleared by one jump, without the feet passing through it", () => {
  let cleared = 0;
  for (const s of sides) {
    if (!vaultAhead(s.x, s.z, s.dx, s.dz, radius)) continue;
    const { b, clipped, across } = go(s, true), name = `${s.x.toFixed(1)},${s.z.toFixed(1)}`;
    expect(clipped, `${name} feet stay above the top`).toBeLessThan(.02);
    expect(inside(s.o, b.x, b.z), `${name} lands beside it`).toBe(false);
    expect(b.grounded, `${name} lands`).toBe(true);
    expect(across, `${name} gets across`).toBeGreaterThan(1);
    cleared++;
  }
  expect(cleared).toBeGreaterThan(LOW_TOPS.size);
});

test("walking into a low wall without jumping still stops there", () => {
  for (const s of sides) expect(go(s, false).clipped, `${s.x.toFixed(1)},${s.z.toFixed(1)}`).toBe(0);
});

test("nobody is squeezed into the wall behind a parked car", () => {
  const walls = [...LOW_TOPS.keys()];
  // Collected and asserted once: `expect` gets slower the more often a test calls it, and this is every step of every walk.
  const squeezed: string[] = [];
  let pressed = 0;
  for (const car of STANDING_CARS) for (let k = 0; k < 24; k++) {
    // From all round the car, walking at it and then along it towards the wall.
    const angle = (k / 24) * Math.PI * 2, x = car.x + Math.sin(angle) * 4.4, z = car.z + Math.cos(angle) * 4.4, [fx, fz] = resolvePosition(x, z, radius, 0);
    if (Math.hypot(fx - x, fz - z) > .001) continue;
    pressed++;
    const b = newBody(x, groundHeight(x, z, 0), z, 0);
    for (let i = 0; i < 240; i++) {
      const d = i < 120 ? [car.x - b.x, car.z - b.z] : [Math.sign(car.x) * .7, k % 2 ? .7 : -.7], n = Math.hypot(d[0], d[1]) || 1;
      stepBody(b, { dx: d[0] / n, dz: d[1] / n, run: true, jump: false }, 1 / 60, env);
      if (b.y < SURFACE.kerb + .1 && walls.some((o) => inside(o, b.x, b.z))) squeezed.push(`${b.x.toFixed(2)},${b.z.toFixed(2)} in a wall`);
    }
  }
  expect(squeezed).toEqual([]);
  expect(pressed).toBeGreaterThan(100);
});

test("feet stand on the road, the kerb and the pavement as they are drawn", () => {
  expect(groundHeight(0, 90, 0)).toBe(SURFACE.road);
  expect(groundHeight(6, 90, 0)).toBe(SURFACE.kerb);
  expect(groundHeight(11, 43, 0)).toBe(SURFACE.plaza);
});
