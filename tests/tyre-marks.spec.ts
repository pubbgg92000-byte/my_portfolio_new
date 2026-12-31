import { expect, test } from "@playwright/test";
import { MARKS, TyreMarks } from "../components/world/tyre-marks";

test.skip(({ isMobile }) => !!isMobile, "logic only");

/** Slides both wheels round a bend at 60 frames a second. */
function slide(marks: TyreMarks, seconds: number, slip = 1) {
  for (let t = 0; t < seconds; t += 1 / 60) for (const w of [0, 1] as const) { const a = t * .9, r = 9 + w * 1.6; marks.lay(w, Math.cos(a) * r, .12, Math.sin(a) * r, slip); }
}
const corner = (m: TyreMarks, i: number) => { const p = m.mesh.geometry.attributes.position; return [p.getX(i), p.getZ(i)]; };

test("a mark is one ribbon: every piece begins exactly where the one before it ended", () => {
  const marks = new TyreMarks();
  slide(marks, 2);
  expect(marks.laid).toBeGreaterThan(80);
  // The two wheels take turns.
  for (let k = 2; k < marks.laid; k++) {
    expect(corner(marks, k * 4)).toEqual(corner(marks, (k - 2) * 4 + 2));
    expect(corner(marks, k * 4 + 1)).toEqual(corner(marks, (k - 2) * 4 + 3));
  }
  // It comes in softly.
  const shade = marks.mesh.geometry.attributes.color;
  expect(shade.getW(0)).toBe(0); expect(shade.getW(marks.laid * 4 - 1)).toBeCloseTo(MARKS.dark);
});

test("nothing is drawn before a slide or while rolling, a jump starts a new mark, and the oldest pieces make room", () => {
  const marks = new TyreMarks();
  slide(marks, 1, 0);
  expect(marks.mesh.visible).toBe(false);
  marks.lay(0, 0, .1, 0, 1); marks.lay(0, .3, .1, 0, 1); marks.lay(0, 40, .1, 0, 1);
  expect(marks.laid).toBe(1);
  slide(marks, 30);
  expect(marks.laid).toBeGreaterThan(MARKS.pieces);
  expect(marks.mesh.geometry.drawRange.count).toBe(MARKS.pieces * 6);
});
