import { expect, test } from "@playwright/test";
import { poseAt, screenAt } from "../components/site/stage/timeline";

const room = (width: number, height: number) => ({ width, height, still: { x: width * .7, y: height / 2, w: Math.min(width * .56, 820) } });
const PARTS = ["chassis", "plate", "blocks", "glass", "key", "bezel"] as const;

test("each step holds exactly the layers it talks about, and the end is closed and faces the visitor", () => {
  for (let step = 1; step <= 5; step++) {
    const { parts } = poseAt(step, room(1440, 835));
    const inPlace = PARTS.filter((name) => Math.abs(parts[name].y) < .001);
    expect(inPlace, `step ${step}`).toEqual(PARTS.slice(0, step));
  }
  const end = poseAt(6, room(1440, 835));
  expect(end.view.az).toBeCloseTo(0);
  expect(end.view.el).toBeCloseTo(0);
  expect(end.parts.bezel.z - end.parts.chassis.z).toBeLessThan(.5);
});

test("nothing jumps between two close scroll positions", () => {
  let before = poseAt(0, room(1440, 835));
  for (let at = .01; at <= 8; at += .01) {
    const now = poseAt(at, room(1440, 835));
    for (const name of PARTS) {
      // A part may change its place while it is out of sight above the screen.
      if (now.parts[name].y > 6 && before.parts[name].y > 6) continue;
      expect(Math.abs(now.parts[name].y - before.parts[name].y), `${name} at ${at.toFixed(2)}`).toBeLessThan(.6);
      expect(Math.abs(now.parts[name].z - before.parts[name].z), `${name} at ${at.toFixed(2)}`).toBeLessThan(.2);
    }
    expect(Math.abs(now.view.az - before.view.az)).toBeLessThan(2);
    before = now;
  }
});

test("the finished screen never covers the text, from the smallest window that shows it to a very wide one", () => {
  for (const [width, height] of [[861, 560], [1024, 700], [1280, 720], [1440, 835], [1920, 1016], [2560, 1376], [3440, 1376]]) {
    const { view } = poseAt(7, room(width, height));
    const gutter = Math.min(56, Math.max(20, width * .04)), textEnd = Math.max(0, (width - 1440) / 2) + gutter + Math.min(width * .31, 460);
    expect(view.x - view.unit * 1.65, `${width}`).toBeGreaterThan(textEnd);
    expect(view.x + view.unit * 1.65, `${width}`).toBeLessThanOrEqual(width);
  }
});

test("screens take turns and the last one stays", () => {
  expect(screenAt(6, 3)).toMatchObject({ showing: 0, on: 1 });
  expect(screenAt(8, 3)).toMatchObject({ showing: 2, push: 1 });
  expect(screenAt(5.5, 3).on).toBe(0);
});
