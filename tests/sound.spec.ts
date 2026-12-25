import { expect, test } from "@playwright/test";
import { BEACH_RADIUS, PIER, PLAZA } from "@/components/world/layout";
import { TRAIL } from "@/components/world/hills";
import { floorY, ROOMS } from "@/components/world/mansion-rooms";
import { admitVoice, enginePitch, rumbleLevel, squealLevel, stride, whineLevel, type Voice, doppler } from "@/components/world/sound-mix";
import { createSoundStore, DEFAULT_VOLUME, parseSetting, SOUND_KEY } from "@/components/world/sound-store";
import { surfaceAt, type Surface } from "@/components/world/sound-surface";

test.skip(({ isMobile }) => !!isMobile, "logic only");

test("the ground under a foot is named right at twenty places", () => {
  const room = (id: string) => { const r = ROOMS.find((x) => x.id === id); if (!r) throw new Error(id); return r; };
  const centreOf = (id: string) => { const [x0, z0, x1, z1] = room(id).bounds; return { x: (x0 + x1) / 2, z: (z0 + z1) / 2, y: floorY(room(id).floor) + .1 }; };
  const theatre = ROOMS.find((r) => r.theme === "theatre"), foyer = ROOMS.find((r) => r.theme === "foyer" && r.floor === 0);
  const trail = TRAIL[Math.floor(TRAIL.length / 2)];
  const cases: [string, number, number, number, Surface][] = [
    ["plaza centre", PLAZA.x, 0, PLAZA.z, "stone"],
    ["plaza edge", PLAZA.x + 24, 0, PLAZA.z, "stone"],
    ["avenue carriageway", 0, 0, 150, "asphalt"],
    ["avenue second stretch", 3, 0, 200, "asphalt"],
    ["avenue pavement", 8.6, .2, 150, "concrete"],
    ["ring road east", 120, 0, 0, "asphalt"],
    ["ring road north", 0, 0, -112, "asphalt"],
    ["ring road pavement", 120 + 7.5, .2, 0, "concrete"],
    ["beach", 0, 0, -250, "sand"],
    ["beach east", BEACH_RADIUS - 6, 0, 0, "sand"],
    ["pier", PIER.x, .4, PIER.from + 20, "wood"],
    ["pier far end", PIER.x + 1, .4, PIER.to - 4, "wood"],
    ["hill trail", trail.x, trail.y, trail.z, "gravel"],
    ["hill slope", trail.x + 6, 0, trail.z, "grass"],
    ["lawn east of the avenue", 40, 0, 80, "grass"],
    ["lawn by the pond", -60, 0, -10, "grass"],
    ["café square", 92, 0, 192, "stone"],
    ["maker street", 40, 0, 192, "stone"],
  ];
  if (foyer) { const [x0, z0, x1, z1] = foyer.bounds; cases.push(["entrance foyer", (x0 + x1) / 2, 0, (z0 + z1) / 2, "marble"]); }
  if (theatre) { const c = centreOf(theatre.id); cases.push(["theatre", c.x, c.y, c.z, "carpet"]); }
  expect(cases.length).toBeGreaterThanOrEqual(20);
  for (const [name, x, y, z, want] of cases) expect(surfaceAt(x, y, z), name).toBe(want);
});

test("every mansion room has a floor of its own that is one of the indoor sounds", () => {
  const indoor: Surface[] = ["marble", "carpet", "wood"];
  for (const r of ROOMS) { if (r.open && !r.parent) continue; const [x0, z0, x1, z1] = r.bounds; expect(indoor, r.id).toContain(surfaceAt((x0 + x1) / 2, floorY(r.floor) + .1, (z0 + z1) / 2)); }
});

test("feet land every stride: .72 m walking, 1.1 m running, and never while still, flying or driving", () => {
  const count = (speed: number, seconds: number, moving = true) => {
    const state = { distance: 0, left: false };
    let steps = 0;
    for (let t = 0; t < seconds; t += 1 / 60) steps += stride(state, 1 / 60, speed, moving);
    return steps;
  };
  expect(count(1.4, 10)).toBeGreaterThanOrEqual(19);
  expect(count(1.4, 10)).toBeLessThanOrEqual(20);
  expect(count(5, 10)).toBeGreaterThanOrEqual(45);
  expect(count(5, 10)).toBeLessThanOrEqual(46);
  expect(count(0, 10)).toBe(0);
  expect(count(.3, 10)).toBe(0);
  expect(count(5, 10, false)).toBe(0);
  const state = { distance: 0, left: false }, feet: boolean[] = [];
  for (let t = 0; t < 3; t += 1 / 60) if (stride(state, 1 / 60, 1.4, true)) feet.push(state.left);
  feet.forEach((left, i) => expect(left).toBe(i % 2 === 0));
});

