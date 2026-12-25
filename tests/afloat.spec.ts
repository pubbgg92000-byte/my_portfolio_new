import { cameraBlocked } from "../components/world/camera-walls";
import { expect, test } from "@playwright/test";
import { BOAT, boat, clearBoat, getOut, hullCircles, LADDER, moor, MOORING, mustSwim, passingBoats, seaDepth, stepBoat, stepSwim, swim, SWIM_Y } from "../components/world/afloat";
import { SEA_REACH, groundHeight, PIER, resolvePosition, SEA_LEVEL } from "../components/world/layout";
import { MOVE, newBody, stepBody } from "../components/world/people-player";

test.beforeEach(({}, info) => { test.skip(info.project.name === "mobile", "logic only"); moor(boat); boat.aboard = false; Object.assign(swim, { on: false, lie: 0, stroke: 0, climb: -1 }); passingBoats.length = 0; });
const DT = 1 / 60;
const env = { ground: groundHeight, resolve: (x: number, z: number, r: number, y: number) => resolvePosition(x, z, r, y, SEA_REACH), indoor: () => false };
/** The visitor as <Player> steps them: on foot until the water is deep, swimming until it is not. */
function go(b: ReturnType<typeof newBody>, dx: number, dz: number, seconds: number, each?: () => void) {
  for (let t = 0; t < seconds; t += DT) {
    if (swim.on) { if (stepSwim(b, dx, dz, false, DT) === "out") swim.on = false; }
    else { stepBody(b, { dx, dz, run: false, jump: false }, DT, env); if (mustSwim(b)) swim.on = true; }
    each?.();
  }
}

test("wading out ends in swimming, and swimming back in standing, without a jump in height", () => {
  const b = newBody(230, groundHeight(230, 130, 0), 130);
  let last = b.y, step = 0;
  const watch = () => { step = Math.max(step, Math.abs(b.y - last)); last = b.y; };
  go(b, .87, .49, 40, watch);
  expect(swim.on).toBe(true); expect(b.y).toBeCloseTo(SWIM_Y, 1); expect(Math.hypot(b.x, b.z)).toBeGreaterThan(290);
  go(b, -.87, -.49, 60, watch);
  expect(swim.on).toBe(false); expect(b.y).toBeGreaterThan(SEA_LEVEL - .6); expect(step).toBeLessThan(.12);
});

test("from the sea up the ladder, over the rail and onto the deck, with the way to the beach free", () => {
  const b = newBody(-9, SWIM_Y, LADDER.z);
  swim.on = true;
  let through = 0, top = -9;
  go(b, 1, 0, 9, () => { top = Math.max(top, b.y); if (swim.on && swim.climb < 0 && Math.abs(b.x) < 3) through++; });
  expect(through).toBe(0); expect(swim.on).toBe(false); expect(top).toBeGreaterThan(.95); expect(b.y).toBeCloseTo(.4, 1); expect(Math.abs(b.x)).toBeLessThan(3);
  b.x = 0;
  go(b, 0, -1, 25);
  expect(b.z).toBeLessThan(270);
});

test("the camera looks over the open sea, not through the pier's booth", () => {
  expect(cameraBlocked(40, 1.5, 330, .25, 0)).toBe(false);
  expect(cameraBlocked(0, 1.5, 296, .25, .4)).toBe(true);
});

