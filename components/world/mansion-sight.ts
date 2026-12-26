// What the walls of the mansion hide. No three.js objects, so tests/mansion-sight.spec.ts can check it against real rays.
import { DOORS, roomAt, roomById, ROOMS, WALLS } from "./mansion-derive";
import { floorY } from "./mansion-rooms";

type Point = { x: number; y: number; z: number };
/** Slack at either side of a doorway (m): the wall is thick, and the camera moves on before the next check. */
const EASE = .35;
type Side = { axis: "x" | "z"; line: number; /** Per storey: where the wall stands, and its doorways. */ storeys: { spans: [number, number][]; doors: [number, number][] }[] };
/** All walls on one line together: they are listed room by room, and something seen past the end of one is behind the next. */
const SIDES: Side[] = [];
for (const w of [...WALLS].sort((p, q) => p.a - q.a)) {
  let side = SIDES.find((s) => s.axis === w.axis && Math.abs(s.line - w.line) < .01);
  if (!side) SIDES.push(side = { axis: w.axis, line: w.line, storeys: [0, 1, 2].map(() => ({ spans: [], doors: [] })) });
  const { spans, doors } = side.storeys[w.floor], last = spans.at(-1);
  if (last && w.a <= last[1] + .02) last[1] = Math.max(last[1], w.b); else spans.push([w.a, w.b]);
  for (const d of w.doors) doors.push([d.c - d.w / 2 - EASE, d.c + d.w / 2 + EASE]);
}

/**
 * False when a wall hides a whole ball of radius `r` around `to`. It can show too much but never too little: every wall is
 * looked at by itself, and a doorway counts up to the ceiling. Windows are left out, because from outside they have a picture behind them.
 */
export function inView(from: Point, to: Point, r: number) {
  const dx = to.x - from.x, dy = to.y - from.y, dz = to.z - from.z, far = Math.hypot(dx, dz);
  if (far <= r + .5) return true;
  // The two rays that just touch the ball, seen from above, and the steepest ways up and down to it.
  const angle = Math.atan2(dz, dx), half = Math.asin(r / far);
  const sides = [angle - half, angle + half].map((a) => [Math.cos(a), Math.sin(a)]);
  const slopes = [dy - r, dy + r].flatMap((h) => [h / (far - r), h / (far + r)]), down = Math.min(...slopes), up = Math.max(...slopes);
  for (const w of SIDES) {
    const alongX = w.axis === "x", near = w.line - (alongX ? from.z : from.x), step = alongX ? dz : dx;
    // The ball has to be on the other side of the wall as a whole.
    if (near * step <= 0 || Math.abs(step) - Math.abs(near) < r) continue;
    let lo = Infinity, hi = -Infinity, low = Infinity, high = -Infinity;
    for (const [cx, cz] of sides) {
      const d = near / (alongX ? cz : cx), at = d > 0 ? (alongX ? from.x + cx * d : from.z + cz * d) : NaN;
      lo = Math.min(lo, at); hi = Math.max(hi, at);
      low = Math.min(low, from.y + down * d); high = Math.max(high, from.y + up * d, from.y + down * d); low = Math.min(low, from.y + up * d);
    }
    if (!(hi - lo < Infinity)) continue; // one of the rays misses the wall
    // Hidden when the wall is solid over all of that, on every storey it touches. There is nothing to see below the ground floor.
    if (high < floorY(3) && w.storeys.every(({ spans, doors }, k) => high < floorY(k) || low > floorY(k + 1)
      || (spans.some(([p, q]) => lo >= p && hi <= q) && !doors.some(([p, q]) => lo < q && hi > p)))) return false;
  }
  return true;
}

/** Every doorway to the outside, on the ground floor and the balconies. */
export const OUTER = WALLS.filter((w) => w.exterior && w.doors.length).flatMap((w) => w.doors.map((d) => ({
  x: w.axis === "x" ? d.c : w.line, y: floorY(w.floor) + 1.8, z: w.axis === "x" ? w.line : d.c, axis: w.axis, line: w.line, outward: w.outward, r: d.w / 2 + 2.2, base: floorY(w.floor), width: d.w,
})));
/** Outside doors a camera outside could look in at: those whose outer side it is on. */
export const doorsFacing = (x: number, z: number) => OUTER.filter((d) => ((d.axis === "x" ? z : x) - d.line) * d.outward > -.6);

