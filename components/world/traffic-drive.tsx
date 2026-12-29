"use client";

// The cars the visitor can drive. Mounted by <Traffic>. Contract with the rest of the world:
//  - five cars: the original concept car in its bay beside the avenue (PARKED), and four luxury cars in a row in front of the
//    mansion (garage.ts). The one the visitor drove last is simulated and drawn here; the others stand in <PorchCars>
//  - within ~3 m of a car the window event DRIVE_PROMPT_EVENT carries { near: true, label: "Drive the <name>" }; E, a click on the car,
//    or window event DRIVE_TOGGLE_EVENT opens the driver's door, the body gets in and the door shuts
//  - while driving `driveState.active` is true, the car owns the camera and `driveState` holds x, z, heading, speed (m/s) and what the
//    sounds need; `ride` (ride.ts) tells whoever sits beside the visitor where the seat is
//  - leaving stops the car, opens the doors, walks the body out and sets `driveState.exit` to a clear spot beside the driver's door
//  - touch HUD writes `driveInput` { throttle -1..1, steer -1..1 (right positive), handbrake }
import { useGLTF } from "@react-three/drei";
import { useFrame, useThree } from "@react-three/fiber";
import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import {
  AdditiveBlending, type BatchedMesh, BoxGeometry, BufferAttribute, type BufferGeometry, CanvasTexture, Color, DoubleSide, Euler, Float32BufferAttribute, type Group, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry,
  type Object3D, type PerspectiveCamera, Quaternion, Sphere, SRGBColorSpace, Vector3,
} from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { currentCar, doorPath } from "./beauty-car-clearance";
import { passengerSpot } from "./car-walk";
import { insideHall, pavedHeight, PIER, PLACES, resolvePosition } from "./layout";
import { DRIVE_EVENT, driveState } from "./drive-state";
import { playerState } from "./player-state";
import { envState, signal } from "./env-state";
import { isPhone, worldQuality } from "./quality";
import { STARS, useStars } from "./secrets";
import {
  collideCircles, DRIVE_PROMPT_EVENT, DRIVE_TOGGLE_EVENT, driveInput, driveObstacles, exitBeside, newBody, STEP, stepDrive, terrainY, worldFromLayout,
} from "./traffic-drive-physics";
import { type BakedVehicle, bakeVehicle, batchShapes, buildLuxury, useDeferredDispose, turnWheel } from "./traffic-vehicles";
import { lensFor } from "./view-cone";
import type { TrafficSim } from "./traffic-sim";
import { type Ahead, freeStop, HILL_STOPS, HOME, kerbNear, newPilot, onRoad, type Pilot, pilot, porchBay, remaining, type Route, routeFor, routeTo, type Stop } from "./car-route";
import { CAR_CALL_EVENT, CAR_RIDE_EVENT, CAR_SKIP_EVENT, CAR_WHEEL_EVENT, trip, tripProgress, type Trip } from "./car-trip";
import { glowing } from "./glow";
import { hillHeight } from "./hills";
import { HILL_ROAD_WIDTH, hillRoadAt } from "./hill-road";
import { CABIN_FLOOR, blocksEntrance, boardingPoints, type CarSpec, freeRowPlace, headroom, HOME_CAR, MODEL_URLS, PORCH_CARS, specOf, setWhereabouts, whereabouts } from "./garage";
import { CAR_BUMP_EVENT, CAR_DOOR_EVENT, CAR_HORN_EVENT, CAR_POWER_EVENT, CAR_SIGNAL_EVENT, CAR_TICK_EVENT, carEvent } from "./car-events";
import { passing, passSignal } from "./beauty-passing";
import { newLever, routeSignal } from "./indicators";
import { behindHouse } from "./outdoors";
import { ride } from "./ride";
import { EYES, newDriverRig, SeatedDriver } from "./car-cabin";
import { clearParked, Guard, PorchCars, ROW_IDS, takeCar } from "./porch-cars";
import { toast } from "./secrets";
import { sightBlock } from "./solid-bvh";

/** How far from the middle of the wheel the hands hold its rim (m). */
const RIM = .17;
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const angleDiff = (a: number, b: number) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
const smooth = (t: number) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };

/** Surface height under the car: the hill road's own, the pier deck, or the paving as it is drawn (layout.ts), a hair above open ground. */
function surfaceY(x: number, z: number) {
  const hill = hillRoadAt(x, z);
  if (hill.d < HILL_ROAD_WIDTH / 2 + .4) return hill.y;
  if (z > 234 && Math.abs(x) < PIER.width / 2) return .4;
  return Math.max(pavedHeight(x, z), .02 + hillHeight(x, z));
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

const typingTarget = (e: Event) => {
  const t = e.target as HTMLElement | null;
  return !!t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable);
};

// ---- One car's drawn parts ----------------------------------------------------------------------------------------------------
// Parts are numbered: 0 the body, 1 to 4 the wheels (front-left first), 5 the driver's door, 6 the passenger's, 7 the steering wheel.

/** `concept`: the concept car, whose materials are its own. `tint` multiplies into the paint of a model. */
function makeRig(baked: BakedVehicle, concept: boolean, tint?: string) {
  const lamps: MeshStandardMaterial[] = [];
  const tails: MeshStandardMaterial[] = [];
  const sets = new Map<MeshStandardMaterial, { geometry: BufferGeometry; part: number }[]>();
  const put = (p: { geometry: BufferGeometry; material: MeshStandardMaterial }, part: number) => sets.set(p.material, [...(sets.get(p.material) ?? []), { geometry: p.geometry, part }]);
  baked.bodies.forEach((p) => put(p, 0));
  baked.wheels.forEach((w, k) => w.parts.forEach((p) => put(p, k + 1)));
  baked.doors?.forEach((d, k) => d.parts.forEach((p) => put(p, 5 + k)));
  baked.steering?.parts.forEach((p) => put(p, 7));
  // On a phone the seats and the dashboard are drawn with the trim: both are plain and matt, and only their colour differs.
  const named = (name: string) => [...sets.keys()].find((m) => m.name === name && !m.map && !m.vertexColors);
  const trim = isPhone() ? named("TRIM") : undefined, inside = trim && named("INTERIOR");
  const cabin = (inside && sets.get(inside)) ?? [];
  if (trim && inside) { sets.set(trim, [...sets.get(trim)!, ...cabin]); sets.delete(inside); }
  let seats: { mesh: BatchedMesh; ids: number[] } | null = null;
  const batches = [...sets].map(([source, shapes]) => {
    const material = source.clone();
    material.envMapIntensity = concept ? 1.2 : Math.max(1, material.envMapIntensity); material.forceSinglePass = true;
    if (tint && source.name === "PAINT") material.color.multiply(new Color(tint));
    if (/HEADLIGHTS|LAMP_HEAD/.test(source.name)) { material.emissive = new Color("#ffe6b0"); material.emissiveIntensity = 0; lamps.push(glowing(material, 0.8)); }
    else if (/lamps|LAMP_TAIL/.test(source.name)) { material.emissive = new Color("#ff0402"); material.emissiveIntensity = 0; tails.push(glowing(material, 0.6)); }
    const batch = batchShapes(shapes.map((q) => q.geometry), material, shapes.map(() => 1), !isPhone() && !/GLASS|HEADLIGHTS|LAMP|lamps|MIRRORS|TRIM|INTERIOR/.test(source.name));
    // The parts stay within a fixed distance of the car, so the car can be culled as a whole.
    batch.mesh.frustumCulled = true; batch.mesh.perObjectFrustumCulled = false; batch.mesh.boundingSphere = new Sphere(new Vector3(0, 0.7, 0), 3);
    if (/GLASS/.test(source.name)) batch.mesh.renderOrder = 2;
    if (inside && source === trim) {
      const own = shapes.length - cabin.length;
      shapes.forEach((_, k) => batch.mesh.setColorAt(batch.ids[k][0], k < own ? source.color : inside.color));
      material.color.set("#ffffff"); material.side = DoubleSide;
      seats = { mesh: batch.mesh, ids: batch.ids.slice(own).map(([id]) => id) };
    }
    return { ...batch, material, parts: shapes.map((q) => q.part) };
  });
  return { baked, batches, places: Array.from({ length: 8 }, () => new Matrix4()), lamps, tails, seats: seats as { mesh: BatchedMesh; ids: number[] } | null };
}
type Rig = ReturnType<typeof makeRig>;
const disposeRig = (rig: Rig) => {
  rig.batches.forEach((b) => { b.mesh.dispose(); b.material.dispose(); });
  rig.baked.bodies.forEach((p) => p.geometry.dispose());
  rig.baked.wheels.forEach((w) => w.parts.forEach((p) => p.geometry.dispose()));
  rig.baked.doors?.forEach((d) => d.parts.forEach((p) => p.geometry.dispose()));
  rig.baked.steering?.parts.forEach((p) => p.geometry.dispose());
};

