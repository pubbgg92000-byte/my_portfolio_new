"use client";

import { passingBoats } from "./afloat";
import { useGLTF } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { openDraws, take } from "./draw-budget";
import { inPicture } from "./people-view";
import { Birds } from "./birds";
import { trackTraffic } from "./beauty-car-clearance";
import { WetLights } from "./wet-lights-view";
import { passSignal } from "./beauty-passing";
import { Component, type ReactNode, Suspense, useEffect, useMemo, useRef, useState } from "react";
import {
  AdditiveBlending, BoxGeometry, BufferGeometry, CanvasTexture, Color, DoubleSide, Float32BufferAttribute, type Group, InstancedMesh, type Material, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial,
  PlaneGeometry, SRGBColorSpace, SphereGeometry, Vector3,
} from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { playerState } from "./player-state";
import { DriveCar } from "./traffic-drive";
import { driveObstacles } from "./traffic-drive-physics";
import { driveState } from "./drive-state";
import { envState, setAvenueSignal } from "./env-state";
import { crowdNow } from "./hero-actions";
import { POND } from "./layout";
import { painted } from "./env-geom";
import { trip } from "./car-trip";
import { Model, type ModelName } from "./model";
import { PARKED, STREET_CARS } from "./street-parking";
import { bakeVehicle, batchShapes, boatMaterial, buildBoat, buildHelicopter, type BoatKind, carMaterials, PAINTS, plainWheel, turnWheel } from "./traffic-vehicles";
import { AmbientTraffic, type Car } from "./traffic-sim";
import { remember, type Trail, TRAIL } from "./traffic-trail";
import { NEAR, pickFine } from "./traffic-near";
import { createCone } from "./view-cone";
import { isPhone, QUALITY_EVENT, type QualityTier, worldQuality } from "./quality";
import { useDispose } from "./use-dispose";
/** A wake is a flat sheet of 26 by 56 m; from the side it shows as little as something this size. */
const WAKE = { size: 2.4 };

/** Road surface height used by env-roads. */
export const ROAD_Y = 0.1;
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

/** The dark under a car: full nearly out to the sills, soft at the edge. */
function underTexture() {
  const c = document.createElement("canvas"); c.width = 64; c.height = 128;
  const g = c.getContext("2d")!, image = g.createImageData(64, 128);
  for (let y = 0; y < 128; y++) for (let x = 0; x < 64; x++) {
    const dx = Math.max(0, Math.abs(x - 31.5) / 32 - .55) / .45, dy = Math.max(0, Math.abs(y - 63.5) / 64 - .76) / .24, t = Math.max(0, 1 - Math.hypot(dx, dy));
    image.data.fill(255, (y * 64 + x) * 4, (y * 64 + x) * 4 + 3); image.data[(y * 64 + x) * 4 + 3] = 255 * t * t * (3 - 2 * t);
  }
  g.putImageData(image, 0, 0);
  return new CanvasTexture(c);
}
function radialTexture(stretch = 1) {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const g = c.getContext("2d")!;
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, "rgba(255,255,255,1)");
  grad.addColorStop(0.5, `rgba(255,255,255,${0.45 / stretch})`);
  grad.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  return t;
}

function wakeTexture() {
  const c = document.createElement("canvas");
  c.width = 128; c.height = 256;
  const g = c.getContext("2d")!;
  for (let y = 0; y < 256; y += 2) {
    const t = y / 256; // 0 at the boat, 1 far behind
    const spread = 6 + t * 52;
    const alpha = Math.pow(1 - t, 1.5);
    for (const side of [-1, 1]) {
      const grad = g.createRadialGradient(64 + side * spread, 256 - y, 0, 64 + side * spread, 256 - y, 6 + t * 8);
      grad.addColorStop(0, `rgba(255,255,255,${0.55 * alpha})`);
      grad.addColorStop(1, "rgba(255,255,255,0)");
      g.fillStyle = grad;
      g.fillRect(64 + side * spread - 14, 256 - y - 14, 28, 28);
    }
    const mid = g.createRadialGradient(64, 256 - y, 0, 64, 256 - y, 10 + t * 18);
    mid.addColorStop(0, `rgba(255,255,255,${0.35 * alpha})`);
    mid.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = mid;
    g.fillRect(0, 256 - y - 30, 128, 60);
  }
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  return t;
}

// ---- Cars -----------------------------------------------------------------------------------

/**
 * The four original cars modelled in Blender (public/models/vehicles). Sizes, seat and steering wheel come from each
 * <id>-v1.json; the light files (`lod` for desktops, `far` for phones) hold only body, glass and four wheels. The `near` files,
 * cut from the full models, are for the cars that pass close by.
 */
const MODELS = [
  { id: "ev-coupe-suv", length: 4.812, width: 1.929, wheelbase: 2.9, wheelRadius: 0.375, seat: [-0.37, 0.62, -0.12], roof: 1.588, wheel: [1.0, 0.46] },
  { id: "grand-tourer", length: 4.758, width: 1.918, wheelbase: 2.8, wheelRadius: 0.35, seat: [-0.36, 0.34, -0.56], roof: 1.298, wheel: [0.72, 0.02] },
  { id: "saloon", length: 5.108, width: 1.905, wheelbase: 3.05, wheelRadius: 0.36, seat: [-0.37, 0.46, -0.28], roof: 1.433, wheel: [0.84, 0.3] },
  { id: "roadster", length: 4.404, width: 1.838, wheelbase: 2.55, wheelRadius: 0.34, seat: [-0.36, 0.3, -0.42], roof: 1.08, wheel: [0.68, 0.16] },
  ...STREET_CARS,
] as const;
/** The first of the ordinary cars, which have no full model: their finest file for a phone is the plain one of the desktops. */
const ORDINARY = MODELS.length - STREET_CARS.length;
const modelUrl = (id: string, level: "far" | "lod" | "near") => `/models/vehicles/${id}-${level}-v1.glb`;

