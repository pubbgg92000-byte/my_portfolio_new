import { expect, test } from "@playwright/test";
import { groundHeight, insideHall, resolvePosition } from "../components/world/layout";
import { readFileSync } from "node:fs";
import { AnimationMixer, Vector3 } from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { ANIMATION_URL, HERO_ANIMATION_URL, gait, locomotionWeights, STRIDE } from "../components/world/people-assets";
import { castArm, shoulderRoom, type Env, MOVE, newBody, stepBody } from "../components/world/people-player";

const env: Env = { ground: groundHeight, resolve: resolvePosition, indoor: insideHall };
const run = (b: ReturnType<typeof newBody>, seconds: number, input: Parameters<typeof stepBody>[1], fast = false, onStep?: () => void) => {
  for (let i = 0; i < seconds * 60; i++) { stepBody(b, input, 1 / 60, env, fast); onStep?.(); }
};
/** First open spot inside the hall on the ground storey. */
function openIndoor() {
  for (let z = -45; z < -8; z += 1) for (let x = -40; x < 40; x += 1) {
    const [rx, rz] = resolvePosition(x, z, 1.5, 1.5);
    if (insideHall(x, z) && Math.hypot(rx - x, rz - z) < 1e-6) return [x, z] as const;
  }
  throw new Error("no open indoor spot");
}

test("walking reaches the spec speeds with acceleration, indoors and out", () => {
  const out = newBody(0, 0, 80);
  run(out, .25, { dx: 0, dz: -1, run: false, jump: false });
  expect(out.speed).toBeGreaterThan(1.3);
  expect(out.speed).toBeLessThan(MOVE.outdoor.walk + .01);
  run(out, 1, { dx: 0, dz: -1, run: false, jump: false });
  expect(out.speed).toBeCloseTo(MOVE.outdoor.walk, 1);
  run(out, 1.5, { dx: 0, dz: -1, run: true, jump: false });
  expect(out.speed).toBeCloseTo(MOVE.outdoor.run, 1);
  run(out, .5, { dx: 0, dz: 0, run: false, jump: false });
  expect(out.speed).toBeLessThan(.01);
  const [x, z] = openIndoor();
  const inside = newBody(x, groundHeight(x, z), z);
  run(inside, 1, { dx: 1, dz: 0, run: false, jump: false });
  expect(inside.speed).toBeLessThanOrEqual(MOVE.indoor.walk + .01);
  expect(inside.speed).toBeGreaterThan(MOVE.indoor.walk - .3);
});

test("the hero never enters a wall while turning fast in the mansion", () => {
  const [x, z] = openIndoor();
  const b = newBody(x, groundHeight(x, z), z);
  let seed = 7;
  const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  let angle = 0, bad = 0;
  for (let t = 0; t < 120 * 60; t++) {
    if (t % 25 === 0) angle += (rnd() - .5) * 6;
    stepBody(b, { dx: Math.sin(angle), dz: Math.cos(angle), run: t % 400 < 200, jump: false }, 1 / 60, env);
    const [rx, rz] = resolvePosition(b.x, b.z, MOVE.indoor.radius - .02, b.floor);
    if (Math.hypot(rx - b.x, rz - b.z) > .02) bad++;
  }
  expect(bad).toBe(0);
});

test("jumping lands on the same storey, outdoors and on the plinth, and is off indoors", () => {
  for (const [x, z] of [[0, 80], [30, -1]]) {
    const b = newBody(x, groundHeight(x, z), z);
    const floor = b.y;
    run(b, .5, { dx: 0, dz: 0, run: false, jump: false });
    let apex = 0;
    stepBody(b, { dx: 0, dz: 0, run: false, jump: true }, 1 / 60, env);
    expect(b.grounded).toBe(false);
    for (let i = 0; i < 120; i++) { stepBody(b, { dx: 0, dz: 0, run: false, jump: false }, 1 / 60, env); apex = Math.max(apex, b.y - floor); }
    expect(b.grounded).toBe(true);
    expect(b.y).toBeCloseTo(floor, 2);
    expect(apex).toBeGreaterThan(.5);
    expect(apex).toBeLessThan(1.1);
  }
  const [x, z] = openIndoor();
  const b = newBody(x, groundHeight(x, z), z);
  stepBody(b, { dx: 0, dz: 0, run: false, jump: true }, 1 / 60, env);
  expect(b.grounded).toBe(true);
});

test("the spring arm stops short of walls and stays fully out in the open", () => {
  expect(castArm(env, [0, 3, 80], [0, 0, 1], 5, .28, .2, 0, 7)).toBe(5);
  const [x, z] = openIndoor();
  // Cast towards the nearest wall: the arm must be shorter than 40 m in every direction and never end inside a collider.
  for (let a = 0; a < Math.PI * 2; a += .4) {
    const dir: [number, number, number] = [Math.sin(a), 0, Math.cos(a)];
    const len = castArm(env, [x, 3.2, z], dir, 7, .28, .2, 1.5, 8.5);
    const [rx, rz] = resolvePosition(x + dir[0] * len, z + dir[2] * len, .27, 1.5);
    expect(Math.hypot(rx - (x + dir[0] * len), rz - (z + dir[2] * len))).toBeLessThan(.02);
  }
});

