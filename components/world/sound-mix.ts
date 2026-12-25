// The maths of the sound, without any audio: strides, the voice cap and the motor's curves. Tested in tests/sound.spec.ts.

/* ------------------------------ strides ------------------------------ */
export const WALK_STRIDE = .72;
export const RUN_STRIDE = 1.1;
/** Above this speed (m/s) the visitor runs. */
export const RUN_SPEED = 3.2;
export type Stride = { distance: number; left: boolean };
/**
 * First person has no body, so the feet are timed by the ground covered. Call every frame; the result is how many feet landed
 * (0 or 1). Nothing happens while still, flying, sitting or driving, and the count starts again when the visitor stops.
 */
export function stride(state: Stride, dt: number, speed: number, moving: boolean) {
  if (!moving || speed < .4) { state.distance = 0; return 0; }
  const length = speed >= RUN_SPEED ? RUN_STRIDE : WALK_STRIDE;
  state.distance += speed * dt;
  if (state.distance < length) return 0;
  state.distance %= length;
  state.left = !state.left;
  return 1;
}

/* ------------------------------ voices ------------------------------- */
/** A sound that is playing or about to. `level` is how loud it reaches the listener, so near and strong beat far and faint. */
export type Voice = { until: number; level: number; group: string; stop: () => void };
/**
 * Make room for `voice` among those playing: finished ones leave, then the quietest in its group goes if the group is full and
 * then the quietest overall if all are. Returns false when `voice` is itself the quietest, so it should not start.
 */
export function admitVoice(voices: Voice[], voice: Voice, now: number, max: number, groupMax: number) {
  for (let i = voices.length - 1; i >= 0; i--) if (voices[i].until <= now) voices.splice(i, 1);
  const quietest = (group?: string) => {
    let at = -1;
    for (let i = 0; i < voices.length; i++) if ((!group || voices[i].group === group) && (at < 0 || voices[i].level < voices[at].level)) at = i;
    return at;
  };
  const drop = (at: number) => { voices[at].stop(); voices.splice(at, 1); };
  let inGroup = 0;
  for (const other of voices) if (other.group === voice.group) inGroup++;
  if (inGroup >= groupMax) { const at = quietest(voice.group); if (voices[at].level >= voice.level) return false; drop(at); }
  if (voices.length >= max) { const at = quietest(); if (voices[at].level >= voice.level) return false; drop(at); }
  voices.push(voice);
  return true;
}
/** How loud something reaches the listener at distance `d`, for ranking (the same fall-off the panners use). */
export const reach = (loudness: number, d: number, ref = 2, rolloff = 1.4) => loudness * ref / (ref + rolloff * Math.max(0, d - ref));

/** How much higher (or lower) something sounds that comes closer (or leaves) at `closing` m/s. Kept within a tone or so. */
export const doppler = (closing: number) => Math.max(.88, Math.min(1.14, 343 / (343 - Math.max(-60, Math.min(60, closing)) * 1.6)));

/* ------------------------------ the motor ---------------------------- */
const speedOf = (speed: number) => Math.abs(speed);
/** Engine pitch (Hz): rises steadily with speed, a little more under the pedal. */
export const enginePitch = (speed: number, throttle: number) => 34 + 4.2 * speedOf(speed) + 9 * Math.max(0, throttle);
/** Engine loudness, 0 to 1: it idles, and swells with speed and pedal. */
export const engineLevel = (speed: number, throttle: number) => .22 + .38 * Math.min(1, speedOf(speed) / 22) + .22 * Math.max(0, throttle);
/** Electric whine (Hz): rises with speed. */
export const whinePitch = (speed: number, throttle: number) => 220 + 62 * speedOf(speed) + 90 * Math.max(0, throttle);
/** The whine is silent at rest: an electric car has no idle. */
export const whineLevel = (speed: number, throttle: number) => Math.min(1, speedOf(speed) / 6) * (.18 + .22 * Math.min(1, speedOf(speed) / 24)) + .06 * Math.max(0, throttle) * Math.min(1, speedOf(speed) / 2);
/** Low rumble of an electric car on the road. */
export const rumbleLevel = (speed: number) => Math.min(1, speedOf(speed) / 25) * .35;
/** Tyre hiss and wind, 0 to 1, growing with speed. */
export const tyreLevel = (speed: number) => Math.min(1, (speedOf(speed) / 30) ** 1.4) * .5;
export const windLevel = (speed: number) => Math.min(1, (speedOf(speed) / 32) ** 2) * .45;
/** Brake or slide squeal, 0 to 1. */
export function squealLevel(speed: number, braking: number, slip: number) {
  const fast = Math.min(1, speedOf(speed) / 9);
  const brake = braking > .6 ? (braking - .6) / .4 * fast : 0;
  const slide = slip > .5 ? (slip - .5) / .5 : 0;
  return Math.min(1, Math.max(brake, slide)) * .35;
}