/* Rooms that can be seen at all, from doorway to doorway. A landing or balcony belongs to the tall room it stands in. */
const wholeRoom = (id: string) => roomById(id)?.parent ?? id;
type Way = { to: string; axis: "x" | "z"; line: number; c: number; half: number };
const WAYS = new Map<string, Way[]>();
for (const d of DOORS) {
  const a = wholeRoom(d.room), b = wholeRoom(d.to), way = { axis: d.axis, line: d.line, c: d.c, half: d.w / 2 + EASE };
  for (const [from, to] of [[a, b], [b, a]]) WAYS.set(from, [...(WAYS.get(from) ?? []), { ...way, to }]);
}
/** Out of doors: the garden, the street and the portico terrace, which are all open to each other. */
const OPEN = new Set(["out", ...ROOMS.filter((r) => r.open && !r.parent).map((r) => r.id)]);
const turn = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/** Ids of the rooms with any part in sight. `view` limits that to where the camera looks: a direction, and how far to each side of it. Worked out on the floor plan, so height never hides a room. */
export function roomsInSight(at: Point, view = { angle: 0, half: Math.PI }) {
  const seen = new Set<string>(), path = new Set<string>();
  const visit = (id: string, middle: number, half: number) => {
    if (!OPEN.has(id)) seen.add(id);
    path.add(id);
    const ways = OPEN.has(id) ? [...OPEN].flatMap((o) => WAYS.get(o) ?? []) : WAYS.get(id) ?? [];
    for (const way of ways) {
      if (path.has(way.to) || (OPEN.has(id) && OPEN.has(way.to))) continue;
      const [x, z, sx, sz] = way.axis === "x" ? [way.c, way.line, way.half, 0] : [way.line, way.c, 0, way.half];
      const off = Math.abs(way.axis === "x" ? at.z - way.line : at.x - way.line);
      let m = middle, h = half;
      // In the doorway itself, everything beyond it is in sight.
      if (off > .5 || Math.abs((way.axis === "x" ? at.x : at.z) - way.c) > way.half) {
        const p = Math.atan2(x - sx - at.x, z - sz - at.z), wide = turn(Math.atan2(x + sx - at.x, z + sz - at.z) - p), gap = Math.abs(wide) / 2 + .01;
        const d = turn(p + wide / 2 - middle);
        // A view this wide can meet the doorway from both ends, so the doorway counts whole.
        const whole = half + gap >= Math.PI, lo = whole ? d - gap : Math.max(-half, d - gap), hi = whole ? d + gap : Math.min(half, d + gap);
        if (lo >= hi) continue;
        m = middle + (lo + hi) / 2; h = (hi - lo) / 2;
      }
      visit(way.to, m, h);
    }
    path.delete(id);
  };
  // Beside a wall or in a doorway the camera counts as being in the rooms on both sides.
  const starts = new Set<string>([0, .5, -.5].flatMap((dx) => [0, .5, -.5].map((dz) => {
    const room = roomAt(at.x + dx, at.z + dz, at.y - 1.7);
    return room && !OPEN.has(room.id) ? wholeRoom(room.id) : "out";
  })));
  for (const id of starts) visit(id, view.angle, view.half);
  for (const r of ROOMS) if (r.parent && seen.has(r.parent)) seen.add(r.id);
  return seen;
}

type Eye = { matrixWorld: { elements: ArrayLike<number> }; fov?: number; aspect?: number };
/** Half the angle from corner to corner of the picture. */
const corner = (camera: Eye) => Math.atan(Math.tan((camera.fov ?? 60) * Math.PI / 360) * Math.hypot(1, camera.aspect ?? 1));
let last = "", now: Set<string> = new Set();
/** `roomsInSight` for the camera, worked out once per movement and shared by everything indoors. */
export function roomsFor(camera: Eye) {
  const e = camera.matrixWorld.elements, key = `${e[12].toFixed(2)},${e[13].toFixed(1)},${e[14].toFixed(2)},${e[8].toFixed(2)},${e[9].toFixed(2)},${e[10].toFixed(2)},${camera.fov},${camera.aspect}`;
  if (key === last) return now;
  last = key;
  // Looking steeply up or down, the picture reaches all the way round.
  const flat = Math.hypot(e[8], e[10]), half = Math.abs(e[9]) > .5 ? Math.PI : Math.min(Math.PI, corner(camera) / Math.max(.5, flat) + .2);
  return now = roomsInSight({ x: e[12], y: e[13], z: e[14] }, { angle: Math.atan2(-e[8], -e[10]), half });
}
/** True when everything on the far side of an upright plane is out of the picture, because the camera looks the other way. (nx, nz) points from the plane to the camera. */
export function looksAway(camera: Eye, nx: number, nz: number) {
  const e = camera.matrixWorld.elements;
  return -e[8] * nx - e[10] * nz > Math.sin(Math.min(1.5, corner(camera) + .06));
}
