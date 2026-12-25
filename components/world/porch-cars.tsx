"use client";

// The cars that stand (or have been left) anywhere but under the driver's hands: one batch per material class, so the whole row
// is four draw calls (paint, trim and metal, glass, lamps). It is drawn from the light Blender models (`-lod`, on phones `-far`);
// while they load, or if they fail, from the cars built in code. The car the visitor drove last is drawn by traffic-drive.tsx
// instead and is hidden here.
import { useGLTF } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { Component, type ReactNode, Suspense, useMemo } from "react";
import { BoxGeometry, BufferGeometry, Color, Float32BufferAttribute, Matrix4, MeshStandardMaterial, type Object3D, type Vector3 } from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { painted } from "./env-geom";
import { carCircles, CAR_SPECS, drivewayFrom, fleet, HOME_CAR, MODEL_URLS, PORCH_CARS, specOf, whereabouts } from "./garage";
import { CIRCLE_OBSTACLES, insideHall } from "./layout";
import { behindHouse } from "./outdoors";
import { isPhone, worldQuality } from "./quality";
import { driveObstacles } from "./traffic-drive-physics";
import { type BakedPart, bakeVehicle, batchShapes, buildLuxury, luxuryMaterials, plain, useDeferredDispose } from "./traffic-vehicles";

/** The row's cars, concept car first. */
export const ROW_IDS: string[] = PORCH_CARS.map((c) => c.id);
/** All of the row stands there on phones too: the far models are small enough. */
export const rowSize = () => PORCH_CARS.length;

type Class = "PAINT" | "TRIM" | "GLASS" | "LAMP";
const CLASSES: Class[] = ["PAINT", "TRIM", "GLASS", "LAMP"];
type Frozen = { id: string; paint: Color; geometry: Record<Class, BufferGeometry> };
/** Colours of the parts that are not paint: they share a batch, so each carries its own. */
const SHADE: Record<string, string> = { TRIM: "#16171a", METAL: "#9a9ea4", INTERIOR: "#2a2522", HEADLIGHTS: "#f4f1e8", LAMP_HEAD: "#f4f1e8", lamps: "#8a1510", LAMP_TAIL: "#8a1510" };
const classOf = (name: string): Class => (name === "PAINT" ? "PAINT" : name === "GLASS" ? "GLASS" : /HEADLIGHTS|LAMP|lamps/.test(name) ? "LAMP" : "TRIM");

/** A baked vehicle at rest (doors shut, wheels in place, steering wheel straight) as one geometry per class. */
function freeze(id: string, baked: ReturnType<typeof bakeVehicle>, paint: Color | null, flipRight: boolean): Frozen {
  const into: Record<Class, BufferGeometry[]> = { PAINT: [], TRIM: [], GLASS: [], LAMP: [] };
  let own = paint;
  const put = (parts: BakedPart[], move: (g: BufferGeometry) => BufferGeometry) => {
    for (const { geometry, material } of parts) {
      const name = material.name, kind = classOf(name);
      if (name === "PAINT") own ??= material.color.clone();
      const g = plain(move(geometry.clone()));
      into[kind].push(kind === "TRIM" || kind === "LAMP" ? painted(g, SHADE[name] ?? "#202226") : g);
    }
  };
  put(baked.bodies, (g) => g);
  baked.wheels.forEach((w, i) => put(w.parts, (g) => (flipRight && i % 2 ? g.rotateY(Math.PI) : g).translate(...w.hub)));
  baked.doors?.forEach((d) => put(d.parts, (g) => g.translate(...d.hinge)));
  const s = baked.steering;
  if (s) put(s.parts, (g) => (s.basis ? g.applyMatrix4(s.basis) : g).translate(...s.at));
  // A class a model does not use still needs a shape (a speck below the ground) so that the batches stay alike.
  for (const k of CLASSES) if (!into[k].length) into[k].push(painted(plain(new BoxGeometry(.001, .001, .001).translate(0, -1, 0)), "#000000"));
  return { id, paint: own ?? new Color("#ffffff"), geometry: Object.fromEntries(CLASSES.map((k) => [k, mergeGeometries(into[k], false)!])) as Record<Class, BufferGeometry> };
}

