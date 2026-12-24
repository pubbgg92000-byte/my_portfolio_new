import { type Camera, Frustum, Matrix4, Sphere } from "three";
import { FLOOR_BASE, STOREY } from "./mansion-rooms";
import { inSight } from "./people-indoor";

const frustum = new Frustum(), product = new Matrix4(), body = new Sphere(undefined, 1.25);
/** Three.js never culls the skinned people, so this skips anyone behind the camera or behind a wall of the mansion. */
export function canSee(camera: Camera, x: number, y: number, z: number) {
  frustum.setFromProjectionMatrix(product.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
  body.center.set(x, y + .95, z);
  return frustum.intersectsSphere(body) && inSight(camera.position, { x, z }, Math.max(0, Math.round((y - FLOOR_BASE) / STOREY)));
}
