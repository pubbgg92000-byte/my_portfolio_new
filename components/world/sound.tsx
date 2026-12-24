"use client";

// Ambient sound made in code: surf near the coast, wind, birds by day, crickets at night, footsteps.
// Nothing is downloaded. Off until the visitor turns it on, and remembered on this device.
import { useEffect, useRef, useSyncExternalStore } from "react";
import { driveState } from "./drive-state";
import { envState } from "./env-state";
import { insideHall, ISLAND_RADIUS } from "./layout";
import { playerState } from "./player-state";
import { type Toast, TOAST_EVENT } from "./secrets";
import { driveAudio } from "./traffic-drive-physics";

const KEY = "world-sound";
const listeners = new Set<() => void>();
let on = false;
driveAudio.muted = true;

export function setSound(value: boolean) {
  on = value;
  driveAudio.muted = !value;
  try { localStorage.setItem(KEY, value ? "on" : "off"); } catch { /* storage may be blocked */ }
  listeners.forEach((listener) => listener());
}
const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };
export const useSound = () => useSyncExternalStore(subscribe, () => on, () => false);

/** Two seconds of soft noise, looped for surf and wind. */
function noise(context: AudioContext) {
  const buffer = context.createBuffer(1, context.sampleRate * 2, context.sampleRate);
  const data = buffer.getChannelData(0);
  let last = 0;
  for (let i = 0; i < data.length; i++) { last = (last + .04 * (Math.random() * 2 - 1)) / 1.02; data[i] = last * 3; }
  // Blend the ends so the loop has no click.
  const fade = 4000;
  for (let i = 0; i < fade; i++) data[data.length - fade + i] = data[data.length - fade + i] * (1 - i / fade) + data[i] * (i / fade);
  return buffer;
}

export function Ambience({ active }: { active: boolean }) {
  const enabled = useSound();
  const running = useRef(active);
  running.current = active;
  // Restore an earlier choice; browsers keep audio silent until the first click or key anyway.
  useEffect(() => { try { if (localStorage.getItem(KEY) === "on") setSound(true); } catch { /* storage may be blocked */ } }, []);
  useEffect(() => {
    if (!enabled || typeof AudioContext === "undefined") return;
    const context = new AudioContext();
    const master = context.createGain();
    master.gain.value = 0;
    master.connect(context.destination);
    const buffer = noise(context);
    const bed = (frequency: number) => {
      const source = context.createBufferSource(), filter = context.createBiquadFilter(), gain = context.createGain();
      source.buffer = buffer; source.loop = true;
      filter.type = "lowpass"; filter.frequency.value = frequency; gain.gain.value = 0;
      source.connect(filter).connect(gain).connect(master); source.start();
      return gain.gain;
    };
    const surf = bed(900), wind = bed(320);
    const chirp = (from: number, to: number, length: number, volume: number, at = 0) => {
      const oscillator = context.createOscillator(), gain = context.createGain(), start = context.currentTime + at;
      oscillator.frequency.setValueAtTime(from, start);
      oscillator.frequency.exponentialRampToValueAtTime(to, start + length);
      gain.gain.setValueAtTime(0, start);
      gain.gain.linearRampToValueAtTime(volume, start + length * .25);
      gain.gain.linearRampToValueAtTime(0, start + length);
      oscillator.connect(gain).connect(master); oscillator.start(start); oscillator.stop(start + length + .05);
    };
    const step = (indoors: boolean) => {
      const source = context.createBufferSource(), filter = context.createBiquadFilter(), gain = context.createGain(), now = context.currentTime;
      source.buffer = buffer;
      filter.type = "bandpass"; filter.frequency.value = (indoors ? 900 : 480) * (.9 + Math.random() * .2); filter.Q.value = .8;
      gain.gain.setValueAtTime(indoors ? 1.6 : 1.3, now); gain.gain.exponentialRampToValueAtTime(.001, now + (indoors ? .13 : .1));
      source.connect(filter).connect(gain).connect(master); source.start(now, Math.random() * 1.5, .16);
    };
    const secret = (event: Event) => {
      const kind = (event as CustomEvent<Toast>).detail.sound;
      if (kind === "star") [784, 988, 1175, 1568].forEach((f, i) => chirp(f, f * 1.002, i === 3 ? .7 : .22, .16, i * .11));
      if (kind !== "purr") return;
      // A purr is a low buzz that swells with each breath.
      const buzz = context.createOscillator(), filter = context.createBiquadFilter(), gain = context.createGain(), now = context.currentTime;
      buzz.type = "sawtooth"; buzz.frequency.value = 27;
      filter.type = "lowpass"; filter.frequency.value = 260;
      gain.gain.setValueAtTime(0, now);
      for (let i = 0; i < 3; i++) { gain.gain.linearRampToValueAtTime(.4, now + i * .75 + .35); gain.gain.linearRampToValueAtTime(.08, now + i * .75 + .72); }
      gain.gain.linearRampToValueAtTime(0, now + 2.4);
      buzz.connect(filter).connect(gain).connect(master); buzz.start(now); buzz.stop(now + 2.5);
    };
    window.addEventListener(TOAST_EVENT, secret);
    const resume = () => { if (running.current && context.state === "suspended") void context.resume(); };
    window.addEventListener("pointerdown", resume);
    window.addEventListener("keydown", resume);
    let walked = 0, call = 2, last = performance.now();
    const timer = window.setInterval(() => {
      const now = performance.now(), dt = Math.min(.2, (now - last) / 1000), t = context.currentTime;
      last = now;
      master.gain.setTargetAtTime(running.current ? .5 : 0, t, .3);
      if (!running.current || context.state !== "running") return;
      const x = driveState.active ? driveState.x : playerState.x, z = driveState.active ? driveState.z : playerState.z;
      const indoors = insideHall(x, z, driveState.active ? 0 : playerState.y), open = indoors ? .12 : 1;
      const shore = Math.max(0, 1 - Math.max(0, ISLAND_RADIUS - Math.hypot(x, z)) / 130);
      surf.setTargetAtTime(open * (.05 + shore * .5) * (.7 + .3 * Math.sin(now / 2100)), t, .4);
      wind.setTargetAtTime(open * (.12 + .06 * Math.sin(now / 3700)), t, .6);
      if ((call -= dt) < 0) {
        const night = envState.night > .5;
        call = night ? .9 + Math.random() * 1.6 : 1.5 + Math.random() * 5;
        if (night) for (let i = 0; i < 3; i++) chirp(4300, 4250, .035, .02 * open, i * .06);
        else if (!indoors) { const f = 2200 + Math.random() * 1600; for (let i = 0; i < 2 + Math.random() * 3; i++) chirp(f, f * (1.15 + Math.random() * .3), .09, .035, i * .15); }
      }
      if (!driveState.active && playerState.speed > .4) {
        walked += playerState.speed * dt;
        // Half a gait cycle: one footstep.
        const stride = playerState.speed > 4.8 ? 1.75 : playerState.speed > 1.9 ? 1.18 : .62;
        if (walked > stride) { walked %= stride; step(indoors); }
      }
    }, 60);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener(TOAST_EVENT, secret);
      window.removeEventListener("pointerdown", resume);
      window.removeEventListener("keydown", resume);
      void context.close();
    };
  }, [enabled]);
  return null;
}
