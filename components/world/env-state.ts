// Shared environment state: written once per frame by <Lighting>, read by every environment shader.
import { Color, Vector3 } from "three";
import type { Season, Weather } from "./climate";

const smooth = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

export const envState = {
  /** Height of the sun at midday (degrees), share of the sky under cloud (null: as the weather says) and how hard it rains (0 to 1), from the real weather. */
  noon: 65.8, cloud: null as number | null, rainfall: 1,
  hour: 13, weather: "cloudy" as Weather, wetness: 0, snow: 0,
  night: 0, day: 1, golden: 0, blue: 0, overcast: 0, elevation: 1,
  sunDir: new Vector3(0, 1, 0), moonDir: new Vector3(0, -1, 0),
  zenith: new Color("#2a6fd0"), horizon: new Color("#9fc8ec"), sunColor: new Color("#fff4e0"),
  hemiSky: new Color(), hemiGround: new Color(), moonColor: new Color("#9db2f0"),
};

/** Uniform objects shared by every patched world material (one object, updated once per frame). */
export const envUniforms = {
  uWet: { value: 0 }, /** Drops falling now, 0 to 1; the ground stays wet longer. */ uRain: { value: 0 }, uSnow: { value: 0 }, uNight: { value: 0 }, uTime: { value: 0 }, uWind: { value: 1 },
  uSunI: { value: 1 }, uSunDir: { value: new Vector3(0, 1, 0) }, uSunColor: { value: new Color() },
  uZenith: { value: new Color() }, uHorizon: { value: new Color() }, uAmbient: { value: new Color() },
  uCam: { value: new Vector3() }, uMoonDir: { value: new Vector3(0, -1, 0) }, uOvercast: { value: 0 }, uHdr: { value: 6 }, uTimeSky: { value: 0 },
};

const DAY_ZENITH = new Color("#2a6fd0"), DAY_HORIZON = new Color("#a6cdec"), GOLD_ZENITH = new Color("#4c6db0"), GOLD_HORIZON = new Color("#ff9a58");
/** Twenty minutes after sunset: a deep, even blue overhead and a paler one along the horizon. */
const BLUE_ZENITH = new Color("#12367f"), BLUE_HORIZON = new Color("#6d8fce");
const NIGHT_ZENITH = new Color("#0b1634"), NIGHT_HORIZON = new Color("#34457a"), DAY_SUN = new Color("#fff3df"), GOLD_SUN = new Color("#ff9f52");
const GREY = new Color("#8d99a5"), tmp = new Color();
const OVERCAST = { clear: 0, cloudy: .5, rain: .85, snow: .2 } as const;

/** Fills envState for an hour and weather. Pure maths on preallocated objects. */
export function computeSky(hour: number, weather: Weather) {
  const s = envState;
  const a = (hour - 6) / 12 * Math.PI;
  // The lower the sun stands at midday, the further south it goes round and the longer the shadows are.
  s.sunDir.set(Math.cos(a) * .85, Math.sin(a), Math.max(.12, Math.min(2.4, 1 / Math.tan(Math.max(1, s.noon) * Math.PI / 180)))).normalize();
  s.moonDir.set(-Math.cos(a) * .85, -Math.sin(a), -.18).normalize();
  const el = s.sunDir.y;
  s.elevation = el;
  s.day = smooth(-.08, .32, el);
  // The orange goes with the sun; the blue hour follows it.
  s.golden = Math.exp(-Math.pow((el - .07) / .2, 2)) * smooth(-.15, -.02, el);
  s.blue = Math.exp(-Math.pow((el + .135) / .07, 2));
  s.night = 1 - smooth(-.2, -.02, el);
  s.overcast = s.cloud !== null && (weather === "clear" || weather === "cloudy") ? s.cloud * .6 : OVERCAST[weather];
  s.hour = hour; s.weather = weather;
  s.zenith.copy(NIGHT_ZENITH).lerp(DAY_ZENITH, s.day).lerp(GOLD_ZENITH, s.golden * .6).lerp(BLUE_ZENITH, s.blue * .9);
  s.horizon.copy(NIGHT_HORIZON).lerp(DAY_HORIZON, s.day).lerp(GOLD_HORIZON, s.golden * .85).lerp(BLUE_HORIZON, s.blue * .85);
  const oc = s.overcast;
  if (oc > 0) {
    tmp.copy(GREY).multiplyScalar(.12 + .88 * s.day * (weather === "rain" ? .72 : 1));
    tmp.lerp(s.horizon, s.golden * .25);
    s.zenith.lerp(tmp, oc * .85);
    s.horizon.lerp(tmp, oc * .8);
  }
  s.sunColor.copy(DAY_SUN).lerp(GOLD_SUN, s.golden * .9);
  s.hemiSky.copy(s.zenith).lerp(s.horizon, .55).lerp(tmp.set("#fff1e0"), .4 * s.day + .15);
  s.hemiSky.lerp(tmp.set("#93a9ee"), s.night * .7);
  s.hemiGround.set("#5f6b4c").multiplyScalar(.35 + .65 * s.day); s.hemiGround.lerp(tmp.set("#3b4a6e"), s.night * .6);
  // Snow throws the light of the sky back up, so walls and cars are lit blue-white from below and not green.
  if (weather === "snow") s.hemiGround.lerp(tmp.set("#b9c6d6").multiplyScalar(.18 + .82 * s.day), .85);
  return s;
}
export const sunIntensity = () => (.9 + 2.2 * smooth(-.02, .4, envState.elevation)) * (1 - envState.overcast * .6) * (1 - .62 * smooth(.55, .85, envState.overcast)) * smooth(-.07, .02, envState.elevation);
export const moonIntensity = () => 1.25 * envState.night * (1 - envState.overcast * .5);

/** Avenue signal lamps. The vehicles agent calls setAvenueSignal; the poles at the zebra crossing read it. */
export type SignalLamp = "green" | "amber" | "red";
export const signal = { cars: "green" as SignalLamp, walk: false };
export function setAvenueSignal(cars: SignalLamp, walk = cars === "red") { signal.cars = cars; signal.walk = walk; }

/** Current season, published by <Terrain> so scenery outside it (street furniture) follows the menu choice. */
const listeners = new Set<() => void>();
export const seasonStore = {
  value: "summer" as Season,
  set(v: Season) { if (v !== this.value) { this.value = v; listeners.forEach(l => l()); } },
  subscribe(l: () => void) { listeners.add(l); return () => { listeners.delete(l); }; },
  snapshot() { return seasonStore.value; },
};