type Pose = { base: Matrix4; body: Matrix4 };
type Spring = { pitch: number; pv: number; roll: number; rv: number; heave: number; hv: number };
type Tmp = { a: Matrix4; b: Matrix4; m: Matrix4; c: Color };

/**
 * Ambient traffic: twelve cars (six on a phone), each with a destination: it arrives at the far end of the
 * avenue, parks in a marked bay for a while, then parks elsewhere or leaves (traffic-sim.ts, AmbientTraffic).
 */
function useTrafficSim(tier: QualityTier) {
  return useMemo(() => {
    const order = [4, 1, 5, 8, 0, 7, 2, 6, 3, 4, 8, 0];
    const count = tier === "low" || isPhone() ? 6 : 12;
    const cars = Array.from({ length: count }, (_, k) => {
      const type = order[k % order.length], sp = MODELS[type];
      return { tag: type * 100 + (k * 7) % PAINTS.length, length: sp.length, width: sp.width, wheelbase: sp.wheelbase, wheelRadius: sp.wheelRadius, accel: 1.6 + (k % 4) * 0.25, headway: 0.9 + (k % 3) * 0.2, v0: 9 + ((k * 5) % 4) * 1.2 };
    });
    return new AmbientTraffic({ cars, seed: 11 });
  }, [tier]);
}

// ---- Drivers ----------------------------------------------------------------------------------

/** A seated driver: head, shoulders, arms to the wheel and hands. Facing +z, on the right of the car (left-hand traffic). Painted with vertex colours. */
type Seat = { x: number; y: number; z: number; roof: number; wheel: [number, number]; shirt: string; phone: boolean };
function driverGeometry(seat: Seat): BufferGeometry {
  const { x, y, z, roof, wheel, shirt, phone } = seat;
  // The head sits about 0.72 m above the seat, and always below the roof (an open car has none to speak of).
  const head = Math.min(y + 0.72, roof - 0.12), shoulder = head - 0.2, wheelY = wheel[0], wheelZ = wheel[1];
  const part = (g: BufferGeometry, hex: string) => { g.deleteAttribute("uv"); return painted(g.toNonIndexed(), hex); };
  const box = (w: number, h: number, d: number, px: number, py: number, pz: number, hex: string) => part(new BoxGeometry(w, h, d).translate(px, py, pz), hex);
  const limb = (from: [number, number, number], to: [number, number, number], size: number, hex: string) => {
    const a = new Vector3(...from), b = new Vector3(...to), mid = a.clone().add(b).multiplyScalar(0.5);
    const g = new BoxGeometry(size, size, a.distanceTo(b)).applyMatrix4(new Matrix4().lookAt(a, b, new Vector3(0, 1, 0)).setPosition(mid));
    return part(g, hex);
  };
  const skin = "#c99673";
  const parts = [
    box(0.4, 0.5, 0.22, x, shoulder - 0.25, z, shirt),
    box(0.2, 0.23, 0.21, x, head, z + 0.03, skin), box(0.215, 0.07, 0.225, x, head + 0.13, z + 0.02, "#2b1d15"),
  ];
  if (!phone) {
    for (const side of [-1, 1]) {
      parts.push(limb([x + side * 0.22, shoulder - 0.08, z + 0.02], [x + side * 0.15, wheelY, wheelZ], 0.085, shirt), box(0.075, 0.075, 0.075, x + side * 0.15, wheelY, wheelZ, skin));
    }
    parts.push(box(0.36, 0.05, 0.05, x, wheelY, wheelZ + 0.03, "#15161a"));
  }
  const out = mergeGeometries(parts, false)!;
  parts.forEach((g) => g.dispose());
  return out;
}
const SHIRTS = ["#3f5f8a", "#8a4a3f", "#4a7a5d", "#c19a3f", "#6b4a8a"];

/** Spring-damped body pose: nose dips under braking, rolls outward in corners, tiny road shake. */
function poseCar(c: Car, sp: Spring, i: number, dt: number, lag: number, pose: Pose, t: Tmp) {
  const px = c.x + Math.sin(c.heading) * c.v * lag, pz = c.z + Math.cos(c.heading) * c.v * lag;
  const pT = clamp(-c.a * 0.011, -0.07, 0.07);
  const rT = clamp(c.v * c.v * c.curvature * 0.012, -0.07, 0.07);
  const hT = 0.008 * Math.sin(c.distance * 2.3 + i) * clamp(c.v / 8, 0, 1);
  sp.pv += (80 * (pT - sp.pitch) - 11 * sp.pv) * dt; sp.pitch += sp.pv * dt;
  sp.rv += (90 * (rT - sp.roll) - 11 * sp.rv) * dt; sp.roll += sp.rv * dt;
  sp.hv += (200 * (hT - sp.heave) - 18 * sp.hv) * dt; sp.heave += sp.hv * dt;
  pose.base.makeRotationY(c.heading).setPosition(px, ROAD_Y, pz);
  t.a.makeTranslation(0, 0.5 + sp.heave, 0);
  t.b.makeRotationX(sp.pitch); t.a.multiply(t.b);
  t.b.makeRotationZ(sp.roll); t.a.multiply(t.b);
  t.b.makeTranslation(0, -0.5, 0); t.a.multiply(t.b);
  pose.body.multiplyMatrices(pose.base, t.a);
}

