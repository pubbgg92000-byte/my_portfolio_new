// Puts the sounds of the world together: feet, the visitor's car, passing traffic and the listener's ears.
// Everything here runs only while `running()` says the world is being looked at, and `stop()` takes it all down again.
import { envUniforms } from "./env-state";
import { boat } from "./afloat";
import { CAR_BUMP_EVENT, CAR_DOOR_EVENT, CAR_HORN_EVENT, CAR_POWER_EVENT, CAR_TICK_EVENT, type CarEventDetail, HOUSE_DOOR_EVENT } from "./car-events";
import { driveState } from "./drive-state";
import { BIRDS_EVENT, type Kind } from "./flock";
import { insideHall, PLAZA } from "./layout";
import { playerState } from "./player-state";
import { listenerPose } from "./sound-listener";
import { admitVoice, doppler, enginePitch, engineLevel, reach, rumbleLevel, squealLevel, stride, tyreLevel, whineLevel, whinePitch, windLevel, type Stride, type Voice } from "./sound-mix";
import { createSynth } from "./sound-synth";
import { surfaceAt } from "./sound-surface";
import { onStep, type Step } from "./steps";
import { driveObstacles } from "./traffic-drive-physics";

const MAX_VOICES = 16, MAX_OTHER_STEPS = 4, HEARING = 12, TRAFFIC_VOICES = 3, TRAFFIC_RANGE = 45;