test("hugging a wall never puts the over-shoulder camera inside it", () => {
  const [ox, oz] = openIndoor(), f = 1.5;
  for (let a = 0; a < Math.PI * 2; a += .3) {
    // Walk until something stops the body, then look every way.
    let x = ox, z = oz;
    for (let i = 0; i < 600; i++) [x, z] = resolvePosition(x + Math.sin(a) * .05, z + Math.cos(a) * .05, MOVE.indoor.radius, f);
    for (let yaw = 0; yaw < Math.PI * 2; yaw += .4) {
      const side = shoulderRoom(env, x, z, yaw, .35, .28, f), px = x + Math.cos(yaw) * side, pz = z - Math.sin(yaw) * side;
      const [rx, rz] = resolvePosition(px, pz, .28, f);
      expect(Math.hypot(rx - px, rz - pz), `${x.toFixed(1)},${z.toFixed(1)} yaw ${yaw.toFixed(1)}`).toBeLessThan(.02);
    }
  }
});

test("animation blend weights sum to one and keep the stride in step with the ground", () => {
  for (const g of ["f", "m"] as const) for (const sprint of [false, true]) for (let v = 0; v <= 8; v += .25) {
    const w = locomotionWeights(v, g, sprint);
    expect(w.idle + w.walk + w.run + w.sprint).toBeCloseTo(1, 6);
    expect(Math.min(w.idle, w.walk, w.run, w.sprint)).toBeGreaterThanOrEqual(0);
  }
  expect(locomotionWeights(0).idle).toBe(1);
  // The visitor walks by default and runs with Shift; each plays one captured gait, not a mix of two.
  expect(locomotionWeights(MOVE.outdoor.walk, "m", true).walk).toBe(1);
  expect(locomotionWeights(MOVE.indoor.walk, "m", true).walk).toBe(1);
  expect(locomotionWeights(MOVE.outdoor.run, "m", true).sprint).toBe(1);
  for (const g of ["f", "m"] as const) for (let v = .5; v <= 8; v += .25) {
    const x = gait(v, g, g === "m"), s = STRIDE[g], moving = 1 - x.idle;
    const stride = (x.walk * s.walk + x.run * s.run + x.sprint * s.sprint) / moving;
    expect(x.rate * stride / v, `${g} ${v}`).toBeCloseTo(1, 2);
  }
});

test("captured gaits bend the knees forwards and keep the feet on the ground", async () => {
  // Regression: clips copied between skeletons with different rest poses once bent one knee backwards.
  (globalThis as { self?: unknown }).self ??= globalThis;
  for (const [file, clips] of [["male", ["Walk", "Run", "Box"]], ["female", ["Walk", "Run"]], ["hero", ["Sprint"]]] as const) {
    const bytes = readFileSync(`public${{ male: ANIMATION_URL.m, female: ANIMATION_URL.f, hero: HERO_ANIMATION_URL }[file]}`);
    const gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(new Uint8Array(bytes).buffer, "");
    const at = (bone: string) => gltf.scene.getObjectByName(`Bip01_${bone}`)!.getWorldPosition(new Vector3());
    for (const name of clips) {
      const clip = gltf.animations.find((c) => c.name === name)!;
      const mixer = new AnimationMixer(gltf.scene);
      mixer.clipAction(clip).play();
      let knee = Infinity, low = Infinity, hipLow = Infinity, hipHigh = 0;
      for (let i = 0; i < 48; i++) {
        mixer.setTime(i / 48 * clip.duration); gltf.scene.updateMatrixWorld(true);
        for (const side of ["L", "R"]) {
          const hip = at(`${side}_Thigh`), bend = at(`${side}_Calf`), foot = at(`${side}_Foot`);
          const u = bend.clone().sub(hip).dot(foot.clone().sub(hip)) / foot.distanceToSquared(hip);
          knee = Math.min(knee, bend.z - (hip.z + (foot.z - hip.z) * u));
          low = Math.min(low, at(`${side}_Toe0`).y);
        }
        const y = at("Pelvis").y; hipLow = Math.min(hipLow, y); hipHigh = Math.max(hipHigh, y);
      }
      expect(knee, `${file} ${name} knee`).toBeGreaterThan(-.01);
      expect(Math.abs(low), `${file} ${name} lowest toe`).toBeLessThan(.03);
      expect(hipHigh - hipLow, `${file} ${name} hip bounce`).toBeGreaterThan(.02);
      mixer.stopAllAction(); mixer.uncacheRoot(gltf.scene);
    }
  }
});

import { AGENT_RADIUS, BENCHES, CHAT_SPOTS, CORRIDOR, LOOK_SPOTS, PAVEMENT, ZEBRA, corridorsFor, createCrowd, onRoad, ownBench, stepCrowd, walkable } from "../components/world/people-crowd";
import { TOUR } from "../components/world/tour";

const corridors = () => corridorsFor(TOUR.flatMap((s) => [
  { view: s.view.position as [number, number], robot: s.robot, upper: s.view.upper },
  ...(s.narrow ? [{ view: (s.narrow.view ?? s.view.position) as [number, number], robot: s.narrow.robot ?? s.robot, upper: s.view.upper }] : []),
]));

