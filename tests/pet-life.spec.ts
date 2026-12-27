import { expect, test } from "@playwright/test";
import { Object3D, Vector3 } from "three";
import { bend, DeerLife, DogLife, RIGHT, sightOf, Spring, UP } from "../components/world/pet-life";

test.beforeEach(({}, info) => { test.skip(info.project.name !== "desktop", "Pure maths; once is enough."); });
const DT = 1 / 60;

test("a loose spring swings past its target once or twice and then rests, also on slow frames", () => {
  for (const dt of [1 / 60, 1 / 12]) {
    const s = new Spring(70, 6); let most = 0;
    for (let t = 0; t < 4; t += dt) most = Math.max(most, s.step(1, dt));
    expect(most).toBeGreaterThan(1.1); expect(most).toBeLessThan(1.6);
    expect(s.x).toBeCloseTo(1, 2);
  }
});

test("a dog trots with its head up, sniffs now and then, and turns to a visitor with a wider wag", () => {
  const dog = new DogLife(); let sniffed = 0, wag = 0, happy = 0, lowest = 0;
  for (let t = 0; t < 60; t += DT) { dog.step(DT, 1.05, 0, null); if (dog.nose > .3) sniffed += DT; lowest = Math.max(lowest, dog.nose); if (t > 5 && !dog.sniffing) wag = Math.max(wag, Math.abs(dog.tail[0])); }
  expect(sniffed).toBeGreaterThan(5); expect(sniffed).toBeLessThan(30); expect(lowest).toBeLessThan(1.3);
  for (let t = 0; t < 4; t += DT) { dog.step(DT, 0, 0, { angle: .8, distance: 2 }); happy = Math.max(happy, Math.abs(dog.tail[0])); }
  expect(dog.look).toBeCloseTo(.8, 1); expect(dog.nose).toBeLessThan(.05);
  expect(happy).toBeGreaterThan(wag * 1.4);
});

test("a dog never turns its head further than a dog can", () => {
  const dog = new DogLife(); let most = 0;
  for (let t = 0; t < 20; t += DT) { dog.step(DT, .5, 0, { angle: Math.sin(t * 2) > 0 ? 3 : -3, distance: 1 }); most = Math.max(most, Math.abs(dog.look)); }
  expect(most).toBeLessThan(1.6);
});

test("deer flick each ear by itself and settle, and watch who comes close", () => {
  const deer = new DeerLife(31); let together = 0, apart = 0, most = 0;
  for (let t = 0; t < 60; t += DT) {
    deer.step(DT, true, null, 4.5);
    const [l, r] = deer.ears.map(Math.abs); most = Math.max(most, l, r);
    if (l > .15 && r > .15) together++; else if (l > .15 || r > .15) apart++;
  }
  expect(deer.flicks).toBeGreaterThan(15); expect(most).toBeGreaterThan(.25); expect(most).toBeLessThanOrEqual(.8);
  expect(apart).toBeGreaterThan(together * 2);
  for (let t = 0; t < 4; t += DT) deer.step(DT, false, { angle: -.5, distance: 3 }, 4.5);
  expect(deer.look).toBeCloseTo(-.5, 1);
});

test("left is left, and a bone bends round the animal's own axes whatever way the bone lies", () => {
  // Facing +z, somebody at +x stands on the left.
  expect(sightOf(0, 0, 0, 3, 0).angle).toBeCloseTo(Math.PI / 2, 6);
  const animal = new Object3D(), hip = new Object3D(), bone = new Object3D(), nose = new Object3D();
  animal.rotation.y = 2.1; hip.rotation.set(.4, -.9, 1.3); bone.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), new Vector3(1, 2, 3).normalize());
  animal.add(hip); hip.add(bone); bone.add(nose);
  // A point straight ahead of the animal, tied to the bone.
  animal.updateMatrixWorld(true);
  const tip = () => { animal.updateMatrixWorld(true); return animal.worldToLocal(nose.getWorldPosition(new Vector3())); };
  nose.position.copy(bone.worldToLocal(animal.localToWorld(new Vector3(0, 0, 1))));
  bend(bone, animal, UP, .5); expect(tip().x).toBeCloseTo(Math.sin(.5), 5);
  bend(bone, animal, UP, -.5); bend(bone, animal, RIGHT, .5); expect(tip().y).toBeCloseTo(-Math.sin(.5), 5);
  expect(Math.abs(bone.quaternion.length() - 1)).toBeLessThan(1e-9);
});
