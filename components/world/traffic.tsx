"use client";

import { useGLTF } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { Component, type ReactNode, Suspense, useEffect, useMemo, useRef, useState } from "react";
import {
  AdditiveBlending, BoxGeometry, BufferGeometry, CanvasTexture, Color, Float32BufferAttribute, type Group, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial,
  PlaneGeometry, SRGBColorSpace, SphereGeometry, Uint32BufferAttribute, Vector3,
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
import { BODIES, bakeVehicle, batchShapes, boatMaterial, buildBoat, buildCar, buildHelicopter, buildWheel, type BoatKind, type BodySpec, type BodyType, carMaterials, GLB_CARS, PAINTS, useDeferredDispose } from "./traffic-vehicles";
import { AmbientTraffic, type Car, type TrafficSim } from "./traffic-sim";
import { createCone } from "./view-cone";
import { isPhone, QUALITY_EVENT, type QualityTier, worldQuality } from "./quality";
import { useDispose } from "./use-dispose";

/** Road surface height used by env-roads. */
export const ROAD_Y = 0.1;
const TYPES: BodyType[] = ["sedan", "hatch", "suv", "van", "coupe"];
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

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

/** Body types: 0-4 procedural (see traffic-vehicles), 5 = detailed retro GLB. */
const TYPE_SPEC = [...TYPES.map((t) => BODIES[t]), { ...BODIES.sedan, length: GLB_CARS.retro.length, width: GLB_CARS.retro.width, wheelbase: GLB_CARS.retro.wheelbase, wheelRadius: GLB_CARS.retro.wheelRadius }];
const RETRO = 5;

type Pose = { base: Matrix4; body: Matrix4 };
type Spring = { pitch: number; pv: number; roll: number; rv: number; heave: number; hv: number };
type Tmp = { a: Matrix4; b: Matrix4; m: Matrix4; c: Color };

/**
 * Ambient traffic: the same twelve cars as before (six on a phone), but each has a destination: it arrives at the far end of the
 * avenue, parks in a marked bay for a while, then parks elsewhere or leaves (traffic-sim.ts, AmbientTraffic).
 */
function useTrafficSim(tier: QualityTier) {
  return useMemo(() => {
    const order: number[] = [0, 1, 5, 2, 4, 3, 1, 5, 0, 2, 4, 1, 3, 0];
    const count = tier === "low" || isPhone() ? 6 : 12;
    const cars = Array.from({ length: count }, (_, k) => {
      const type = order[k % order.length], sp = TYPE_SPEC[type];
      return { tag: type * 100 + (k * 7) % PAINTS.length, length: sp.length, width: sp.width, wheelbase: sp.wheelbase, wheelRadius: sp.wheelRadius, accel: 1.6 + (k % 4) * 0.25, headway: 0.9 + (k % 3) * 0.2, v0: 9 + ((k * 5) % 4) * 1.2 };
    });
    return new AmbientTraffic({ cars, seed: 11 });
  }, [tier]);
}

// ---- Drivers ----------------------------------------------------------------------------------

/** A seated driver: head, shoulders, arms to the wheel, hands, the seats. Facing +z, on the right of the car (left-hand traffic). */
type Seat = { x: number; z: number; belt: number; roof: number; shirt: string; phone: boolean };
function driverGeometry(seat: Seat): BufferGeometry {
  const { x, z, belt, roof, shirt, phone } = seat;
  const head = Math.min(roof - 0.22, belt + 0.42), shoulder = head - 0.2, wheelY = shoulder - 0.3, wheelZ = z + 0.5;
  const part = (g: BufferGeometry, hex: string) => { g.deleteAttribute("uv"); return painted(g.toNonIndexed(), hex); };
  const box = (w: number, h: number, d: number, px: number, py: number, pz: number, hex: string) => part(new BoxGeometry(w, h, d).translate(px, py, pz), hex);
  const limb = (from: [number, number, number], to: [number, number, number], size: number, hex: string) => {
    const a = new Vector3(...from), b = new Vector3(...to), mid = a.clone().add(b).multiplyScalar(0.5);
    const g = new BoxGeometry(size, size, a.distanceTo(b)).applyMatrix4(new Matrix4().lookAt(a, b, new Vector3(0, 1, 0)).setPosition(mid));
    return part(g, hex);
  };
  const skin = "#c99673", seatColor = "#1f2125";
  const parts = [
    box(0.4, 0.5, 0.22, x, shoulder - 0.25, z, shirt),
    box(0.2, 0.23, 0.21, x, head, z + 0.03, skin), box(0.215, 0.07, 0.225, x, head + 0.13, z + 0.02, "#2b1d15"),
    box(0.46, 0.62, 0.09, x, shoulder - 0.3, z - 0.2, seatColor), box(0.46, 0.1, 0.5, x, shoulder - 0.62, z, seatColor),
  ];
  if (!phone) {
    for (const side of [-1, 1]) {
      parts.push(limb([x + side * 0.22, shoulder - 0.08, z + 0.02], [x + side * 0.15, wheelY, wheelZ], 0.085, shirt), box(0.075, 0.075, 0.075, x + side * 0.15, wheelY, wheelZ, skin));
    }
    parts.push(box(0.36, 0.05, 0.05, x, wheelY, wheelZ + 0.03, "#15161a"));
    // The empty seat beside the driver keeps the inside from looking hollow.
    parts.push(box(0.46, 0.62, 0.09, -x, shoulder - 0.3, z - 0.2, seatColor), box(0.46, 0.1, 0.5, -x, shoulder - 0.62, z, seatColor));
  }
  const out = mergeGeometries(parts, false)!;
  parts.forEach((g) => g.dispose());
  return out;
}
const SHIRTS = ["#3f5f8a", "#8a4a3f", "#4a7a5d", "#c19a3f", "#6b4a8a"];
/** The car's trim with its driver in the same geometry, so both are drawn in the same batch. */
function trimWithDriver(trim: BufferGeometry, spec: BodySpec, shirt: string): BufferGeometry {
  const driver = driverGeometry({ x: -spec.width * 0.22, z: spec.gFrontBase - 0.95, belt: spec.belt, roof: spec.roof, shirt, phone: isPhone() });
  const merged = mergeGeometries([trim, driver], false)!;
  driver.dispose(); trim.dispose();
  return merged;
}

const hubs = (sp: { width: number; wheelbase: number; wheelRadius: number }): [number, number, number][] => [
  [-(sp.width / 2 - 0.13), sp.wheelRadius, sp.wheelbase / 2], [sp.width / 2 - 0.13, sp.wheelRadius, sp.wheelbase / 2],
  [-(sp.width / 2 - 0.13), sp.wheelRadius, -sp.wheelbase / 2], [sp.width / 2 - 0.13, sp.wheelRadius, -sp.wheelbase / 2],
];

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
function wheelMatrix(out: Matrix4, c: Car, pose: Pose, hub: [number, number, number], front: boolean, flip: boolean, k: number, t: Tmp) {
  t.a.makeTranslation(hub[0], hub[1], hub[2]);
  if (front) { t.b.makeRotationY(c.steer); t.a.multiply(t.b); }
  if (flip) { t.b.makeRotationY(Math.PI); t.a.multiply(t.b); }
  t.b.makeRotationX((flip ? -1 : 1) * (c.distance / c.wheelRadius)); t.a.multiply(t.b);
  if (k !== 1) { t.b.makeScale(k, k, k); t.a.multiply(t.b); }
  out.multiplyMatrices(pose.base, t.a);
}

function lighting() {
  const night = envState.night;
  const on = night > 0.12 || envState.overcast > 0.65;
  return { night, on, headI: on ? 2.2 + night : 0.35 };
}

type FleetShared = { poses: Pose[] };

let farthest = 0;
/** Cars worth drawing: on screen or close by, and more than a few pixels tall. */
function drawn(cone: ReturnType<typeof createCone>, car: { x: number; z: number }) {
  farthest ||= isPhone() ? 120 : 220;
  return cone.sees(car.x, car.z, 3, 26) && cone.distance(car.x, car.z) < farthest;
}

function Fleet({ sim, shared }: { sim: AmbientTraffic; shared: FleetShared }) {
  const root = useRef<Group>(null);
  const rig = useMemo(() => {
    const mats = carMaterials();
    // Tinted, not opaque: the driver shows through the windows.
    mats.glass.transparent = true; mats.glass.opacity = 0.55; mats.glass.depthWrite = false;
    const geos = TYPES.map((t, k) => { const g = buildCar(t); g.trim = trimWithDriver(g.trim, g.spec, SHIRTS[k % SHIRTS.length]); return g; });
    const wheelGeo = buildWheel(0.33, 0.22, isPhone() ? 8 : 16);
    const plane = new PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    const glowTex = radialTexture();
    const shadowMat = new MeshBasicMaterial({ map: glowTex, color: "#000000", transparent: true, opacity: 0.6, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6 });
    const poolMat = new MeshBasicMaterial({ map: glowTex, color: "#ffffff", transparent: true, blending: AdditiveBlending, depthWrite: false, toneMapped: false });
    const counts = TYPES.map(() => 0);
    const slots = sim.cars.map((c) => { const t = Math.floor(c.tag / 100); return t < TYPES.length ? { type: t, index: counts[t]++, paint: new Color(PAINTS[c.tag % 100]) } : null; });
    const mk = (g: BufferGeometry, m: MeshBasicMaterial | MeshStandardMaterial, n: number) => { const im = new InstancedMesh(g, m, Math.max(1, n)); im.frustumCulled = false; im.count = n; return im; };
    // One draw call per material for all body types together.
    const paint = batchShapes(geos.map((g) => g.body), mats.paint, counts, !isPhone()); // every car also has a soft contact shadow
    const glass = batchShapes(geos.map((g) => g.glass), mats.glass, counts);
    const chassis = batchShapes([...geos.map((g) => g.trim), wheelGeo], mats.wheel, [...counts, counts.reduce((x, y) => x + y, 0) * 4]);
    const lamps = batchShapes(geos.flatMap((g) => [g.head, g.tail]), mats.lamps, counts.flatMap((n) => [n, n]));
    slots.forEach((sl) => { if (sl) paint.mesh.setColorAt(paint.ids[sl.type][sl.index], sl.paint); });
    const batches = [paint.mesh, glass.mesh, chassis.mesh, lamps.mesh];
    const shadows = mk(plane, shadowMat as unknown as MeshStandardMaterial, sim.cars.length);
    // Light on the road: in front of every car first, then behind every car.
    const pools = mk(plane, poolMat as unknown as MeshStandardMaterial, sim.cars.length * 2);
    pools.setColorAt(0, new Color());
    const flat = [shadows, pools], all = [...batches, ...flat];
    const springs: Spring[] = sim.cars.map(() => ({ pitch: 0, pv: 0, roll: 0, rv: 0, heave: 0, hv: 0 }));
    shared.poses = sim.cars.map(() => ({ base: new Matrix4(), body: new Matrix4() }));
    return { mats, geos, wheelGeo, plane, glowTex, shadowMat, poolMat, paint, glass, chassis, lamps, batches, shadows, pools, flat, all, slots, springs, cone: createCone() };
  }, [sim, shared]);

  useEffect(() => {
    const group = root.current;
    if (!group) return;
    rig.all.forEach((m) => group.add(m));
    return () => { rig.all.forEach((m) => group.remove(m)); };
  }, [rig]);
  useDeferredDispose(() => {
    rig.all.forEach((m) => m.dispose());
    Object.values(rig.mats).forEach((m) => m.dispose());
    rig.geos.forEach((g) => Object.values(g).forEach((v) => (v as BufferGeometry).dispose?.()));
    rig.wheelGeo.dispose(); rig.plane.dispose(); rig.glowTex.dispose();
    rig.shadowMat.dispose(); rig.poolMat.dispose();
  });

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

    const { on, headI, night } = lighting();
    const beam = on ? clamp(0.18 + night * 0.25, 0, 0.45) : 0;
    const glow = worldQuality.tier !== "low";
    // By day the light on the road is there only while somebody brakes.
    rig.pools.visible = glow && (on || sim.cars.some((c) => c.brake > .05));
    rig.shadows.visible = glow;
    const lag = sim.lag;
    // Only cars that can be on screen (or close enough to cast a shadow into view) are drawn.
    let shown = 0, wheels = 0;
    rig.cone.aim(camera);
    sim.cars.forEach((c, i) => {
      const type = Math.floor(c.tag / 100);
      const spec = TYPE_SPEC[type];
      const pose = shared.poses[i];
      poseCar(c, rig.springs[i], i, dt, lag, pose, t);
      const sl = rig.slots[i];
      const tailI = (on ? 1.1 : 0.28) + c.brake * 3.2;
      if (sl) {
        const visible = drawn(rig.cone, c), at = sl.index, front = sl.type * 2, wheelIds = rig.chassis.ids[TYPES.length];
        const body = rig.paint.ids[sl.type][at], glass = rig.glass.ids[sl.type][at], trim = rig.chassis.ids[sl.type][at], head = rig.lamps.ids[front][at], tail = rig.lamps.ids[front + 1][at];
        rig.paint.mesh.setVisibleAt(body, visible); rig.glass.mesh.setVisibleAt(glass, visible); rig.chassis.mesh.setVisibleAt(trim, visible);
        rig.lamps.mesh.setVisibleAt(head, visible); rig.lamps.mesh.setVisibleAt(tail, visible);
        for (let w = 0; w < 4; w++) rig.chassis.mesh.setVisibleAt(wheelIds[wheels + w], visible);
        if (visible) {
          shown++;
          rig.paint.mesh.setMatrixAt(body, pose.body); rig.glass.mesh.setMatrixAt(glass, pose.body); rig.chassis.mesh.setMatrixAt(trim, pose.body);
          rig.lamps.mesh.setMatrixAt(head, pose.body); rig.lamps.mesh.setMatrixAt(tail, pose.body);
          rig.lamps.mesh.setColorAt(head, t.c.setScalar(headI));
          rig.lamps.mesh.setColorAt(tail, t.c.setRGB(1, 0.05, 0.03).multiplyScalar(tailI));
          const h = hubs(spec), k = spec.wheelRadius / 0.33;
          for (let w = 0; w < 4; w++) { wheelMatrix(t.m, c, pose, h[w], w < 2, false, k, t); rig.chassis.mesh.setMatrixAt(wheelIds[wheels + w], t.m); }
        }
        wheels += 4;
      }
      // Contact shadow and light pools lie on the road.
      t.a.makeTranslation(0, 0.012, 0).premultiply(pose.base);
      t.b.makeScale(spec.width * 1.35, 1, spec.length * 1.2);
      t.m.multiplyMatrices(t.a, t.b); rig.shadows.setMatrixAt(i, t.m);
      t.a.makeTranslation(0, 0.016, spec.length / 2 + 4.2).premultiply(pose.base);
      t.b.makeScale(5.5, 1, 9);
      t.m.multiplyMatrices(t.a, t.b); rig.pools.setMatrixAt(i, t.m);
      rig.pools.setColorAt(i, t.c.set("#ffe2a8").multiplyScalar(beam));
      t.a.makeTranslation(0, 0.016, -spec.length / 2 - 1.1).premultiply(pose.base);
      t.b.makeScale(spec.width * 1.6, 1, 3.2);
      t.m.multiplyMatrices(t.a, t.b); rig.pools.setMatrixAt(sim.cars.length + i, t.m);
      t.c.setRGB(1, 0.08, 0.05).multiplyScalar(clamp((on ? 0.18 : 0) + c.brake * 0.55, 0, 1));
      rig.pools.setColorAt(sim.cars.length + i, t.c);
    });
    for (const m of rig.batches) m.visible = shown > 0;
    for (const m of rig.flat) {
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
    }
  });
  return <group ref={root} />;
}

