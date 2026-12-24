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
} = { active: false, x: 0, z: 0, heading: 0, speed: 0, moving: false, seat: false, exit: null };

/** Fired with `detail: { active }` when the visitor gets in or out, so the HUD can switch controls. */
export const DRIVE_EVENT = "world:drive";
