/**
 * The car the visitor is in, for whoever rides along. The car writes this every frame (traffic-drive.tsx); ARIA reads it
 * and sits in the passenger seat (guide.tsx), and gets out when the visitor does.
 */
export const ride = {
  /** The visitor is in a car that has a free seat beside them. */
  on: false,
  /** The passenger's hips on the seat, in the world (m), and how the car is turned: `yaw` like `driveState.heading`, with the
   *  nose-up `pitch` and the `roll` to the right of a car on a slope (radians). */
  seat: { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0 },
  /** From the hips up to the roof lining above that seat (m): a seated head has to stay below it. */
  headroom: .95,
  /** Where the passenger stands after getting out: beside her door, on clear ground. */
  out: { x: 0, z: 0 },
  /** How far the passenger's door is open, 0 to 1. */
  door: 0,
  /** The place the car is driving itself to (an id from `PLACES`), or null while the visitor steers. */
  to: null as string | null,
  /**
   * Called by the car straight after it has written `seat` for the frame. The passenger's own frame runs before the car's,
   * so without this she would sit where the car was a frame ago: at 25 m/s that is 0.4 m behind her seat.
   */
  moved: null as null | (() => void),
};