/** Wheel matrix: stays on the road, front pair steers, all spin by distance / radius. */
function wheelMatrix(out: Matrix4, c: { steer: number; distance: number; wheelRadius: number }, pose: Pose, hub: [number, number, number], front: boolean, t: Tmp) {
  out.multiplyMatrices(pose.base, turnWheel(t.a, hub, front ? c.steer : 0, c.distance / c.wheelRadius));
}

function lighting() {
  const night = envState.night;
  const on = night > 0.12 || envState.overcast > 0.65;
  return { night, on, headI: on ? 2.2 + night : 0.35 };
}

/** `poses` are written by Fleet every frame; `ready` is set once the car models have loaded, so nothing is drawn before. */
type FleetShared = { poses: Pose[]; ready: boolean; /** Which cars are drawn just now: the traffic, then the parked ones. */ shown: boolean[] };

/** A car as ModelFleet draws it. */
type Shown = { x: number; z: number; heading: number; tag: number; brake: number; steer: number; distance: number; wheelRadius: number; length: number; width: number; standing?: { pose: Pose; paint: string } };
/** The cars that never leave the kerb. Nobody sits in them and their lamps are out. */
const STANDING: Shown[] = PARKED.map((c, i) => {
  const m = STREET_CARS[c.model], base = new Matrix4().makeRotationY(c.heading).setPosition(c.x, ROAD_Y, c.z);
  return { x: c.x, z: c.z, heading: c.heading, tag: (ORDINARY + c.model) * 100, brake: 0, steer: ((i * 7) % 5 - 2) * .06, distance: i * .37, wheelRadius: m.wheelRadius, length: m.length, width: m.width, standing: { pose: { base, body: base }, paint: c.paint } };
});

let farthest = 0;
/** Cars worth drawing: on screen or close by, and more than a few pixels tall. */
function drawn(cone: ReturnType<typeof createCone>, car: { x: number; z: number }) {
  farthest ||= isPhone() ? 120 : 220;
  return cone.sees(car.x, car.z, 3, 26) && cone.distance(car.x, car.z) < farthest;
}

