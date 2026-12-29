/**
 * Cars that have stood in the back streets for years: four old ones on the pavement behind the town houses, and a coupé with glowing rims
 * beside the ball court. scripts/old-cars.mjs makes the models. Only numbers here: layout.ts takes the colliders from this file.
 */
export type OldCar = { /** Node of old-cars-v1.glb; the coupé has a file of its own. */ model: number | "neon"; x: number; z: number; heading: number };
/** Metres, without the mirrors: sports car, pick-up, saloon, hatchback with wooden sides. */
export const OLD_SIZES = [{ width: 1.72, length: 4.36 }, { width: 1.96, length: 5.04 }, { width: 1.8, length: 4.71 }, { width: 1.8, length: 4.78 }] as const;
export const NEON_SIZE = { width: 2, length: 4.9 } as const;
export const sizeOf = (car: OldCar) => car.model === "neon" ? NEON_SIZE : OLD_SIZES[car.model];
export const OLD_CARS: readonly OldCar[] = [
  { model: 1, x: -159.75, z: -76, heading: .02 }, { model: 3, x: -159.75, z: 84, heading: Math.PI - .02 },
  { model: 2, x: 159.75, z: 75, heading: -.015 }, { model: 0, x: 159.75, z: 97, heading: Math.PI + .02 },
  { model: "neon", x: -167.9, z: -74.1, heading: 0 },
];
