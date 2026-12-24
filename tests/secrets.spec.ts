import { expect, test } from "@playwright/test";
import { CODE, codeWatcher, panelTitle, STARS, stars } from "../components/world/secrets";

test("secrets: stars are counted once and link to real work", () => {
  expect(new Set(STARS.map((s) => s.id)).size).toBe(STARS.length);
  for (const s of STARS) expect(panelTitle(s.panel), s.id).not.toMatch(/^(project|experiment|details)$/);
  stars.reset();
  for (const [i, s] of STARS.entries()) {
    expect(stars.all()).toBe(false);
    stars.collect(s); stars.collect(s);
    expect(stars.found()).toHaveLength(i + 1);
  }
  expect(stars.all()).toBe(true);
  stars.reset();
});

test("secrets: the key code needs the whole sequence, and works again", () => {
  const typed = codeWatcher();
  expect(["KeyW", ...CODE].map(typed).lastIndexOf(true)).toBe(CODE.length);
  expect(typed("KeyA")).toBe(false);
  expect(CODE.slice(1).map(typed)).not.toContain(true);
  expect(CODE.map(typed).filter(Boolean)).toHaveLength(1);
});
