import { expect, test } from "@playwright/test";
import "../components/world/car-route"; // cuts the parking bays out of the pavement
import { coastLine, onCoastRoad } from "../components/world/coast-road";
import { CROSSING, pavedHeight, SURFACE } from "../components/world/layout";
import { lampHeads, streetLamps } from "../components/world/env-lamps";
import { QUARTER } from "../components/world/quarter";
import { carLights, shines, signalLights, WET_SHINE } from "../components/world/wet-lights";

test.beforeEach(({}, info) => test.skip(info.project.name === "mobile", "Logic only"));

type Light = { x: number; z: number; tall: number; r: number; g: number };
const collect = (run: (put: Parameters<typeof carLights>[3]) => void) => { const out: Light[] = []; run((x, _y, z, tall, r, g) => out.push({ x, z, tall, r, g })); return out; };
const car = { x: 10, z: 20, heading: Math.PI / 2, width: 1.8, length: 4.4, brake: 0, lit: true };

test("a wet lawn mirrors no lamp, and the roads and squares do", () => {
  // Paved as well, but drawn by the quarter and unknown to `pavedHeight`.
  const { street } = QUARTER, onLanternStreet = (x: number, z: number) => x > street.to && x < street.from && Math.abs(z - street.z) < street.half;
  let grass = 0, checked = 0;
  for (let x = -130; x <= 130; x += 2.5) for (let z = -122; z <= 238; z += 2.5) {
    // Half a metre in from every edge, the ground that shines has to be paved.
    if (shines(x, z) < .5) continue;
    checked++;
    if (pavedHeight(x, z) < SURFACE.footpath && !(Math.abs(x) < 42 && z < 17) && !onLanternStreet(x, z) && !onCoastRoad(x, z)) grass++;
  }
  expect(checked).toBeGreaterThan(1000);
  expect(grass / checked, "share of it that is lawn: the corners beside the avenue").toBeLessThan(.01);
  for (const [x, z] of [[66, 84], [60, -70], [-40, 90], [40, 140]]) expect(shines(x, z), `lawn at ${x}, ${z}`).toBeLessThan(0);
  for (const [x, z] of [[0, 100], [0, 200], [120, 0], [0, -112], [0, 30], [50, 192], [-50, 172]]) expect(shines(x, z), `paving at ${x}, ${z}`).toBeGreaterThan(1);
  expect(WET_SHINE).not.toMatch(/NaN|undefined/);
  // The coast road all the way round, and neither side of it (in the south the avenue crosses it and a square touches it).
  for (const [x, z] of coastLine(3)) expect(shines(x, z), `coast road at ${x}, ${z}`).toBeGreaterThan(2);
  for (const side of [-9, 9]) for (const [x, z] of coastLine(3, side)) if (z < 120) expect(shines(x, z), `beside it at ${x}, ${z}`).toBeLessThan(0);
});

test("a car shows white from the front and red from behind", () => {
  const front = collect((put) => carLights(car, { x: 40, z: 20 }, .1, put)), back = collect((put) => carLights(car, { x: -20, z: 20 }, .1, put));
  expect(front).toHaveLength(2); expect(back).toHaveLength(2);
  for (const l of front) { expect(l.x).toBeCloseTo(12.2, 5); expect(l.g).toBeGreaterThan(.5); }
  for (const l of back) { expect(l.x).toBeCloseTo(7.8, 5); expect(l.g).toBeLessThan(l.r * .1); }
  expect(Math.abs(front[0].z - front[1].z)).toBeCloseTo(1.2, 5);
  expect(collect((put) => carLights(car, { x: 10, z: 60 }, .1, put)), "from the side").toHaveLength(0);
});

test("by day only the brakes show", () => {
  const day = { ...car, lit: false };
  expect(collect((put) => carLights(day, { x: -20, z: 20 }, .1, put))).toHaveLength(0);
  expect(collect((put) => carLights({ ...day, brake: 1 }, { x: -20, z: 20 }, .1, put))).toHaveLength(2);
});

test("only the signals that look at the visitor show, in the colour that is on", () => {
  const red = collect((put) => signalLights("red", { x: 0, z: 120 }, .1, put)), green = collect((put) => signalLights("green", { x: 0, z: 80 }, .1, put));
  expect(red).toHaveLength(2); expect(green).toHaveLength(2);
  for (const l of red) { expect(l.z).toBeGreaterThan(CROSSING.stopSouth); expect(l.r).toBeGreaterThan(l.g); }
  for (const l of green) { expect(l.z).toBeLessThan(CROSSING.stopNorth); expect(l.g).toBeGreaterThan(l.r); }
  expect(red[0].tall).toBeGreaterThan(green[0].tall);
});

test("the lamps on the divider of the ring road reach over the lanes on both sides", () => {
  const double = streetLamps().filter((l) => l.double);
  expect(double.length).toBeGreaterThan(10);
  for (const l of double) for (const head of lampHeads(l)) expect(pavedHeight(head.x, head.z), `lamp at ${l.x.toFixed(0)}, ${l.z.toFixed(0)}`).toBe(SURFACE.road);
});