/** The cars as built in code (for the three Blender cars; the concept car has no built twin). */
function builtFrozen(id: string): Frozen {
  const spec = CAR_SPECS.find((c) => c.id === id)!, { baked } = buildLuxury(spec);
  const into: Record<Class, BufferGeometry[]> = { PAINT: [], TRIM: [], GLASS: [], LAMP: [] };
  const put = (parts: BakedPart[], at: [number, number, number] = [0, 0, 0], tilt = 0) => {
    for (const { geometry, material } of parts) {
      const kind = classOf(material.name), g = geometry.clone().rotateX(tilt).translate(...at);
      into[kind].push(kind === "LAMP" ? painted(g, SHADE[material.name]) : g);
    }
  };
  put(baked.bodies);
  baked.doors?.forEach((d) => put(d.parts, d.hinge));
  baked.wheels.forEach((w) => put(w.parts, w.hub));
  if (baked.steering) put(baked.steering.parts, baked.steering.at, spec.steering.tilt);
  for (const q of [...baked.bodies, ...baked.doors!.flatMap((d) => d.parts), ...baked.wheels.flatMap((w) => w.parts), ...baked.steering!.parts]) q.geometry.dispose();
  return { id, paint: new Color(spec.paint), geometry: Object.fromEntries(CLASSES.map((k) => [k, mergeGeometries(into[k], false)!])) as Record<Class, BufferGeometry> };
}

const owned: { x: number; z: number; radius: number }[] = [];
/**
 * Keeps the parked cars solid: for walkers (CIRCLE_OBSTACLES) and for the cars on the road (driveObstacles). Call it again after
 * a car has moved; the car being driven is not among them, it carries its own circles.
 */
export function syncParked(on = true) {
  for (const o of owned) {
    const a = CIRCLE_OBSTACLES.indexOf(o); if (a >= 0) CIRCLE_OBSTACLES.splice(a, 1);
    const b = driveObstacles.indexOf(o); if (b >= 0) driveObstacles.splice(b, 1);
  }
  owned.length = 0;
  if (!on) return;
  for (const id of [HOME_CAR, ...ROW_IDS]) {
    const at = whereabouts(id);
    if (!at || id === fleet.current) continue;
    for (const circle of carCircles(at, id === "concept" ? 1.1 : 1.05)) { owned.push(circle); CIRCLE_OBSTACLES.push(circle); driveObstacles.push(circle); }
  }
}
export const clearParked = () => syncParked(false);

/** One batch per class holding every car of the row. */
function Row({ cars, onPick }: { cars: Frozen[]; onPick: (id: string) => void }) {
  const phone = useMemo(isPhone, []);
  const rig = useMemo(() => {
    const m = luxuryMaterials("#ffffff");
    m.GLASS.opacity = .5;
    const shadow = !phone && worldQuality.tier !== "low";
    const materials = { PAINT: m.PAINT, TRIM: m.TRIM, GLASS: m.GLASS, LAMP: m.TRIM };
    const batches = CLASSES.map((k) => {
      const batch = batchShapes(cars.map((c) => c.geometry[k]), materials[k], cars.map(() => 1), shadow && k === "PAINT");
      if (k === "GLASS") batch.mesh.renderOrder = 2;
      return batch;
    });
    cars.forEach((c, i) => batches[0].mesh.setColorAt(batches[0].ids[i][0], c.paint));
    return { batches, m, at: new Matrix4(), seen: -1, current: "" };
  }, [cars, phone]);
  useDeferredDispose(() => {
    rig.batches.forEach((b) => b.mesh.dispose());
    cars.forEach((c) => Object.values(c.geometry).forEach((g) => g.dispose()));
    Object.values(rig.m).forEach((x) => x.dispose());
  });

  useFrame(({ camera }) => {
    // From deep inside the house no door shows the forecourt, yet a batch counts as seen through one: only the hall by the doors keeps the row.
    const reach = insideHall(camera.position.x, camera.position.z, camera.position.y) ? 45 : phone ? 90 : 200;
    const moved = rig.seen !== fleet.revision || rig.current !== fleet.current;
    if (moved) { rig.seen = fleet.revision; rig.current = fleet.current; syncParked(); }
    cars.forEach((c, i) => {
      const at = whereabouts(c.id);
      if (!at) return;
      const { x, y, z } = camera.position;
      const show = c.id !== fleet.current && Math.hypot(x - at.x, z - at.z) < reach && !behindHouse(at.x, at.y + 1, at.z, 3.2, x, y, z);
      for (const b of rig.batches) {
        const id = b.ids[i][0];
        if (moved) b.mesh.setMatrixAt(id, rig.at.makeRotationY(at.heading).setPosition(at.x, at.y, at.z));
        b.mesh.setVisibleAt(id, show);
      }
    });
  });

  const pick = (point: Vector3) => {
    let best = "", least = Infinity;
    for (const c of cars) { const at = whereabouts(c.id); if (at && c.id !== fleet.current) { const d = Math.hypot(at.x - point.x, at.z - point.z); if (d < least) { least = d; best = c.id; } } }
    if (best && least < 4) onPick(best);
  };
  return (
    <group name="porch-cars" onClick={(e) => { e.stopPropagation(); pick(e.point); }}>
      {rig.batches.map((b, i) => <primitive key={i} object={b.mesh} />)}
    </group>
  );
}

