import { expect, test } from "@playwright/test";
import { calendarSeason } from "../components/world/climate";
import { computeSky, envState } from "../components/world/env-state";
import { kindOf, windOf } from "../components/world/live-weather";
import { skyHour, sunDay } from "../components/world/sun";

test.beforeEach(({}, info) => test.skip(info.project.name === "mobile", "Logic only"));
/** Length of the day in hours, whatever the time zone of the machine that tests. */
const long = (date: string, lat: number) => { const d = sunDay(new Date(`${date}T12:00:00`), { lat, lon: 0 }); return d.set - d.rise; };

test("the sun rises and sets as the almanac says", () => {
  // Hyderabad on 31 December: 06:45 to 17:52 by Open-Meteo. London in June and December.
  expect(long("2026-12-31", 17.4)).toBeCloseTo(11.12, 1);
  expect(long("2026-06-21", 51.5)).toBeCloseTo(16.64, 1); expect(long("2026-12-21", 51.5)).toBeCloseTo(7.83, 1);
  expect(long("2026-06-21", 75)).toBeLessThan(24); expect(long("2026-12-21", 75)).toBeGreaterThan(1);
  expect(sunDay(new Date("2026-12-21T12:00:00"), { lat: 51.5, lon: 0 }).noon).toBeCloseTo(15.1, 0);
});
test("the sky follows the sun and not the clock", () => {
  const winter = { rise: 8, set: 16, noon: 15 };
  expect(skyHour(8, winter)).toBeCloseTo(6); expect(skyHour(12, winter)).toBeCloseTo(12); expect(skyHour(15.999, winter)).toBeCloseTo(18, 1); expect(skyHour(0, winter)).toBeCloseTo(0); expect(skyHour(20, winter)).toBeCloseTo(21);
  for (let h = 0; h < 24; h += .25) { const v = skyHour(h, winter); expect(v).toBeGreaterThanOrEqual(0); expect(v).toBeLessThan(24); }
  envState.noon = 65.8; computeSky(12, "clear"); const high = envState.sunDir.y; envState.noon = 25; computeSky(12, "clear");
  expect(envState.sunDir.y).toBeLessThan(high - .3); expect(envState.day, "still broad day").toBeGreaterThan(.9);
  envState.cloud = .5; computeSky(12, "cloudy"); expect(envState.overcast).toBeCloseTo(.3); envState.cloud = null; envState.noon = 65.8;
});
test("weather codes, wind and the seasons of both halves of the world", () => {
  expect([0, 1, 2, 3, 45, 51, 65, 71, 77, 80, 85, 95].map(kindOf)).toEqual(["clear", "clear", "cloudy", "cloudy", "cloudy", "rain", "rain", "snow", "snow", "rain", "snow", "rain"]);
  expect(windOf(0)).toBe(.3); expect(windOf(12)).toBe(1); expect(windOf(90)).toBe(3);
  expect(calendarSeason(new Date("2026-12-31T12:00:00"))).toBe("winter"); expect(calendarSeason(new Date("2026-12-31T12:00:00"), true)).toBe("summer");
});
