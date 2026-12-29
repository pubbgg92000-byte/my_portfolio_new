"use client";

import { useGLTF } from "@react-three/drei";
import { useMemo } from "react";
import type { Mesh } from "three";
import { groundHeight } from "./layout";
import { Near } from "./model";
import { OLD_CARS, type OldCar } from "./old-cars";
import { isPhone } from "./quality";

/** Apart from the cars that drive: these have no wheels that turn. */
const PARKED = "/models/vehicles/parked";

function Car({ car, phone }: { car: OldCar; phone: boolean }) {
  const { scene } = useGLTF(car.model === "neon" ? `${PARKED}/neon-coupe-${phone ? "lite-" : ""}v1.glb` : `${PARKED}/old-cars-v1.glb`);
  const body = useMemo(() => {
    const copy = scene.getObjectByName(car.model === "neon" ? "neon" : `old_${car.model}`)!.clone();
    copy.traverse((o) => { if ((o as Mesh).isMesh) { o.castShadow = !phone; o.receiveShadow = true; } });
    return copy;
  }, [scene, car, phone]);
  return <group position={[car.x, groundHeight(car.x, car.z, 0), car.z]} rotation-y={car.heading}><primitive object={body} /></group>;
}

/** One draw each. On a phone they come within 31 m, which no ride on the ring road does: its frame is full. */
export function OldCars() {
  const phone = useMemo(isPhone, []);
  return <>{OLD_CARS.map((car) => <Near key={`${car.x},${car.z}`} x={car.x} z={car.z} radius={phone ? 31 : 75}><Car car={car} phone={phone} /></Near>)}</>;
}
