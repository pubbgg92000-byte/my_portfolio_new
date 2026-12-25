/**
 * The observatory on the hilltop: where its walls, deck, door and seats are, what stops a walker, what ARIA says on the
 * way up, and how its dome moves. Pure data and maths, so tests can load it and hills.ts can read it. Everything is in
 * world metres. `facing` is a yaw like the car's heading: 0 looks south (+z), and the nose points to (sin f, cos f).
 */
import { HILL_ROAD, HILL_ROAD_LENGTH, HILL_ROAD_WIDTH, SUMMIT } from "./hill-road";

type Pt = { x: number; z: number };
export type Rect = { minX: number; maxX: number; minZ: number; maxZ: number };

/** The drum: outer wall radius, inner clear radius, and where the door is (angle `a`: the door lies at (sin a, cos a) from the middle). */
export const OBSERVATORY = { x: SUMMIT.x + 6.4, z: SUMMIT.z - 5.2, radius: 5.2, inner: 4.5, wallHeight: 4.2, door: { a: 0, width: 1.9, height: 2.6 } } as const;
/** The viewing deck round it: level with the hilltop, railed on all four sides, with a gap on the west side for the way in. */
export const DECK: Rect & { gap: { z: number; width: number } } = {
  minX: OBSERVATORY.x - 7.6, maxX: OBSERVATORY.x + 6, minZ: OBSERVATORY.z - 6, maxZ: SUMMIT.z + 3,
  gap: { z: OBSERVATORY.z, width: 3.2 },
};
/** The telescope inside: its pier, how high the tube pivots, and how long it is. */
export const SCOPE = { pier: .55, pivot: 1.7, length: 3.4 } as const;
/** The dome sits on the drum: its radius and the width of the slit (radians of its circumference). */
export const DOME = { radius: OBSERVATORY.radius + .1, slit: .5, base: OBSERVATORY.wallHeight } as const;

const RAIL = .12;
const rect = (cx: number, cz: number, w: number, d: number): Rect => ({ minX: cx - w / 2, maxX: cx + w / 2, minZ: cz - d / 2, maxZ: cz + d / 2 });
/** Benches on the deck, looking over the island to the south. Sitting height is `y`. */
export const OBSERVATORY_SEATS = [-5.2, -3, 3.2, 5].map((dx) => ({ x: OBSERVATORY.x + dx, y: SUMMIT.y + .45, z: DECK.maxZ - 1.05, facing: 0 }));
/**
 * Behind the drum the deck is a strip 0.6 m wide between the wall and the rail, over ground that falls away: nobody fits
 * there. Two short rails run from the outer rail to the wall and close it off: one north of the drum, one east of it.
 * Each is a line from `a` (on the outer rail) to `b` (on the drum's wall).
 */