/** What moves on a car besides the whole of it: the springs of the body, the front wheels, the doors, the steering wheel. */
type Pose = { pitch: number; roll: number; heave: number; steer: number; spin: number; doors: [number, number]; wheel: number };
/** Share of the steering angle the front wheels show. The car turns tighter than a real one can. */
const SHOWN_LOCK = .6;
/** How far a door swings when it is fully open (radians). */
const DOOR_OPEN = 1.05;
const T = { a: new Matrix4(), b: new Matrix4() };
/** Writes the matrix of every part. `pose` receives the body's own matrix (about the car's origin). */
function drawRig(rig: Rig, spec: CarSpec, p: Pose, pose: Matrix4) {
  const { a, b } = T;
  const turn = (m: Matrix4) => { a.multiply(m); };
  a.makeTranslation(0, 0.5 + p.heave, 0);
  turn(b.makeRotationX(p.pitch)); turn(b.makeRotationZ(p.roll)); turn(b.makeTranslation(0, -0.5, 0));
  pose.copy(a); rig.places[0].copy(a);
  rig.baked.wheels.forEach((w, i) => {
    turnWheel(rig.places[i + 1], w.hub, i < 2 ? p.steer : 0, p.spin);
  });
  rig.baked.doors?.forEach((d, k) => {
    a.copy(pose).multiply(b.makeTranslation(...d.hinge)).multiply(b.makeRotationY((k ? -1 : 1) * p.doors[k] * DOOR_OPEN));
    rig.places[5 + k].copy(a);
  });
  if (rig.baked.steering) {
    a.copy(pose).multiply(b.makeTranslation(...rig.baked.steering.at));
    // A model's steering node carries its own rest rotation (its Z up the column, towards the driver), the one built in code is tilted here.
    const basis = rig.baked.steering.basis;
    if (basis) a.multiply(basis).multiply(b.makeRotationZ(-p.wheel)); else a.multiply(b.makeRotationX(spec.steering.tilt)).multiply(b.makeRotationZ(p.wheel));
    rig.places[7].copy(a);
  }
  for (const { mesh, ids, parts } of rig.batches) parts.forEach((part, k) => mesh.setMatrixAt(ids[k][0], rig.places[part]));
}


/** The bodywork's surface at the four corners, where the indicator lamps sit: x is the lamp's place to the left, z the surface. */
function cornersOf(rig: Rig, spec: CarSpec) {
  const x = spec.width / 2 - .24, y = spec.height * .47, p = new Vector3();
  return [1, -1].map((end) => {
    let z = 0;
    for (const { geometry } of rig.baked.bodies) {
      const at = geometry.attributes.position;
      for (let i = 0; i < at.count; i++) {
        p.fromBufferAttribute(at, i);
        if (Math.abs(p.y - y) < .14 && Math.abs(Math.abs(p.x) - x) < .14) z = Math.max(z, p.z * end);
      }
    }
    return { x, y, z: (z || spec.length / 2 - .1) * end };
  });
}
/** The four indicator lamps of a car, and the mirror at the top of the windscreen, which only the view from the seat shows. */
function makeFittings() {
  const amber = new MeshBasicMaterial({ color: "#ffa51f", toneMapped: false });
  const lamp = new BoxGeometry(.2, .055, .03), lamps = [0, 1].map(() => new Mesh(lamp, amber));
  // One mesh: the dark shell and stalk, and in front of them the glass, which mirrors the sky and the light around it.
  const shade = (g: BufferGeometry, v: number) => g.setAttribute("color", new BufferAttribute(new Float32Array(g.attributes.position.count * 3).fill(v), 3));
  // The glass is flat but shaded as if it bulged, so that it takes in the ground, the horizon and the sky at once.
  const bowed = (g: BufferGeometry) => { const { position: p, normal: n } = g.attributes; for (let i = 0; i < p.count; i++) { const v = new Vector3(p.getX(i) * 3, p.getY(i) * 13, 1).normalize(); n.setXYZ(i, v.x, v.y, v.z); } return g; };
  const glass = mergeGeometries([shade(new BoxGeometry(.25, .072, .022).translate(0, 0, .012), .012), shade(new BoxGeometry(.012, .07, .012).translate(0, .06, .02), .012), shade(bowed(new PlaneGeometry(.236, .058, 12, 6)).rotateY(Math.PI).translate(0, 0, -.0005), .92)])!;
  const mirrorMat = new MeshStandardMaterial({ vertexColors: true, metalness: 1, roughness: .06, envMapIntensity: 1.3 });
  const mirror = new Mesh(glass, mirrorMat);
  for (const m of [...lamps, mirror]) { m.visible = false; m.matrixAutoUpdate = false; }
  return { lamps, mirror, dispose() { lamp.dispose(); amber.dispose(); glass.dispose(); mirrorMat.dispose(); } };
}

/** How long the driver's body takes for each part of getting in or out (s). */
const WALK_SPEED = 2.4, SLIDE = .55, SWING = .35;

type Seq = { kind: "in" | "out"; t: number; walk: number; side: 1 | -1; path: ReturnType<typeof doorPath>; onDone: (() => void) | null; woke: boolean };
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** Distance from a point to the middle line of a car (a segment 3.2 m long) in metres. */
const toCar = (x: number, z: number, car: { x: number; z: number; heading: number }) => {
  const s = Math.sin(car.heading), c = Math.cos(car.heading), t = clamp((x - car.x) * s + (z - car.z) * c, -1.6, 1.6);
  return Math.hypot(x - car.x - s * t, z - car.z - c * t);
};

