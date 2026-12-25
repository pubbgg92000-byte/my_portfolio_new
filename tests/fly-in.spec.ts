import { expect, test } from "@playwright/test";
import { cameraBlocked } from "../components/world/camera-walls";
import { blockedAt, flightAt, planFlight, restingCamera, viewTrack } from "../components/world/fly-in";
import { groundHeight, insideHall, PLACES, resolvePosition } from "../components/world/layout";

test.beforeEach(({}, info) => test.skip(info.project.name === "mobile", "Logic only"));

const env = { ground: groundHeight, resolve: resolvePosition, indoor: insideHall, blocked: cameraBlocked };
const arm = { pivot: 1.55, shoulder: .35, reach: 5, radius: .28, margin: .2 };
const outdoors = PLACES.filter((p) => !p.floor).map((p) => {
  const [x, z] = p.position, floor = groundHeight(x, z, 0);
  return { id: p.id, yaw: p.yaw, pitch: p.pitch ?? -.04, look: [x, floor + 1.55, z] as const, spot: restingCamera(env, arm, x, z, floor, p.yaw, p.pitch ?? -.04).spot };
});

for (const light of [false, true]) test(`every trip between outdoor places has a clear, smooth flight${light ? " on phones" : ""}`, () => {
  const bad = new Set<string>();
  let cuts = 0, trips = 0;
  expect(outdoors.length).toBeGreaterThan(15);
  for (const a of outdoors) for (const b of outdoors) {
    if (a === b) continue;
    const name = `${a.id} to ${b.id}`, f = planFlight(a.spot, b.spot, b.yaw, true, light);
    trips++;
    if (!f) { bad.add(`${name}: none`); continue; }
    if (f.cut) cuts++;
    expect(f.seconds).toBeLessThanOrEqual(3.2);
    const view = viewTrack(f, a, b.look, b), steps = Math.round(f.seconds * 60);
    let before = view(0);
    for (let i = 0; i <= steps; i++) {
      const t = i / steps, at = flightAt(f, t), now = view(t);
      if (t < .985 && blockedAt(...at)) bad.add(`${name}: hits something at ${at.map(Math.round)}`);
      // Never faster than half a turn a second.
      if (Math.abs(now.yaw - before.yaw) * 60 > Math.PI) bad.add(`${name}: spins at ${t.toFixed(2)} (${((now.yaw - before.yaw) * 60).toFixed(1)}/s)`);
      if (Math.abs(now.pitch - before.pitch) * 60 > 2) bad.add(`${name}: nods at ${t.toFixed(2)}`);
      before = now;
    }
    expect(Math.hypot(...flightAt(f, 1).map((v, i) => v - b.spot[i]))).toBeLessThan(.001);
    expect(Math.abs(Math.sin((before.yaw - b.yaw) / 2))).toBeLessThan(.001);
    expect(before.pitch).toBeCloseTo(b.pitch);
  }
  expect([...bad]).toEqual([]);
  expect(cuts / trips, "most trips start where the visitor is").toBeLessThan(.15);
});

test("coming out of the house, the flight starts in the sky by the place", () => {
  for (const b of outdoors) expect(planFlight([0, 5, -20], b.spot, b.yaw, false)?.cut, b.id).toBe(true);
});