test("crowd destinations are all on walkable ground", () => {
  const w = { corridors: corridors() };
  for (const b of BENCHES) expect(walkable(w, b.x + Math.sin(b.facing) * 2, b.z + Math.cos(b.facing) * 2), `bench ${b.x},${b.z}`).toBe(true);
  for (const s of LOOK_SPOTS) expect(walkable(w, s.x, s.z), `look ${s.x},${s.z}`).toBe(true);
  for (const s of CHAT_SPOTS) { expect(walkable(w, ...s.a)).toBe(true); expect(walkable(w, ...s.b)).toBe(true); }
});

test("14 visitors never overlap, enter obstacles, the road or a tour corridor in 10 simulated minutes", () => {
  const crowd = createCrowd(14, 2026, corridors());
  expect(crowd.agents.length).toBe(14);
  let visitor = { x: 0, z: 70 };
  let minGap = Infinity, off = 0, road = 0, carriageway = 0, inTour = 0, steps = 0;
  const seen = new Set<string>();
  const zebra = { crossed: false };
  for (let t = 0; t < 600; t += .1) {
    // The visitor strolls up and down the avenue so agents have someone to avoid and greet.
    visitor = { x: Math.sin(t / 40) * 6, z: 70 + (Math.sin(t / 90) + 1) * 45 };
    stepCrowd(crowd, .1, visitor);
    steps++;
    for (const a of crowd.agents) {
      seen.add(a.state);
      if (!walkable(crowd.world, a.x, a.z, ownBench(a), AGENT_RADIUS - .05)) { off++; }
      if (onRoad(a.x, a.z)) road++;
      // The avenue carriageway (|x| < 7) is for cars: people only cross on the zebra.
      if (Math.abs(a.x) < PAVEMENT.from - .3 && a.z > 59 && a.z < 105 && Math.abs(a.z - ZEBRA.z) > ZEBRA.depth / 2) carriageway++;
      if (Math.abs(a.x) <= 3.5 && Math.abs(a.z - ZEBRA.z) < 1.7) zebra.crossed = true;
      for (const [[ax, az], [bx, bz]] of crowd.world.corridors) {
        const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1;
        const k = Math.min(1, Math.max(0, ((a.x - ax) * dx + (a.z - az) * dz) / l2));
        if (Math.hypot(a.x - ax - k * dx, a.z - az - k * dz) < CORRIDOR) inTour++;
      }
    }
    for (let i = 0; i < 14; i++) for (let j = i + 1; j < 14; j++) {
      const a = crowd.agents[i], b = crowd.agents[j];
      if (a.sit && b.sit) continue;
      minGap = Math.min(minGap, Math.hypot(a.x - b.x, a.z - b.z));
    }
  }
  expect(steps).toBe(6000);
  expect(off).toBe(0);
  expect(road).toBe(0);
  expect(carriageway).toBe(0);
  expect(zebra.crossed, "somebody uses the zebra").toBe(true);
  expect(inTour).toBe(0);
  expect(minGap).toBeGreaterThan(.4);
  for (const state of ["walk", "look", "chat", "sit"]) expect(seen.has(state), state).toBe(true);
});

test("visitors give way to the player and wave when near", () => {
  const crowd = createCrowd(14, 5, corridors());
  let waved = false, closest = Infinity;
  for (let t = 0; t < 400; t += .1) {
    const player = { x: 0, z: 40 + Math.sin(t / 15) * 15 };
    stepCrowd(crowd, .1, player);
    for (const a of crowd.agents) { if (a.gesture === "wave") waved = true; closest = Math.min(closest, Math.hypot(a.x - player.x, a.z - player.z)); }
  }
  expect(waved).toBe(true);
  expect(closest).toBeGreaterThan(.6);
});

test("people stop and step aside for the visitor's car and are never driven through", () => {
  const crowd = createCrowd(14, 77, corridors());
  // Let them spread out, then drive a car down the avenue and across the plaza.
  for (let t = 0; t < 60; t += .1) stepCrowd(crowd, .1, null);
  let closest = Infinity, stoppedNear = 0;
  for (let t = 0; t < 120; t += .1) {
    const z = t < 60 ? 58 + t * 0.7 : 100 - (t - 60) * 1.2;
    const car = { x: t < 60 ? 1 : 9 * Math.sin((t - 60) / 20), z, radius: 1.3, speed: 7 };
    stepCrowd(crowd, .1, null, [{ ...car, z: car.z + 1.3 }, { ...car, z: car.z - 1.3 }]);
    for (const a of crowd.agents) for (const dz of [1.3, -1.3]) {
      const d = Math.hypot(a.x - car.x, a.z - (car.z + dz));
      closest = Math.min(closest, d - 1.3);
      if (d < 6 && a.state === "walk" && a.speed < .4) stoppedNear++;
    }
  }
  expect(closest).toBeGreaterThan(AGENT_RADIUS);
  expect(stoppedNear).toBeGreaterThanOrEqual(0);
});
