// Every sound the visitor makes or hears nearby, made from noise and oscillators. Nothing is downloaded.
// One-shots (a foot, a door, a horn) are built when they happen; the motors are built once and only their settings move.
import { RECIPES, type Surface } from "./sound-surface";

/** Two seconds of white noise, made once and shared. */
export function whiteNoise(context: BaseAudioContext) {
  const buffer = context.createBuffer(1, context.sampleRate * 2, context.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  return buffer;
}

export type Synth = ReturnType<typeof createSynth>;
/** `out` is where own sounds go; spatial ones get a panner in front of `out`. */
export function createSynth(context: AudioContext, out: AudioNode) {
  const noise = whiteNoise(context);

  /** Something heard from a place: a panner with a roll-off. Returns where to connect, and the node to stop with. */
  function placed(x: number, y: number, z: number, ref = 2) {
    const panner = new PannerNode(context, { panningModel: "equalpower", distanceModel: "inverse", refDistance: ref, rolloffFactor: 1.4, maxDistance: 80, positionX: x, positionY: y, positionZ: z });
    panner.connect(out);
    return panner;
  }
  const burst = (to: AudioNode, at: number, length: number) => {
    const source = context.createBufferSource();
    source.buffer = noise;
    source.start(at, Math.random() * 1.5, length);
    source.connect(to);
    return source;
  };
  /** A low sine that falls: the weight in a footfall, a thump. */
  const knock = (to: AudioNode, at: number, from: number, length: number, level: number) => {
    const oscillator = context.createOscillator(), gain = context.createGain();
    oscillator.frequency.setValueAtTime(from, at); oscillator.frequency.exponentialRampToValueAtTime(Math.max(20, from * .5), at + length);
    gain.gain.setValueAtTime(level, at); gain.gain.exponentialRampToValueAtTime(.001, at + length);
    oscillator.connect(gain).connect(to); oscillator.start(at); oscillator.stop(at + length + .02);
  };

  return {
    context,
    /**
     * One footfall. `at` places it (null: the visitor's own, not panned); `level` scales it. The left foot is a touch lower than
     * the right, each step differs a little, and running is louder and brighter.
     */
    step(surface: Surface, left: boolean, speed: number, level: number, at: { x: number; y: number; z: number } | null) {
      const r = RECIPES[surface], now = context.currentTime, run = speed >= 3.2;
      const to = at ? placed(at.x, at.y, at.z, 1.5) : out;
      const filter = context.createBiquadFilter(), gain = context.createGain();
      filter.type = r.filter; filter.Q.value = r.q;
      filter.frequency.value = r.freq * (run ? 1.25 : 1) * (left ? .95 : 1.05) * (.92 + Math.random() * .16);
      const peak = r.gain * level * (run ? 1.35 : 1) * (.85 + Math.random() * .3);
      const decay = r.decay * (run ? .85 : 1);
      gain.gain.setValueAtTime(0, now);
      for (let g = 0; g < r.grains; g++) {
        const t = now + (r.grains > 1 ? g * (.012 + Math.random() * .03) : 0), top = peak * (r.grains > 1 ? .5 + Math.random() * .5 : 1);
        gain.gain.setValueAtTime(top, t); gain.gain.exponentialRampToValueAtTime(.001, t + decay);
      }
      const length = decay + r.grains * .04 + .05;
      burst(filter, now, length + .05); filter.connect(gain).connect(to);
      if (r.knock) knock(to, now, r.knock * (left ? .95 : 1.05), .08, r.knockGain * peak * (run ? 1.2 : 1));
      const stop = () => { if (at) to.disconnect(); };
      if (at) window.setTimeout(stop, (length + .3) * 1000);
      return { length, stop };
    },
    /** A door: a dull thump when it shuts, a lighter click when it opens. */
    door(open: boolean, level: number, at: { x: number; z: number } | null) {
      const now = context.currentTime, to = at ? placed(at.x, 1, at.z, 3) : out;
      const filter = context.createBiquadFilter(), gain = context.createGain();
      filter.type = "lowpass"; filter.frequency.value = open ? 900 : 380;
      gain.gain.setValueAtTime(level * (open ? .25 : .7), now); gain.gain.exponentialRampToValueAtTime(.001, now + (open ? .09 : .2));
      burst(filter, now, .3); filter.connect(gain).connect(to);
      knock(to, now, open ? 180 : 95, open ? .06 : .14, level * (open ? .15 : .6));
      const stop = () => { if (at) to.disconnect(); };
      if (at) window.setTimeout(stop, 700);
      return stop;
    },
    /** A tall door of wood and glass: a breath of air as it swings, and a soft heavy thud when it shuts. */
    houseDoor(open: boolean, at: { x: number; z: number }) {
      const now = context.currentTime, to = placed(at.x, 1.5, at.z, 4), filter = context.createBiquadFilter(), gain = context.createGain();
      filter.type = "bandpass"; filter.Q.value = .8; filter.frequency.setValueAtTime(260, now); filter.frequency.linearRampToValueAtTime(open ? 620 : 200, now + .7);
      gain.gain.setValueAtTime(0, now); gain.gain.linearRampToValueAtTime(.14, now + .2); gain.gain.linearRampToValueAtTime(0, now + .8);
      burst(filter, now, .9); filter.connect(gain).connect(to);
      if (open) knock(to, now, 210, .05, .12); else knock(to, now + .75, 78, .2, .5);
      const stop = () => to.disconnect();
      window.setTimeout(stop, 1400);
      return stop;
    },
    /** Falling water, all the time from one place; `set` fades it with where the listener is. */
    fountain(x: number, z: number) {
      const to = placed(x, 1.5, z, 7), gain = context.createGain(), low = context.createBiquadFilter(), high = context.createBiquadFilter(), source = context.createBufferSource();
      low.type = "lowpass"; low.frequency.value = 3400; high.type = "highpass"; high.frequency.value = 420; gain.gain.value = 0;
      source.buffer = noise; source.loop = true; source.connect(high).connect(low).connect(gain).connect(to); source.start();
      return { set(level: number) { gain.gain.setTargetAtTime(level, context.currentTime, .4); }, stop() { try { source.stop(); } catch { /* already stopped */ } to.disconnect(); } };
    },
    /** Rain all round: a soft hiss and a lower patter. Under a roof the hiss goes and the patter stays. */
    rain() {
      const parts = ([["highpass", 2600], ["bandpass", 620]] as const).map(([type, f]) => {
        const source = context.createBufferSource(), filter = context.createBiquadFilter(), gain = context.createGain();
        source.buffer = noise; source.loop = true; source.playbackRate.value = type === "bandpass" ? .7 : 1; filter.type = type; filter.frequency.value = f; filter.Q.value = .5; gain.gain.value = 0;
        source.connect(filter).connect(gain).connect(out); source.start();
        return { source, gain };
      });
      return {
        set(hiss: number, patter: number) { [hiss, patter].forEach((v, i) => parts[i].gain.gain.setTargetAtTime(v, context.currentTime, .6)); },
        stop() { for (const { source, gain } of parts) { try { source.stop(); } catch { /* already stopped */ } gain.disconnect(); } },
      };
    },
    /** A thud on a kerb or a crash; `strength` is 0 to 1. */
    bump(strength: number, at: { x: number; z: number } | null) {
      const now = context.currentTime, to = at ? placed(at.x, .5, at.z, 3) : out, s = Math.min(1, Math.max(.05, strength));
      const filter = context.createBiquadFilter(), gain = context.createGain();
      filter.type = "lowpass"; filter.frequency.value = 250 + 900 * s;
      gain.gain.setValueAtTime(.25 + .6 * s, now); gain.gain.exponentialRampToValueAtTime(.001, now + .12 + .25 * s);
      burst(filter, now, .5); filter.connect(gain).connect(to);
      knock(to, now, 80 + 40 * s, .15 + .15 * s, .3 + .7 * s);
      const stop = () => { if (at) to.disconnect(); };
      if (at) window.setTimeout(stop, 900);
      return stop;
    },
    /** Birds going up together: soft claps of wings, close together at first and then apart. A gull calls as it leaves. */
    wings(at: { x: number; z: number }, gull: boolean) {
      const now = context.currentTime, to = placed(at.x, 2, at.z, 3), filter = context.createBiquadFilter(), gain = context.createGain();
      filter.type = "bandpass"; filter.Q.value = .9; filter.frequency.setValueAtTime(gull ? 620 : 900, now); filter.frequency.linearRampToValueAtTime(gull ? 420 : 640, now + 1.3);
      gain.gain.setValueAtTime(0, now);
      for (let i = 0, t = now; i < (gull ? 7 : 16); i++) {
        gain.gain.setValueAtTime((gull ? .16 : .3) * (1 - i / 18) * (.6 + Math.random() * .4), t); gain.gain.exponentialRampToValueAtTime(.004, t + .045);
        t += (gull ? .13 : .055) + i * .004 + Math.random() * .02;
      }
      burst(filter, now, 1.5); filter.connect(gain).connect(to);
      if (gull) for (let i = 0; i < 3; i++) {
        const o = context.createOscillator(), g = context.createGain(), band = context.createBiquadFilter(), t = now + .15 + i * .34;
        o.type = "sawtooth"; o.frequency.setValueAtTime(980, t); o.frequency.linearRampToValueAtTime(1320, t + .07); o.frequency.exponentialRampToValueAtTime(760, t + .28);
        band.type = "bandpass"; band.frequency.value = 1900; band.Q.value = 1.6;
        g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.11, t + .05); g.gain.linearRampToValueAtTime(0, t + .29);
        o.connect(band).connect(g).connect(to); o.start(t); o.stop(t + .3);
      }
      const stop = () => { to.disconnect(); };
      window.setTimeout(stop, 1900);
      return stop;
    },
    /** The relay of the indicators: a dry tick, a touch lower as the lamps go out. */
    tick(on: boolean) {
      const now = context.currentTime, filter = context.createBiquadFilter(), gain = context.createGain();
      filter.type = "bandpass"; filter.Q.value = 3; filter.frequency.value = on ? 2600 : 1900;
      gain.gain.setValueAtTime(.22, now); gain.gain.exponentialRampToValueAtTime(.001, now + .025);
      burst(filter, now, .04); filter.connect(gain).connect(out);
    },
    /** A two-tone car horn. */
    horn(at: { x: number; z: number } | null) {
      const now = context.currentTime, to = at ? placed(at.x, 1, at.z, 6) : out;
      const gain = context.createGain(), filter = context.createBiquadFilter();
      filter.type = "lowpass"; filter.frequency.value = 2200;
      gain.gain.setValueAtTime(0, now); gain.gain.linearRampToValueAtTime(.2, now + .02); gain.gain.setValueAtTime(.2, now + .38); gain.gain.linearRampToValueAtTime(0, now + .46);
      for (const f of [415, 523]) { const o = context.createOscillator(); o.type = "sawtooth"; o.frequency.value = f; o.connect(filter); o.start(now); o.stop(now + .5); }
      filter.connect(gain).connect(to);
      const stop = () => { if (at) to.disconnect(); };
      if (at) window.setTimeout(stop, 900);
      return stop;
    },
    /** The motor starting (a crank and a catch, or a rising chime for an electric one) or stopping. */
    power(on: boolean, electric: boolean) {
      const now = context.currentTime, gain = context.createGain(), oscillator = context.createOscillator(), filter = context.createBiquadFilter();
      filter.type = "lowpass"; filter.frequency.value = electric ? 2400 : 500;
      oscillator.type = electric ? "sine" : "sawtooth";
      if (electric) { oscillator.frequency.setValueAtTime(on ? 330 : 880, now); oscillator.frequency.exponentialRampToValueAtTime(on ? 880 : 330, now + .35); }
      else if (on) { oscillator.frequency.setValueAtTime(24, now); oscillator.frequency.linearRampToValueAtTime(34, now + .7); oscillator.frequency.linearRampToValueAtTime(52, now + .95); }
      else { oscillator.frequency.setValueAtTime(52, now); oscillator.frequency.exponentialRampToValueAtTime(18, now + .5); }
      const length = electric ? .4 : on ? 1 : .55;
      gain.gain.setValueAtTime(0, now); gain.gain.linearRampToValueAtTime(electric ? .08 : .3, now + .05); gain.gain.linearRampToValueAtTime(0, now + length);
      oscillator.connect(filter).connect(gain).connect(out); oscillator.start(now); oscillator.stop(now + length + .05);
    },
    /**
     * The visitor's car, running all the time and only set: an engine (idle, pitch from speed), an electric whine and rumble,
     * tyres, wind and a brake squeal. Returns the setters and a way to stop it.
     */
    driveBed() {
      const nodes: AudioScheduledSourceNode[] = [];
      const osc = (type: OscillatorType, to: AudioNode) => { const o = context.createOscillator(); o.type = type; o.connect(to); o.start(); nodes.push(o); return o; };
      const loop = (filter: BiquadFilterNode, to: AudioNode) => {
        const s = context.createBufferSource(); s.buffer = noise; s.loop = true; s.connect(filter); filter.connect(to); s.start(); nodes.push(s);
      };
      const gainTo = (to: AudioNode) => { const g = context.createGain(); g.gain.value = 0; g.connect(to); return g; };
      const filt = (type: BiquadFilterType, f: number, q = .7) => { const b = context.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; return b; };

      const engine = gainTo(out), engineFilter = filt("lowpass", 420, .9);
      engineFilter.connect(engine);
      const upper = context.createGain(); upper.gain.value = .45; upper.connect(engineFilter);
      const e1 = osc("sawtooth", engineFilter), e2 = osc("square", upper);
      const whine = gainTo(out), w1 = osc("sine", whine), w2 = osc("triangle", whine);
      const rumble = gainTo(out); loop(filt("lowpass", 110), rumble);
      const tyre = gainTo(out); loop(filt("bandpass", 1300, .5), tyre);
      const wind = gainTo(out); loop(filt("highpass", 700, .4), wind);
      const squealGain = gainTo(out), squealTone = osc("sine", squealGain); loop(filt("bandpass", 1900, 14), squealGain);
      const set = (p: AudioParam, v: number, t = .08) => p.setTargetAtTime(v, context.currentTime, t);
      return {
        /** One call a frame (or less). `power` 0 or 1 fades the whole bed. */
        update(p: { power: number; electric: boolean; speed: number; throttle: number; squeal: number; pitch: number; level: number; whinePitch: number; whineLevel: number; rumble: number; tyre: number; wind: number }) {
          const live = p.power;
          set(engine.gain, p.electric ? 0 : p.level * live, .12);
          set(e1.frequency, p.pitch); set(e2.frequency, p.pitch * 2);
          set(engineFilter.frequency, 260 + Math.abs(p.speed) * 38 + Math.max(0, p.throttle) * 180);
          set(whine.gain, p.electric ? p.whineLevel * .5 * live : 0, .12);
          set(w1.frequency, p.whinePitch); set(w2.frequency, p.whinePitch * 2.01);
          set(rumble.gain, p.electric ? p.rumble * live : p.rumble * .4 * live);
          set(tyre.gain, p.tyre * live); set(wind.gain, p.wind * live);
          set(squealGain.gain, p.squeal * live, .05); set(squealTone.frequency, 1500 + p.squeal * 900 + Math.abs(p.speed) * 20);
        },
        stop() { for (const n of nodes) { try { n.stop(); } catch { /* already stopped */ } } },
      };
    },
    /** A passing car: a low hum from a place; `set` moves it. */
    trafficHum() {
      const panner = new PannerNode(context, { panningModel: "equalpower", distanceModel: "inverse", refDistance: 7, rolloffFactor: 1.5, maxDistance: 90 });
      const gain = context.createGain(), filter = context.createBiquadFilter(), o = context.createOscillator(), o2 = context.createBufferSource();
      gain.gain.value = 0; filter.type = "lowpass"; filter.frequency.value = 420;
      o.type = "sawtooth"; o.frequency.value = 60; o2.buffer = noise; o2.loop = true;
      const hiss = context.createBiquadFilter(); hiss.type = "bandpass"; hiss.frequency.value = 900; hiss.Q.value = .5;
      const hissGain = context.createGain(); hissGain.gain.value = .35;
      o.connect(filter); o2.connect(hiss).connect(hissGain).connect(filter);
      filter.connect(gain).connect(panner).connect(out); o.start(); o2.start();
      return {
        set(x: number, y: number, z: number, level: number, pitch: number) {
          const t = context.currentTime;
          panner.positionX.setValueAtTime(x, t); panner.positionY.setValueAtTime(y, t); panner.positionZ.setValueAtTime(z, t);
          gain.gain.setTargetAtTime(level, t, .15); o.frequency.setTargetAtTime(pitch, t, .2);
        },
        stop() { try { o.stop(); o2.stop(); } catch { /* already stopped */ } },
      };
    },
  };
}