export const DECK_RETURNS: { a: Pt; b: Pt }[] = (() => {
  const off = OBSERVATORY.radius / 2, reach = Math.sqrt(OBSERVATORY.radius ** 2 - off ** 2);
  return [
    { a: { x: OBSERVATORY.x - off, z: DECK.minZ }, b: { x: OBSERVATORY.x - off, z: OBSERVATORY.z - reach } },
    { a: { x: DECK.maxX, z: OBSERVATORY.z + off }, b: { x: OBSERVATORY.x + reach, z: OBSERVATORY.z + off } },
  ];
})();
/** The rails of the deck as boxes: the four sides (the west one has the gap) and the two that close the strip behind the drum. */
export const DECK_RAILS: Rect[] = (() => {
  const { minX, maxX, minZ, maxZ, gap } = DECK, w = maxX - minX, d = maxZ - minZ, mid = (minZ + maxZ) / 2;
  const above = (gap.z - gap.width / 2 - minZ), below = maxZ - (gap.z + gap.width / 2);
  return [
    rect((minX + maxX) / 2, minZ, w, RAIL), rect((minX + maxX) / 2, maxZ, w, RAIL), rect(maxX, mid, RAIL, d),
    rect(minX, minZ + above / 2, RAIL, above), rect(minX, maxZ - below / 2, RAIL, below),
    ...DECK_RETURNS.map(({ a, b }) => rect((a.x + b.x) / 2, (a.z + b.z) / 2, Math.abs(a.x - b.x) + RAIL, Math.abs(a.z - b.z) + RAIL)),
  ];
})();
/** Boxes that stop a walker: the rails of the deck and the benches. For the lead to add to OBSTACLES in layout.ts. */
export const OBSERVATORY_BOXES: Rect[] = [...DECK_RAILS, ...OBSERVATORY_SEATS.map((s) => rect(s.x, s.z + .05, 1.6, .6))];
/** Round things: the wall of the drum (with its door left open) and the telescope's pier, and the four lamps on the deck. */
export const OBSERVATORY_WALL: { x: number; z: number; radius: number }[] = (() => {
  const { x, z, radius, door } = OBSERVATORY, ring = radius - .35, out: { x: number; z: number; radius: number }[] = [];
  const count = Math.round(Math.PI * 2 * ring / .8);
  for (let i = 0; i < count; i++) {
    const a = i / count * Math.PI * 2, away = Math.abs(Math.atan2(Math.sin(a - door.a), Math.cos(a - door.a)));
    if (away * ring < door.width / 2 + .65) continue;
    out.push({ x: x + Math.sin(a) * ring, z: z + Math.cos(a) * ring, radius: .45 });
  }
  // The door's two jambs: the wall is drawn right up to the opening, so a smaller circle closes each end of the ring.
  for (const side of [-1, 1]) { const a = door.a + side * (door.width / 2 + .35) / ring; out.push({ x: x + Math.sin(a) * ring, z: z + Math.cos(a) * ring, radius: .35 }); }
  return out;
})();
export const OBSERVATORY_PIER = { x: OBSERVATORY.x, z: OBSERVATORY.z, radius: SCOPE.pier + .05 };
/** Lamps on the deck's corners: posts, and where the light sits. */
export const DECK_LAMPS: Pt[] = [[DECK.minX + .5, DECK.minZ + .5], [DECK.maxX - .5, DECK.minZ + .5], [DECK.minX + .5, DECK.maxZ - .5], [DECK.maxX - .5, DECK.maxZ - .5]].map(([x, z]) => ({ x, z }));
/** Lamps along the road: every 30 m on alternating sides, on the shoulder. Each has the height of the road there. */
export const ROAD_LAMPS = (() => {
  const out: { x: number; y: number; z: number }[] = [];
  let next = 18, k = 0;
  for (let i = 1, along = 0; i < HILL_ROAD.length - 4; i++) {
    const a = HILL_ROAD[i - 1], b = HILL_ROAD[i], length = Math.hypot(b.x - a.x, b.z - a.z) || 1;
    along += length;
    if (along < next) continue;
    next += 30; k++;
    const side = (k % 2 ? 1 : -1) * (HILL_ROAD_WIDTH / 2 + 1.2), nx = -(b.z - a.z) / length, nz = (b.x - a.x) / length;
    out.push({ x: b.x + nx * side, y: b.y, z: b.z + nz * side });
  }
  return out;
})();
/** The door's centre on the wall, and the walk that leads to it. */
export const OBSERVATORY_DOOR = { x: OBSERVATORY.x + Math.sin(OBSERVATORY.door.a) * OBSERVATORY.radius, z: OBSERVATORY.z + Math.cos(OBSERVATORY.door.a) * OBSERVATORY.radius };
/** Where each sign stands and which way it faces (yaw as above): at the junction, at the car park, and at the door. */
export const SIGNS = (() => {
  const start = HILL_ROAD[1], k = HILL_ROAD.length - 9, a = HILL_ROAD[k - 1], b = HILL_ROAD[k + 1], dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz) || 1;
  // The car park's sign stands on the outer side, turned back towards whoever comes up the road.
  const away = Math.hypot(HILL_ROAD[k].x - SUMMIT.x, HILL_ROAD[k].z - SUMMIT.z) || 1, ox = (HILL_ROAD[k].x - SUMMIT.x) / away, oz = (HILL_ROAD[k].z - SUMMIT.z) / away;
  return {
    road: { x: start.x + 6.5, y: 0, z: start.z - 2.5, facing: 0 },
    park: { x: HILL_ROAD[k].x + ox * 4.6, y: HILL_ROAD[k].y, z: HILL_ROAD[k].z + oz * 4.6, facing: Math.atan2(-dx / l, -dz / l) },
    door: { x: OBSERVATORY_DOOR.x + 1.9, y: SUMMIT.y, z: OBSERVATORY_DOOR.z + .4, facing: 0 },
  };
})();

/** Remarks for ARIA while a car climbs: `s` metres along the road, and what she says. Each is something that is true there. */
export const OBSERVATORY_NOTES: { s: number; text: string }[] = [
  { s: .03, text: "This road leaves the ring road and climbs the hill at about one metre in ten, so it never gets steep." },
  { s: .17, text: "That loop behind us is the ring road. It keeps getting smaller as we go up." },
  { s: .38, text: "The road winds round the hill rather than straight up it. That is how it keeps its gentle slope." },
  { s: .55, text: "Those windmills stand on the other hills. They turn with the wind that blows across the island." },
  { s: .72, text: "Past the edge of the island is the sea. It opens up as we get higher." },
  { s: .88, text: "The dome ahead has a slit that opens at night, and turns, so the telescope inside can look at the sky." },
  { s: .97, text: "Here is the car park. The door is on the south side, and the telescope on the hilltop opens the directory of work." },
].map((n) => ({ s: Math.round(n.s * HILL_ROAD_LENGTH), text: n.text }));

// ---------------------------------------------------------------------------------------------------------------------
// The dome

/** Whether the slit should be open: at night, and whenever the visitor is within 30 m (a little more to close again). */
export function domeWantsOpen(night: number, distance: number, open: boolean) {
  return night > .35 || distance < (open ? 34 : 30);
}
/** Moves `value` towards `target` with an eased start and stop: at most `rate` per second, slower when close. */
export function easeToward(value: number, target: number, rate: number, dt: number) {
  const gap = target - value, step = Math.min(Math.abs(gap), Math.max(Math.abs(gap) * 2, .02) * rate * dt);
  return value + Math.sign(gap) * step;
}
/** Turns an angle towards a target by the shortest way, at most `speed` radians per second. */
export function turnToward(angle: number, target: number, speed: number, dt: number) {
  const gap = Math.atan2(Math.sin(target - angle), Math.cos(target - angle)), step = Math.min(Math.abs(gap), speed * dt * Math.max(.15, Math.min(1, Math.abs(gap) * 2)));
  return angle + Math.sign(gap) * step;
}
/**
 * Where the dome's slit should look: at the visitor when they are near, otherwise slowly across the sky with the clock.
 * Returns a yaw (0 looks south, like everything here).
 */
export function slitTarget(clock: number, distance: number, towardVisitor: number) {
  return distance < 30 ? towardVisitor : Math.sin(clock * .02) * 1.1 + Math.sin(clock * .0071 + 1) * .5;
}
/** How high the telescope is raised (radians above the horizon) for the same two cases. */
export function scopePitch(clock: number, distance: number) {
  return distance < 30 ? .5 : .75 + Math.sin(clock * .013) * .25;
}
