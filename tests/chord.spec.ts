import { expect, test } from "@playwright/test";
import { chord, syncHeld } from "../components/world/chord";

test.beforeEach(({}, info) => test.skip(info.project.name === "mobile", "Logic only"));
const event = (more: Partial<Record<"metaKey" | "ctrlKey" | "altKey" | "shiftKey", boolean>> = {}) => ({ metaKey: false, ctrlKey: false, altKey: false, shiftKey: false, ...more });

test("a screenshot shortcut lets go of every movement key, whichever of its keys comes first", () => {
  const held = new Set(["KeyW", "ShiftLeft"]);
  syncHeld(held, event({ shiftKey: true })); expect([...held]).toEqual(["KeyW", "ShiftLeft"]);
  for (const key of ["metaKey", "ctrlKey", "altKey"] as const) {
    const h = new Set(["KeyW", "ShiftLeft"]); syncHeld(h, event({ shiftKey: true, [key]: true })); expect(h.size, key).toBe(0); expect(chord(event({ [key]: true }))).toBe(true);
  }
});
test("a Shift whose release never came is let go of at the next event, and the other keys stay", () => {
  const held = new Set(["KeyW", "ShiftRight"]); syncHeld(held, event()); expect([...held]).toEqual(["KeyW"]);
});
