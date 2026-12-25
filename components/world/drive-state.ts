/**
 * Shared between the drivable car and the walking player. Plain mutable state, read inside useFrame.
 * While `active`, the car owns the camera and the player ignores input. On exit, the car sets
 * `exit` to a clear spot beside the door and the player continues from there.
 */
export const driveState: {
  active: boolean;
  x: number; z: number; heading: number; speed: number;
  /** The car is on the move, with or without the visitor in it. */
  moving: boolean;
  /** Look out from the driver's seat instead of from behind the car. */
  seat: boolean;
  exit: { x: number; z: number; yaw: number } | null;
  /** The pedal, -1 (reverse or brake) to 1, whoever drives. For the sounds. */
  throttle: number;
  /** How hard the brakes are on, 0 to 1. */
  braking: number;
  /** How much the tyres slide, 0 to 1: squeal starts near .5. */
  slip: number;
  /** The car the visitor is in has an electric motor, which whines where an engine growls. */
  electric: boolean;
  /** The indicator that is on: -1 left, 1 right, 0 none. */
  signal: -1 | 0 | 1;
} = { active: false, x: 0, z: 0, heading: 0, speed: 0, moving: false, seat: false, exit: null, throttle: 0, braking: 0, slip: 0, electric: false, signal: 0 };

/** Fired with `detail: { active }` when the visitor gets in or out, so the HUD can switch controls. */
export const DRIVE_EVENT = "world:drive";
