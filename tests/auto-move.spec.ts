import { expect, test } from "@playwright/test";
import { AutoMove } from "../components/world/auto-move";

test("matching double presses start movement and a stop cannot rearm it", () => {
  for (const source of ["KeyW", "ArrowUp", "mouse", "touch"] as const) {
    const move = new AutoMove();
    expect(move.press(source, 0)).toBe(false);
    expect(move.press(source, 250)).toBe(true);
    expect(move.active).toBe(true);
    expect(move.press("mouse", 300)).toBe(true);
    expect(move.active).toBe(false);
    expect(move.press("mouse", 350)).toBe(false);
  }
});

test("separate gestures, interrupted presses and mixed inputs stay manual", () => {
  const move = new AutoMove();
  expect(move.press("KeyW", 0)).toBe(false);
  expect(move.press("ArrowUp", 100)).toBe(false);
  expect(move.press("ArrowUp", 500)).toBe(false);
  move.reset();
  expect(move.press("ArrowUp", 550)).toBe(false);
  expect(move.press("mouse", 600)).toBe(false);
  expect(move.press("mouse", 700, 20)).toBe(false);
  expect(move.press("touch", 800)).toBe(false);
  expect(move.press("touch", 900, 40)).toBe(false);
  expect(move.press("touch", 1000, 60)).toBe(true);
  move.reset();
  expect(move.active).toBe(false);
});
