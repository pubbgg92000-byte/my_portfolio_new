import type { PartName } from "./model";

/**
 * What the object does while the page scrolls, as plain numbers. No Three.js here, so it can be tested alone.
 * 0 is the hero, 1 to 5 are the five layers, 6 to 8 the finished screen.
 */
export type View = { az: number; el: number; x: number; y: number; unit: number };
export type Room = { width: number; height: number; still: { x: number; y: number; w: number } };
export type Pose = { view: View; parts: Record<PartName, { y: number; z: number }> };

export const clamp = (v: number, low = 0, high = 1) => Math.min(high, Math.max(low, v));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const part = (p: number, from: number, to: number) => clamp((p - from) / (to - from));
const soft = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);
const land = (t: number) => 1 - (1 - t) ** 3;
const leave = (t: number) => t * t * t;

/** From build.py: the open pose of the still picture and the closed one. */
const OPEN: Record<PartName, number> = { chassis: -1.62, plate: -.98, blocks: -.4, glass: .24, key: .74, bezel: 1.3 };
const SHUT: Record<PartName, number> = { chassis: -.2, plate: 0, blocks: .035, glass: .17, key: .1, bezel: .25 };
/** While it is being built, the layers keep some air so each can be seen. */
const BUILT: Record<PartName, number> = { chassis: -.62, plate: -.12, blocks: -.085, glass: .42, key: .36, bezel: 1 };
/** The layer each step puts in, and the order in which the parts leave after the hero. */
const STEP: Record<PartName, number> = { chassis: 1, plate: 2, blocks: 3, glass: 4, key: 5, bezel: 6 };
const HIGH = 7;

/** Camera angles, one per step: enough change to feel the object turn, always from the same side. */
const ANGLES = [[36, 21], [27, 31], [40, 23], [24, 27], [44, 17], [30, 22], [0, 0]] as const;
/** The orthographic width of the still picture, and what it is centred on. */
const STILL_UNITS = 5.35, STILL_CENTRE = { x: .02, y: -.1 };

export function poseAt(at: number, { width, height, still }: Room): Pose {
  const p = clamp(at, 0, 8);
  const parts = {} as Pose["parts"];
  for (const name of Object.keys(STEP) as PartName[]) {
    const step = STEP[name], shut = soft(part(p, 5.25, 5.8));
    if (step === 1) {
      parts[name] = { y: 0, z: mix(mix(OPEN[name], BUILT[name], soft(part(p, .15, .9))), SHUT[name], shut) };
      continue;
    }
    // The front part leaves first.
    const wait = (6 - step) * .055;
    const away = leave(part(p, .06 + wait, .6 + wait));
    const arrive = step === 6 ? 5.08 : step - .8;
    const down = land(part(p, arrive, arrive + .42)), seat = soft(part(p, arrive + .36, arrive + (step === 6 ? .7 : .68)));
    const back = p > arrive - .02;
    parts[name] = back
      ? { y: HIGH * (1 - down), z: mix(mix(BUILT[name] + .75, BUILT[name], seat), SHUT[name], shut) }
      : { y: HIGH * away, z: OPEN[name] };
  }

  const k = Math.min(5, Math.floor(p)), t = p >= 6 ? 1 : soft(part(p - k, k === 5 ? .3 : .12, k === 5 ? .92 : .88));
  const [az0, el0] = ANGLES[k], [az1, el1] = ANGLES[k + 1];
  const az = mix(az0, az1, t), el = mix(el0, el1, t);

  // Hero: exactly where the picture is. Then: right of the text, large. Last: the screen as large as the space allows.
  const heroUnit = still.w / STILL_UNITS;
  const hero = { x: still.x - STILL_CENTRE.x * heroUnit * .81, y: still.y + STILL_CENTRE.y * heroUnit * .93, unit: heroUnit };
  // Measured from the text column, which stops growing at 1440 px, and not from the window.
  const column = Math.min(width, 1440), left = (width - column) / 2, spare = Math.min(left, 160);
  const build = { x: left + column * .675 + spare * .5, y: height * .52, unit: Math.min((column * .56 + spare) / 3.9, height * .8 / 3.1) };
  const unit = Math.min((column * .6 + spare) / 3.3, height * .84 / 2.3);
  const final = { x: left + column * .97 + spare - unit * 1.65, y: height * .5, unit };
  const toBuild = soft(part(p, .1, .9)), toFinal = soft(part(p, 5.3, 5.95));
  const place = (key: "x" | "y" | "unit") => mix(mix(hero[key], build[key], toBuild), final[key], toFinal);
  return { view: { az, el, x: place("x"), y: place("y"), unit: place("unit") }, parts };
}

/** Which screen is on, and how far the next one has pushed it out. */
export function screenAt(at: number, count: number) {
  const turn = clamp((at - 6.1) / 1.6 * (count - 1), 0, count - 1);
  const from = Math.min(count - 2, Math.floor(turn));
  const push = soft(part(turn - from, .3, .75));
  return { from, to: from + 1, push, on: soft(part(at, 5.72, 5.98)), showing: push > .5 ? from + 1 : from };
}
