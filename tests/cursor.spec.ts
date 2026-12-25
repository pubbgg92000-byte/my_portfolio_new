import { expect, test } from "@playwright/test";
import { lost, ringOver, STILL } from "@/components/world/cursor-state";

test.skip(({ isMobile }) => !!isMobile, "logic only");

test("the mouse ring is whole over the 3D view and only a dot over the page's controls", () => {
  expect(ringOver({ tagName: "CANVAS" })).toBe("view");
  for (const tagName of ["BUTTON", "A", "DIV", "KBD"]) expect(ringOver({ tagName })).toBe("control");
  expect(ringOver(null)).toBe("control");
});

test("it beats when only the keyboard is in use: driving, flying or walking with a still mouse", () => {
  for (const key of ["KeyW", "KeyA", "KeyS", "KeyD", "KeyQ", "KeyE", "ArrowUp", "ArrowLeft", "Space", "ShiftLeft"]) {
    expect(lost(key, STILL + 1), key).toBe(true);
    // The mouse moved a moment ago, so the pointer is in sight.
    expect(lost(key, STILL - 1), key).toBe(false);
  }
  // Keys that do not move anything leave it alone.
  for (const key of ["KeyM", "KeyP", "Escape", "Tab", "Enter", "KeyG"]) expect(lost(key, 60_000), key).toBe(false);
});