/** Moves every car (springs, bends, braking) and draws the contact shadows and the light on the road. The cars themselves are in ModelFleet. */
function Fleet({ sim, shared }: { sim: AmbientTraffic; shared: FleetShared }) {
  useEffect(() => trackTraffic(sim.cars), [sim]);
  const root = useRef<Group>(null);
  const rig = useMemo(() => {
    const plane = new PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    const glowTex = radialTexture(), underTex = underTexture();
    const shadowMat = new MeshBasicMaterial({ map: underTex, color: "#000000", transparent: true, opacity: 0.72, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6 });
    const poolMat = new MeshBasicMaterial({ map: glowTex, color: "#ffffff", transparent: true, blending: AdditiveBlending, depthWrite: false, toneMapped: false });
    const mk = (g: BufferGeometry, m: MeshBasicMaterial | MeshStandardMaterial, n: number) => { const im = new InstancedMesh(g, m, Math.max(1, n)); im.frustumCulled = false; im.count = n; return im; };
    const shadows = mk(plane, shadowMat as unknown as MeshStandardMaterial, sim.cars.length + STANDING.length);
    const standing = STANDING.map((c) => new Matrix4().makeRotationY(c.heading).setPosition(c.x, ROAD_Y + .012, c.z).multiply(new Matrix4().makeScale(c.width * 1.35, 1, c.length * 1.2))), none = new Matrix4().makeScale(0, 0, 0);
    // Light on the road: in front of every car first, then behind every car, then the pieces of the trails.
    const pools = mk(plane, poolMat as unknown as MeshStandardMaterial, sim.cars.length * (2 + TRAIL.pieces));
    const trails: Trail[] = sim.cars.map(() => ({ x: new Float32Array(TRAIL.pieces), z: new Float32Array(TRAIL.pieces), n: 0 }));
    pools.setColorAt(0, new Color());
    const flat = [shadows, pools];
    const springs: Spring[] = sim.cars.map(() => ({ pitch: 0, pv: 0, roll: 0, rv: 0, heave: 0, hv: 0 }));
    shared.poses = sim.cars.map(() => ({ base: new Matrix4(), body: new Matrix4() }));
    return { standing, none, plane, glowTex, underTex, shadowMat, poolMat, shadows, pools, flat, springs, trails };
  }, [sim, shared]);

  useEffect(() => {
    const group = root.current;
    if (!group) return;
    rig.flat.forEach((m) => group.add(m));
    return () => { rig.flat.forEach((m) => group.remove(m)); };
  }, [rig]);
  // Freed with the rig, not with the component: a change of quality builds another traffic, and the rig with it.
  useDispose(() => {
    rig.flat.forEach((m) => m.dispose());
    rig.plane.dispose(); rig.glowTex.dispose(); rig.underTex.dispose();
    rig.shadowMat.dispose(); rig.poolMat.dispose();
  }, [rig]);

  const t = useMemo<Tmp & { obs: { x: number; z: number; radius: number }[]; keep: { x: number; z: number }[]; end: { x: number; z: number } }>(() => ({ a: new Matrix4(), b: new Matrix4(), m: new Matrix4(), c: new Color(), obs: [], keep: [], end: { x: 0, z: 0 } }), []);

  useFrame(({ camera }, delta) => {
    const dt = Math.min(delta, 0.05);
    // Obstacles: the visitor on foot, plus anything the drivable car publishes.
    t.obs.length = 0;
    if (!driveState.active && playerState.y < 1.5) t.obs.push({ x: playerState.x, z: playerState.z, radius: 0.5 });
    for (const o of driveObstacles) t.obs.push(o);
    sim.setObstacles(t.obs);
    sim.setPeople(crowdNow.people);
    // Where the visitor's own car is heading is no place to park.
    const route = trip.get().route;
    t.keep.length = 0;
    if (route && route.n) { t.end.x = route.x[route.n - 1]; t.end.z = route.z[route.n - 1]; t.keep.push(t.end); }
    sim.keepFree(t.keep);
    sim.update(delta);
    setAvenueSignal(sim.signal());

    const { on, night } = lighting();
    const beam = on ? clamp(0.18 + night * 0.25, 0, 0.45) : 0;
    const glow = worldQuality.tier !== "low" && shared.ready;
    // By day the light on the road is there only while somebody brakes.
    rig.pools.visible = glow && (on || sim.cars.some((c) => c.brake > .05));
    rig.shadows.visible = glow;
    const lag = sim.lag;
    // No car, no shadow.
    rig.standing.forEach((m, k) => { const i = sim.cars.length + k; rig.shadows.setMatrixAt(i, shared.shown[i] ? m : rig.none); });
    sim.cars.forEach((c, i) => {
      const pose = shared.poses[i];
      poseCar(c, rig.springs[i], i, dt, lag, pose, t);
      // Contact shadow and light pools lie on the road.
      t.a.makeTranslation(0, 0.012, 0).premultiply(pose.base);
      t.b.makeScale(c.width * 1.35, 1, c.length * 1.2);
      t.m.multiplyMatrices(t.a, t.b); rig.shadows.setMatrixAt(i, t.m);
      t.a.makeTranslation(0, 0.016, c.length / 2 + 4.2).premultiply(pose.base);
      t.b.makeScale(5.5, 1, 9);
      t.m.multiplyMatrices(t.a, t.b); rig.pools.setMatrixAt(i, t.m);
      rig.pools.setColorAt(i, t.c.set("#ffe2a8").multiplyScalar(beam));
      t.a.makeTranslation(0, 0.016, -c.length / 2 - 1.1).premultiply(pose.base);
      t.b.makeScale(c.width * 1.6, 1, 3.2);
      t.m.multiplyMatrices(t.a, t.b); rig.pools.setMatrixAt(sim.cars.length + i, t.m);
      t.c.setRGB(1, 0.08, 0.05).multiplyScalar(clamp((on ? 0.18 : 0) + c.brake * 0.55, 0, 1));
      rig.pools.setColorAt(sim.cars.length + i, t.c);
      const trail = rig.trails[i], first = sim.cars.length * 2 + i * TRAIL.pieces;
      let px = pose.base.elements[12], pz = pose.base.elements[14];
      remember(trail, px, pz);
      const far = clamp((Math.hypot(camera.position.x - px, camera.position.y, camera.position.z - pz) - 24) / 34, 0, 1);
      const strength = on ? far * clamp(night * 1.6, .25, 1) * clamp(c.v / 7, 0, 1) : 0;
      for (let k = 0; k < TRAIL.pieces; k++) {
        const there = strength > .01 && k < trail.n, qx = there ? trail.x[k] : px, qz = there ? trail.z[k] : pz, dx = px - qx, dz = pz - qz, long = Math.hypot(dx, dz);
        // Drawn at the height of the lamps, and longer than the gap, so the pieces run into each other.
        if (!there || long < .05) t.m.makeScale(0, 0, 0);
        else {
          t.a.makeRotationY(Math.atan2(dx, dz)).setPosition((px + qx) / 2, ROAD_Y + .62, (pz + qz) / 2);
          t.b.makeScale(1.7, 1, long * 1.9); t.m.multiplyMatrices(t.a, t.b);
          const toward = clamp(.5 + 1.6 * (dx * (camera.position.x - qx) + dz * (camera.position.z - qz)) / (long * Math.hypot(camera.position.x - qx, camera.position.y, camera.position.z - qz)), 0, 1);
          t.c.setRGB(.9 + toward * .3, .06 + toward * .98, .03 + toward * .77).multiplyScalar(strength * (1 - k / TRAIL.pieces) ** 1.3 * 1.25);
          rig.pools.setColorAt(first + k, t.c);
        }
        rig.pools.setMatrixAt(first + k, t.m);
        px = qx; pz = qz;
      }
    });
    for (const m of rig.flat) {
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
    }
  });
  return <group ref={root} />;
}