/** Where the driver of the retro car sits: on the right, a little behind the middle, in the model's own space. Null if the model's axes are not what we expect. */
function retroSeat(baked: ReturnType<typeof bakeVehicle>): (Seat & { forward: number; ground: number }) | null {
  const h = baked.wheels.map((w) => w.hub);
  if (h.length < 4) return null;
  const front = (h[0][2] + h[1][2]) / 2, rear = (h[2][2] + h[3][2]) / 2, forward = Math.sign(front - rear);
  const along = Math.abs(front - rear), across = Math.abs((h[0][0] + h[1][0]) / 2 - (h[2][0] + h[3][0]) / 2);
  // The right-hand front wheel is the second one; it must lie on the right of the direction of travel.
  if (!forward || along < across || Math.sign(h[1][0]) !== -forward) return null;
  const ground = h[0][1] - GLB_CARS.retro.wheelRadius;
  return { x: -Math.abs(h[1][0]) * 0.5, z: forward * (rear + (front - rear) * 0.42), belt: 0.85, roof: 1.3, shirt: "#8a4a3f", phone: isPhone(), forward, ground };
}

/** Gives `g` the same attributes (and an index, if it has one) as `sample`, so a batch accepts both. */
function matchLayout(g: BufferGeometry, sample: BufferGeometry) {
  const n = g.attributes.position.count;
  for (const name of Object.keys(g.attributes)) if (!sample.attributes[name]) g.deleteAttribute(name);
  for (const [name, a] of Object.entries(sample.attributes)) if (!g.attributes[name]) g.setAttribute(name, new Float32BufferAttribute(new Float32Array(n * a.itemSize), a.itemSize));
  if (sample.index) g.setIndex(new Uint32BufferAttribute(Uint32Array.from({ length: n }, (_, i) => i), 1));
  return g;
}

