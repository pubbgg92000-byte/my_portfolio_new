import { expect, test } from "@playwright/test";
import { BEACH_RADIUS, beachHeight, groundHeight, resolveCar, resolvePosition, SEA_LEVEL, WADE_RADIUS } from "../components/world/layout";
import { roomAt } from "../components/world/mansion-derive";
import { aria, MISSION, mission, targetOf } from "../components/world/mission";
import { faceAt } from "../components/world/people-face";
import { INTERACTABLES } from "../components/world/places";

// Logic only: one browser size is enough.
test.beforeEach(({}, info) => { test.skip(info.project.name !== "desktop"); });

test("shore: the sand slopes evenly and the sea is at most waist-deep", () => {
  for (let r = 240; r < WADE_RADIUS; r += .5) expect(Math.abs(beachHeight(r + .5) - beachHeight(r)), `${r}`).toBeLessThan(.06);
  const [x, z] = resolvePosition(-300, 180);
  expect(Math.hypot(x, z)).toBeLessThanOrEqual(WADE_RADIUS + .01);
  const depth = SEA_LEVEL - groundHeight(x, z);
  expect(depth).toBeGreaterThan(.6);
  expect(depth).toBeLessThan(1.1);
});

test("shore: cars stay on dry sand", () => {
  for (let i = 0; i < 24; i++) {
    const a = i / 24 * Math.PI * 2, [x, z] = resolveCar(Math.cos(a) * 275, Math.sin(a) * 275, 1.2);
    if (Math.abs(x) < 6 && z > 0) continue; // the pier
    expect(Math.hypot(x, z), `${i}`).toBeLessThan(BEACH_RADIUS);
  }
});

test("mission: the first step leads to ARIA wherever she stands", () => {
  mission.restart();
  const start = { ...aria };
  Object.assign(aria, { x: -40, y: 0, z: 70 });
  const [x, z] = targetOf(MISSION[0]).position;
  expect(Math.hypot(x + 40, z - 70)).toBeLessThan(4);
  mission.at(start.x, 0, start.z);
  expect(mission.get().step).toBe(0);
  mission.at(-40, 0, 72);
  expect(mission.get().step).toBe(1);
  Object.assign(aria, start); mission.restart();
});

test("face: people blink now and then, and only speakers move their mouth", () => {
  let closed = 0, open = 0;
  for (let i = 0; i < 3000; i++) {
    const quiet = faceAt(i / 100, .3, false, true), speaking = faceAt(i / 100, .3, true, true);
    if (quiet.lids > .5) closed++;
    if (speaking.jaw > .3) open++;
    expect(quiet.jaw).toBe(0);
    for (const v of Object.values(speaking)) { expect(v).toBeGreaterThanOrEqual(0); expect(v).toBeLessThanOrEqual(1); }
  }
  expect(closed / 3000).toBeGreaterThan(.01);
  expect(closed / 3000).toBeLessThan(.08);
  expect(open / 3000).toBeGreaterThan(.2);
  expect(open / 3000).toBeLessThan(.85);
});

test("aircraft: the view from the air is offered beside both", () => {
  const spots = INTERACTABLES.filter((i) => i.panel.kind === "flight");
  expect(spots).toHaveLength(2);
  // Someone walking up to the display must get inside the prompt's reach.
  for (const s of spots) { const [x, z] = resolvePosition(s.x, s.z); expect(Math.hypot(x - s.x, z - s.z)).toBeLessThan(s.reach! - 1); }
});

test("prompts: every exhibit can be opened from the room it hangs in", () => {
  for (const i of INTERACTABLES) if (i.room) expect(roomAt(i.x, i.z, i.floor!)?.id, i.label).toBe(i.room);
});

test("a laugh opens the mouth and narrows the eyes; surprise lifts the brows and does not blink", () => {
  for (let i = 0; i < 600; i++) {
    const laugh = faceAt(i / 60, .3, true, true, "laugh"), wow = faceAt(i / 60, .3, false, true, "surprised");
    expect(laugh.jaw).toBeGreaterThan(.15); expect(laugh.jaw).toBeLessThanOrEqual(1); expect(laugh.lids).toBeGreaterThanOrEqual(.4); expect(laugh.smile).toBeGreaterThan(1);
    expect(wow.lids).toBe(0); expect(wow.brow).toBeGreaterThan(1); expect(wow.jaw).toBeGreaterThan(.3); expect(wow.smile).toBe(0);
  }
});