test("nobody swims through the pier, the boat, the island or the edge of the sea", () => {
  const bad = { edge: 0, pier: 0, hull: 0, islet: 0 };
  for (let i = 0; i < 60; i++) {
    const a = i / 60 * Math.PI * 2, b = newBody(Math.sin(a) * 296, SWIM_Y, Math.cos(a) * 296), k = i * 2.4;
    if (Math.abs(b.x) < 4 && b.z > 0 || Math.hypot(b.x + 80, b.z - 318) < 46) continue;
    swim.on = true; swim.climb = -1;
    for (let t = 0; t < 30; t += DT) {
      if (stepSwim(b, Math.sin(k + t / 9), Math.cos(k + t / 9), true, DT) === "out" || swim.climb >= 0) break;
      if (Math.hypot(b.x, b.z) > SEA_REACH + .01) bad.edge++;
      if (Math.abs(b.x) < PIER.width / 2 && b.z > PIER.from && b.z < PIER.to) bad.pier++;
      if (hullCircles(boat).some((c) => Math.hypot(b.x - c.x, b.z - c.z) < c.radius)) bad.hull++;
      if (Math.hypot(b.x + 80, b.z - 318) < 44) bad.islet++;
    }
  }
  expect(bad).toEqual({ edge: 0, pier: 0, hull: 0, islet: 0 });
});

test("the boat lies free of the pier, within reach of its deck", () => {
  const [x, z] = clearBoat(MOORING.x, MOORING.z, MOORING.heading);
  expect(Math.hypot(x - MOORING.x, z - MOORING.z)).toBeLessThan(.01);
  const [px, pz] = resolvePosition(2.8, MOORING.z, MOVE.outdoor.radius, .4);
  expect(Math.hypot(px - MOORING.x, pz - MOORING.z)).toBeLessThan(BOAT.reach);
});

test("the boat goes round the island, keeps to deep water and never jumps", () => {
  boat.aboard = true;
  let fastest = 0, shallow = Infinity;
  for (let t = 0; t < 400; t += DT) {
    const r = Math.hypot(boat.x, boat.z), out = Math.atan2(boat.x, boat.z), want = out - Math.PI / 2 + (380 - r) / 60 * 1;
    const off = Math.atan2(Math.sin(want - boat.heading), Math.cos(want - boat.heading)), ox = boat.x, oz = boat.z;
    stepBoat(boat, 1, Math.max(-1, Math.min(1, -off * 2)), DT);
    fastest = Math.max(fastest, Math.hypot(boat.x - ox, boat.z - oz) / DT); shallow = Math.min(shallow, seaDepth(boat.x, boat.z));
  }
  expect(fastest).toBeGreaterThan(BOAT.top - 1); expect(fastest).toBeLessThan(BOAT.top * 1.4); expect(shallow).toBeGreaterThan(1.1);
});

test("the boat stops against the pier and the shore, and can leave again", () => {
  for (const [x, z, heading] of [[20, 290, -Math.PI / 2], [200, 230, Math.PI + .7], [0, 330, Math.PI]]) {
    Object.assign(boat, { x, z, heading, vx: 0, vz: 0, yawRate: 0 });
    for (let t = 0; t < 14; t += DT) stepBoat(boat, 1, 0, DT);
    expect(boat.speed).toBeLessThan(BOAT.top); expect(seaDepth(boat.x, boat.z)).toBeGreaterThan(1);
    const [cx, cz] = [boat.x, boat.z];
    for (let t = 0; t < 8; t += DT) stepBoat(boat, -1, 0, DT);
    expect(Math.hypot(boat.x - cx, boat.z - cz)).toBeGreaterThan(5);
  }
});

test("getting out leads to the pier, the shallows or the water, always somewhere free", () => {
  expect(getOut(boat).to).toBe("pier");
  const at = getOut(boat), [x, z] = resolvePosition(at.x, at.z, MOVE.outdoor.radius, .4);
  expect(Math.hypot(x - at.x, z - at.z)).toBeLessThan(.01); expect(groundHeight(at.x, at.z, .4)).toBe(.4);
  Object.assign(boat, { x: 200, z: 201 }); expect(getOut(boat).to).toBe("beach");
  expect(seaDepth(getOut(boat).x, getOut(boat).z)).toBeLessThan(1.25);
  Object.assign(boat, { x: 0, z: 360 }); const w = getOut(boat);
  expect(w.to).toBe("water"); for (const c of hullCircles(boat)) expect(Math.hypot(w.x - c.x, w.z - c.z)).toBeGreaterThan(c.radius + .4);
});