export function startWorldSound(context: AudioContext, bus: AudioNode, running: () => boolean) {
  const synth = createSynth(context, bus);
  const voices: Voice[] = [];
  const listener = context.listener;
  if (listener.upY) { listener.upX.value = 0; listener.upY.value = 1; listener.upZ.value = 0; }
  const live = () => running() && context.state === "running";
  const dist = (x: number, z: number) => Math.hypot(x - listenerPose.x, z - listenerPose.z);

  /** Starts a sound from a place if it is loud enough to win a voice. `play` returns how to cut it short. */
  const spatial = (group: string, loudness: number, x: number, z: number, seconds: number, play: () => () => void) => {
    const voice: Voice = { until: context.currentTime + seconds, level: reach(loudness, dist(x, z)), group, stop: () => undefined };
    if (voice.level < .015 || !admitVoice(voices, voice, context.currentTime, MAX_VOICES, group === "step" ? MAX_OTHER_STEPS : MAX_VOICES)) return;
    voice.stop = play();
  };

  /* ---- feet ---- */
  let ownStepAt = -9;
  const own = { distance: 0, left: false } satisfies Stride;
  const stopSteps = onStep((step: Step) => {
    if (!live()) return;
    if (step.own) {
      if (driveState.active || playerState.fly) return;
      ownStepAt = context.currentTime;
      synth.step(surfaceAt(step.x, step.y, step.z), step.left, step.speed, 1, null);
      return;
    }
    if (dist(step.x, step.z) > HEARING) return;
    spatial("step", .35, step.x, step.z, .5, () => synth.step(surfaceAt(step.x, step.y, step.z), step.left, step.speed, .35, step).stop);
  });

  /* ---- car events ---- */
  let powered = false, wasActive = false;
  const detail = (event: Event) => (event as CustomEvent<CarEventDetail & { open?: boolean; strength?: number; on?: boolean; electric?: boolean }>).detail;
  const onDoor = (event: Event) => {
    const d = detail(event);
    if (!live()) return;
    if (d.own) synth.door(!!d.open, 1, null);
    else spatial("car", .7, d.x, d.z, .8, () => synth.door(!!d.open, .8, d));
  };
  const onHorn = (event: Event) => {
    const d = detail(event);
    if (!live()) return;
    if (d.own) synth.horn(null);
    else spatial("car", 1, d.x, d.z, .6, () => synth.horn(d));
  };
  const onTick = (event: Event) => { const d = detail(event); if (d.own && live()) synth.tick(!!d.on); };
  const onBump = (event: Event) => {
    const d = detail(event), strength = d.strength ?? .5;
    if (!live()) return;
    if (d.own) synth.bump(strength, null);
    else spatial("car", .4 + .6 * strength, d.x, d.z, 1, () => synth.bump(strength, d));
  };
  const onPower = (event: Event) => {
    const d = detail(event);
    if (!d.own) return;
    powered = !!d.on;
    if (live()) synth.power(!!d.on, !!d.electric);
  };
  const onHouseDoor = (event: Event) => {
    const d = (event as CustomEvent<{ x: number; z: number; open: boolean }>).detail;
    if (live()) spatial("door", .6, d.x, d.z, 1, () => synth.houseDoor(d.open, d));
  };
  const onBirds = (event: Event) => {
    const d = (event as CustomEvent<{ x: number; z: number; kind: Kind }>).detail;
    if (live() && !insideHall(playerState.x, playerState.z, playerState.y)) spatial("birds", .6, d.x, d.z, 1.6, () => synth.wings(d, d.kind === "gull"));
  };
  window.addEventListener(BIRDS_EVENT, onBirds);
  window.addEventListener(HOUSE_DOOR_EVENT, onHouseDoor);
  window.addEventListener(CAR_DOOR_EVENT, onDoor);
  window.addEventListener(CAR_HORN_EVENT, onHorn);
  window.addEventListener(CAR_TICK_EVENT, onTick);
  window.addEventListener(CAR_BUMP_EVENT, onBump);
  window.addEventListener(CAR_POWER_EVENT, onPower);

  /* ---- the running bed: the visitor's car and the traffic ---- */
  const bed = synth.driveBed();
  const bedSettings = { power: 0, electric: false, speed: 0, throttle: 0, squeal: 0, pitch: 0, level: 0, whinePitch: 0, whineLevel: 0, rumble: 0, tyre: 0, wind: 0 };
  const hums = Array.from({ length: TRAFFIC_VOICES }, () => synth.trafficHum());
  const water = synth.fountain(PLAZA.x, PLAZA.z), rain = synth.rain(), humD = new Float32Array(TRAFFIC_VOICES);
  const humAt = new Int32Array(TRAFFIC_VOICES).fill(-1), humX = new Float32Array(TRAFFIC_VOICES), humZ = new Float32Array(TRAFFIC_VOICES);
  const chosen = new Int32Array(TRAFFIC_VOICES), chosenD = new Float32Array(TRAFFIC_VOICES);

  const traffic = (dt: number) => {
    chosen.fill(-1); chosenD.fill(Infinity);
    for (let i = 0; i < driveObstacles.length; i++) {
      const o = driveObstacles[i];
      if (driveState.active && Math.hypot(o.x - driveState.x, o.z - driveState.z) < 2.8) continue; // the visitor's own car
      const d = dist(o.x, o.z);
      if (d > TRAFFIC_RANGE) continue;
      // Both circles of one car count once: skip anything beside a car already picked.
      let twin = false;
      for (let k = 0; k < TRAFFIC_VOICES; k++) if (chosen[k] >= 0 && Math.hypot(o.x - driveObstacles[chosen[k]].x, o.z - driveObstacles[chosen[k]].z) < 3.2) twin = true;
      if (twin) continue;
      // Insert in order of distance, dropping the farthest.
      for (let k = 0; k < TRAFFIC_VOICES; k++) {
        if (d >= chosenD[k]) continue;
        for (let m = TRAFFIC_VOICES - 1; m > k; m--) { chosen[m] = chosen[m - 1]; chosenD[m] = chosenD[m - 1]; }
        chosen[k] = i; chosenD[k] = d;
        break;
      }
    }
    for (let k = 0; k < TRAFFIC_VOICES; k++) {
      const i = chosen[k];
      if (i < 0) { hums[k].set(0, 0, 0, 0, 60); humAt[k] = -1; continue; }
      const o = driveObstacles[i];
      const same = humAt[k] === i && dt > 0, speed = same ? Math.hypot(o.x - humX[k], o.z - humZ[k]) / dt : 0;
      const shift = same ? doppler((humD[k] - chosenD[k]) / dt) : 1;
      humAt[k] = i; humD[k] = chosenD[k]; humX[k] = o.x; humZ[k] = o.z;
      // A parked car is silent; one on the move hums, a little louder and higher the faster it goes.
      hums[k].set(o.x, 1, o.z, speed < .5 ? 0 : Math.min(1, speed / 12) * .5 + .12, (46 + Math.min(speed, 20) * 4) * shift);
    }
  };

  let frame = 0, last = performance.now(), slow = 0;
  const tick = (now: number) => {
    frame = requestAnimationFrame(tick);
    const dt = Math.min(.2, (now - last) / 1000);
    last = now;
    if (!live()) { if (bedSettings.power !== 0) { bedSettings.power = 0; bed.update(bedSettings); } return; }
    const t = context.currentTime;
    // The ears follow the camera.
    listener.positionX.value = listenerPose.x; listener.positionY.value = listenerPose.y; listener.positionZ.value = listenerPose.z;
    listener.forwardX.value = listenerPose.fx; listener.forwardY.value = 0; listener.forwardZ.value = listenerPose.fz;
    // Feet by distance, only when the body's own steps are not arriving (first person has no body).
    const walking = !driveState.active && !playerState.fly && !boat.aboard;
    if (t - ownStepAt > 1.2 && stride(own, dt, playerState.speed, walking)) synth.step(surfaceAt(playerState.x, playerState.y, playerState.z), own.left, playerState.speed, 1, null);
    else if (t - ownStepAt <= 1.2) own.distance = 0;
    if ((slow += dt) < 1 / 30) return;
    const step = slow; slow = 0;
    if (driveState.active && !wasActive) powered = true;
    wasActive = driveState.active;
    // One motor for whatever the visitor drives. The boat's has no tyres under it.
    const s = bedSettings, sea = boat.aboard, speed = sea ? boat.speed : driveState.speed, throttle = sea ? boat.throttle : driveState.throttle;
    s.power = sea || driveState.active && powered ? 1 : 0; s.electric = !sea && driveState.electric; s.speed = speed; s.throttle = throttle;
    s.pitch = enginePitch(speed, throttle); s.level = engineLevel(speed, throttle);
    s.whinePitch = whinePitch(speed, throttle); s.whineLevel = whineLevel(speed, throttle);
    s.rumble = rumbleLevel(speed); s.tyre = sea ? 0 : tyreLevel(speed); s.wind = windLevel(speed);
    s.squeal = sea ? 0 : squealLevel(speed, driveState.braking, driveState.slip);
    bed.update(s);
    traffic(step);
    // Behind the walls and shut doors the water is a murmur; from 60 m away there is nothing.
    const indoors = insideHall(listenerPose.x, listenerPose.z, listenerPose.y), falling = envUniforms.uRain.value;
    water.set(dist(PLAZA.x, PLAZA.z) > 60 ? 0 : indoors ? .05 : .3);
    rain.set(falling * (indoors ? .004 : .05), falling * (indoors ? .035 : .07));
  };
  frame = requestAnimationFrame(tick);

  return () => {
    cancelAnimationFrame(frame);
    stopSteps();
    window.removeEventListener(HOUSE_DOOR_EVENT, onHouseDoor);
    window.removeEventListener(BIRDS_EVENT, onBirds);
    window.removeEventListener(CAR_DOOR_EVENT, onDoor);
    window.removeEventListener(CAR_HORN_EVENT, onHorn);
    window.removeEventListener(CAR_TICK_EVENT, onTick);
    window.removeEventListener(CAR_BUMP_EVENT, onBump);
    window.removeEventListener(CAR_POWER_EVENT, onPower);
    bed.stop(); water.stop(); rain.stop();
    for (const hum of hums) hum.stop();
    voices.length = 0;
  };
}
