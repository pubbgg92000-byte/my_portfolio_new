"use client";

// The cars that stand (or have been left) anywhere but under the driver's hands: one batch per material, so the whole row is
// three draw calls. The car the visitor drove last is drawn by traffic-drive.tsx instead and is hidden here.
import { useFrame } from "@react-three/fiber";
import { useMemo } from "react";
import { Color, type BufferGeometry, Matrix4, type Vector3 } from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { painted } from "./env-geom";
import { carCircles, CAR_SPECS, fleet, PORCH_CARS, whereabouts } from "./garage";
import { CIRCLE_OBSTACLES } from "./layout";
import { isPhone, worldQuality } from "./quality";
import { driveObstacles } from "./traffic-drive-physics";
import { batchShapes, buildLuxury, luxuryMaterials, useDeferredDispose } from "./traffic-vehicles";

/** How many of the row's cars stand there: a phone has room for two. */
export const rowSize = () => (isPhone() ? 2 : PORCH_CARS.length);

/** The resting shape of a built car in one geometry per material class: doors shut, wheels in place, steering wheel straight. */
function frozen(id: string) {
  const spec = CAR_SPECS.find((c) => c.id === id)!, { baked } = buildLuxury(spec);
  const into: Record<"PAINT" | "GLASS" | "TRIM", BufferGeometry[]> = { PAINT: [], GLASS: [], TRIM: [] };
  const put = (parts: { geometry: BufferGeometry; material: { name: string } }[], at: [number, number, number] = [0, 0, 0], tilt = 0) => {
    for (const { geometry, material } of parts) {
      const g = geometry.clone().rotateX(tilt).translate(...at);
      // Lamps are plain-coloured parts here: the row does not light them.
      if (material.name === "LAMP_HEAD") painted(g, "#f4f1e8");
      else if (material.name === "LAMP_TAIL") painted(g, "#7a1510");
      (material.name === "PAINT" ? into.PAINT : material.name === "GLASS" ? into.GLASS : into.TRIM).push(g);
    }
  };
  put(baked.bodies);
  baked.doors?.forEach((d) => put(d.parts, d.hinge));
  baked.wheels.forEach((w) => put(w.parts, w.hub));
  if (baked.steering) put(baked.steering.parts, baked.steering.at, spec.steering.tilt);
  for (const q of baked.bodies) q.geometry.dispose();
  baked.doors?.forEach((d) => d.parts.forEach((q) => q.geometry.dispose()));
  baked.wheels.forEach((w) => w.parts.forEach((q) => q.geometry.dispose()));
  baked.steering?.parts.forEach((q) => q.geometry.dispose());
  return { spec, geometry: { PAINT: mergeGeometries(into.PAINT, false)!, GLASS: mergeGeometries(into.GLASS, false)!, TRIM: mergeGeometries(into.TRIM, false)! } };
}

const owned: { x: number; z: number; radius: number }[] = [];
/**
 * Keeps the parked cars solid: for walkers (CIRCLE_OBSTACLES) and for the cars on the road (driveObstacles). Call it again after
 * a car has moved; the car being driven is not among them, it carries its own circles.
 */
export function syncParked(count: number = PORCH_CARS.length) {
  for (const o of owned) {
    const a = CIRCLE_OBSTACLES.indexOf(o); if (a >= 0) CIRCLE_OBSTACLES.splice(a, 1);
    const b = driveObstacles.indexOf(o); if (b >= 0) driveObstacles.splice(b, 1);
  }
  owned.length = 0;
  for (const id of ["concept", ...PORCH_CARS.slice(0, count).map((c) => c.id)]) {
    const at = whereabouts(id);
    if (!at || id === fleet.current) continue;
    for (const circle of carCircles(at)) { owned.push(circle); CIRCLE_OBSTACLES.push(circle); driveObstacles.push(circle); }
  }
}
export function clearParked() { syncParked(0); owned.length = 0; }

export function PorchCars({ onPick }: { onPick: (id: string) => void }) {
  const phone = useMemo(isPhone, []);
  const count = rowSize();
  const rig = useMemo(() => {
    const cars = CAR_SPECS.slice(0, count).map((s) => frozen(s.id));
    const m = luxuryMaterials("#ffffff");
    const shadow = !phone && worldQuality.tier !== "low";
    const make = (key: "PAINT" | "GLASS" | "TRIM", material: typeof m.PAINT) => {
      const batch = batchShapes(cars.map((c) => c.geometry[key]), material, cars.map(() => 1), shadow && key === "PAINT");
      if (key === "GLASS") batch.mesh.renderOrder = 2;
      return batch;
    };
    const batches = [make("PAINT", m.PAINT), make("GLASS", m.GLASS), make("TRIM", m.TRIM as typeof m.PAINT)];
    cars.forEach((c, i) => batches[0].mesh.setColorAt(batches[0].ids[i][0], new Color(c.spec.paint)));
    return { cars, batches, m, at: new Matrix4(), seen: -1, current: "" };
  }, [count, phone]);
  useDeferredDispose(() => {
    rig.batches.forEach((b) => b.mesh.dispose());
    rig.cars.forEach((c) => Object.values(c.geometry).forEach((g) => g.dispose()));
    Object.values(rig.m).forEach((x) => x.dispose());
    clearParked();
  });

  useFrame(({ camera }) => {
    const moved = rig.seen !== fleet.revision || rig.current !== fleet.current;
    if (moved) { rig.seen = fleet.revision; rig.current = fleet.current; syncParked(count); }
    rig.cars.forEach((c, i) => {
      const at = whereabouts(c.spec.id);
      if (!at) return;
      const show = c.spec.id !== fleet.current && Math.hypot(camera.position.x - at.x, camera.position.z - at.z) < (phone ? 90 : 200);
      for (const b of rig.batches) {
        const id = b.ids[i][0];
        if (moved) b.mesh.setMatrixAt(id, rig.at.makeRotationY(at.heading).setPosition(at.x, at.y, at.z));
        b.mesh.setVisibleAt(id, show);
      }
    });
  });

  const pick = (point: Vector3) => {
    let best = "", least = Infinity;
    for (const c of rig.cars) { const at = whereabouts(c.spec.id); if (at && c.spec.id !== fleet.current) { const d = Math.hypot(at.x - point.x, at.z - point.z); if (d < least) { least = d; best = c.spec.id; } } }
    if (best && least < 4) onPick(best);
  };
  return (
    <group name="porch-cars" onClick={(e) => { e.stopPropagation(); pick(e.point); }}>
      {rig.batches.map((b, i) => <primitive key={i} object={b.mesh} />)}
    </group>
  );
}
