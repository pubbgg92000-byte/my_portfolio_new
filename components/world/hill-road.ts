/**
 * The road up the hill to the observatory, for cars. This file is the meeting point of the hill (hills.ts shapes the ground
 * under the road) and the driving code (car-route.ts sends the car along it). Heights are the road surface.
 */
export type RoadPoint = { x: number; y: number; z: number };
/** The middle of the road every two metres or so, from where it leaves the ring road to the car park at the top. */
export const HILL_ROAD: readonly RoadPoint[] = [];
/** Kerb to kerb (m). */
export const HILL_ROAD_WIDTH = 6.4;
/** Marked bays at the top: where a car stands and which way it faces. */
export const HILL_PARKING: readonly { x: number; z: number; heading: number }[] = [];
/** Distance from the middle of the road, its height there and how far along it that is (m). `d` is Infinity before the road is built. */
export function hillRoadAt(x: number, z: number) {
  let d = Infinity, y = 0, s = 0, along = 0;
  for (let i = 1; i < HILL_ROAD.length; i++) {
    const a = HILL_ROAD[i - 1], b = HILL_ROAD[i], dx = b.x - a.x, dz = b.z - a.z, length = Math.hypot(dx, dz) || 1;
    const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / (length * length)));
    const e = Math.hypot(x - a.x - dx * t, z - a.z - dz * t);
    if (e < d) { d = e; y = a.y + (b.y - a.y) * t; s = along + length * t; }
    along += length;
  }
  return { d, y, s };
}
