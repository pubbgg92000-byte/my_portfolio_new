import type { Camera, PerspectiveCamera } from "three";

/** The widest picture that still sees as far to the sides as its lens asks for: a desktop window, a little over 16:10. */
const WIDEST = 1.66;
/**
 * The vertical field of view for a lens on a screen of this shape. A phone held sideways is more than twice as wide as it is
 * high; with the same vertical angle it would see 100° from side to side, bend what stands at the edges and draw a quarter more
 * of the world. There the angle from side to side is kept instead. Wide desktop windows (16:9, 16:10) are left as they are.
 */
export const lensFor = (fov: number, aspect: number) =>
  aspect < 1.9 ? fov : Math.atan(Math.tan(fov * Math.PI / 360) * WIDEST / aspect) * 360 / Math.PI;

/**
 * A cheap "could this be on screen?" test for instanced objects, which three.js can only cull as a whole group.
 * It works on the ground plane, with a margin wide enough for a fast turn between two checks.
 */
export function createCone() {
  let x = 0, z = 0, fx = 0, fz = -1, half = Math.PI, steep = false;
  return {
    aim(camera: Camera) {
      const e = camera.matrixWorld.elements, lens = camera as PerspectiveCamera;
      x = e[12]; z = e[14];
      const length = Math.hypot(e[8], e[10]) || 1;
      fx = -e[8] / length; fz = -e[10] / length;
      steep = Math.abs(e[9]) > .5;
      half = Math.atan(Math.tan(lens.fov * Math.PI / 360) * lens.aspect) + .35;
    },
    /** `radius` is the size of the object; anything closer than `near` always counts as seen. */
    sees(px: number, pz: number, radius: number, near = 14) {
      const dx = px - x, dz = pz - z, d = Math.hypot(dx, dz);
      if (d < near + radius || (steep && d < 60)) return true;
      const angle = Math.acos(Math.max(-1, Math.min(1, (dx * fx + dz * fz) / d)));
      return angle < half + Math.asin(Math.min(1, radius / d));
    },
    distance: (px: number, pz: number) => Math.hypot(px - x, pz - z),
  };
}