test("the voice cap keeps the nearest and refuses the faintest", () => {
  const voices: Voice[] = [], stopped: number[] = [];
  const make = (level: number, group = "step"): Voice => ({ until: 10, level, group, stop: () => { stopped.push(level); } });
  for (const level of [.5, .1, .9, .3]) expect(admitVoice(voices, make(level), 0, 16, 4)).toBe(true);
  // A fifth step: louder than the quietest takes its place; fainter than all is refused.
  expect(admitVoice(voices, make(.05), 0, 16, 4)).toBe(false);
  expect(admitVoice(voices, make(.7), 0, 16, 4)).toBe(true);
  expect(stopped).toEqual([.1]);
  expect(voices.map((v) => v.level).sort()).toEqual([.3, .5, .7, .9]);
  // The overall cap of sixteen drops the quietest of any group; finished voices leave first.
  const all: Voice[] = [];
  for (let i = 0; i < 16; i++) admitVoice(all, make(.2 + i * .01, "car"), 0, 16, 16);
  expect(admitVoice(all, make(.9, "car"), 0, 16, 16)).toBe(true);
  expect(all.length).toBe(16);
  expect(Math.min(...all.map((v) => v.level))).toBeCloseTo(.21);
  expect(admitVoice(all, make(.01, "car"), 11, 16, 16)).toBe(true);
  expect(all.length).toBe(1);
});

test("the motor rises steadily with speed, and the electric one has no idle", () => {
  let last = -1;
  for (let speed = 0; speed <= 40; speed += 1) { const pitch = enginePitch(speed, .5); expect(pitch).toBeGreaterThan(last); last = pitch; }
  expect(enginePitch(-10, 0)).toBe(enginePitch(10, 0));
  expect(whineLevel(0, 0)).toBe(0);
  expect(rumbleLevel(0)).toBe(0);
  expect(whineLevel(15, .5)).toBeGreaterThan(whineLevel(3, .5));
  expect(squealLevel(0, 1, 0)).toBe(0);
  expect(squealLevel(15, 1, 0)).toBeGreaterThan(0);
  expect(squealLevel(2, 0, .9)).toBeGreaterThan(0);
  expect(squealLevel(15, .2, .3)).toBe(0);
});

test("mute and volume are kept, and bad stored data gives the defaults", () => {
  const data = new Map<string, string>();
  const storage = { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => { data.set(k, v); } };
  const first = createSoundStore(() => storage);
  first.setOn(true); first.setVolume(.35);
  expect(JSON.parse(data.get(SOUND_KEY)!)).toEqual({ on: true, volume: .35 });
  const second = createSoundStore(() => storage);
  expect(second.load()).toEqual({ on: true, volume: .35 });
  second.setVolume(5);
  expect(second.get().volume).toBe(1);
  second.setVolume(Number.NaN);
  expect(second.get().volume).toBe(DEFAULT_VOLUME);
  for (const bad of ["{oops", "null", "[]", "42", '{"on":"yes","volume":"loud"}', ""]) expect(parseSetting(bad), bad).toEqual({ on: false, volume: DEFAULT_VOLUME });
  expect(parseSetting("on")).toEqual({ on: true, volume: DEFAULT_VOLUME });
  expect(parseSetting('{"on":true,"volume":-3}')).toEqual({ on: true, volume: 0 });
  // Blocked storage never throws.
  const broken = createSoundStore(() => ({ getItem: () => { throw new Error("blocked"); }, setItem: () => { throw new Error("blocked"); } }));
  expect(() => { broken.load(); broken.setOn(true); }).not.toThrow();
  expect(createSoundStore(() => null).load().on).toBe(false);
});

test("a car coming closer sounds a little higher, one leaving a little lower, and never more than a tone or so", () => {
  expect(doppler(0)).toBe(1);
  expect(doppler(15)).toBeGreaterThan(1.03); expect(doppler(-15)).toBeLessThan(.97);
  for (const v of [-500, -40, 40, 500]) { expect(doppler(v)).toBeGreaterThanOrEqual(.88); expect(doppler(v)).toBeLessThanOrEqual(1.14); }
});
