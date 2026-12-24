import { useSyncExternalStore } from "react";
import type { Route } from "./car-route";

/**
 * What the visitor's car is doing by itself. "coming": driving up empty. "here": waiting at the kerb.
 * "riding": taking the visitor to a place. "there": the visitor has got out and walks the last metres.
 */
export type Trip = { mode: "off" | "coming" | "here" | "riding" | "there"; label: string; goal: { x: number; z: number } | null; route: Route | null };
const OFF: Trip = { mode: "off", label: "", goal: null, route: null };
let now: Trip = OFF;
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };

/** Metres left on the route and the point the car has reached. Changes every frame, so read it from a timer. */
export const tripProgress = { left: 0, at: 0 };
export const trip = {
  get: () => now,
  set(next: Trip) { now = next; listeners.forEach((listener) => listener()); },
  clear() { if (now !== OFF) trip.set(OFF); },
};
export const useTrip = () => useSyncExternalStore(subscribe, trip.get, () => OFF);

/** Requests to the car, handled in traffic-drive.tsx. `detail` of a ride is the id of the place. */
export const CAR_CALL_EVENT = "world:car-call";
export const CAR_RIDE_EVENT = "world:car-ride";
/** Go straight to the end of the ride. */
export const CAR_SKIP_EVENT = "world:car-skip";
/** Turn the autopilot off and hand over the wheel. */
export const CAR_WHEEL_EVENT = "world:car-wheel";
export const callCar = () => window.dispatchEvent(new CustomEvent(CAR_CALL_EVENT));
export const rideTo = (place: string) => window.dispatchEvent(new CustomEvent(CAR_RIDE_EVENT, { detail: place }));
