import { expect, test } from "@playwright/test";
import { PLACED, propFootprint } from "../components/world/mansion-derive";
import { resolvePosition } from "../components/world/layout";
import { COLOURS, createWardrobe, LOOKS, parseClothes, PIECES, same, WARDROBE, WARDROBE_KEY } from "../components/world/wardrobe";

test.skip(({ isMobile }) => !!isMobile, "logic only");

test("every outfit is made of colours the wardrobe has, and no two are alike", () => {
  for (const look of LOOKS) for (const p of PIECES) expect(COLOURS[p].map(([, c]) => c), `${look.name} ${p}`).toContain(look.clothes[p]);
  LOOKS.forEach((a, i) => LOOKS.slice(i + 1).forEach((b) => expect(same(a.clothes, b.clothes), `${a.name} and ${b.name}`).toBe(false)));
  for (const p of PIECES) { expect(new Set(COLOURS[p].map(([n]) => n)).size).toBe(COLOURS[p].length); expect(new Set(COLOURS[p].map(([, c]) => c)).size).toBe(COLOURS[p].length); }
});

test("what was saved comes back, and nonsense gives the original clothes", () => {
  const kept = new Map<string, string>(), storage = { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => { kept.set(k, v); } };
  const a = createWardrobe(() => storage), b = createWardrobe(() => storage);
  a.put(LOOKS[3].clothes); a.put({ tie: COLOURS.tie[4][1] });
  b.load();
  expect(b.get()).toEqual({ ...LOOKS[3].clothes, tie: COLOURS.tie[4][1] });
  expect(kept.has(WARDROBE_KEY)).toBe(true);
  for (const raw of [null, "", "{", "7", "[]", JSON.stringify({ jacket: "red; }", pattern: "fur" })]) expect(parseClothes(raw)).toEqual(LOOKS[0].clothes);
  const blocked = createWardrobe(() => { throw new Error("blocked"); });
  blocked.load(); blocked.put(LOOKS[1].clothes);
  expect(blocked.get()).toEqual(LOOKS[1].clothes);
});

test("the wardrobe stands against the bedroom wall, and one can stand in front of it", () => {
  const piece = PLACED.find((p) => p.m === "wardrobe")!, foot = propFootprint(piece)!;
  expect(piece.room).toBe("master"); expect(piece.x).toBeCloseTo(WARDROBE.x, 2); expect(piece.z).toBeCloseTo(WARDROBE.z, 2);
  expect(Math.hypot(foot.x - WARDROBE.x, foot.z - WARDROBE.z)).toBeLessThan(.4);
  const [x, z] = WARDROBE.view, [rx, rz] = resolvePosition(x, z, .45, WARDROBE.floor);
  expect(Math.hypot(rx - x, rz - z)).toBeLessThan(.01);
  // Walking at it from the room ends in front of it.
  let at = x;
  for (let i = 0; i < 100; i++) [at] = resolvePosition(at + .05, z, .3, WARDROBE.floor);
  expect(at, "nobody walks into it").toBeLessThan(foot.x - foot.hd - .25);
});
