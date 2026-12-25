import { expect, test } from "@playwright/test";
import { random } from "../components/world/layout";
import { DOORS, PLACED, roomAt, ROOMS, WALLS } from "../components/world/mansion-derive";
import { floorY, STOREY } from "../components/world/mansion-rooms";
import { doorsFacing, inView, roomsInSight } from "../components/world/mansion-sight";

test.beforeEach(({}, info) => test.skip(info.project.name === "mobile", "Logic only"));

type P = { x: number; y: number; z: number };
/** A plain ray: true when it meets no wall, or only their doorways. */
function ray(a: P, b: P) {
  return WALLS.every((w) => {
    const [fl, tl, fa, ta] = w.axis === "x" ? [a.z, b.z, a.x, b.x] : [a.x, b.x, a.z, b.z];
    if ((fl - w.line) * (tl - w.line) >= 0) return true;
    const t = (w.line - fl) / (tl - fl), at = fa + (ta - fa) * t, y = a.y + (b.y - a.y) * t, base = floorY(w.floor);
    if (at < w.a || at > w.b || y > base + STOREY) return true;
    if (y < base) return w.floor > 0; // under the ground floor there is only ground
    return w.doors.some((d) => Math.abs(at - d.c) < d.w / 2);
  });
}

test("furniture that a ray can reach is never hidden, and most of the rest is", () => {
  const next = random(12);
  const wrong: string[] = [];
  let hidden = 0, total = 0;
  for (let n = 0; n < 400; n++) {
    const floor = Math.floor(next() * 3), x = -60 + next() * 120, z = -62 + next() * 90;
    const from = { x, y: floorY(floor) + 1 + next() * 2.5, z };
    for (const p of PLACED) {
      const r = .5 + next(), to = { x: p.x, y: floorY(p.floor) + p.y + .7, z: p.z };
      if (Math.hypot(to.x - x, to.z - z) > 50) continue;
      const shown = inView(from, to, r); total++;
      if (shown) continue;
      hidden++;
      for (let k = 0; k < 12; k++) {
        const a = next() * Math.PI * 2, up = (next() - .5) * 2, q = Math.sqrt(1 - up * up) * r;
if (ray(from, { x: to.x + Math.cos(a) * q, y: to.y + up * r, z: to.z + Math.sin(a) * q })) wrong.push(`${p.m} in ${p.room} from ${x.toFixed(1)},${z.toFixed(1)}`);
      }
    }
  }
  expect(wrong).toEqual([]);
  expect(hidden / total).toBeGreaterThan(.6);
});

test("the inside is drawn from every side of the house with a door, and an open doorway shows what stands behind it", () => {
  for (const d of DOORS.filter((d) => d.to === "out")) {
    const outward = roomAt(d.axis === "x" ? d.c : d.line + 1, d.axis === "x" ? d.line + 1 : d.c, floorY(d.floor)) ? -1 : 1;
    const at = (n: number) => d.axis === "x" ? { x: d.c, y: floorY(d.floor) + 1.7, z: d.line + n * outward } : { x: d.line + n * outward, y: floorY(d.floor) + 1.7, z: d.c };
    const out = at(8), inside = at(-3);
    expect(doorsFacing(out.x, out.z).length, d.room).toBeGreaterThan(0);
    expect(inView(out, inside, .8), d.room).toBe(true);
  }
});

test("no room that a ray can reach is left out, and rooms round the corner are", () => {
  const next = random(5), wrong = new Set<string>();
  let drawn = 0, total = 0;
  for (let n = 0; n < 1500; n++) {
    const floor = Math.floor(next() * 3), from = { x: -60 + next() * 120, y: floorY(floor) + 1.2 + next() * 1.6, z: -62 + next() * 80 };
    const seen = roomsInSight(from);
    for (const r of ROOMS) {
      if (r.open && !r.parent) continue;
      total++;
      if (seen.has(r.id)) { drawn++; continue; }
      const [x0, z0, x1, z1] = r.bounds;
      for (let k = 0; k < 25; k++) {
        const to = { x: x0 + .1 + next() * (x1 - x0 - .2), y: floorY(r.floor) + next() * STOREY * (r.storeys ?? 1), z: z0 + .1 + next() * (z1 - z0 - .2) };
        // Floors and ceilings are not walls; rays through them prove nothing.
        const slab = [1, 2].some((f) => (from.y - floorY(f)) * (to.y - floorY(f)) < 0);
        if (!slab && ray(from, to)) wrong.add(`${r.id} from ${from.x.toFixed(1)},${from.y.toFixed(1)},${from.z.toFixed(1)}`);
      }
    }
  }
  expect([...wrong].slice(0, 8)).toEqual([]);
  expect(drawn / total).toBeLessThan(.35);
});
