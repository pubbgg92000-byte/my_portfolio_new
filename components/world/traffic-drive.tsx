"use client";

// The car the visitor can drive. Mounted by <Traffic>. Contract with the rest of the world:
//  - parked in its bay beside the avenue (PARKED); within ~5.5 m the window event DRIVE_PROMPT_EVENT carries
//    { near: true, label: "Press E to drive" }; E, a click on the car, or window event DRIVE_TOGGLE_EVENT enters it
//  - while driving `driveState.active` is true, the car owns the camera and `driveState` holds x, z, heading, speed (m/s)
//  - leaving sets `driveState.exit` to a clear spot beside the door and fires DRIVE_EVENT { active: false }
//  - touch HUD writes `driveInput` { throttle -1..1, steer -1..1 (right positive), handbrake }
import { useGLTF } from "@react-three/drei";
import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import { AdditiveBlending, type BufferGeometry, CanvasTexture, Color, type Group, InstancedMesh, Matrix4, MeshBasicMaterial, type MeshStandardMaterial, PlaneGeometry, type PerspectiveCamera, Sphere, SRGBColorSpace, type Texture, Vector3 } from "three";
import { PIER, PLACES, resolvePosition, ringDistance } from "./layout";
import { DRIVE_EVENT, driveState } from "./drive-state";
import { playerState } from "./player-state";
import { envState, signal } from "./env-state";
import { isPhone, worldQuality } from "./quality";
import { STARS, useStars } from "./secrets";
import {
  collideCircles, DRIVE_PROMPT_EVENT, DRIVE_TOGGLE_EVENT, driveAudio, driveInput, driveObstacles, exitSpot, newBody, PARKED, STEP, stepDrive, worldFromLayout,
} from "./traffic-drive-physics";
import { bakeVehicle, batchShapes, GLB_CARS, useDeferredDispose } from "./traffic-vehicles";
import type { TrafficSim } from "./traffic-sim";
import { type Ahead, bayAt, nearestStop, newPilot, onRoad, type Pilot, pilot, planRoute, remaining, type Route, routeTo, type Stop } from "./car-route";
import { CAR_CALL_EVENT, CAR_RIDE_EVENT, CAR_SKIP_EVENT, CAR_WHEEL_EVENT, trip, tripProgress } from "./car-trip";
import { glowing } from "./glow";
import { hillHeight } from "./hills";

/** The car's texture with its green paint turned gold. Leather, chrome and lamps keep their colours. */
function goldPaint(source: Texture) {
  const image = source.image as CanvasImageSource & { width: number; height: number };
  const c = document.createElement("canvas"); c.width = image.width; c.height = image.height;
  const g = c.getContext("2d", { willReadFrequently: true })!;
  g.drawImage(image, 0, 0);
  const pixels = g.getImageData(0, 0, c.width, c.height), d = pixels.data;
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 1] < 18 || d[i + 1] < d[i] * 1.12 || d[i + 1] < d[i + 2]) continue;
    const light = d[i + 1] / 128;
    d[i] = 226 * light; d[i + 1] = 162 * light; d[i + 2] = 48 * light;
  }
  g.putImageData(pixels, 0, 0);
  const texture = new CanvasTexture(c);
  texture.colorSpace = source.colorSpace; texture.flipY = source.flipY; texture.anisotropy = source.anisotropy;
  texture.wrapS = source.wrapS; texture.wrapT = source.wrapT;
  return texture;
}

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const angleDiff = (a: number, b: number) => Math.atan2(Math.sin(a - b), Math.cos(a - b));

/**
 * Surface height under the car. Road 0.1; the raised kerb/pavement band beside the avenue and ring
 * (env-roads: curbs are 0.22 high) 0.24; the pier deck 0.4; the plaza paving 0.07; open ground 0.02.
 */
function surfaceY(x: number, z: number) {
  const ax = Math.abs(x);
  if (bayAt(x, z)) return 0.1;
  if (z > 230 && ax < PIER.width / 2) return 0.4;
  if (z > 58 && z < 240 && ax < 8.8) return ax < 5.0 ? 0.1 : 0.24;
  const sdf = Math.abs(ringDistance(x, z));
  if (sdf < 0.95) return 0.3; // raised median
  if (sdf < 6) return 0.1;
  if (sdf < 8.8) return 0.24;
  if (Math.hypot(x, z - 30) < 30) return 0.07;
  return 0.02 + hillHeight(x, z);
}

function glowTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const g = c.getContext("2d")!;
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, "rgba(255,255,255,1)");
  grad.addColorStop(0.5, "rgba(255,255,255,0.25)");
  grad.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  return t;
}

/** The driver's eyes, in metres right of, above and ahead of the middle of the car. */
const SEAT = { x: 0, y: 1.17, z: -.3 };

const typingTarget = (e: Event) => {
  const t = e.target as HTMLElement | null;
  return !!t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable);
};

export function DriveCar({ sim }: { sim: TrafficSim }) {
  const { camera, gl } = useThree();
  const root = useRef<Group>(null);

  const { scene } = useGLTF(isPhone() ? GLB_CARS.sports.lod : GLB_CARS.sports.url);
  const phone = useMemo(isPhone, []);
  const rig = useMemo(() => {
    const baked = bakeVehicle(scene);
    const lamps: MeshStandardMaterial[] = [];
    const tails: MeshStandardMaterial[] = [];
    // One batch per material: body (part 0) and the four wheels (parts 1-4) that use it.
    const sets = new Map<MeshStandardMaterial, { geometry: BufferGeometry; part: number }[]>();
    const put = (p: { geometry: BufferGeometry; material: MeshStandardMaterial }, part: number) => sets.set(p.material, [...(sets.get(p.material) ?? []), { geometry: p.geometry, part }]);
    baked.bodies.forEach((p) => put(p, 0));
    baked.wheels.forEach((w, k) => w.parts.forEach((p) => put(p, k + 1)));
    const batches = [...sets].map(([source, shapes]) => {
      const material = source.clone();
      material.envMapIntensity = 1.2; material.forceSinglePass = true;
      if (/HEADLIGHTS/.test(source.name)) { material.emissive = new Color("#ffe6b0"); material.emissiveIntensity = 0; lamps.push(glowing(material, 0.8)); }
      else if (/lamps/.test(source.name)) { material.emissive = new Color("#ff2a18"); material.emissiveIntensity = 0; tails.push(glowing(material, 0.6)); }
      const batch = batchShapes(shapes.map((q) => q.geometry), material, shapes.map(() => 1), !isPhone() && !/GLASS|HEADLIGHTS|lamps|MIRRORS|TRIM/.test(source.name));
      // The parts stay within a fixed distance of the car, so the car can be culled as a whole.
      batch.mesh.frustumCulled = true; batch.mesh.perObjectFrustumCulled = false; batch.mesh.boundingSphere = new Sphere(new Vector3(0, 0.7, 0), 2.8);
      return { ...batch, material, parts: shapes.map((q) => q.part) };
    });
    const places = [0, 1, 2, 3, 4].map(() => new Matrix4());
    const plane = new PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    const tex = glowTexture();
    const shadow = new MeshBasicMaterial({ map: tex, color: "#000000", transparent: true, opacity: 0.6, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6 });
    const head = new MeshBasicMaterial({ map: tex, color: "#ffe2a8", transparent: true, blending: AdditiveBlending, depthWrite: false, toneMapped: false, opacity: 0 });
    const tail = new MeshBasicMaterial({ map: tex, color: "#ff2410", transparent: true, blending: AdditiveBlending, depthWrite: false, toneMapped: false, opacity: 0 });
    const markMat = new MeshBasicMaterial({ color: "#050505", transparent: true, opacity: 0.4, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -8, polygonOffsetUnits: -8 });
    const marks = new InstancedMesh(plane, markMat, 260);
    marks.frustumCulled = false;
    marks.count = 0;
    return { baked, batches, places, lamps, tails, plane, tex, shadow, head, tail, markMat, marks };
  }, [scene]);

  const st = useMemo(() => ({
    body: newBody(PARKED.x, PARKED.z, PARKED.heading),
    keys: new Set<string>(),
    near: false, driving: false, paused: false, fov: 62,
    /** The autopilot, the bay it is heading for, the place beyond it and the traffic it watches. */
    auto: null as Pilot | null, stop: null as Stop | null, ahead: [] as Ahead[], noProgress: 0, reached: 0,
    camYaw: PARKED.heading as number, look: { yaw: 0, pitch: 0, drag: false, last: -10 },
    dist: 7, look3: new Vector3(), ready: false,
    pitch: 0, pv: 0, roll: 0, rv: 0, heave: 0, hv: 0, brake: 0, y: 0.1,
    acc: 0, markAt: 0, markIdx: 0, markDist: [0, 0], reduced: false, noTraffic: new Float32Array(sim.cars.length * 6),
    audio: null as null | { ctx: AudioContext; osc: OscillatorNode; gain: GainNode; filter: BiquadFilterNode },
    m: new Matrix4(), a: new Matrix4(), b: new Matrix4(), c: new Color(),
  }), [sim]);

  // ---- Enter / exit ------------------------------------------------------------------------
  const setPrompt = (near: boolean, driving: boolean) => {
    if (st.near === near && st.driving === driving) return;
    st.near = near; st.driving = driving;
    window.dispatchEvent(new CustomEvent(DRIVE_PROMPT_EVENT, { detail: { near, driving, label: driving ? "Press E to get out" : near ? "Press E to drive" : "" } }));
  };

  const startAudio = () => {
    if (st.audio || typeof AudioContext === "undefined") return;
    try {
      const ctx = new AudioContext();
      const osc = ctx.createOscillator(), gain = ctx.createGain(), filter = ctx.createBiquadFilter();
      osc.type = "sawtooth"; osc.frequency.value = 50; filter.type = "lowpass"; filter.frequency.value = 380; gain.gain.value = 0;
      osc.connect(filter); filter.connect(gain); gain.connect(ctx.destination); osc.start();
      st.audio = { ctx, osc, gain, filter };
    } catch { st.audio = null; }
  };
  const stopAudio = () => {
    if (!st.audio) return;
    try { st.audio.osc.stop(); void st.audio.ctx.close(); } catch { /* already closed */ }
    st.audio = null;
  };

  const enter = (anywhere = false) => {
    if (driveState.active) return;
    const d = Math.hypot(playerState.x - st.body.x, playerState.z - st.body.z);
    if (d > 6 && !anywhere) return;
    st.auto = null; trip.clear();
    st.fov = (camera as PerspectiveCamera).fov;
    st.camYaw = st.body.heading; st.ready = false;
    driveState.active = true; driveState.exit = null;
    startAudio();
    setPrompt(false, true);
    window.dispatchEvent(new CustomEvent(DRIVE_EVENT, { detail: { active: true } }));
  };
  /** Stand the car somewhere else, at rest. */
  const place = (x: number, z: number, heading: number) => {
    const distance = st.body.distance;
    Object.assign(st.body, newBody(x, z, heading), { distance });
    st.y = surfaceY(x, z); st.camYaw = heading; st.ready = false;
  };
  const setOff = (route: Route, stop: Stop) => {
    st.auto = newPilot(route); st.stop = stop; st.noProgress = 0; st.reached = 0;
    tripProgress.at = 0; tripProgress.left = route.n;
  };
  /** Bring the empty car to the kerb nearest to the visitor. From far away it turns up round the corner. */
  const call = () => {
    if (driveState.active) return;
    const stop = nearestStop(playerState.x, playerState.z);
    if (Math.hypot(stop.x - st.body.x, stop.z - st.body.z) < 10 || Math.hypot(playerState.x - st.body.x, playerState.z - st.body.z) < 9) {
      trip.set({ mode: "here", label: "Your car", goal: { x: st.body.x, z: st.body.z }, route: null });
      return;
    }
    let route = planRoute(st.body, stop);
    const near = 60;
    if (route.n > near + 25 || !onRoad(st.body)) {
      const from = Math.max(0, route.n - near), next = Math.min(route.n - 1, from + 1);
      place(route.x[from], route.z[from], Math.atan2(route.x[next] - route.x[from], route.z[next] - route.z[from]) || stop.heading);
      route = planRoute(st.body, stop);
    }
    setOff(route, stop);
    trip.set({ mode: "coming", label: "Your car", goal: { x: stop.x, z: stop.z }, route });
  };
  /** Take the visitor to a place, starting from the kerb nearest to them. */
  const ride = (id: string) => {
    const to = PLACES.find((p) => p.id === id);
    if (!to) return;
    if (!driveState.active) {
      if (Math.hypot(playerState.x - st.body.x, playerState.z - st.body.z) > 9 || !onRoad(st.body)) {
        const kerb = nearestStop(playerState.x, playerState.z);
        place(kerb.x, kerb.z, kerb.heading);
      }
      enter(true);
    } else if (!onRoad(st.body)) { const kerb = nearestStop(st.body.x, st.body.z); place(kerb.x, kerb.z, kerb.heading); }
    const { stop, route } = routeTo(id, st.body);
    setOff(route, stop);
    trip.set({ mode: "riding", label: to.label, goal: { x: to.position[0], z: to.position[1] }, route });
    if (Math.hypot(stop.x - st.body.x, stop.z - st.body.z) < 10) arrive();
  };
  const arrive = () => {
    const now = trip.get(), body = st.body;
    st.auto = null; body.vx = body.vz = body.vf = body.vl = 0;
    if (now.mode === "coming") { trip.set({ ...now, mode: "here", route: null }); return; }
    if (now.mode !== "riding" || !now.goal) { trip.clear(); return; }
    leave(true);
    const exit = driveState.exit!;
    // Step out facing the place, with the car behind the camera instead of in front of it.
    exit.yaw = Math.atan2(exit.x - now.goal.x, exit.z - now.goal.z);
    for (let step = 3.2; step > 0; step -= .8) {
      const x = exit.x - Math.sin(exit.yaw) * step, z = exit.z - Math.cos(exit.yaw) * step, [rx, rz] = resolvePosition(x, z, .6);
      if (Math.hypot(rx - x, rz - z) > .01 || worldFromLayout.blocked(x, z) || Math.hypot(x - body.x, z - body.z) < 5) continue;
      exit.x = x; exit.z = z; break;
    }
    trip.set({ ...now, mode: "there", route: null });
  };
  const skip = () => {
    if (!st.auto || !st.stop) return;
    place(st.stop.x, st.stop.z, st.stop.heading);
    arrive();
  };
  const takeWheel = () => { if (!st.auto) return; st.auto = null; trip.clear(); };

  const leave = (force = false) => {
    if (!driveState.active || (!force && Math.abs(st.body.vf) > 3)) return;
    const spot = exitSpot(st.body, worldFromLayout, (x, z) => sim.cars.some((c) => Math.hypot(c.x - x, c.z - z) < 2.5));
    st.body.vx = 0; st.body.vz = 0; st.body.vf = 0; st.body.vl = 0;
    st.auto = null; trip.clear();
    st.keys.clear(); driveInput.throttle = 0; driveInput.steer = 0; driveInput.handbrake = false;
    driveState.exit = spot;
    driveState.active = false;
    driveState.speed = 0;
    const cam = camera as PerspectiveCamera;
    cam.fov = st.fov; cam.updateProjectionMatrix();
    stopAudio();
    st.near = true; // force the next frame to re-evaluate and re-send the prompt
    setPrompt(false, false);
    window.dispatchEvent(new CustomEvent(DRIVE_EVENT, { detail: { active: false } }));
  };

  // Always reach the latest closures from long-lived listeners.
  const api = useRef({ enter, leave, call, ride, skip, takeWheel });
  api.current = { enter, leave, call, ride, skip, takeWheel };

  useEffect(() => {
    const media = matchMedia("(prefers-reduced-motion: reduce)");
    st.reduced = media.matches;
    const onMedia = () => { st.reduced = media.matches; };
    media.addEventListener("change", onMedia);
    const down = (e: KeyboardEvent) => {
      if (st.paused || typingTarget(e) || e.metaKey || e.ctrlKey || e.altKey) return;
      const k = e.key.toLowerCase();
      if (k === "e") {
        if (e.repeat) return;
        if (driveState.active) api.current.leave(); else if (st.near) api.current.enter();
        return;
      }
      if (!driveState.active) return;
      if (["w", "a", "s", "d", "arrowup", "arrowdown", "arrowleft", "arrowright", " "].includes(k)) { st.keys.add(k); api.current.takeWheel(); e.preventDefault(); e.stopPropagation(); }
    };
    const up = (e: KeyboardEvent) => { st.keys.delete(e.key.toLowerCase()); };
    const clear = () => { st.keys.clear(); driveInput.throttle = 0; driveInput.steer = 0; driveInput.handbrake = false; };
    const toggle = (e: Event) => {
      const force = Boolean((e as CustomEvent<{ force?: boolean }>).detail?.force);
      if (force) { api.current.leave(true); return; }
      if (st.paused) return;
      if (driveState.active) api.current.leave(); else if (st.near) api.current.enter();
    };
    const pause = (e: Event) => {
      st.paused = Boolean((e as CustomEvent<{ paused?: boolean }>).detail?.paused);
      clear();
      if (st.paused) { void st.audio?.ctx.suspend(); } else if (driveState.active) { void st.audio?.ctx.resume(); }
    };
    window.addEventListener("world:drive-pause", pause);
    const requests: [string, (e: Event) => void][] = [
      [CAR_CALL_EVENT, () => api.current.call()], [CAR_RIDE_EVENT, (e) => api.current.ride((e as CustomEvent<string>).detail)],
      [CAR_SKIP_EVENT, () => api.current.skip()], [CAR_WHEEL_EVENT, () => api.current.takeWheel()],
    ];
    for (const [name, run] of requests) window.addEventListener(name, run);
    const element = gl.domElement;
    const pdown = (e: PointerEvent) => { if (driveState.active) { st.look.drag = true; st.look.last = performance.now() / 1000; element.setPointerCapture?.(e.pointerId); } };
    const pmove = (e: PointerEvent) => {
      if (!st.look.drag) return;
      st.look.yaw = clamp(st.look.yaw - e.movementX * 0.006, -2.6, 2.6);
      st.look.pitch = clamp(st.look.pitch + e.movementY * 0.004, -0.35, 0.6);
      st.look.last = performance.now() / 1000;
    };
    const pup = () => { st.look.drag = false; st.look.last = performance.now() / 1000; };
    window.addEventListener("keydown", down, true);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", clear);
    document.addEventListener("visibilitychange", clear);
    window.addEventListener(DRIVE_TOGGLE_EVENT, toggle);
    element.addEventListener("pointerdown", pdown);
    window.addEventListener("pointermove", pmove);
    window.addEventListener("pointerup", pup);
    window.addEventListener("pointercancel", pup);
    return () => {
      media.removeEventListener("change", onMedia);
      window.removeEventListener("keydown", down, true);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", clear);
      document.removeEventListener("visibilitychange", clear);
      window.removeEventListener(DRIVE_TOGGLE_EVENT, toggle);
      window.removeEventListener("world:drive-pause", pause);
      for (const [name, run] of requests) window.removeEventListener(name, run);
      trip.clear(); driveState.moving = false;
      element.removeEventListener("pointerdown", pdown);
      window.removeEventListener("pointermove", pmove);
      window.removeEventListener("pointerup", pup);
      window.removeEventListener("pointercancel", pup);
      stopAudio();
      if (driveState.active) { driveState.active = false; driveState.speed = 0; window.dispatchEvent(new CustomEvent(DRIVE_EVENT, { detail: { active: false } })); }
      driveObstacles.length = 0;
      st.keys.clear();
    };
  }, [gl, rig, st]); // eslint-disable-line react-hooks/exhaustive-deps
  useDeferredDispose(() => {
    rig.batches.forEach((b) => { b.mesh.dispose(); b.material.dispose(); });
    rig.baked.bodies.forEach((p) => p.geometry.dispose()); rig.baked.wheels.forEach((w) => w.parts.forEach((p) => p.geometry.dispose()));
    rig.plane.dispose(); rig.tex.dispose(); rig.shadow.dispose(); rig.head.dispose(); rig.tail.dispose(); rig.markMat.dispose(); rig.marks.dispose();
  });

  // Finding every hidden star earns gold paint.
  const gold = useStars().length === STARS.length;
  useEffect(() => {
    if (!gold) return;
    const painted = rig.batches.filter((b) => b.material.map && !/GLASS|HEADLIGHTS|lamps/.test(b.material.name));
    const before = painted.map((b) => b.material.map);
    if (!before[0]) return;
    const texture = goldPaint(before[0]);
    painted.forEach((b) => { b.material.map = texture; });
    return () => { painted.forEach((b, i) => { b.material.map = before[i]; }); texture.dispose(); };
  }, [gold, rig]);

  /** One frame of the autopilot: watch the traffic and the visitor, stop at the crossing, arrive. */
  const autopilot = (p: Pilot, dt: number) => {
    const list = st.ahead;
    let n = 0;
    const add = (x: number, z: number, radius: number, vx = 0, vz = 0) => { const o = (list[n++] ??= { x: 0, z: 0, radius: 0, vx: 0, vz: 0 }); o.x = x; o.z = z; o.radius = radius; o.vx = vx; o.vz = vz; };
    for (const c of sim.cars) {
      if (Math.hypot(c.x - st.body.x, c.z - st.body.z) > 45) continue;
      const s = Math.sin(c.heading), h = Math.cos(c.heading);
      for (const o of [-1.4, 0, 1.4]) add(c.x + s * o, c.z + h * o, .95, s * c.v, h * c.v);
    }
    if (!driveState.active && playerState.y < 1.5) add(playerState.x, playerState.z, .5);
    list.length = n;
    const input = pilot(p, st.body, dt, list, signal.cars !== "green");
    tripProgress.at = p.at; tripProgress.left = remaining(p);
    if (!input) { arrive(); return { throttle: 0, steer: 0, handbrake: true }; }
    // Wedged for good (say, against a car it cannot pass): carry on from the next clear stretch of the route.
    if (p.at > st.reached + 2) { st.reached = p.at; st.noProgress = 0; } else if (signal.cars === "green" || p.stuck) st.noProgress += dt;
    if (st.noProgress > 25) {
      const i = Math.min(p.route.n - 2, p.at + 8);
      place(p.route.x[i], p.route.z[i], Math.atan2(p.route.x[i + 1] - p.route.x[i], p.route.z[i + 1] - p.route.z[i]));
      p.at = i; p.ghost = 5; st.noProgress = 0;
    }
    return input;
  };

  // ---- Frame -------------------------------------------------------------------------------
  useFrame(({ clock }, delta) => {
    const dt = Math.min(delta, 0.05);
    const b = st.body;
    const active = driveState.active;
    const now = clock.elapsedTime;

    // Input.
    const k = st.keys;
    const keyThrottle = (k.has("w") || k.has("arrowup") ? 1 : 0) - (k.has("s") || k.has("arrowdown") ? 1 : 0);
    const keySteer = (k.has("d") || k.has("arrowright") ? 1 : 0) - (k.has("a") || k.has("arrowleft") ? 1 : 0);
    const auto = st.auto ? autopilot(st.auto, dt) : null;
    const input = auto ?? (active
      ? { throttle: clamp(keyThrottle + driveInput.throttle, -1, 1), steer: clamp(keySteer + driveInput.steer, -1, 1), handbrake: k.has(" ") || driveInput.handbrake }
      : { throttle: 0, steer: 0, handbrake: true });

    // Traffic as circles, two per car.
    const circles = st.noTraffic;
    let n = 0;
    for (const c of sim.cars) {
      const sx = Math.sin(c.heading) * 1.2, sz = Math.cos(c.heading) * 1.2;
      circles[n * 3] = c.x + sx; circles[n * 3 + 1] = c.z + sz; circles[n * 3 + 2] = 0.95; n++;
      circles[n * 3] = c.x - sx; circles[n * 3 + 1] = c.z - sz; circles[n * 3 + 2] = 0.95; n++;
    }
    const awake = active || !!st.auto;
    driveState.moving = awake;
    if (awake || Math.hypot(b.vx, b.vz) > 0.01) {
      st.acc += dt;
      let guard = 12;
      while (st.acc >= STEP && guard-- > 0) {
        stepDrive(b, input, STEP, worldFromLayout);
        if (!st.auto?.ghost) collideCircles(b, circles, n);
        st.acc -= STEP;
      }
      if (guard <= 0) st.acc = 0;
    }
    // The car is solid for traffic: two circles on its centre line.
    while (driveObstacles.length < 2) driveObstacles.push({ x: 0, z: 0, radius: 1.3 });
    const sx = Math.sin(b.heading), cz = Math.cos(b.heading);
    driveObstacles[0].x = b.x + sx * 1.3; driveObstacles[0].z = b.z + cz * 1.3;
    driveObstacles[1].x = b.x - sx * 1.3; driveObstacles[1].z = b.z - cz * 1.3;
    driveState.x = b.x; driveState.z = b.z; driveState.heading = b.heading; driveState.speed = active ? Math.abs(b.vf) : 0;

    // Prompt: only when the visitor is on foot and close.
    if (!active) {
      const near = playerState.y < 1.8 && Math.hypot(playerState.x - b.x, playerState.z - b.z) < 5.5;
      setPrompt(near, false);
    }

    // Visual body: springs, wheels, lights.
    const pT = clamp(-b.accel * 0.011, -0.08, 0.08);
    const rT = clamp(b.vf * b.yawRate * 0.014, -0.08, 0.08);
    st.pv += (80 * (pT - st.pitch) - 11 * st.pv) * dt; st.pitch += st.pv * dt;
    st.rv += (90 * (rT - st.roll) - 11 * st.rv) * dt; st.roll += st.rv * dt;
    const hT = (b.impact > 0.5 ? -0.03 : 0) + 0.006 * Math.sin(b.distance * 2.6) * clamp(Math.abs(b.vf) / 8, 0, 1);
    st.hv += (200 * (hT - st.heave) - 18 * st.hv) * dt; st.heave += st.hv * dt;
    st.y += (surfaceY(b.x, b.z) - st.y) * Math.min(1, dt * 14);
    const g = root.current;
    if (g) {
      // The parked car is a speck from far away, and it is one of the heaviest things outdoors.
      g.visible = active || Math.hypot(camera.position.x - b.x, camera.position.z - b.z) < (phone ? 90 : 200);
      g.position.set(b.x, st.y, b.z);
      g.rotation.y = b.heading;
      const spin = b.distance / GLB_CARS.sports.wheelRadius;
      const turn = (m: Matrix4) => { st.a.multiply(m); };
      st.a.makeTranslation(0, 0.5 + st.heave, 0);
      turn(st.b.makeRotationX(st.pitch)); turn(st.b.makeRotationZ(st.roll)); turn(st.b.makeTranslation(0, -0.5, 0));
      rig.places[0].copy(st.a);
      rig.baked.wheels.forEach((w, i) => {
        st.a.makeTranslation(...w.hub);
        if (i < 2) turn(st.b.makeRotationY(b.steer));
        if (i % 2) turn(st.b.makeRotationY(Math.PI));
        turn(st.b.makeRotationX(i % 2 ? -spin : spin));
        rig.places[i + 1].copy(st.a);
      });
      for (const { mesh, ids, parts } of rig.batches) parts.forEach((part, k) => mesh.setMatrixAt(ids[k][0], rig.places[part]));
    }
    const night = envState.night;
    const lightsOn = night > 0.12 || envState.overcast > 0.65;
    rig.head.opacity = lightsOn ? clamp(0.2 + night * 0.25, 0, 0.5) : 0;
    const braking = awake && ((input.throttle < -0.1 && b.vf > 0.5) || input.handbrake || b.accel < -4);
    st.brake += ((braking ? 1 : 0) - st.brake) * Math.min(1, dt * 12);
    rig.lamps.forEach((m) => { m.emissiveIntensity = lightsOn ? 1.6 + night : 0.1; });
    rig.tails.forEach((m) => { m.emissiveIntensity = (lightsOn ? 1.0 : 0.15) + st.brake * 2.6; });
    rig.tail.opacity = clamp((lightsOn ? 0.18 : 0) + st.brake * 0.55, 0, 1);
    // Lamps and glass are a pixel or two from this far away, and in the dark the glow on the road still shows.
    const near = Math.hypot(camera.position.x - b.x, camera.position.z - b.z) < 70;
    for (const { mesh, material } of rig.batches) if (/HEADLIGHTS|lamps|GLASS/.test(material.name)) mesh.visible = near;
    // Nothing to draw while the lights are off.
    rig.head.visible = rig.head.opacity > .01; rig.tail.visible = rig.tail.opacity > .01;

    // Tyre marks while sliding or braking hard.
    const slide = b.slip > 2.3 || (input.handbrake && Math.abs(b.vf) > 5) || (b.accel < -9 && b.vf > 8);
    if (active && slide && worldQuality.tier !== "low" && now - st.markAt > 0.03) {
      st.markAt = now;
      const rs = Math.sin(b.heading), rc = Math.cos(b.heading);
      for (const side of [-1, 1]) {
        const wx = b.x - rs * 1.3 - rc * side * 0.8, wz = b.z - rc * 1.3 + rs * side * 0.8;
        st.a.makeRotationY(b.heading).setPosition(wx, st.y + 0.02, wz);
        st.b.makeScale(0.2, 1, 0.7);
        st.m.multiplyMatrices(st.a, st.b);
        rig.marks.setMatrixAt(st.markIdx % 260, st.m);
        st.markIdx++;
      }
      rig.marks.count = Math.min(260, st.markIdx);
      rig.marks.instanceMatrix.needsUpdate = true;
    }

    // Sound.
    if (st.audio) {
      const { ctx, osc, gain, filter } = st.audio;
      const sp = Math.abs(b.vf);
      const target = driveAudio.muted || !active ? 0 : 0.035 + 0.02 * Math.abs(input.throttle);
      osc.frequency.setTargetAtTime(48 + sp * 4.2 + Math.abs(input.throttle) * 14, ctx.currentTime, 0.08);
      filter.frequency.setTargetAtTime(260 + sp * 22, ctx.currentTime, 0.1);
      gain.gain.setTargetAtTime(target, ctx.currentTime, 0.15);
    }

    // Chase camera: only the yaw and the distance are smoothed, never the world position, so the car
    // stays centred and 6 to 8 m away at any speed.
    if (!active) return;
    const cam = camera as PerspectiveCamera;
    const speed = Math.hypot(b.vx, b.vz);
    const velDir = Math.atan2(b.vx, b.vz);
    const lead = speed > 4 && b.vf > 0 ? clamp(angleDiff(velDir, b.heading), -0.5, 0.5) * 0.35 : 0;
    st.camYaw += angleDiff(b.heading + lead, st.camYaw) * Math.min(1, dt * (st.reduced ? 8 : 3.2));
    if (!st.look.drag && performance.now() / 1000 - st.look.last > 1.2) {
      const back = Math.min(1, dt * 2.5);
      st.look.yaw -= st.look.yaw * back; st.look.pitch -= st.look.pitch * back;
    }
    const yaw = st.camYaw + st.look.yaw;
    const wantDist = 6.6 + (st.reduced ? 0 : Math.min(speed, 28) / 28 * 1.2);
    const hx = b.x, hz = b.z;
    if (driveState.seat) {
      // From behind the wheel, which this car has in the middle.
      const s = Math.sin(b.heading), c = Math.cos(b.heading), look = b.heading + st.look.yaw;
      camera.position.set(b.x + s * SEAT.z - c * SEAT.x, st.y + SEAT.y, b.z + c * SEAT.z + s * SEAT.x);
      st.look3.set(camera.position.x + Math.sin(look) * 10, camera.position.y - .3 - st.look.pitch * 8, camera.position.z + Math.cos(look) * 10);
      camera.lookAt(st.look3);
      st.ready = false;
      return;
    }
    // Largest distance (up to wantDist) at which the camera stays clear of buildings, trees and the shore.
    let clear = wantDist;
    for (let f = 1; f >= 0.2; f -= 0.2) {
      const d = wantDist * f;
      const px = hx - Math.sin(yaw) * d, pz = hz - Math.cos(yaw) * d;
      const [rx, rz] = resolvePosition(px, pz, 0.6);
      if (Math.hypot(rx - px, rz - pz) < 0.02 && !worldFromLayout.blocked(px, pz)) { clear = d; break; }
      clear = d * 0.5;
    }
    if (!st.ready) { st.dist = clear; st.ready = true; }
    st.dist += (clear - st.dist) * (clear < st.dist ? 1 : Math.min(1, dt * 2));
    const height = 2.2 + st.look.pitch * 4 + (st.reduced ? 0 : Math.min(speed, 28) * 0.012);
    camera.position.set(hx - Math.sin(yaw) * st.dist, Math.max(0.8, st.y + height), hz - Math.cos(yaw) * st.dist);
    st.look3.set(b.x + Math.sin(b.heading) * (1.5 + speed * 0.06), st.y + 1.2 + st.look.pitch * 2, b.z + Math.cos(b.heading) * (1.5 + speed * 0.06));
    camera.lookAt(st.look3);
    const fovT = st.fov + (st.reduced ? 0 : Math.min(speed, 28) / 28 * 10);
    if (Math.abs(cam.fov - fovT) > 0.05) { cam.fov += (fovT - cam.fov) * Math.min(1, dt * 4); cam.updateProjectionMatrix(); }
  });

  const sp = GLB_CARS.sports;
  return (
    <>
      <group ref={root} name="drive-car" position={[PARKED.x, 0.1, PARKED.z]} rotation-y={PARKED.heading} onClick={(e) => { if (st.near && !st.paused) { e.stopPropagation(); api.current.enter(); } }}>
        {rig.batches.map((b, i) => <primitive key={i} object={b.mesh} />)}
        <mesh geometry={rig.plane} material={rig.shadow} position={[0, 0.012, 0]} scale={[sp.width * 1.35, 1, sp.length * 1.2]} />
        <mesh geometry={rig.plane} material={rig.head} position={[0, 0.016, sp.length / 2 + 4.2]} scale={[5.5, 1, 9]} />
        <mesh geometry={rig.plane} material={rig.tail} position={[0, 0.016, -sp.length / 2 - 1.1]} scale={[sp.width * 1.6, 1, 3.2]} />
      </group>
      <primitive object={rig.marks} />
    </>
  );
}
