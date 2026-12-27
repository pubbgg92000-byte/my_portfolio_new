import { expect, test } from "@playwright/test";
import { Bone, Group, Quaternion, Skeleton, Vector3 } from "three";
import { groundHeight, PLINTH, soleHeight, STEP_RISERS, STEPS } from "../components/world/layout";
import { FLOOR_BASE, STAIRS, floorY } from "../components/world/mansion-rooms";
import { createFeet } from "../components/world/people-feet";
import { addLagBone, Lag, LAG_BONE } from "../components/world/people-lag";
import { POSED_SITES, pouring } from "../components/world/people-outside";
import { fall } from "../components/world/watering-can";

test.beforeEach(({}, info) => { test.skip(info.project.name !== "desktop", "Pure maths; once is enough."); });
const DT = 1 / 60;

/** As the models are built: a node that no clip moves, named differently on the visitor, then the pelvis. Hips at .92 m, knees slightly bent, ankles at .09 m, feet .2 m apart and one before the other. */
function legs(heading = 0) {
  const root = new Group(), carrier = new Bone(), hips = new Bone(); carrier.name = "Bip01001"; hips.name = "Bip01_Pelvis"; carrier.position.y = .92; root.rotation.y = heading; root.add(carrier); carrier.add(hips);
  for (const [s, x, z] of [["L", .1, .12], ["R", -.1, -.12]] as const) {
    const [thigh, calf, foot] = ["Thigh", "Calf", "Foot"].map((n) => { const b = new Bone(); b.name = `Bip01_${s}_${n}`; return b; });
    thigh.position.set(x, 0, 0); calf.position.set(0, -.415, z / 2 + .06); foot.position.set(0, -.415, z / 2 - .06);
    hips.add(thigh); thigh.add(calf); calf.add(foot);
  }
  root.updateMatrixWorld(true);
  const pose: [Bone, Quaternion][] = []; root.traverse((o) => { if ((o as Bone).isBone) pose.push([o as Bone, o.quaternion.clone()]); });
  // What the mixer does every frame: the turns of the clip again, and nothing for the carrier.
  return { root, clip: () => { for (const [b, p] of pose) b.quaternion.copy(p); }, foot: (s: string) => root.getObjectByName(`Bip01_${s}_Foot`)!.getWorldPosition(new Vector3()) };
}
function stand(ground: (x: number, z: number) => number, heading = 0, on = true) {
  const l = legs(heading), before = [l.foot("L"), l.foot("R")], feet = createFeet(l.root, 1, ground);
  for (let t = 0; t < 1.5; t += DT) { l.clip(); feet.update(DT, on); }
  return { ...l, before, after: [l.foot("L"), l.foot("R")], hips: l.root.getObjectByName("Bip01001")!.position.y };
}

test("on a flat floor the pose of the clip is left alone", () => {
  const { before, after, hips } = stand(() => 0);
  before.forEach((b, i) => expect(b.distanceTo(after[i])).toBeLessThan(1e-6)); expect(hips).toBe(.92);
});

test("each foot stands on its own step, whatever way the body faces, and the knees bend forward", () => {
  for (const heading of [0, 1.1, -2.4]) {
    const ahead = new Vector3(Math.sin(heading), 0, Math.cos(heading));
    // What is under the left foot is 16 cm up; under the right one 8 cm down.
    const { root, before, after, hips } = stand((x, z) => (x * ahead.z - z * ahead.x > 0 ? .16 : -.08), heading);
    expect(after[0].y - before[0].y).toBeCloseTo(.16, 2); expect(after[1].y - before[1].y).toBeCloseTo(-.08, 2);
    for (const i of [0, 1]) expect(Math.hypot(after[i].x - before[i].x, after[i].z - before[i].z)).toBeLessThan(.02);
    expect(hips).toBeCloseTo(.84, 2);
    const knee = root.getObjectByName("Bip01_L_Calf")!.getWorldPosition(new Vector3()), hip = root.getObjectByName("Bip01_L_Thigh")!.getWorldPosition(new Vector3());
    const mid = hip.clone().lerp(after[0], .5); expect(knee.sub(mid).dot(ahead)).toBeGreaterThan(.08);
  }
});

test("a foot rests on the highest thing under it, so the toes never go into a riser and the heel never into the step behind", () => {
  // The left ankle is at .12 and its toe at .39; the right heel at -.18.
  for (const [ground, up] of [[(z: number) => (z > .3 ? .16 : 0), .16], [(z: number) => (z < .08 ? .16 : 0), .16], [(z: number) => (z > .45 ? .16 : 0), 0]] as const) {
    const { before, after } = stand((_, z) => ground(z));
    expect(after[0].y - before[0].y).toBeCloseTo(up, 2);
  }
});