/** The cars in code: what the row shows until the models are in. */
function BuiltRow({ onPick }: { onPick: (id: string) => void }) {
  const cars = useMemo(() => ROW_IDS.filter((id) => CAR_SPECS.some((c) => c.id === id)).map(builtFrozen), []);
  return <Row cars={cars} onPick={onPick} />;
}
/** The light Blender models of the row. */
function ModelRow({ onPick }: { onPick: (id: string) => void }) {
  const phone = useMemo(isPhone, []);
  const urls = ROW_IDS.map((id) => (phone ? MODEL_URLS[id].far ?? MODEL_URLS[id].lod : MODEL_URLS[id].lod));
  const scenes = useGLTF(urls).map((g) => g.scene) as Object3D[];
  const key = scenes.map((o) => o.uuid).join();
  const cars = useMemo(() => ROW_IDS.map((id, i) => {
    const spec = specOf(id), concept = id === "concept";
    return freeze(id, bakeVehicle(scenes[i]), concept ? null : new Color(spec.paint), concept);
  }), [key]); // eslint-disable-line react-hooks/exhaustive-deps
  return <Row cars={cars} onPick={onPick} />;
}

/** Shows `fallback` if anything below throws (a model that will not load). */
export class Guard extends Component<{ fallback: ReactNode; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch() { /* the cars in code stand in */ }
  render() { return this.state.failed ? this.props.fallback : this.props.children; }
}

// ---- The forecourt -----------------------------------------------------------------------------------------------------------
/**
 * A paved apron with a bay line round each car and the driveway to the avenue, so the row does not stand on the snowy lawn. One merged
 * mesh with colours in its vertices: a single draw call, which is the only one the row adds to its four.
 */
function forecourtGeometry() {
  const pos: number[] = [], col: number[] = [];
  const quad = (a: [number, number], b: [number, number], c: [number, number], e: [number, number], y: number, rgb: [number, number, number]) => {
    for (const [x, z] of [a, b, c, a, c, e]) { pos.push(x, y, z); col.push(...rgb); }
  };
  const asphalt: [number, number, number] = [.2, .21, .23], paint: [number, number, number] = [.82, .8, .72];
  // The apron: from just in front of the porch to a little beyond the way out of the row.
  const x0 = PORCH_CARS[0].x - 2.7, x1 = PORCH_CARS[PORCH_CARS.length - 1].x + 2.7, z0 = PORCH_CARS[0].z - 2.9, z1 = PORCH_CARS[0].z + 8.3;
  quad([x0, z0], [x0, z1], [x1, z1], [x1, z0], .03, asphalt);
  // The driveway: a ribbon along the way out as far as the lane of the avenue, wider than a car.
  const way = drivewayFrom(PORCH_CARS[PORCH_CARS.length - 1]).filter((p, i) => i % 2 === 0 && p[1] > z1 - 1 && p[0] > 8);
  for (let i = 1; i < way.length; i++) {
    const [ax, az] = way[i - 1], [bx, bz] = way[i], l = Math.hypot(bx - ax, bz - az) || 1, nx = -(bz - az) / l * 2.1, nz = (bx - ax) / l * 2.1;
    quad([ax + nx, az + nz], [ax - nx, az - nz], [bx - nx, bz - nz], [bx + nx, bz + nz], .03, asphalt);
  }
  // Bay lines: both sides and the back of each bay.
  for (const c of PORCH_CARS) {
    const half = specOf(c.id).width / 2 + .35, front = c.z - 2.6, back = c.z + 2.9;
    for (const side of [-1, 1]) quad([c.x + side * half - .05, front], [c.x + side * half - .05, back], [c.x + side * half + .05, back], [c.x + side * half + .05, front], .045, paint);
    quad([c.x - half, front - .1], [c.x - half, front], [c.x + half, front], [c.x + half, front - .1], .045, paint);
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute(pos, 3));
  g.setAttribute("color", new Float32BufferAttribute(col, 3));
  g.setAttribute("normal", new Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  // The quads above are wound either way; the material draws both faces.
  return g;
}
function Forecourt() {
  const { geometry, material } = useMemo(() => ({
    geometry: forecourtGeometry(),
    material: new MeshStandardMaterial({ vertexColors: true, roughness: .95, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, side: 2 }),
  }), []);
  useDeferredDispose(() => { geometry.dispose(); material.dispose(); });
  return <mesh geometry={geometry} material={material} receiveShadow />;
}

export function PorchCars({ onPick }: { onPick: (id: string) => void }) {
  return (
    <>
      <Forecourt />
      <Guard fallback={<BuiltRow onPick={onPick} />}>
        <Suspense fallback={<BuiltRow onPick={onPick} />}>
          <ModelRow onPick={onPick} />
        </Suspense>
      </Guard>
    </>
  );
}