/** One piece of one model for one batch: `part` 0 is the body, 1 to 4 the wheels (front left, front right, rear left, rear right). */
type Shape = { geometry: BufferGeometry; model: number; part: number; /** Drawn on the plain car, the fine one, or both. */ level: 0 | 1 | null; /** Somebody at the wheel: not in a parked car. */ driver?: boolean; kind: "paint" | "trim" | "metal" | "glass" | "head" | "tail" | "left" | "right" };
const KIND: Record<string, Shape["kind"]> = { PAINT: "paint", TRIM: "trim", METAL: "metal", INTERIOR: "trim", GLASS: "glass", LAMP_HEAD: "head", LAMP_TAIL: "tail" };

type Models = { scene: Group }[];
/** Fetches the finer models and hands them over. */
function FineModels({ onReady }: { onReady: (models: Models) => void }) {
  const models = useGLTF(MODELS.map((m, i) => modelUrl(m.id, isPhone() && i >= ORDINARY ? "lod" : "near")));
  const given = useRef(false);
  useEffect(() => { if (!given.current) { given.current = true; onReady(models); } }, [models, onReady]);
  return null;
}

/**
 * The cars as five batches (one draw call per material, all four models together, driver included): paint, trim and metal
 * (the trim also holds the drivers, in vertex colours), glass, and the lamps. Nothing is drawn until the models have loaded.
 * The finer models follow once a car comes near; they join the same batches, for the nearest cars only (traffic-near.ts).
 */