test("the sole lies along a slope, and a drop or a jump is not reached for", () => {
  const l = stand((_, z) => z * .2), tip = l.root.getObjectByName("Bip01_L_Foot")!.getWorldQuaternion(new Quaternion());
  expect(new Vector3(0, 0, 1).applyQuaternion(tip).y).toBeCloseTo(Math.sin(Math.atan(.2)), 1);
  for (const [ground, on] of [[(_: number, z: number) => (z > 0 ? -3 : 0), true], [() => .2, false]] as const) {
    const { before, after } = stand(ground, 0, on);
    before.forEach((b, i) => expect(b.distanceTo(after[i])).toBeLessThan(1e-3));
  }
});

test("the soles rest on the treads that are drawn, never far from the slope the body follows", () => {
  const flights: [string, (t: number) => [number, number, number]][] = [
    ["front", (t) => [6, PLINTH.maxZ + STEPS.front.run * t, 0]], ["carpet", (t) => [0, PLINTH.maxZ + STEPS.front.run * t, 0]],
    ["back", (t) => [2, PLINTH.minZ - STEPS.back.run * t, 0]], ["west", (t) => [PLINTH.minX - STEPS.west.run * t, STEPS.west.at, 0]],
    ...STAIRS.map((st) => [st.id, (t: number) => [st.rect[0] + .5, st.rect[1] + (st.rect[3] - st.rect[1]) * t, floorY(st.floor)]] as [string, (t: number) => [number, number, number]]),
  ];
  for (const [id, at] of flights) {
    const seen = new Set<number>(); let worst = 0;
    for (let t = .002; t < .998; t += .002) {
      const [x, z, floor] = at(t), near = [0, 1.7, 3.4, 5.1].map((up) => groundHeight(x, z, floor + up)), h = id.startsWith("stair") ? near.find((v) => soleHeight(x, z, v) !== v) ?? near[0] : near[0], sole = soleHeight(x, z, h);
      seen.add(+sole.toFixed(3)); worst = Math.max(worst, Math.abs(sole - h));
    }
    expect(worst, id).toBeLessThan(.17); expect(seen.size, `${id}: separate treads`).toBeGreaterThanOrEqual(STEP_RISERS);
  }
  // Off the stairs both agree.
  for (const [x, z, y] of [[0, -20, FLOOR_BASE], [30, 60, 0], [0, 272, .4], [-55, -20, 0]]) expect(soleHeight(x, z, y)).toBe(groundHeight(x, z, y));
});

test("hair and hem trail behind a turn and a start, swing past and come to rest", () => {
  const lag = new Lag(); let heading = 0, least = 9, most = -9, back = 9;
  for (let t = 0; t < 3; t += DT) { lag.step(DT, 0, 0, 0); }
  expect(Math.abs(lag.x) + Math.abs(lag.z)).toBeLessThan(1e-6);
  for (let t = 0; t < .4; t += DT) { heading += 4 * DT; lag.step(DT, heading, 0, 0); least = Math.min(least, lag.x); }
  expect(least).toBeLessThan(-.5);
  for (let t = 0; t < 4; t += DT) { lag.step(DT, heading, 0, 0); most = Math.max(most, lag.x); }
  expect(most).toBeGreaterThan(.1); expect(Math.abs(lag.x)).toBeLessThan(.01);
  for (let t = 0; t < .4; t += DT) { lag.step(DT, heading, Math.min(4, t * 10), 0); back = Math.min(back, lag.z); }
  expect(back).toBeLessThan(-.2); expect(lag.pitch).toBeGreaterThan(0);
  for (let t = 0; t < 20; t += DT) { lag.step(DT, Math.sin(t * 9) * 3, t % 1 > .5 ? 7 : 0, t % 1); expect(Math.max(Math.abs(lag.x), Math.abs(lag.z))).toBeLessThanOrEqual(1.2); expect(Math.abs(lag.roll)).toBeLessThan(.2); }
});

test("the spare bone belongs to one person only and carries the numbers", () => {
  const bones = Array.from({ length: LAG_BONE }, () => new Bone()), one = new Skeleton(bones), other = one.clone(), shared = one.boneInverses.length;
  const trail = addLagBone(one, 1.74); trail(.5, -.25); one.update();
  expect(one.bones.length).toBe(LAG_BONE + 1); expect(other.boneInverses.length).toBe(shared);
  const at = LAG_BONE * 16, m = one.boneMatrices!; expect([m[at], m[at + 12], m[at + 14]].map((v) => +v.toFixed(3))).toEqual([1.74, .5, -.25]);
});

test("the gardener pours, rests and stands clear; water falls as long as it should", () => {
  expect(pouring(0)).toBe(0); expect(pouring(5)).toBe(1); expect(pouring(11)).toBe(0); expect(pouring(13 + 5)).toBe(1);
  expect(fall(.8, 0)).toBeCloseTo(Math.sqrt(1.6 / 9.8), 5); expect(fall(.8, .25)).toBeGreaterThan(fall(.8, 0));
  expect(POSED_SITES.some((s) => s.people.some((p) => p.prop === "can"))).toBe(true);
});
