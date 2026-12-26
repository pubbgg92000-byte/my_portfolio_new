import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "@playwright/test";
import { CONTROLS, HINTS } from "../components/world/controls";
import { parseScreenText } from "../components/world/screen-text";

test.beforeEach(({}, info) => test.skip(info.project.name === "mobile", "Logic only"));

test("every letter key the world listens to is in the list of controls", () => {
  const dir = join(process.cwd(), "components/world");
  const used = new Set<string>();
  // secrets.ts holds the hidden code, which nobody should read in a list.
  for (const file of readdirSync(dir).filter((f) => /\.tsx?$/.test(f) && f !== "secrets.ts")) {
    for (const [, letter] of readFileSync(join(dir, file), "utf8").matchAll(/["']Key([A-Z])["']/g)) used.add(letter);
  }
  const listed = new Set(CONTROLS.flatMap(({ rows }) => rows.flatMap(([keys]) => keys.split(" "))));
  expect(used.size).toBeGreaterThan(8);
  expect([...used].filter((letter) => !listed.has(letter))).toEqual([]);
});

test("the line at the bottom stays short", () => {
  for (const [kind, line] of Object.entries(HINTS)) expect(line.length, kind).toBeLessThan(70);
});

test("texts are shown unless the visitor clearly hid them, whatever the storage holds", () => {
  const all = { hints: true, visitors: true };
  for (const raw of [null, "", "{", "null", "3", "[]", '{"hints":0,"visitors":"no"}']) expect(parseScreenText(raw), String(raw)).toEqual(all);
  expect(parseScreenText('{"hints":false}')).toEqual({ hints: false, visitors: true });
});
