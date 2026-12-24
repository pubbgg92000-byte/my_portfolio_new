import { expect, test } from "@playwright/test";
import { act, ACTIONS, crowdNow, giveWay, hero, LENS, nearestSeat, photo, relax, seatsTaken, standSpot, zoomPhoto } from "../components/world/hero-actions";
import { BENCH_SPOTS, resolvePosition } from "../components/world/layout";

test.beforeEach(() => { relax(); seatsTaken.clear(); hero.jump = false; });

test("every action has its own key and starts what it says", () => {
  const codes = ACTIONS.map((a) => a.code).filter(Boolean);
  expect(new Set(codes).size).toBe(codes.length);
  for (const a of ACTIONS.filter((x) => x.id !== "sit" && x.id !== "jump")) {
    expect(act(a.id, { x: 0, y: 0, z: 0 })).toBe(true);
    expect(hero.gesture).toBe(a.id);
    expect(hero.left).toBeGreaterThan(0);
  }
  relax();
  expect(hero.gesture).toBe("none");
});

test("sitting needs a free bench in reach", () => {
  const [bench] = BENCH_SPOTS;
  expect(act("sit", { x: 500, y: 0, z: 500 })).toBe(false);
  expect(hero.seat).toBeNull();
  expect(nearestSeat(bench.x, bench.z, 6)).toBeNull();
  expect(act("sit", { x: bench.x + 1, y: 0, z: bench.z })).toBe(true);
  expect(hero.seat).toEqual(bench);
  relax();
  seatsTaken.add(hero.seatIndex); seatsTaken.add(0);
  expect(nearestSeat(bench.x, bench.z)?.index).not.toBe(0);
});

test("standing up from any bench leaves room to walk", () => {
  for (const seat of BENCH_SPOTS) {
    const [x, z] = standSpot(seat), [fx, fz] = resolvePosition(x, z);
    expect(Math.hypot(fx - x, fz - z), `${seat.x},${seat.z}`).toBeLessThan(.3);
  }
});

test("photo zoom stays inside the lens limits", () => {
  for (const me of [true, false]) {
    photo.me = me;
    zoomPhoto(100); expect(me ? photo.arm : photo.fov).toBe((me ? LENS.arm : LENS.fov)[0]);
    zoomPhoto(-100); expect(me ? photo.arm : photo.fov).toBe((me ? LENS.arm : LENS.fov)[1]);
  }
});

test("the visitor slides past people instead of running through them", () => {
  crowdNow.people = [{ x: 0, z: 0 }];
  const [x, z] = giveWay(.1, .1);
  expect(Math.hypot(x, z)).toBeCloseTo(.55);
  expect(giveWay(2, 2)).toEqual([2, 2]);
  crowdNow.people = [];
});
