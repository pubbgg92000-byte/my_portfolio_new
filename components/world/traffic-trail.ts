/**
 * Light trails: what a slow shutter makes of moving lamps. White where the cars come towards you, red where they leave.
 * Each car remembers where it has been, so the trail lies along every bend and turn it took. Only from a distance and after dark.
 */
export const TRAIL = { pieces: 7, step: 4.4 };
export type Trail = { x: Float32Array; z: Float32Array; n: number };
/** Notes where the car is, once it has moved a full step. The newest place comes first. */
export function remember(trail: Trail, x: number, z: number) {
  const gone = trail.n ? Math.hypot(x - trail.x[0], z - trail.z[0]) : 0;
  if (gone > 14) trail.n = 0; // set down somewhere else
  if (trail.n && gone < TRAIL.step) return;
  trail.x.copyWithin(1, 0); trail.z.copyWithin(1, 0);
  trail.x[0] = x; trail.z[0] = z; trail.n = Math.min(trail.n + 1, trail.x.length);
}