export function DriveCar({ sim }: { sim: TrafficSim }) {
  const { camera, gl } = useThree();
  const root = useRef<Group>(null);
  const phone = useMemo(isPhone, []);
  // The cars are Blender models. Until one has loaded (or if it never does) the shape built in code stands in for it.
  const [models, setModels] = useState<Record<string, Object3D>>({});
  const gotModel = useMemo(() => (id: string, scene: Object3D) => setModels((m) => (m[id] === scene ? m : { ...m, [id]: scene })), []);
  const [curId, setCurId] = useState<string>(HOME_CAR);
  const [warm, setWarm] = useState(false);
  const model = models[curId];
  const builtRig = useMemo(() => {
    const spec = specOf(curId);
    if (model) return { id: curId, rig: makeRig(bakeVehicle(model), curId === "concept", curId === "concept" ? undefined : spec.paint) };
    return curId === "concept" ? null : { id: curId, rig: makeRig(buildLuxury(spec).baked, false) };
  }, [curId, model]);
  const builtRef = useRef(builtRig);
  builtRef.current = builtRig;
  useEffect(() => {
    const old = builtRig;
    return () => { if (old) setTimeout(() => { if (builtRef.current !== old) disposeRig(old.rig); }, 80); };
  }, [builtRig]);

  // What every car shares: the soft shadow, the pools of light and the tyre marks.
  const fx = useMemo(() => {
    const plane = new PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    const tex = glowTexture();
    const shadow = new MeshBasicMaterial({ map: tex, color: "#000000", transparent: true, opacity: 0.6, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6 });
    const glow = new MeshBasicMaterial({ map: tex, vertexColors: true, transparent: true, blending: AdditiveBlending, depthWrite: false, toneMapped: false });
    const markMat = new MeshBasicMaterial({ color: "#050505", transparent: true, opacity: 0.4, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -8, polygonOffsetUnits: -8 });
    const marks = new InstancedMesh(plane, markMat, 260);
    marks.frustumCulled = false;
    marks.count = 0;
    return { plane, tex, shadow, glow, head: 0, tail: 0, markMat, marks };
  }, []);
  // The light of the headlamps on the road, then that of the tail lamps: one mesh, and how strong each is stands in its colours.
  const pools = useMemo(() => {
    const { width, length } = specOf(curId);
    return mergeGeometries(([["#ffe2a8", 5.5, 9, length / 2 + 4.2], ["#ff2410", width * 1.6, 3.2, -length / 2 - 1.1]] as const).map(([hex, w, l, z]) => {
      const g = new PlaneGeometry(w, l).rotateX(-Math.PI / 2).translate(0, .016, z), c = new Color(hex);
      return g.setAttribute("color", new Float32BufferAttribute(Array.from({ length: g.attributes.position.count }, () => [c.r, c.g, c.b, 0]).flat(), 4));
    }))!;
  }, [curId]);
  useEffect(() => () => pools.dispose(), [pools]);
  const driver = useMemo(newDriverRig, []);
  const fit = useMemo(makeFittings, []);
  const lever = useMemo(newLever, []);
  const corners = useMemo(() => builtRig && cornersOf(builtRig.rig, specOf(builtRig.id)), [builtRig]);

  const st = useMemo(() => ({
    body: newBody(HOME.x, HOME.z, HOME.heading),
    cur: HOME_CAR as string,
    keys: new Set<string>(),
    near: false, label: "", target: HOME_CAR as string, parkAt: 0, warm: false, driving: false, paused: false, fov: 57, near0: .1,
    /** The autopilot, the bay it is heading for, the place beyond it and the traffic it watches. */
    auto: null as Pilot | null, stop: null as Stop | null, ahead: [] as Ahead[],
    camYaw: HOME.heading as number, look: { yaw: 0, pitch: 0, drag: false, last: -10 },
    dist: 7, pull: 1, look3: new Vector3(), ready: false,
    pitch: 0, pv: 0, roll: 0, rv: 0, heave: 0, hv: 0, brake: 0, y: 0.1, tp: 0, tr: 0,
    acc: 0, markAt: 0, markIdx: 0, reduced: false, noTraffic: new Float32Array(sim.cars.length * 9),
    m: new Matrix4(), a: new Matrix4(), b: new Matrix4(), c: new Color(),
    /** Getting in or out, the doors (driver's, passenger's) now and where they are heading. */
    seq: null as Seq | null, door: [0, 0] as [number, number], doorTo: [0, 0] as [number, number], motor: false,
    /** A leave that was asked for while the body was still getting in: it gets out as soon as it is seated. `there` is the trip an arrival leaves showing. */
    leaveNext: null as null | { onDone: (() => void) | null; there?: Trip },
    /** A ride that was asked for while the body was still getting out: it starts once the visitor stands on the ground. */
    rideNext: null as string | null,
    pose: new Matrix4(), base: new Matrix4(), world: new Matrix4(), q: new Quaternion(), e: new Euler(0, 0, 0, "YXZ"), v: new Vector3(), w: new Vector3(), u: new Vector3(),
    own: [{ x: 0, z: 0, radius: 1.3 }, { x: 0, z: 0, radius: 1.3 }], wheel: 0, lastImpact: 0, lastSurface: 0.1, seen: -1, rideOutAt: -1, view: false, sat: 0,
  }), [sim]);
  const rigNow = () => (builtRef.current?.id === st.cur ? builtRef.current.rig : null);

  // ---- Enter / exit ------------------------------------------------------------------------
  const setPrompt = (near: boolean, driving: boolean, label = "") => {
    const text = driving ? "Press E to get out" : near ? label || `Drive the ${specOf(st.target).name}` : "";
    if (st.near === near && st.driving === driving && st.label === text) return;
    st.near = near; st.driving = driving; st.label = text;
    window.dispatchEvent(new CustomEvent(DRIVE_PROMPT_EVENT, { detail: { near, driving, label: text } }));
  };
  const fire = (name: string, extra: object = {}) => carEvent(name, { x: st.body.x, z: st.body.z, own: true, ...extra });

  /** Makes another car the one that is simulated and drawn here; the one it replaces stays exactly where it stands. */
  const makeCurrent = (id: string) => {
    if (id === st.cur) return;
    setWhereabouts(st.cur, { x: st.body.x, z: st.body.z, heading: st.body.heading, y: st.y });
    st.cur = id; takeCar(id); setCurId(id);
    const at = whereabouts(id) ?? HOME;
    Object.assign(st.body, newBody(at.x, at.z, at.heading));
    st.y = surfaceY(at.x, at.z); st.camYaw = at.heading; st.ready = false;
    st.pitch = st.pv = st.roll = st.rv = st.heave = st.hv = st.tp = st.tr = 0;
    st.door = [0, 0]; st.doorTo = [0, 0];
  };
  const worldPoint = (x: number, y: number, z: number, out: Vector3) => out.set(x, y, z).applyMatrix4(st.world);
  /** Where a point of the car (car space) is in the world. */
  const carLocal = (wx: number, wz: number) => {
    const s = Math.sin(st.body.heading), c = Math.cos(st.body.heading), dx = wx - st.body.x, dz = wz - st.body.z;
    return { x: dx * c - dz * s, z: dx * s + dz * c };
  };
  const car = () => specOf(st.cur);
  const hasSeat = () => !!car().seatPassenger;

  const beginSeq = (kind: "in" | "out", side: 1 | -1, from: [number, number], onDone: (() => void) | null = null) => {
    const path = doorPath(car(), from, boardingPoints(car(), side).outside);
    st.seq = { kind, t: 0, walk: st.reduced || kind === "out" ? 0 : Math.min(3, path.length / WALK_SPEED), side, path, onDone, woke: false };
  };
  const enter = (id: string = st.target, anywhere = false) => {
    if (driveState.active || (flying() && !anywhere)) return;
    const at = id === st.cur ? st.body : whereabouts(id);
    if (!at) return;
    if (toCar(playerState.x, playerState.z, at) > 6 && !anywhere) return;
    if (id !== st.cur) makeCurrent(id);
    st.auto = null; st.leaveNext = null; trip.clear();
    st.near0 = (camera as PerspectiveCamera).near;
    st.camYaw = st.body.heading; st.ready = false;
    st.look.yaw = st.look.pitch = 0;
    driveState.active = true; driveState.exit = null; driveState.electric = car().electric;
    setPrompt(false, true);
    window.dispatchEvent(new CustomEvent(DRIVE_EVENT, { detail: { active: true } }));
    const local = carLocal(playerState.x, playerState.z);
    beginSeq("in", -1, [local.x, local.z]);
  };
  /** Stand the car somewhere else, at rest. */
  const place = (x: number, z: number, heading: number) => {
    const distance = st.body.distance;
    Object.assign(st.body, newBody(x, z, heading), { distance });
    st.y = surfaceY(x, z); st.camYaw = heading; st.ready = false;
  };
  const setOff = (route: Route, stop: Stop) => {
    st.auto = newPilot(route); st.stop = stop;
    tripProgress.at = 0; tripProgress.left = route.n;
  };
  /** The car can start from here by itself: on a road, or in its bay in front of the mansion. */
  const canStart = () => onRoad(st.body) || !!porchBay(st.body);
  /** Where the visitor's other cars stand. */
  const others = () => [HOME_CAR, ...ROW_IDS].filter((id) => id !== st.cur).flatMap((id) => whereabouts(id) ?? []);
  /** The kerb nearest to a point; the visitor's bay has a second place behind it. */
  const kerbAt = (x: number, z: number) => freeStop(kerbNear(x, z), others());
  /** Whether the camera may have this spot in the picture. */
  const inView = (x: number, z: number) => {
    const c = camera.position, d = Math.hypot(x - c.x, z - c.z);
    if (d > (insideHall(c.x, c.z, c.y) ? 45 : 150) || behindHouse(x, 1, z, 3, c.x, c.y, c.z)) return false;
    camera.getWorldDirection(st.w);
    return d < 12 || ((x - c.x) * st.w.x + (z - c.z) * st.w.z) / (d * (Math.hypot(st.w.x, st.w.z) || 1)) > .3;
  };
  /** Bring the car the visitor drove last to the kerb nearest to them. From far away it turns up round the corner. */
  const call = () => {
    if (driveState.active) return;
    const stop = kerbAt(playerState.x, playerState.z);
    if (Math.hypot(stop.x - st.body.x, stop.z - st.body.z) < 10 || Math.hypot(playerState.x - st.body.x, playerState.z - st.body.z) < 9) {
      trip.set({ mode: "here", label: "Your car", goal: { x: st.body.x, z: st.body.z }, route: null });
      return;
    }
    let route = routeFor(st.body, stop);
    const near = 60;
    if (route.n > near + 25 || !canStart()) {
      const from = Math.max(0, route.n - near), next = Math.min(route.n - 1, from + 1);
      place(route.x[from], route.z[from], Math.atan2(route.x[next] - route.x[from], route.z[next] - route.z[from]) || stop.heading);
      route = routeFor(st.body, stop);
    }
    setOff(route, stop);
    trip.set({ mode: "coming", label: "Your car", goal: { x: stop.x, z: stop.z }, route });
  };
  /** Take the visitor to a place, starting from the kerb nearest to them. */
  const rideTo = (id: string) => {
    if (id === "observatory" && !HILL_STOPS.length) return; // no road up the hill yet: not offered by car
    const to = PLACES.find((p) => p.id === id) ?? (id === "observatory" ? { id, label: "Observatory", position: [0, 0] as [number, number] } : null);
    if (!to) return;
    // Half-way out of the car: setting off now would send it away empty once the visitor is out. The ride waits for the ground,
    // and for the walking code to take the spot beside the door (getting in again would wipe it).
    if ((driveState.active && st.seq?.kind === "out") || driveState.exit) { st.rideNext = id; return; }
    const aboard = driveState.active;
    if (!aboard && !car().seatPassenger) {
      // The concept car has a single seat: the ride takes the visitor's own car, which has one for ARIA.
      makeCurrent(HOME_CAR);
      toast({ title: "Your car", text: `The concept car has only one seat, so the ${specOf(HOME_CAR).name} takes you.` });
    }
    if (!aboard) {
      if (Math.hypot(playerState.x - st.body.x, playerState.z - st.body.z) > 9 || !canStart()) {
        const kerb = kerbAt(playerState.x, playerState.z);
        place(kerb.x, kerb.z, kerb.heading);
      }
    } else if (!canStart()) { const kerb = kerbAt(st.body.x, st.body.z); place(kerb.x, kerb.z, kerb.heading); }
    let { stop, route } = routeTo(id, st.body);
    const free = freeStop(stop, others());
    if (free !== stop) { stop = free; route = routeFor(st.body, stop); }
    const there = Math.hypot(stop.x - st.body.x, stop.z - st.body.z) < 10;
    if (!aboard && there) {
      // The car would stop at the kerb it starts from: nobody gets in for that, the visitor goes straight to the place.
      window.dispatchEvent(new CustomEvent("world:go", { detail: id }));
      return;
    }
    if (!aboard) enter(st.cur, true);
    setOff(route, stop);
    ride.to = id;
    const goal = id === "observatory" && stop ? { x: stop.x, z: stop.z } : { x: to.position[0], z: to.position[1] };
    trip.set({ mode: "riding", label: to.label, goal, route });
    if (there) arrive();
  };
  const arrive = () => {
    const now = trip.get(), body = st.body;
    st.auto = null; body.vx = body.vz = body.vf = body.vl = 0;
    if (now.mode === "coming") { trip.set({ ...now, mode: "here", route: null }); return; }
    if (now.mode !== "riding" || !now.goal) { trip.clear(); ride.to = null; return; }
    const goal = now.goal;
    ride.to = null;
    leave(true, () => {
      const exit = driveState.exit;
      if (!exit) return;
      // Step out facing the place, with the car behind the camera instead of in front of it.
      exit.yaw = Math.atan2(exit.x - goal.x, exit.z - goal.z);
    });
    const there: Trip = { ...now, mode: "there", route: null };
    // Still getting in: the leave waits for the seat and clears the trip when it runs, so it carries the arrival with it.
    if (st.leaveNext) st.leaveNext.there = there;
    trip.set(there);
  };
  const skip = () => {
    if (!st.auto || !st.stop) return;
    place(st.stop.x, st.stop.z, st.stop.heading);
    arrive();
  };
  const takeWheel = () => { if (!st.auto) return; st.auto = null; trip.clear(); ride.to = null; };

  /** Brings the car to a stop, opens the doors, walks the body out; then hands the visitor back to the walking code. */
  const leave = (force = false, onDone: (() => void) | null = null) => {
    if (force) st.rideNext = null; // quick travel or the tour after a ride was asked for: the later wish counts
    if (!driveState.active) return;
    if (st.seq) {
      // Quick travel, the tour or the end of a ride may ask while the body is still getting in: that is not dropped, it waits for the seat.
      if (force && st.seq.kind === "in") st.leaveNext = { onDone };
      return;
    }
    if (!force && Math.abs(st.body.vf) > 3) return;
    const taken = (x: number, z: number) => sim.cars.some((c) => Math.hypot(c.x - x, c.z - z) < 3.3);
    const spot = exitBeside(st.body, -1, worldFromLayout, taken);
    st.auto = null; trip.clear(); ride.to = null;
    st.keys.clear(); driveInput.throttle = 0; driveInput.steer = 0; driveInput.handbrake = false;
    if (st.motor) { st.motor = false; fire(CAR_POWER_EVENT, { on: false, electric: car().electric }); }
    const local = carLocal(spot.x, spot.z);
    beginSeq("out", local.x > 0 ? 1 : -1, [local.x, local.z], () => {
      driveState.exit = spot;
      onDone?.();
    });
  };
  /** The last of getting out: the body is on the ground beside the car. */
  const handOver = () => {
    st.body.vx = 0; st.body.vz = 0; st.body.vf = 0; st.body.vl = 0;
    driveState.active = false; driveState.speed = 0;
    const cam = camera as PerspectiveCamera;
    cam.fov = lensFor(st.fov, cam.aspect); cam.near = st.near0; cam.updateProjectionMatrix();
    st.near = true; // force the next frame to re-evaluate and re-send the prompt
    setPrompt(false, false);
    setWhereabouts(st.cur, { x: st.body.x, z: st.body.z, heading: st.body.heading, y: st.y });
    window.dispatchEvent(new CustomEvent(DRIVE_EVENT, { detail: { active: false } }));
  };

  // Always reach the latest closures from long-lived listeners.
  const api = useRef({ enter, leave, call, rideTo, skip, takeWheel });
  api.current = { enter, leave, call, rideTo, skip, takeWheel };

  useEffect(() => {
    const media = matchMedia("(prefers-reduced-motion: reduce)");
    st.reduced = media.matches;
    const onMedia = () => { st.reduced = media.matches; };
    media.addEventListener("change", onMedia);
    setWhereabouts(HOME_CAR, { x: HOME.x, z: HOME.z, heading: HOME.heading, y: 0.1 });
    driveObstacles.push(...st.own);
    const down = (e: KeyboardEvent) => {
      if (st.paused || typingTarget(e) || e.metaKey || e.ctrlKey || e.altKey) return;
      const k = e.key.toLowerCase();
      if (k === "e") {
        if (e.repeat) return;
        if (driveState.active) api.current.leave(); else if (st.near) api.current.enter();
        return;
      }
      if (!driveState.active) return;
      if (k === "z" || k === "x") { if (!e.repeat && !st.seq && !st.auto) lever.press(k === "z" ? -1 : 1); return; }
      if (k === "h") { if (!e.repeat && !st.seq) carEvent(CAR_HORN_EVENT, { x: st.body.x, z: st.body.z, own: true }); return; }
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
    };
    window.addEventListener("world:drive-pause", pause);
    const requests: [string, (e: Event) => void][] = [
      [CAR_CALL_EVENT, () => api.current.call()], [CAR_RIDE_EVENT, (e) => api.current.rideTo((e as CustomEvent<string>).detail)],
      [CAR_SKIP_EVENT, () => api.current.skip()], [CAR_WHEEL_EVENT, () => api.current.takeWheel()],
    ];
    for (const [name, run] of requests) window.addEventListener(name, run);
    const onSignal = (e: Event) => { if (driveState.active && !st.auto) lever.press((e as CustomEvent<-1 | 1>).detail); };
    window.addEventListener(CAR_SIGNAL_EVENT, onSignal);
    const element = gl.domElement;
    const pdown = (e: PointerEvent) => { if (driveState.active) { st.look.drag = true; st.look.last = performance.now() / 1000; element.setPointerCapture?.(e.pointerId); } };
    const pmove = (e: PointerEvent) => {
      if (!st.look.drag) return;
      const limit = driveState.seat ? 1.75 : 2.6;
      st.look.yaw = clamp(st.look.yaw - e.movementX * 0.006, -limit, limit);
      st.look.pitch = clamp(st.look.pitch + e.movementY * 0.004, driveState.seat ? -0.5 : -0.35, driveState.seat ? 0.55 : 0.6);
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
      window.removeEventListener(CAR_SIGNAL_EVENT, onSignal);
      for (const [name, run] of requests) window.removeEventListener(name, run);
      currentCar.width = 0;
      trip.clear(); driveState.moving = false; ride.on = false; ride.to = null;
      element.removeEventListener("pointerdown", pdown);
      window.removeEventListener("pointermove", pmove);
      window.removeEventListener("pointerup", pup);
      window.removeEventListener("pointercancel", pup);
      if (driveState.active) { driveState.active = false; driveState.speed = 0; window.dispatchEvent(new CustomEvent(DRIVE_EVENT, { detail: { active: false } })); }
      for (const o of st.own) { const i = driveObstacles.indexOf(o); if (i >= 0) driveObstacles.splice(i, 1); }
      clearParked();
      st.keys.clear();
    };
  }, [gl, st, lever]);
  useDeferredDispose(() => {
    fit.dispose();
    if (builtRef.current) disposeRig(builtRef.current.rig);
    fx.plane.dispose(); fx.tex.dispose(); fx.shadow.dispose(); fx.glow.dispose(); fx.markMat.dispose(); fx.marks.dispose();
  });

  // Finding every hidden star earns gold paint.
  const gold = useStars().length === STARS.length;
  useEffect(() => {
    if (!gold || !builtRig) return;
    const paints = builtRig.rig.batches.filter((b) => b.material.name === "PAINT");
    const before = paints.map((b) => b.material.color.clone());
    paints.forEach((b) => b.material.color.set("#e2a230"));
    return () => paints.forEach((b, i) => b.material.color.copy(before[i]));
  }, [gold, builtRig]);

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
    passing(p, p.route, p.at, st.body, st.body.vf, 15, sim.cars, p.route.lines);
    const input = pilot(p, st.body, dt, list, signal.cars !== "green");
    tripProgress.at = p.at; tripProgress.left = remaining(p);
    if (!input) { arrive(); return { throttle: 0, steer: 0, handbrake: true }; }
    return input;
  };

  // ---- Frame -------------------------------------------------------------------------------
  useFrame(({ clock }, delta) => {
    const dt = Math.min(delta, 0.05);
    const b = st.body;
    const active = driveState.active;
    const now = clock.elapsedTime;
    const spec = car(), rig = rigNow(), group = root.current;
    // Within a short walk of the row the models of every car are fetched, so that getting in does not wait for them.
    if (!st.warm && (PORCH_NEAR(playerState.x, playerState.z) || active)) { st.warm = true; setWarm(true); }

    // ---- Getting in and out: the doors, and the body that passes through them
    let local: { x: number; y: number; z: number; yaw: number; walking: boolean; sitting: boolean } | null = null;
    const seq = st.seq;
    if (seq && rig) {
      seq.t += dt;
      const bp = boardingPoints(spec, seq.side), t = seq.t, slide = st.reduced ? 0 : SLIDE;
      const open = st.reduced ? 0 : seq.kind === "in" ? Math.max(0, seq.walk - SWING) : 0;
      const slideAt = open + (st.reduced ? 0 : SWING), slideEnd = slideAt + slide;
      st.doorTo[0] = seq.kind === "in" ? (t >= open && t < slideEnd ? 1 : 0) : (t < slideEnd ? 1 : 0);
      if (seq.kind === "in") {
        if (t < slideAt && t < seq.walk) {
          const u = smooth(t / Math.max(.01, seq.walk));
          local = { ...seq.path.at(u), y: 0, walking: true, sitting: false };
        } else {
          const u = slide ? smooth((t - slideAt) / slide) : 1;
          const k = u < .5 ? u * 2 : (u - .5) * 2;
          const from = u < .5 ? bp.outside : bp.doorway, to = u < .5 ? bp.doorway : bp.seat;
          local = { x: lerp(from.x, to.x, k), y: lerp(from.y, to.y, k), z: lerp(from.z, to.z, k), yaw: seq.side * -(Math.PI / 2) * (1 - u), walking: false, sitting: u > .15 };
        }
        if (t >= slideEnd && st.door[0] < .02) {
          st.seq = null;
          const next = st.leaveNext;
          st.leaveNext = null;
          if (next) { api.current.leave(true, next.onDone); if (next.there) trip.set(next.there); }
          else {
            if (!st.motor) { st.motor = true; fire(CAR_POWER_EVENT, { on: true, electric: spec.electric }); }
          }
        }
      } else {
        const u = slide ? smooth((t - SWING * .6) / slide) : 1;
        const k = u < .5 ? u * 2 : (u - .5) * 2;
        const from = u < .5 ? bp.seat : bp.doorway, to = u < .5 ? bp.doorway : { ...seq.path.at(0), y: 0 };
        local = { x: lerp(from.x, to.x, k), y: lerp(from.y, to.y, k), z: lerp(from.z, to.z, k), yaw: seq.side * -(Math.PI / 2) * (1 - u), walking: u > .85, sitting: u < .85 };
        if (u >= 1 && !seq.woke) { seq.woke = true; handOver(); seq.onDone?.(); }
        if (seq.woke) local = null;
        if (t >= slideEnd + SWING && st.door[0] < .02) st.seq = null;
      }
    }
    // The passenger's door opens for ARIA, while she gets in or out, and for nobody else.
    // Where that door cannot open, she uses the visitor's.
    ride.ready = !st.seq || !active;
    const hers = hasSeat() && ride.boarding === "door";
    st.doorTo[1] = hers && !ride.behind ? 1 : 0;
    if (!st.seq) st.doorTo[0] = hers && ride.behind ? 1 : 0;
    // Reduced motion: the doors do not swing.
    for (let k = 0; k < 2; k++) {
      const was = st.door[k] > .02;
      st.door[k] = st.reduced ? st.doorTo[k] : st.door[k] + clamp(st.doorTo[k] - st.door[k], -dt / SWING, dt / SWING);
      if (st.reduced && st.doorTo[k]) st.door[k] = 1;
      const is = st.door[k] > .02;
      if (was !== is) fire(CAR_DOOR_EVENT, { open: is });
    }

    // A ride that was asked for while getting out: the visitor is on the ground now and the walking code has taken the spot beside the door.
    if (st.rideNext && !driveState.active && !driveState.exit) { const id = st.rideNext; st.rideNext = null; api.current.rideTo(id); }

    // Input. Nothing steers while the visitor is getting in or out.
    const k = st.keys;
    const keyThrottle = (k.has("w") || k.has("arrowup") ? 1 : 0) - (k.has("s") || k.has("arrowdown") ? 1 : 0);
    const keySteer = (k.has("d") || k.has("arrowright") ? 1 : 0) - (k.has("a") || k.has("arrowleft") ? 1 : 0);
    // The car does not set off by itself while somebody is getting in or out.
    const locked = !!st.seq;
    const auto = st.auto && !locked && !(active && ride.boarding) ? autopilot(st.auto, dt) : null;
    const input = auto ?? (active && !locked
      ? { throttle: clamp(keyThrottle + driveInput.throttle, -1, 1), steer: clamp(keySteer + driveInput.steer, -1, 1), handbrake: k.has(" ") || driveInput.handbrake }
      : { throttle: 0, steer: 0, handbrake: true });

    // Cover the bumpers and doors, including longer saloons.
    const circles = st.noTraffic;
    let n = 0;
    for (const c of sim.cars) {
      const offset = c.length / 2 - .9;
      const sx = Math.sin(c.heading) * offset, sz = Math.cos(c.heading) * offset;
      circles[n * 3] = c.x; circles[n * 3 + 1] = c.z; circles[n * 3 + 2] = c.width / 2; n++;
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
        collideCircles(b, circles, n);
        st.acc -= STEP;
      }
      if (guard <= 0) st.acc = 0;
    }
    // The car is solid for traffic: two circles on its centre line.
    const sx = Math.sin(b.heading), cz = Math.cos(b.heading);
    st.own[0].x = b.x + sx * 1.3; st.own[0].z = b.z + cz * 1.3;
    st.own[1].x = b.x - sx * 1.3; st.own[1].z = b.z - cz * 1.3;
    currentCar.x = b.x; currentCar.z = b.z; currentCar.heading = b.heading;
    currentCar.y = st.y; currentCar.height = spec.height;
    currentCar.width = spec.width; currentCar.length = spec.length;
    driveState.x = b.x; driveState.z = b.z; driveState.heading = b.heading; driveState.speed = active ? Math.abs(b.vf) : 0;
    driveState.throttle = active ? input.throttle : 0; driveState.slip = active ? clamp(b.slip / 4.6, 0, 1) : 0;
    driveState.electric = spec.electric;
    // The visitor is wherever the car is: the mission, the people by the road and the counter all ask playerState.
    if (active) { playerState.x = b.x; playerState.y = st.y; playerState.z = b.z; playerState.speed = 0; }

    // Prompt: only when the visitor is on foot and close to one of the cars.
    if (!active && !st.seq) {
      let best = "", least = Infinity;
      for (const id of [HOME_CAR, ...ROW_IDS]) {
        const at = id === st.cur ? b : whereabouts(id);
        if (!at) continue;
        const d = toCar(playerState.x, playerState.z, at);
        if (d < least) { least = d; best = id; }
      }
      if (best) st.target = best;
      setPrompt(!flying() && playerState.y < 1.8 && least < 3.2, false);
    }

    // Nothing stays in the way of the entrance once the visitor has walked off. From the avenue the car drives home. On the plaza no car
    // drives by itself, so there it is put back in its place while nobody is looking.
    if (!active && !st.seq && !st.auto && now - st.parkAt > 1.5) {
      st.parkAt = now;
      if (blocksEntrance(b.x, b.z) && Math.abs(b.vf) < .5 && Math.hypot(playerState.x - b.x, playerState.z - b.z) > 14) {
        const stop = freeStop(HOME, others()), free = !others().some((o) => Math.hypot(o.x - stop.x, o.z - stop.z) < 4.5);
        if (canStart() && free) { setOff(routeFor(b, stop), stop); trip.clear(); }
        else {
          // The visitor's own car belongs in the bay outside the gate, the others in the row.
          const row = freeRowPlace(st.cur), spot = st.cur === HOME_CAR && free || !row ? (free ? stop : null) : row;
          if (spot && !inView(b.x, b.z) && !inView(spot.x, spot.z)) {
            place(spot.x, spot.z, spot.heading); trip.clear();
            setWhereabouts(st.cur, { ...spot, y: st.y });
            toast({ title: "Your car", text: `The ${spec.name} was standing in the way of the entrance. It is ${spot === row ? "in the row on the forecourt" : "in the bay outside the gate"} now.` });
          }
        }
      }
    }

    // Visual body: springs, wheels, lights, and the ground under it.
    const half = spec.track / 2, wbase = spec.wheelbase;
    const s0 = Math.sin(b.heading), c0 = Math.cos(b.heading);
    const upF = terrainY(b.x + s0 * wbase / 2, b.z + c0 * wbase / 2) - terrainY(b.x - s0 * wbase / 2, b.z - c0 * wbase / 2);
    const upL = terrainY(b.x + c0 * half, b.z - s0 * half) - terrainY(b.x - c0 * half, b.z + s0 * half);
    const follow = Math.min(1, dt * 8);
    st.tp += (-Math.atan2(upF, wbase) - st.tp) * follow; st.tr += (Math.atan2(upL, spec.track) - st.tr) * follow;
    const pT = clamp(-b.accel * 0.011, -0.08, 0.08);
    const rT = clamp(b.vf * b.yawRate * 0.014, -0.08, 0.08);
    st.pv += (80 * (pT - st.pitch) - 11 * st.pv) * dt; st.pitch += st.pv * dt;
    st.rv += (90 * (rT - st.roll) - 11 * st.rv) * dt; st.roll += st.rv * dt;
    const hT = (b.impact > 0.5 ? -0.03 : 0) + 0.006 * Math.sin(b.distance * 2.6) * clamp(Math.abs(b.vf) / 8, 0, 1);
    st.hv += (200 * (hT - st.heave) - 18 * st.hv) * dt; st.heave += st.hv * dt;
    const surface = surfaceY(b.x, b.z);
    st.y += (surface - st.y) * Math.min(1, dt * 14);
    // Kerbs and knocks, for the sounds.
    if (active && Math.abs(b.vf) > 1.5 && Math.abs(surface - st.lastSurface) > .06) fire(CAR_BUMP_EVENT, { strength: clamp(.2 + Math.abs(b.vf) / 40, 0, 1) });
    if (active && b.impact > Math.max(1, st.lastImpact + .5)) fire(CAR_BUMP_EVENT, { strength: clamp(b.impact / 9, .1, 1) });
    st.lastSurface = surface; st.lastImpact = b.impact;
    // The steering wheel turns 2.5 times from lock to lock.
    st.wheel += (clamp(-b.steer / .68, -1, 1) * 2.5 * Math.PI - st.wheel) * Math.min(1, dt * 14);
    if (group) {
      // The parked car is a speck from far away, and it is one of the heaviest things outdoors.
      group.visible = active || !!st.seq || Math.hypot(camera.position.x - b.x, camera.position.z - b.z) < (phone ? 90 : 200);
      group.position.set(b.x, st.y, b.z);
      group.rotation.order = "YXZ"; group.rotation.set(st.tp, b.heading, st.tr);
    }
    if (rig) {
      drawRig(rig, spec, { pitch: st.pitch, roll: st.roll, heave: st.heave, steer: b.steer * SHOWN_LOCK, spin: b.distance / spec.wheelRadius, doors: st.door, wheel: st.wheel }, st.pose);
      st.e.set(st.tp, b.heading, st.tr, "YXZ");
      st.base.compose(st.v.set(b.x, st.y, b.z), st.q.setFromEuler(st.e), ONE);
      st.world.multiplyMatrices(st.base, st.pose);
    }
    const night = envState.night;
    // A parked, empty car keeps its lights off: no pools on the road, and two draws fewer in the dark.
    const lightsOn = awake && (night > 0.12 || envState.overcast > 0.65);
    fx.head = lightsOn ? clamp(0.2 + night * 0.25, 0, 0.5) : 0;
    const braking = awake && ((input.throttle < -0.1 && b.vf > 0.5) || input.handbrake || b.accel < -4);
    st.brake += ((braking ? 1 : 0) - st.brake) * Math.min(1, dt * 12);
    driveState.braking = clamp(st.brake, 0, 1);
    if (rig) {
      rig.lamps.forEach((m) => { m.emissiveIntensity = lightsOn ? 1.6 + night : 0.1; });
      rig.tails.forEach((m) => { m.emissiveIntensity = (lightsOn ? .6 : .15) + st.brake * .65; });
      // Lamps, glass and what is behind the glass are a pixel or two from this far away, and in the dark the glow on the road still shows.
      const near = Math.hypot(camera.position.x - b.x, camera.position.z - b.z) < 70;
      for (const { mesh, material } of rig.batches) if (/HEADLIGHTS|LAMP|lamps|GLASS|INTERIOR/.test(material.name)) mesh.visible = near;
      rig.seats?.ids.forEach((id) => rig.seats!.mesh.setVisibleAt(id, near));
    }
    fx.tail = clamp((lightsOn ? 0.18 : 0) + st.brake * 0.55, 0, 1);
    // Nothing to draw while the lights are off.
    fx.glow.visible = fx.head > .01 || fx.tail > .01;
    if (fx.glow.visible) {
      const strength = pools.attributes.color;
      for (let i = 0; i < strength.count; i++) strength.setW(i, i < strength.count / 2 ? fx.head : fx.tail);
      strength.needsUpdate = true;
    }

    // The indicators: the driver's lever, or the autopilot before it turns off at a junction.
    if (!awake || st.seq) lever.set(0); else if (st.auto) lever.set(passSignal(st.auto, st.auto.at) || routeSignal(st.auto.route, st.auto.at));
    if (lever.step(dt, b.yawRate, !st.auto) && active) fire(CAR_TICK_EVENT, { on: lever.lit });
    driveState.signal = active ? lever.side : 0;
    fit.lamps.forEach((m, i) => {
      m.visible = lever.lit && !!corners;
      if (m.visible) { const c = corners![i]; m.matrix.copy(st.pose).multiply(st.a.makeTranslation(-lever.side * c.x, c.y, c.z)); }
    });
    // The mirror hangs from the top of the windscreen, turned a little towards the driver.
    const eyes = spec.eyeDriver;
    fit.mirror.visible = active && driveState.seat && !st.seq && !!rig && !spec.view;
    if (fit.mirror.visible) fit.mirror.matrix.copy(st.pose).multiply(st.a.makeRotationY(eyes[0] * .5).setPosition(0, Math.min(eyes[1] + .16, spec.roofDriver - .07), eyes[2] + .78));

    // The visitor's own body, in the car or on the way in or out.
    const seated = active && !st.seq;
    driver.visible = rig !== null && (seated || !!local);
    if (driver.visible) {
      const p = local ?? { ...boardingPoints(spec).seat, yaw: 0, walking: false, sitting: true };
      st.m.makeRotationY(p.yaw).setPosition(p.x, p.y, p.z);
      driver.matrix.multiplyMatrices(st.world, st.m);
      driver.control.hidden = false; driver.control.sit = p.sitting; driver.control.speed = p.walking ? 1.5 : 0; driver.control.opacity = 1;
    } else driver.control.hidden = true;
    driver.seatView = driveState.seat && seated;
    // Where the hands belong: on the rim, at nine and three o'clock, held where they are as the wheel turns (they slide up it, hand over hand).
    driver.grip.on = seated && !!rig?.baked.steering;
    driver.floor = seated ? (CABIN_FLOOR[spec.id] ?? .2) - boardingPoints(spec).seat.y : null;
    if (driver.grip.on && rig) {
      const m = st.a.multiplyMatrices(st.base, rig.places[7]);
      // The way the column points at the driver; the node of a model has its +Z that way, the one built in code the other.
      const toward = st.w.set(0, 0, rig.baked.steering!.basis ? 1 : -1).transformDirection(m);
      const centre = st.v.setFromMatrixPosition(m);
      // A right turn (wheel above zero) carries the top of the rim to the right: the left hand goes up, the right hand down.
      const turn = -clamp(st.wheel, -1.1, 1.1), side = st.u.set(1, 0, 0).transformDirection(st.base);
      side.addScaledVector(toward, -toward.dot(side)).normalize();
      for (const [hand, sign] of [[driver.grip.left, 1], [driver.grip.right, -1]] as const) {
        hand.copy(side).multiplyScalar(sign).applyAxisAngle(toward, turn).multiplyScalar(RIM).add(centre);
      }
    }

    // Whoever sits beside the visitor.
    const seatP = spec.seatPassenger;
    // Her place is taken while the visitor sits in the car; once they get out she does too, and the seat is followed until she has.
    ride.on = !!seatP && !!rig && active && st.seq?.kind !== "out";
    if (seatP && rig && (active || ride.boarding || st.door[1] > .01)) {
      worldPoint(seatP[0], seatP[1], seatP[2], st.w);
      ride.seat.x = st.w.x; ride.seat.y = st.w.y; ride.seat.z = st.w.z; ride.seat.yaw = b.heading;
      ride.seat.pitch = -(st.tp + st.pitch); ride.seat.roll = st.tr + st.roll;
      ride.headroom = headroom(spec); ride.legroom = seatP[1] - (CABIN_FLOOR[spec.id] ?? .2); ride.door = st.door[ride.behind ? 0 : 1];
      if (now - st.rideOutAt > .25) { st.rideOutAt = now;
        const o = passengerSpot({ x: b.x, z: b.z, heading: b.heading, width: spec.width, length: spec.length }, (x, z) => { const [rx, rz] = worldFromLayout.resolve(x, z, .4); return Math.hypot(rx - x, rz - z) < .01 && !worldFromLayout.blocked(x, z); });
        ride.out.x = o.x; ride.out.z = o.z; ride.behind = o.behind;
      }
      ride.moved?.();
    } else { ride.door = 0; }

    // Tyre marks while sliding or braking hard.
    const slide = b.slip > 2.3 || (input.handbrake && Math.abs(b.vf) > 5) || (b.accel < -9 && b.vf > 8);
    if (active && slide && worldQuality.tier !== "low" && now - st.markAt > 0.03) {
      st.markAt = now;
      const rs = Math.sin(b.heading), rc = Math.cos(b.heading), back = wbase / 2;
      for (const side of [-1, 1]) {
        const wx = b.x - rs * back - rc * side * half * .9, wz = b.z - rc * back + rs * side * half * .9;
        st.a.makeRotationY(b.heading).setPosition(wx, st.y + 0.02, wz);
        st.b.makeScale(0.2, 1, 0.7);
        st.m.multiplyMatrices(st.a, st.b);
        fx.marks.setMatrixAt(st.markIdx % 260, st.m);
        st.markIdx++;
      }
      fx.marks.count = Math.min(260, st.markIdx);
      fx.marks.instanceMatrix.needsUpdate = true;
    }

    // The cameras. Back to the walking camera's lens when the visitor is out.
    const cam = camera as PerspectiveCamera;
    if (!active || !rig) return;
    const seatView = driveState.seat && !st.seq;
    if (seatView !== st.view) {
      st.view = seatView;
      st.look.yaw = st.look.pitch = 0;
      cam.near = seatView ? .08 : st.near0; cam.updateProjectionMatrix();
    }
    if (!st.look.drag && performance.now() / 1000 - st.look.last > 1.2) {
      const back = Math.min(1, dt * 2.5);
      st.look.yaw -= st.look.yaw * back; st.look.pitch -= st.look.pitch * back;
    }
    const speed = Math.hypot(b.vx, b.vz);
    if (seatView) {
      // From the driver's eyes: where the head is, turned as the car is, and the drag looks about from there.
      // The model's eye point is only where the eyes of the body are expected: once the body has been drawn, its own head says where they are.
      const eye = spec.view ?? spec.eyeDriver;
      if (driver.eye && !spec.view) st.w.copy(driver.eye).add(EYES).applyMatrix4(driver.matrix); else worldPoint(eye[0], eye[1], eye[2], st.w);
      cam.position.copy(st.w);
      st.e.set(-st.look.pitch, Math.PI + st.look.yaw, 0, "YXZ");
      cam.quaternion.setFromRotationMatrix(st.a.extractRotation(st.world)).multiply(st.q.setFromEuler(st.e));
      const fovT = lensFor(65, cam.aspect);
      if (Math.abs(cam.fov - fovT) > .05) { cam.fov += (fovT - cam.fov) * Math.min(1, dt * 6); cam.updateProjectionMatrix(); }
      st.ready = false;
      return;
    }
    // Chase camera: only the yaw and the distance are smoothed, never the world position, so the car stays centred and 6 to 8 m away at any speed.
    const velDir = Math.atan2(b.vx, b.vz);
    const lead = speed > 4 && b.vf > 0 ? clamp(angleDiff(velDir, b.heading), -0.5, 0.5) * 0.35 : 0;
    st.camYaw += angleDiff(b.heading + lead, st.camYaw) * Math.min(1, dt * (st.reduced ? 8 : 3.2));
    const yaw = st.camYaw + st.look.yaw;
    const wantDist = 6.6 + (st.reduced ? 0 : Math.min(speed, 28) / 28 * 1.2);
    const hx = b.x, hz = b.z;
    // Largest distance (up to wantDist) at which the camera stays clear of the shore and the low things the layout knows.
    let clear = wantDist;
    for (let f = 1; f >= 0.2; f -= 0.2) {
      const d = wantDist * f;
      const px = hx - Math.sin(yaw) * d, pz = hz - Math.cos(yaw) * d;
      const [rx, rz] = resolvePosition(px, pz, 0.6);
      if (Math.hypot(rx - px, rz - pz) < 0.02 && !worldFromLayout.blocked(px, pz)) { clear = d; break; }
      clear = d * 0.5;
    }
    if (!st.ready) { st.dist = clear; st.pull = 1; st.ready = true; }
    st.dist += (clear - st.dist) * (clear < st.dist ? 1 : Math.min(1, dt * 2));
    const height = 2.2 + st.look.pitch * 4 + (st.reduced ? 0 : Math.min(speed, 28) * 0.012);
    const wantX = hx - Math.sin(yaw) * st.dist, wantY = Math.max(0.8, st.y + height), wantZ = hz - Math.cos(yaw) * st.dist;
    // Whatever stands between the car and the camera (buildings, trees: the solid world) pulls it in, at once, and lets it out slowly.
    st.v.set(hx, st.y + 1.5, hz); st.w.set(wantX, wantY, wantZ);
    const reach = st.v.distanceTo(st.w), hit = sightBlock(st.v, st.w);
    const room = hit === null ? 1 : clamp((hit - .5) / Math.max(.01, reach), .12, 1);
    st.pull += (room - st.pull) * (room < st.pull ? 1 : Math.min(1, dt * 2));
    camera.position.copy(st.v).lerp(st.w, st.pull);
    st.look3.set(b.x + Math.sin(b.heading) * (1.5 + speed * 0.06), st.y + 1.2 + st.look.pitch * 2, b.z + Math.cos(b.heading) * (1.5 + speed * 0.06));
    camera.lookAt(st.look3);
    const fovT = lensFor(st.fov + (st.reduced ? 0 : Math.min(speed, 28) / 28 * 10), cam.aspect);
    if (Math.abs(cam.fov - fovT) > 0.05) { cam.fov += (fovT - cam.fov) * Math.min(1, dt * 4); cam.updateProjectionMatrix(); }
  });

  const cs = specOf(curId);
  const pick = (id: string) => (e: { stopPropagation: () => void }) => { if (!st.paused && (!driveState.active)) { e.stopPropagation(); api.current.enter(id); } };
  const wanted = [...new Set([curId, ...(warm ? [HOME_CAR, ...ROW_IDS] : [])])];
  return (
    <>
      <group ref={root} name="drive-car" visible={false} onClick={pick(curId)}>
        {builtRig?.rig.batches.map((b, i) => <primitive key={`${builtRig.id}${i}${builtRig.rig.batches.length}`} object={b.mesh} />)}
        {fit.lamps.map((m, i) => <primitive key={`lamp${i}`} object={m} />)}
        <primitive object={fit.mirror} />
        <mesh geometry={fx.plane} material={fx.shadow} position={[0, 0.012, 0]} scale={[cs.width * 1.35, 1, cs.length * 1.2]} />
        <mesh geometry={pools} material={fx.glow} />
      </group>
      <primitive object={fx.marks} />
      <PorchCars onPick={(id) => api.current.enter(id)} />
      {wanted.map((id) => <Guard key={id} fallback={null}><Suspense fallback={null}><CarModel id={id} onLoad={gotModel} /></Suspense></Guard>)}
      <SeatedDriverMount rig={driver} />
    </>
  );
}

/** Loads the full model of a car and hands it to the driving code. */
function CarModel({ id, onLoad }: { id: string; onLoad: (id: string, scene: Object3D) => void }) {
  const urls = MODEL_URLS[id];
  const { scene } = useGLTF(id === "concept" && isPhone() ? urls.lod : urls.full);
  useEffect(() => { onLoad(id, scene); }, [id, scene, onLoad]);
  return null;
}
/** The visitor is within about 12 m of the row of cars. */
const PORCH_NEAR = (x: number, z: number) => PORCH_CARS.some((c) => Math.hypot(c.x - x, c.z - z) < 12);
const ONE = new Vector3(1, 1, 1);
/** In free flight the visitor cannot get into a car (merged player state; absent in older builds). */
const flying = () => !!(playerState as { fly?: boolean }).fly;
/** The visitor's body in the car, loaded the first time it is wanted. */
function SeatedDriverMount({ rig }: { rig: ReturnType<typeof newDriverRig> }) {
  const [wanted, setWanted] = useState(false);
  useFrame(() => { if (!wanted && rig.visible) setWanted(true); });
  return wanted ? <Suspense fallback={null}><SeatedDriver rig={rig} /></Suspense> : null;
}
