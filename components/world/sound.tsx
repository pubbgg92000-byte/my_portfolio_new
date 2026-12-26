"use client";

// Sound made in code: surf near the coast, wind, birds by day, crickets at night; the feet, the cars and the
// traffic come from sound-world.ts. Nothing is downloaded. Off until the visitor turns it on; the switch and the
// volume are remembered on this device (sound-store.ts), and the N key mutes.
import { useEffect, useRef, useSyncExternalStore } from "react";
import { driveState } from "./drive-state";
import { envState } from "./env-state";
import { insideHall, ISLAND_RADIUS } from "./layout";
import { playerState } from "./player-state";
import { type Toast, toast, TOAST_EVENT } from "./secrets";
import { createSoundStore, DEFAULT_VOLUME } from "./sound-store";
import { startWorldSound } from "./sound-world";

export const soundStore = createSoundStore(() => (typeof localStorage === "undefined" ? null : localStorage));
const HINT_KEY = "world-sound-hint";
const OFF = { on: false, volume: DEFAULT_VOLUME };

export const setSound = (value: boolean) => soundStore.setOn(value);
export const setVolume = (value: number) => soundStore.setVolume(value);
export const useSound = () => useSyncExternalStore(soundStore.subscribe, () => soundStore.get().on, () => false);
/** The switch and the volume together, for the HUD control. */
export const useSoundSetting = () => useSyncExternalStore(soundStore.subscribe, soundStore.get, () => OFF);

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
  const audio = useRef<AudioContext | null>(null);
  // Restore an earlier choice; browsers keep audio silent until the first click or key anyway.
  useEffect(() => { soundStore.load(); }, []);
  // Said once on a device, a while after the first visit has begun: there is sound, and it is off.
  useEffect(() => {
    if (!active || soundStore.get().on) return;
    const timer = window.setTimeout(() => {
      try { if (soundStore.get().on || localStorage.getItem(HINT_KEY)) return; localStorage.setItem(HINT_KEY, "1"); } catch { return; }
      toast({ title: "The island has sound", text: matchMedia("(pointer: coarse)").matches ? "It is off. Turn it on in Menu, Settings." : "It is off. Press N to turn it on." });
    }, 20_000);
    return () => window.clearTimeout(timer);
  }, [active]);
  // N mutes and unmutes, unless the visitor is typing.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.code !== "KeyN" || event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      if (target && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName))) return;
      setSound(!soundStore.get().on);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  useEffect(() => {
    if (!enabled || typeof AudioContext === "undefined") return;
    const context = new AudioContext();
    audio.current = context;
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
    const resume = () => { if (running.current && !document.hidden && context.state === "suspended") void context.resume(); };
    window.addEventListener("pointerdown", resume);
    window.addEventListener("keydown", resume);
    // A hidden tab makes no sound at all, and stops the clock.
    const visibility = () => { if (document.hidden) { if (context.state === "running") void context.suspend(); } else resume(); };
    document.addEventListener("visibilitychange", visibility);
    const stopWorld = startWorldSound(context, master, () => running.current);
    let call = 2, last = performance.now();
    const timer = window.setInterval(() => {
      const now = performance.now(), dt = Math.min(.2, (now - last) / 1000), t = context.currentTime;
      last = now;
      master.gain.setTargetAtTime(running.current ? .5 * soundStore.get().volume : 0, t, .3);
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
    }, 60);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener(TOAST_EVENT, secret);
      window.removeEventListener("pointerdown", resume);
      window.removeEventListener("keydown", resume);
      document.removeEventListener("visibilitychange", visibility);
      stopWorld();
      audio.current = null;
      void context.close();
    };
  }, [enabled]);
  // Back in a tab that was hidden: `active` turns true a render after the listener above has run, so the context is woken here.
  // Otherwise the world stayed silent until the next key or click.
  useEffect(() => {
    const context = audio.current;
    if (active && context?.state === "suspended" && !document.hidden) void context.resume();
  }, [active]);
  return null;
}
