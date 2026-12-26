import { expect, test } from "@playwright/test";
import { bulbs, lampSpots } from "../components/world/festive";
import { FESTIVE_TREE, GATE, groundHeight, PLANTERS, RANGOLI, SURFACE } from "../components/world/layout";
import { BANNER_RATIO, BANNERS, FLAG, flagPoints } from "../components/world/season-decor";
import { greeting, LOOKS, MOON_DATES, type Theme, themeFor, THEMES } from "../components/world/themes";

const on = (y: number, m: number, d: number) => themeFor(new Date(y, m - 1, d, 12));

test("each festival comes up by itself on its date and leaves again", () => {
  const expected: [number, number, number, Theme | null][] = [
    [2026, 11, 30, null], [2026, 12, 1, "christmas"], [2026, 12, 26, "christmas"], [2026, 12, 27, "newyear"], [2027, 1, 1, "newyear"], [2027, 1, 6, "newyear"], [2027, 1, 7, null],
    [2027, 1, 14, "sankranti"], [2027, 1, 20, null], [2027, 1, 26, "republic"], [2027, 2, 14, null], [2027, 3, 22, "holi"], [2027, 3, 23, "holi"], [2027, 4, 7, "ugadi"],
    [2027, 6, 21, null], [2027, 8, 15, "independence"], [2027, 9, 1, null], [2027, 10, 29, "diwali"], [2027, 11, 5, null], [2028, 10, 17, "diwali"],
  ];
  for (const [y, m, d, theme] of expected) expect(on(y, m, d), `${y}-${m}-${d}`).toBe(theme);
});

test("every festival has one unbroken run in each year of the table", () => {
  for (const year of Object.keys(MOON_DATES.diwali).map(Number)) {
    const runs: (Theme | null)[] = [];
    for (let day = new Date(year, 0, 1, 12); day.getFullYear() === year; day.setDate(day.getDate() + 1)) { const theme = themeFor(day); if (runs.at(-1) !== theme) runs.push(theme); }
    expect(runs.filter(Boolean), String(year)).toEqual(["newyear", "sankranti", "republic", "holi", "ugadi", "independence", "diwali", "christmas", "newyear"]);
  }
});

test("the dates that follow the moon agree with the moon", () => {
  // Mean lunation from the new moon of 6 January 2000, 18:14 UTC. The true moon strays from it by up to 0.6 days.
  const MONTH = 29.530588853, first = Date.UTC(2000, 0, 6, 18, 14) / 86_400_000;
  const age = (y: number, [m, d]: readonly [number, number]) => { const days = Date.UTC(y, m - 1, d, 6, 30) / 86_400_000 - first; return days - Math.floor(days / MONTH) * MONTH; };
  for (const [festival, years] of Object.entries(MOON_DATES)) for (const [year, date] of Object.entries(years)) {
    const target = festival === "holi" ? MONTH / 2 : 0, gap = Math.abs(age(Number(year), date) - target);
    expect(Math.min(gap, MONTH - gap), `${festival} ${year}`).toBeLessThan(2.1);
  }
});

test("greetings name the right year", () => {
  expect(greeting("newyear", new Date(2026, 11, 29))).toBe("Happy New Year 2027");
  expect(greeting("newyear", new Date(2027, 0, 3))).toBe("Happy New Year 2027");
  expect(greeting("diwali", new Date(2027, 9, 29))).toBe("Happy Diwali");
  expect(greeting("christmas", new Date(2026, 11, 25))).toBeNull();
});

test("no festival has more lights than Christmas, and only winter dresses the fir", () => {
  for (const theme of THEMES) for (const light of [false, true]) {
    const list = bulbs(light, LOOKS[theme]);
    expect(list.length, theme).toBeLessThanOrEqual(bulbs(light).length);
    const fir = list.some(({ p: [x, y, z] }) => y > 3 && Math.hypot(x - FESTIVE_TREE.x, z - FESTIVE_TREE.z) < 4);
    expect(fir, theme).toBe(LOOKS[theme].winter);
  }
});

test("flags and banners hang clear of heads and cars, lamps stay on the planters and the pattern lies flat", () => {
  for (const { x, y } of flagPoints()) if (Math.abs(x) < 7) expect(y - FLAG.height).toBeGreaterThan(4.5);
  for (const { y, width } of BANNERS) expect(y - width / BANNER_RATIO / 2).toBeGreaterThan(4.5);
  for (const { x, z } of lampSpots()) expect([FESTIVE_TREE, ...PLANTERS].some((p) => Math.hypot(x - p.x, z - p.z) < p.radius)).toBe(true);
  for (let i = 0; i < 12; i++) expect(groundHeight(RANGOLI.x + Math.cos(i) * RANGOLI.radius, RANGOLI.z + Math.sin(i) * RANGOLI.radius, 0)).toBe(SURFACE.plaza);
  expect(RANGOLI.z).toBeLessThan(GATE.z);
});
