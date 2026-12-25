import { expect, test } from "@playwright/test";
import { Vector3 } from "three";
import { blockedAt } from "@/components/world/fly-in";
import { groundHeight } from "@/components/world/layout";
import { mulberry32 } from "@/components/world/people-crowd";
import { insideSolid, pushOut, sightBlock, SOLIDS, solidTree } from "@/components/world/solid-bvh";

test.skip(({ isMobile }) => !!isMobile, "logic only");

const RADIUS = .6;
test("a ball that flies into anything solid is put outside it, a full radius away", () => {
  const rnd = mulberry32(11), bvh = solidTree();
  let moved = 0, worst = 0;
  for (let i = 0; i < 6000; i++) {
    // Half of them anywhere over the island, half right at a solid thing.
    const s = SOLIDS[Math.floor(rnd() * SOLIDS.length)], wide = i % 2 === 0;
    const p = wide ? new Vector3((rnd() - .5) * 480, rnd() * 45, (rnd() - .5) * 480)
      : new Vector3(s.minX - 1 + rnd() * (s.maxX - s.minX + 2), Math.max(0, s.y1 - rnd() * 9), s.minZ - 1 + rnd() * (s.maxZ - s.minZ + 2));
    const from = p.clone();
    if (pushOut(p, RADIUS)) moved++;
    expect(insideSolid(p.x, p.y, p.z), `${from.toArray().map((v) => v.toFixed(1))}`).toBe(false);
    // The nearest surface, if there is one within reach at all, is a full radius away.
    expect(bvh.closestPointToPoint(p, undefined, 0, RADIUS)?.distance ?? RADIUS, `${from.toArray().map((v) => v.toFixed(1))} touches`).toBeGreaterThanOrEqual(RADIUS - .001);
    expect(p.y).toBeGreaterThanOrEqual(groundHeight(p.x, p.z, 0) + RADIUS - 1e-6);
    worst = Math.max(worst, p.distanceTo(from));
  }
  expect(moved).toBeGreaterThan(1500);
  // Out by the shortest way: never thrown across the island.
  expect(worst).toBeLessThan(60);
});

test("open air is left alone, and what the flights to a place keep clear of is solid here too", () => {
  const above = new Vector3(0, 12, 40);
  expect(pushOut(above, RADIUS)).toBe(false);
  expect(above.toArray()).toEqual([0, 12, 40]);
  const rnd = mulberry32(5);
  let solid = 0;
  for (let i = 0; i < 4000; i++) {
    const x = (rnd() - .5) * 460, y = 1 + rnd() * 40, z = (rnd() - .5) * 460;
    if (!blockedAt(x, y, z) || y < groundHeight(x, z, 0) + .2) continue;
    solid++;
    expect(pushOut(new Vector3(x, y, z), RADIUS), `${x.toFixed(1)}, ${y.toFixed(1)}, ${z.toFixed(1)}`).toBe(true);
  }
  expect(solid).toBeGreaterThan(200);
});

test("the mansion blocks a line of sight, and the sky above it does not", () => {
  const front = sightBlock(new Vector3(0, 10, 40), new Vector3(0, 10, -30));
  expect(front).not.toBeNull();
  // The front of the house stands near z = 1.
  expect(front!).toBeGreaterThan(36); expect(front!).toBeLessThan(41);
  expect(sightBlock(new Vector3(0, 70, 40), new Vector3(0, 70, -30))).toBeNull();
  expect(sightBlock(new Vector3(0, 10, 40), new Vector3(6, 10, 46))).toBeNull();
});
