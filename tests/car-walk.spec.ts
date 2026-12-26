import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { Aria } from "@/components/world/aria-mind";
import type { RideLike } from "@/components/world/aria-ride";
import { inParkedCar } from "@/components/world/beauty-car-clearance";
import { aroundCar, type CarBox, exitView, passengerSpot, throughCar } from "@/components/world/car-walk";
import { groundHeight, resolvePosition } from "@/components/world/layout";
import { Nav, type Pt3, unpackNav } from "@/components/world/nav";

test.skip(({ isMobile }) => !!isMobile, "logic only");
const nav = new Nav(unpackNav(JSON.parse(readFileSync("public/models/world/navmesh-v1.json", "utf8")))), DT = 1 / 30;
const SIZE = { width: 1.95, length: 4.7 };
const clear = (x: number, z: number) => { const [rx, rz] = resolvePosition(x, z, .4, groundHeight(x, z, 0)); return Math.hypot(rx - x, rz - z) < .01; };
/** Whether a point is inside the bodywork, `by` metres deep. */
const inside = (car: CarBox, x: number, z: number, by = .02) => {
  const s = Math.sin(car.heading), c = Math.cos(car.heading), dx = x - car.x, dz = z - car.z;
  return Math.abs(dx * c - dz * s) < car.width / 2 - by && Math.abs(dx * s + dz * c) < car.length / 2 - by;
};

test("a way through the car goes round its corners, whichever side one comes from", () => {
  for (const heading of [0, .7, Math.PI / 2, -2.4]) {
    const car = { x: 10, z: -4, heading, ...SIZE };
    for (let k = 0; k < 24; k++) {
      const a = k / 24 * Math.PI * 2, from: Pt3 = [10 + Math.sin(a) * 6, 0, -4 + Math.cos(a) * 6], to: Pt3 = [10 - Math.sin(a) * 6, 0, -4 - Math.cos(a) * 6];
      const way = aroundCar(from, [to], car);
      expect(way.length).toBeGreaterThan(1); expect(way[way.length - 1]).toEqual(to);
      [from, ...way].forEach((p, i, all) => { if (i) expect(throughCar(car, all[i - 1], p), `${heading} ${k} leg ${i}`).toBe(false); });
    }
  }
});

test("a clear way, another floor and no car leave the way as it was", () => {
  const car = { x: 0, z: 0, heading: 0, ...SIZE }, way: Pt3[] = [[5, 0, 5], [5, 0, -5]];
  expect(aroundCar([4, 0, 8], way, car)).toEqual(way);
  expect(aroundCar([0, 6, 8], [[0, 6, -8]], car)).toEqual([[0, 6, -8]]);
  expect(aroundCar([0, 0, 8], [[0, 0, -8]], null)).toEqual([[0, 0, -8]]);
});

test("the side against a hedge is not walked", () => {
  const car = { x: 0, z: 0, heading: 0, ...SIZE };
  const way = aroundCar([.2, 0, 6], [[.2, 0, -6]], car, (x) => x < 0);
  expect(way.length).toBeGreaterThan(1);
  for (const p of way.slice(0, -1)) expect(p[0]).toBeLessThan(0);
});

test("getting out, the camera stands behind the visitor and never in the car", () => {
  for (const heading of [0, .7, Math.PI, -2.4]) for (const side of [-1, 1]) {
    const car = { x: 10, z: -4, heading, ...SIZE, y: 0, height: 1.7 }, c = Math.cos(heading), s = Math.sin(heading);
    const x = 10 + side * 1.75 * c, z = -4 - side * 1.75 * s, yaw = exitView(car, x, z);
    for (let arm = 0; arm <= 5; arm += .1) for (const y of [.6, 1.55]) expect(inParkedCar(x + Math.sin(yaw) * arm, y, z + Math.cos(yaw) * arm, .28, car), `${heading} ${side} ${arm}`).toBe(false);
    expect(inParkedCar(10, 1, -4, .28, car)).toBe(true); expect(inParkedCar(10, 2.4, -4, .28, car), "over the roof").toBe(false);
  }
});

/** The bays where she used to walk through the car or could not reach her door. */
const BAYS: [number, number, number][] = [[-6, 80, Math.PI], [-6, 89, Math.PI], [-6, 202.9, Math.PI], [6, 178, 0], [-6, 80, 0], [6, 178, Math.PI]];
test("she gets into the parked car on her feet at every bay, and never through it", () => {
  for (const [cx, cz, heading] of BAYS) {
    const car: CarBox = { x: cx, z: cz, heading, ...SIZE }, spot = passengerSpot(car, clear), y = groundHeight(cx, cz, 0);
    expect(clear(spot.x, spot.z), `bay ${cx},${cz}: she can stand there`).toBe(true);
    // From the road beside the car, and from past either end of it.
    for (const [ox, oz] of [[3, 0], [.4, 4.2], [.4, -4.2]]) {
      const c = Math.cos(heading), s = Math.sin(heading), from = `${ox},${oz}`;
      const aria = new Aria(cx - Math.sign(cx) * ox, y, cz + oz), v = { x: cx - .4 * c, y, z: cz + .4 * s };
      const ride: RideLike = { on: true, seat: { x: cx + .4 * c, y: y + .55, z: cz - .4 * s, yaw: heading, pitch: 0, roll: 0 }, headroom: .95, out: { x: spot.x, z: spot.z }, door: 0, to: null, behind: spot.behind, ready: false };
      aria.car = car;
      const seen = new Set<string>(); let through = 0;
      for (let t = 0; t < 12; t += DT) {
        ride.ready = t > 2.4; ride.door = aria.passenger.boarding === "door" ? 1 : 0;
        aria.passenger.update(DT, { ride, nav, reduced: false, speed: 0, visitor: v });
        seen.add(aria.passenger.phase);
        if (spot.behind && !ride.ready) expect(aria.passenger.phase === "moving" || aria.passenger.phase === "seated", "after the visitor").toBe(false);
        if (!aria.passenger.held) { aria.before(); aria.update(DT); aria.after(DT, nav); if (inside(car, aria.position.x, aria.position.z)) through++; }
      }
      const name = `bay ${cx},${cz} heading ${heading.toFixed(1)} from ${from}`;
      expect(through, `${name}: inside the bodywork`).toBe(0);
      expect(seen.has("late"), `${name}: does not pop into the seat`).toBe(false);
      expect(aria.passenger.phase, name).toBe("seated");
      // And out again, on the same side.
      ride.on = false;
      for (let t = 0; t < 4; t += DT) { ride.door = 1; aria.passenger.update(DT, { ride, nav, reduced: false, speed: 0, visitor: v }); if (aria.passenger.phase === "foot") break; }
      expect(aria.passenger.phase, `${name}: out`).toBe("foot");
      expect(inside(car, aria.position.x, aria.position.z)).toBe(false);
    }
  }
});