function ModelFleet({ sim, shared, far, entered }: { sim: AmbientTraffic; shared: FleetShared; far: boolean; entered: boolean }) {
  const plain = far ? "far" : "lod";
  const models = useGLTF(MODELS.map((m) => modelUrl(m.id, plain))), key = models.map((m) => m.scene.uuid).join();
  const fleet = useMemo<Shown[]>(() => [...sim.cars, ...STANDING], [sim]);
  const root = useRef<Group>(null);
  const [wanted, setWanted] = useState(false), [fine, setFine] = useState<Models | null>(null);
  // The materials outlive the batches: when the finer models arrive no shader has to be built again.
  const look = useMemo(() => {
    const sources = new Map<string, MeshStandardMaterial>();
    models[0].scene.traverse((o) => { const m = (o as Mesh).material as MeshStandardMaterial | undefined; if (m) sources.set(m.name, m); });
    const mats = carMaterials();
    // Tinted, not opaque: the driver shows through the windows.
    mats.glass.transparent = true; mats.glass.opacity = 0.45; mats.glass.depthWrite = false; mats.glass.side = DoubleSide;
    const trim = new MeshStandardMaterial({ vertexColors: true, roughness: sources.get("TRIM")?.roughness ?? 0.6, metalness: 0.15, envMapIntensity: 1.1 });
    const metal = sources.get("METAL")?.clone() ?? new MeshStandardMaterial({ color: "#b8babf", roughness: 0.28, metalness: 0.9 });
    metal.envMapIntensity = 1.2;
    return { mats, trim, metal };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  const rig = useMemo(() => {
    const levels = [models, ...(fine ? [fine] : [])].map((all) => all.map((g) => bakeVehicle(g.scene)));
    const owned: BufferGeometry[] = [];
    // Same attributes everywhere, so the shapes of one material can share a batch; the trim also has vertex colours for the drivers.
    const prepare = (p: { geometry: BufferGeometry; material: MeshStandardMaterial }, kind: Shape["kind"]) => {
      const g = p.geometry.index ? p.geometry.toNonIndexed() : p.geometry.clone();
      for (const name of Object.keys(g.attributes)) if (name !== "position" && name !== "normal") g.deleteAttribute(name);
      if (kind === "trim") {
        const n = g.attributes.position.count, c = p.material.color, data = new Float32Array(n * 3);
        for (let i = 0; i < n; i++) c.toArray(data, i * 3);
        g.setAttribute("color", new Float32BufferAttribute(data, 3));
      }
      return g;
    };
    const shapes: Shape[] = [];
    levels.forEach((baked, l) => baked.forEach((b, model) => {
      const level = l as 0 | 1;
      const add = (parts: { geometry: BufferGeometry; material: MeshStandardMaterial }[], part: number) => {
        const by = new Map<Shape["kind"], BufferGeometry[]>();
        for (const p of parts) {
          // The metal of a phone's fine car goes with the trim: a batch of their own would be a draw call more.
          const kind = far && p.material.name === "METAL" ? "trim" : KIND[p.material.name];
          if (!kind) continue;
          by.set(kind, [...(by.get(kind) ?? []), prepare(p, kind)]);
        }
        for (const [kind, list] of by) {
          const geometry = list.length > 1 ? mergeGeometries(list, false)! : list[0];
          if (list.length > 1) list.forEach((g) => g.dispose());
          owned.push(geometry);
          shapes.push({ geometry, model, part, level, kind });
        }
      };
      // Doors stay shut and the steering wheel straight: back to where the bake took them from.
      for (const door of b.doors ?? []) door.parts.forEach((p) => p.geometry.translate(...door.hinge));
      b.steering?.parts.forEach((p) => p.geometry.applyMatrix4(b.steering!.basis!).translate(...b.steering!.at));
      add([...b.bodies, ...(b.doors ?? []).flatMap((x) => x.parts), ...(b.steering?.parts ?? [])], 0);
      b.wheels.forEach((w, k) => {
        if (level && !(far && model >= ORDINARY)) { add(w.parts, k + 1); return; }
        // Cut down as far as this, the wheels of the plain model are no longer round, nor centred on their hubs.
        const geometry = plainWheel(MODELS[model].wheelRadius, Math.sign(w.hub[0]), far && !level ? 12 : 24);
        w.hub[1] = MODELS[model].wheelRadius;
        owned.push(geometry); shapes.push({ geometry, model, part: k + 1, level, kind: "trim" });
      });
      // The driver, in the trim batch.
      const m = MODELS[model], g = driverGeometry({ x: m.seat[0], y: m.seat[1], z: m.seat[2], roof: m.roof, wheel: [m.wheel[0], m.wheel[1]], shirt: SHIRTS[model % SHIRTS.length], phone: far && !level });
      if (!level) for (const side of [-1, 1]) {
        const box = new BoxGeometry(.17,.075,.08);
        const geometry = box.toNonIndexed().translate(side*m.width*.36,.64,-m.length/2);
        box.dispose();
        geometry.deleteAttribute("uv");
        owned.push(geometry);
        shapes.push({ geometry, model, part: 0, level: null, kind: side < 0 ? "right" : "left" });
      }
      owned.push(g);
      shapes.push({ geometry: g, model, part: 0, level, driver: true, kind: "trim" });
    }));
    // Which car is which copy of its model.
    const cars = MODELS.map((_, model) => fleet.map((c, i) => (Math.floor(c.tag / 100) === model ? i : -1)).filter((i) => i >= 0));
    const batch = (kinds: Shape["kind"][], material: Material, shadow: boolean) => {
      const list = shapes.filter((s) => kinds.includes(s.kind));
      return { ...batchShapes(list.map((s) => s.geometry), material, list.map((s) => cars[s.model].length), shadow), list };
    };
    const solid = !isPhone();
    const paint = batch(["paint"], look.mats.paint, solid), trimB = batch(["trim"], look.trim, solid), metalB = batch(["metal"], look.metal, solid);
    const glass = batch(["glass"], look.mats.glass, false), lamps = batch(["head", "tail", "left", "right"], look.mats.lamps, false);
    const batches = [paint, trimB, metalB, glass, lamps].filter((b) => b.list.length);
    // Paint: the batch's own white, tinted per car.
    paint.list.forEach((s, q) => cars[s.model].forEach((ci, k) => paint.mesh.setColorAt(paint.ids[q][k], new Color(fleet[ci].standing?.paint ?? PAINTS[fleet[ci].tag % 100]))));
    const all = batches.map((b) => b.mesh);
    const places = fleet.map(() => [0, 1, 2, 3, 4].map(() => new Matrix4()));
    return { levels, owned, batches, all, cars, places, shown: fleet.map(() => false), fine: fleet.map(() => false), cone: createCone() };
  }, [key, fleet, far, fine, look]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const g = root.current;
    if (!g) return;
    rig.all.forEach((m) => g.add(m));
    shared.ready = true; shared.shown = rig.shown;
    return () => { shared.ready = false; rig.all.forEach((m) => g.remove(m)); };
  }, [rig, shared]);
  useDispose(() => {
    rig.all.forEach((m) => m.dispose());
    rig.owned.forEach((g) => g.dispose());
    rig.levels.flat().forEach((b) => { b.bodies.forEach((p) => p.geometry.dispose()); [...b.wheels, ...(b.doors ?? []), ...(b.steering ? [b.steering] : [])].forEach((w) => w.parts.forEach((p) => p.geometry.dispose())); });
  }, [rig]);
  useDispose(() => { Object.values(look.mats).forEach((m) => m.dispose()); look.trim.dispose(); look.metal.dispose(); }, [look]);
  const t = useMemo<Tmp>(() => ({ a: new Matrix4(), b: new Matrix4(), m: new Matrix4(), c: new Color() }), []);
  useFrame(({ camera }) => {
    const eye = camera.position;
    if (entered && !wanted && fleet.some((c) => Math.hypot(c.x - eye.x, c.z - eye.z) < NEAR.fetch)) setWanted(true);
    if (rig.levels[1]) pickFine(fleet, eye, rig.fine);
    const { on, headI } = lighting();
    rig.cone.aim(camera);
    let any = false;
    fleet.forEach((c, i) => {
      const pose = c.standing?.pose ?? shared.poses[i], visible = !!pose && drawn(rig.cone, c);
      rig.shown[i] = visible;
      if (!visible) return;
      any = true;
      const places = rig.places[i], baked = rig.levels[rig.fine[i] ? 1 : 0][Math.floor(c.tag / 100)];
      places[0].copy(pose.body);
      baked.wheels.forEach((w, k) => wheelMatrix(places[k + 1], c, pose, w.hub, k < 2, t));
    });
    for (const { mesh, ids, list } of rig.batches) {
      list.forEach((s, q) => rig.cars[s.model].forEach((ci, k) => {
        const id = ids[q][k], car = fleet[ci];
        const side = s.kind === "right" ? 1 : s.kind === "left" ? -1 : 0;
        const visible = rig.shown[ci] && (s.level === null || s.level === (rig.fine[ci] ? 1 : 0)) && !(s.driver && car.standing) && (!side || (!car.standing && sim.time % .72 < .36 && passSignal(sim.cars[ci], sim.cars[ci].s) === side));
        mesh.setVisibleAt(id, visible);
        if (!visible) return;
        mesh.setMatrixAt(id, rig.places[ci][s.part]);
        if (side) mesh.setColorAt(id, t.c.setRGB(3, .7, .01));
        else if (s.kind === "head") mesh.setColorAt(id, t.c.setScalar(car.standing ? .3 : headI));
        else if (s.kind === "tail") mesh.setColorAt(id, t.c.setRGB(1, 0.05, 0.03).multiplyScalar(car.standing ? .22 : (on ? 1.1 : 0.28) + car.brake * 3.2));
      }));
      mesh.visible = any;
    }
  });
  return (
    <>
      <group ref={root} />
      {wanted && !fine && <Safe><Suspense fallback={null}><FineModels onReady={setFine} /></Suspense></Safe>}
    </>
  );
}

// ---- Boats ----------------------------------------------------------------------------------

const BOATS: { kind: BoatKind; radius: number; speed: number; phase: number; dir: 1 | -1 }[] = [
  { kind: "sail", radius: 335, speed: 4.5, phase: 0.5, dir: 1 },
  { kind: "yacht", radius: 370, speed: 8, phase: 2.6, dir: -1 },
  { kind: "fisher", radius: 345, speed: 3.6, phase: 4.1, dir: 1 },
  { kind: "sail", radius: 410, speed: 5.2, phase: 5.4, dir: -1 },
  { kind: "yacht", radius: 390, speed: 6.5, phase: 1.4, dir: 1 },
];

function Boats() {
  const rig = useMemo(() => {
    const paint = boatMaterial();
    const geos = (["sail", "yacht", "fisher"] as BoatKind[]).reduce((acc, k) => { acc[k] = buildBoat(k); return acc; }, {} as Record<BoatKind, ReturnType<typeof buildBoat>>);
    const tex = wakeTexture();
    const wakeMat = new MeshBasicMaterial({ map: tex, transparent: true, opacity: 0.8, depthWrite: false, blending: AdditiveBlending, toneMapped: false });
    const wakeGeo = new PlaneGeometry(26, 56).rotateX(-Math.PI / 2);
    return { paint, geos, tex, wakeMat, wakeGeo };
  }, []);
  const refs = useRef<(Group | null)[]>([]);
  const bob = useRef<(Group | null)[]>([]);
  useDispose(() => {
    rig.paint.dispose();
    Object.values(rig.geos).forEach((g) => g.boat.dispose());
    rig.tex.dispose(); rig.wakeMat.dispose(); rig.wakeGeo.dispose();
  }, [rig]);
  useFrame(({ clock }) => {
    const time = clock.elapsedTime;
    rig.tex.offset.y = -((time * 0.25) % 1);
    BOATS.forEach((b, i) => {
      const g = refs.current[i], q = bob.current[i];
      if (!g || !q) return;
      const a = b.phase + (b.dir * b.speed * time) / b.radius;
      g.position.set(Math.cos(a) * b.radius, 0, Math.sin(a) * b.radius);
      const here = (passingBoats[i] ??= { x: 0, z: 0, radius: rig.geos[b.kind].length / 2 + .3 });
      here.x = g.position.x; here.z = g.position.z;
      g.rotation.y = Math.atan2(-Math.sin(a) * b.dir, Math.cos(a) * b.dir);
      q.position.y = 0.12 + Math.sin(time * 0.9 + i * 2) * 0.14 + Math.sin(time * 1.7 + i) * 0.05;
      q.rotation.z = Math.sin(time * 0.7 + i) * 0.04 + (b.kind === "sail" ? b.dir * 0.1 : 0);
      q.rotation.x = Math.sin(time * 0.6 + i * 3) * 0.025;
    });
  });
  return (
    <>
      {BOATS.map((b, i) => {
        const geo = rig.geos[b.kind];
        return (
          <group key={i} ref={(el) => { refs.current[i] = el; }}>
            <mesh userData={WAKE} geometry={rig.wakeGeo} material={rig.wakeMat} position={[0, 0.2, -geo.length / 2 - 24]} renderOrder={3} />
            <group ref={(el) => { bob.current[i] = el; }}>
              <mesh geometry={geo.boat} material={rig.paint} castShadow />
            </group>
          </group>
        );
      })}
    </>
  );
}

// ---- Sky ------------------------------------------------------------------------------------

/** Something that circles in the sky, banking into the turn. */
function Flyer({ name, radius, height, speed, centre = [0, 0], length, phase = 0, bank = 0, animation, spin, optional, draws = 1, near }: { /** How many draws it takes. */ draws?: number; /** Metres from the camera beyond which it is too small to see. */ near?: number; /** Propeller speed (radians a second). */ spin?: number; /** Triangles of a bird that is only drawn while the frame has room (draw-budget.ts). */ optional?: number; name: ModelName; radius: number; height: number; speed: number; centre?: [number, number]; length: number; phase?: number; bank?: number; animation?: string | false }) {
  const ref = useRef<Group>(null);
  useFrame(({ clock, camera, gl }, delta) => {
    if (!ref.current) return;
    const angle = phase + clock.elapsedTime * speed;
    ref.current.position.set(centre[0] + Math.cos(angle) * radius, height + Math.sin(angle * 2) * 1.5, centre[1] + Math.sin(angle) * radius);
    // A bird in the picture asks for its place; the people asked before it, since they are mounted first.
    if (optional) {
      const p = ref.current.position;
      openDraws(gl.info.render, delta, isPhone());
      ref.current.visible = !(near && camera.position.distanceTo(p) > near) && (!inPicture(camera, p.x, p.y - .95, p.z) || take(draws, optional));
    }
    ref.current.rotation.order = "YXZ";
    ref.current.rotation.set(0, -angle + (speed < 0 ? Math.PI : 0), 0);
    // Bank into the turn (positive speed circles with the centre on its right).
    ref.current.rotation.z = Math.sign(speed) * bank + Math.sin(angle * 3) * bank * 0.1;
  });
  return <group ref={ref}><Model name={name} length={length} animation={animation} spin={spin} /></group>;
}

function Helicopter() {
  const rig = useMemo(() => {
    const g = buildHelicopter();
    const paint = new MeshStandardMaterial({ vertexColors: true, roughness: 0.28, metalness: 0.6 });
    const dark = new MeshStandardMaterial({ color: "#1b1d20", roughness: 0.6, metalness: 0.4 });
    const light = new MeshBasicMaterial({ color: "#ff2a1a", toneMapped: false });
    const lightGeo = new SphereGeometry(0.12, 8, 6);
    return { g, paint, dark, light, lightGeo };
  }, []);
  useDispose(() => { Object.values(rig.g).forEach((x) => x.dispose()); rig.paint.dispose(); rig.dark.dispose(); rig.light.dispose(); rig.lightGeo.dispose(); }, [rig]);
  const root = useRef<Group>(null), main = useRef<Group>(null), tail = useRef<Group>(null), beacon = useRef<Mesh>(null);
  const state = useMemo(() => ({ yaw: 0, bank: 0, last: [0, 0] as [number, number] }), []);
  const route = (t: number): [number, number, number] => {
    const u = t * 0.045;
    return [Math.cos(u) * 170 + Math.sin(u * 3) * 25, 58 + Math.sin(u * 2) * 8, 40 + Math.sin(u) * 150 + Math.cos(u * 2) * 20];
  };
  useFrame(({ clock }, delta) => {
    const t = clock.elapsedTime;
    const [x, y, z] = route(t);
    const [nx, , nz] = route(t + 0.5);
    if (root.current) {
      const target = Math.atan2(nx - x, nz - z);
      let d = target - state.yaw;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      state.yaw += d * Math.min(1, delta * 3);
      state.bank += (clamp(-d * 2.2, -0.45, 0.45) - state.bank) * Math.min(1, delta * 2.5);
      root.current.position.set(x, y, z);
      root.current.rotation.set(0.07, state.yaw, state.bank, "YXZ");
    }
    if (main.current) main.current.rotation.y = t * 30;
    if (tail.current) tail.current.rotation.x = t * 45;
    if (beacon.current) beacon.current.visible = Math.floor(t * 1.5) % 2 === 0;
  });
  return (
    <group ref={root}>
      <group scale={1.15}>
        <mesh geometry={rig.g.hull} material={rig.paint} castShadow />
        <group ref={main} position={[0, 3.0, 0.1]}><mesh geometry={rig.g.rotor} material={rig.dark} /></group>
        <group ref={tail} position={[0.15, 2.4, -6.1]}><mesh geometry={rig.g.tailRotor} material={rig.dark} /></group>
        <mesh ref={beacon} geometry={rig.lightGeo} material={rig.light} position={[0, 2.95, -6.2]} />
      </group>
    </group>
  );
}

export function SkyLife() {
  return (
    <>
      {!isPhone() && <Suspense fallback={null}><Flyer name="plane" animation={false} spin={27} length={9} radius={150} height={55} speed={0.11} bank={0.32} /></Suspense>}
      <Helicopter />
      <Birds />
      <Suspense fallback={null}>
        <Flyer optional={2100} draws={3} near={24} name="hummingbird" length={0.5} radius={6} height={2.2} speed={0.8} centre={[POND.x + 10, POND.z + 22]} />
      </Suspense>
      <Boats />
    </>
  );
}

/** A failed model download must not take the world down: render nothing for that part. */
class Safe extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() { return this.state.failed ? null : this.props.children; }
}

export function Traffic({ entered = true }: { /** The finer cars wait until the visitor is in the world. */ entered?: boolean }) {
  const [tier, setTier] = useState<QualityTier>(worldQuality.tier);
  useEffect(() => {
    const on = (e: Event) => setTier((e as CustomEvent<{ tier: QualityTier }>).detail.tier);
    window.addEventListener(QUALITY_EVENT, on);
    return () => window.removeEventListener(QUALITY_EVENT, on);
  }, []);
  const sim = useTrafficSim(tier);
  const shared = useMemo<FleetShared>(() => ({ poses: [], ready: false, shown: [] }), []);
  return (
    <>
      <Fleet sim={sim} shared={shared} />
      <WetLights cars={sim.cars} />
      <Safe><Suspense fallback={null}><ModelFleet entered={entered} sim={sim} shared={shared} far={tier === "low" || isPhone()} /></Suspense></Safe>
      <Safe><Suspense fallback={null}><DriveCar sim={sim} /></Suspense></Safe>
    </>
  );
}
