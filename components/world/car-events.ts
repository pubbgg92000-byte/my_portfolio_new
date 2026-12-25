/**
 * What the cars tell the rest of the world, as events on `window`. The driving code fires them (traffic-drive.tsx and its
 * helpers); the sounds listen. Positions are in metres. `own` is the car the visitor is in.
 */
export type CarEventDetail = { x: number; z: number; own: boolean };
/** A door opens or shuts: `detail: CarEventDetail & { open: boolean }`. */
export const CAR_DOOR_EVENT = "world:car-door";
/** A horn: `detail: CarEventDetail`. The visitor's own horn is the H key or the HUD button. */
export const CAR_HORN_EVENT = "world:car-horn";
/** A wheel meets a kerb, or the car meets something solid: `detail: CarEventDetail & { strength: number }`, 0 to 1. */
export const CAR_BUMP_EVENT = "world:car-bump";
/** The motor is switched on or off: `detail: CarEventDetail & { on: boolean; electric: boolean }`. */
export const CAR_POWER_EVENT = "world:car-power";
/** The indicator lamps switch: `detail: CarEventDetail & { on: boolean }`. */
export const CAR_TICK_EVENT = "world:car-tick";
/** The visitor moves the indicator lever: `detail: -1 | 1`. */
export const CAR_SIGNAL_EVENT = "world:car-signal";
/** Not a car: a front door of the mansion starts to open or shut, `{ x, z, open }`. */
export const HOUSE_DOOR_EVENT = "world:house-door";
export function carEvent<T extends object>(name: string, detail: CarEventDetail & T) {
  if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent(name, { detail }));
}