/** Detailed retro cars (Blender-split GLB): batched body parts and four separately spinning wheels. */
function GlbFleet({ sim, shared }: { sim: TrafficSim; shared: FleetShared }) {
  const { scene } = useGLTF(GLB_CARS.retro.url);
  const root = useRef<Group>(null);
  const rig = useMemo(() => {
    const baked = bakeVehicle(scene);
    const ids = sim.cars.map((c, i) => (Math.floor(c.tag / 100) === RETRO ? i : -1)).filter((i) => i >= 0);
    const lampMats: MeshStandardMaterial[] = [];
    // One batch per material: body (part 0) and the four wheels (parts 1-4) that use it.
    const sets = new Map<MeshStandardMaterial, { geometry: BufferGeometry; part: number }[]>();
    const put = (p: { geometry: BufferGeometry; material: MeshStandardMaterial }, part: number) => sets.set(p.material, [...(sets.get(p.material) ?? []), { geometry: p.geometry, part }]);
    baked.bodies.forEach((p) => put(p, 0));
    baked.wheels.forEach((w, k) => w.parts.forEach((p) => put(p, k + 1)));
    // The driver joins the body's batch (the one with most vertices that is not glass or lamps): no extra draw call.
    const extra: BufferGeometry[] = [];
    const seat = retroSeat(baked);
    const host = [...sets].filter(([m]) => !/LAMPS|HEADLIGHTS|lamps|GLASS/.test(m.name))
      .map(([, shapes]) => ({ shapes, sample: shapes.find((q) => q.part === 0)?.geometry }))
      .filter((q): q is { shapes: typeof q.shapes; sample: BufferGeometry } => !!q.sample)
      .sort((p, q) => q.sample.attributes.position.count - p.sample.attributes.position.count)[0];
    if (seat && host) {
      const g = driverGeometry(seat);
      if (seat.forward < 0) g.rotateY(Math.PI);
      g.translate(0, seat.ground, 0);
      extra.push(matchLayout(g, host.sample));
      host.shapes.push({ geometry: g, part: 0 });
    }
    const batches = [...sets].map(([source, shapes]) => {
      const m = source.clone(), lamp = /LAMPS|HEADLIGHTS|lamps/.test(source.name), glass = /GLASS/.test(source.name);
      if (lamp) { m.emissive = new Color("#ffe6b0"); m.emissiveIntensity = 0; lampMats.push(m); }
      m.envMapIntensity = 1.1; m.forceSinglePass = true;
      return { ...batchShapes(shapes.map((q) => q.geometry), m, shapes.map(() => ids.length), !isPhone() && !lamp && !glass), parts: shapes.map((q) => q.part) };
    });
    const all = batches.map((q) => q.mesh);
    return { baked, ids, batches, all, lampMats, extra, cone: createCone(), places: [0, 1, 2, 3, 4].map(() => new Matrix4()) };
  }, [scene, sim]);
  useEffect(() => {
    const g = root.current;
    if (!g) return;
    rig.all.forEach((m) => g.add(m));
    return () => { rig.all.forEach((m) => g.remove(m)); };
  }, [rig]);
  useDeferredDispose(() => { rig.all.forEach((m) => { m.dispose(); (m.material as MeshStandardMaterial).dispose(); }); rig.extra.forEach((g) => g.dispose()); rig.baked.bodies.forEach((b) => b.geometry.dispose()); rig.baked.wheels.forEach((w) => w.parts.forEach((p) => p.geometry.dispose())); });
  const t = useMemo<Tmp>(() => ({ a: new Matrix4(), b: new Matrix4(), m: new Matrix4(), c: new Color() }), []);
  useFrame(({ camera }) => {
    const { on, night } = lighting();
    let shown = 0;
    rig.cone.aim(camera);
    rig.lampMats.forEach((m) => { m.emissiveIntensity = on ? 1.5 + night : 0.1; });
    rig.ids.forEach((ci, slot) => {
      const c = sim.cars[ci], pose = shared.poses[ci], visible = !!pose && drawn(rig.cone, c);
      if (visible) {
        shown++;
        rig.places[0].copy(pose.body);
        rig.baked.wheels.forEach((w, k) => wheelMatrix(rig.places[k + 1], c, pose, w.hub, k < 2, k % 2 === 1, 1, t));
      }
      for (const { mesh, ids, parts } of rig.batches) parts.forEach((part, q) => { mesh.setVisibleAt(ids[q][slot], visible); if (visible) mesh.setMatrixAt(ids[q][slot], rig.places[part]); });
    });
    rig.all.forEach((m) => { m.visible = shown > 0; });
  });
  return <group ref={root} />;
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
            <mesh geometry={rig.wakeGeo} material={rig.wakeMat} position={[0, 0.2, -geo.length / 2 - 24]} renderOrder={3} />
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
function Flyer({ name, radius, height, speed, centre = [0, 0], length, phase = 0, bank = 0, animation }: { name: ModelName; radius: number; height: number; speed: number; centre?: [number, number]; length: number; phase?: number; bank?: number; animation?: string | false }) {
  const ref = useRef<Group>(null);
  useFrame(({ clock }) => {
    if (!ref.current) return;
    const angle = phase + clock.elapsedTime * speed;
    ref.current.position.set(centre[0] + Math.cos(angle) * radius, height + Math.sin(angle * 2) * 1.5, centre[1] + Math.sin(angle) * radius);
    ref.current.rotation.order = "YXZ";
    ref.current.rotation.set(0, -angle + (speed < 0 ? Math.PI : 0), 0);
    // Bank into the turn (positive speed circles with the centre on its right).
    ref.current.rotation.z = Math.sign(speed) * bank + Math.sin(angle * 3) * bank * 0.1;
  });
  return <group ref={ref}><Model name={name} length={length} animation={animation} /></group>;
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
      {!isPhone() && <Suspense fallback={null}><Flyer name="plane" animation={false} length={9} radius={150} height={55} speed={0.11} bank={0.32} /></Suspense>}
      <Helicopter />
      <Suspense fallback={null}>
        {(isPhone() ? [0, 0.8] : [0, 0.4, 0.8, 1.2]).map((phase) => <Flyer key={phase} name="flying-bird" length={1.1} radius={40 + phase * 6} height={22 + phase * 3} speed={0.25} phase={phase} centre={[-30, 20]} bank={0.25} />)}
        {[0, 2.1].map((phase) => <Flyer key={phase} name="flying-bird" length={1} radius={30} height={14} speed={0.3} phase={phase} centre={[POND.x, POND.z]} bank={0.25} />)}
        <Flyer name="hummingbird" length={0.5} radius={6} height={2.2} speed={0.8} centre={[POND.x + 10, POND.z + 22]} />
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

export function Traffic() {
  const [tier, setTier] = useState<QualityTier>(worldQuality.tier);
  useEffect(() => {
    const on = (e: Event) => setTier((e as CustomEvent<{ tier: QualityTier }>).detail.tier);
    window.addEventListener(QUALITY_EVENT, on);
    return () => window.removeEventListener(QUALITY_EVENT, on);
  }, []);
  const sim = useTrafficSim(tier);
  const shared = useMemo<FleetShared>(() => ({ poses: [] }), []);
  return (
    <>
      <Fleet sim={sim} shared={shared} />
      <Safe><Suspense fallback={null}><GlbFleet sim={sim} shared={shared} /></Suspense></Safe>
      <Safe><Suspense fallback={null}><DriveCar sim={sim} /></Suspense></Safe>
    </>
  );
}
