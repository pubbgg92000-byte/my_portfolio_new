/**
 * The road up the hill to the observatory, for cars. This file is the meeting point of the hill (hills.ts shapes the ground
 * under the road) and the driving code (car-route.ts sends the car along it). Heights are the road surface.
 *
 * It also holds the raw land the road is laid over (`wild`) and the summit, because the road is found by following the
 * contours of that land, and hills.ts needs the road to cut it. Nothing here imports anything, so both can load it.
 */
export type RoadPoint = { x: number; y: number; z: number };

/** Middle of the levelled hilltop where the observatory stands. */
export const SUMMIT = { x: -38, z: -188, flat: 16, y: 27 } as const;
/** Hill tops: height and radius. The first is the summit. */
export const PEAKS = [
  { x: SUMMIT.x, z: SUMMIT.z, h: 30, r: 62 },
  { x: 40, z: -192, h: 21, r: 52 }, { x: 104, z: -180, h: 15, r: 46 }, { x: -112, z: -182, h: 19, r: 50 }, { x: 4, z: -214, h: 9, r: 34 },
];
export const clamp01 = (t: number) => Math.max(0, Math.min(1, t));
export const ease = (a: number, b: number, v: number) => { const t = clamp01((v - a) / (b - a)); return t * t * (3 - 2 * t); };

/** The land before anybody levelled the top or cut a trail or road into it. */
export function wild(x: number, z: number) {
  let h = 0;
  for (const p of PEAKS) { const t = ((x - p.x) ** 2 + (z - p.z) ** 2) / (p.r * p.r); if (t < 1) h += p.h * (1 - t) ** 2; }
  // Spurs and gullies, stronger higher up.
  const folds = Math.sin(x * .13 + Math.sin(z * .07) * 1.7) * .55 + Math.sin(z * .19 + x * .05) * .35 + Math.sin(x * .31 - z * .27) * .18;
  h += folds * Math.min(1, h / 9) * 2.1;
  // Down to the road in the south and to the beach in the north.
  return Math.max(0, h) * ease(-125, -141, z) * ease(244, 226, Math.hypot(x, z));
}

/** Kerb to kerb (m). */
export const HILL_ROAD_WIDTH = 6.4;
/** The road is level this far from its middle: the lane, a gravel shoulder, and room for the ground's grid to follow it (m). */
export const HILL_ROAD_LEVEL = 4.6;
/** Reflector posts stand on the shoulder this far from the middle (m). */
export const HILL_POST_OFFSET = 4.8;
/** Where the road leaves the ring road: just past the pavement's edge, at ground level. */
const JUNCTION = { x: -9, z: -124.2 };
/** Bays are this big (m) and the car park's loop lies this far from the summit (m). */
/** The steepest the road may climb: 11 % along its middle (the chords between its points are a little shorter). */
const MOST = .112;
const BAY = { width: 2.8, depth: 5 }, LOOP = 22, TURN = 5;

type P = { x: number; z: number };

/** Follows the contour that climbs 10 % anticlockwise round the summit, from the foot of the hill to its level top. */
function climb(): { x: number; z: number; a: number }[] {
  let near = 55;
  const at = (a: number, y: number) => {
    let best = 1e9, found = near;
    for (let r = Math.max(10, near - 5); r <= near + 5; r += .1) {
      const e = Math.abs(wild(SUMMIT.x + Math.cos(a) * r, SUMMIT.z + Math.sin(a) * r) - y) + Math.abs(r - near) * .02;
      if (e < best) { best = e; found = r; }
    }
    return found;
  };
  let a = 1.9, y = .2;
  const r = at(a, y);
  let x = SUMMIT.x + Math.cos(a) * r, z = SUMMIT.z + Math.sin(a) * r;
  near = r;
  const out = [{ x, z, a }];
  while (near > 21.5 && out.length < 400) {
    y += .2;
    let moved = false;
    for (let d = .002; d < .2; d += .002) {
      const probe = near; const rr = at(a + d, y); near = probe;
      const nx = SUMMIT.x + Math.cos(a + d) * rr, nz = SUMMIT.z + Math.sin(a + d) * rr;
      if (Math.hypot(nx - x, nz - z) >= 2) { a += d; near = rr; x = nx; z = nz; moved = true; break; }
    }
    if (!moved) break;
    out.push({ x, z, a });
  }
  return out;
}
/** Averages every point with its neighbours so that the folds of the land do not make the road wiggle. */
function smooth<T extends P>(list: T[], passes: number, keep = 2) {
  let q = list.map((p) => ({ ...p }));
  const last = q.length - 1, at = (i: number) => q[Math.max(0, Math.min(last, i))];
  for (let pass = 0; pass < passes; pass++) {
    const n = q.map((p) => ({ ...p }));
    for (let i = keep; i <= last; i++) { n[i].x = (at(i - 2).x + at(i - 1).x * 2 + at(i).x * 2 + at(i + 1).x * 2 + at(i + 2).x) / 8; n[i].z = (at(i - 2).z + at(i - 1).z * 2 + at(i).z * 2 + at(i + 1).z * 2 + at(i + 2).z) / 8; }
    q = n;
  }
  return q;
}

const built = (() => {
  const raw = smooth(climb(), 40), join = 9;
  // Climb until the contour is at the loop's radius, then follow the loop round the summit, rising the rest of the way.
  const end = raw[raw.length - 1], rEnd = Math.hypot(end.x - SUMMIT.x, end.z - SUMMIT.z);
  let aStart = Math.atan2(end.z - SUMMIT.z, end.x - SUMMIT.x); while (aStart < 0) aStart += Math.PI * 2;
  // The bays lie on the inside of the loop to the south-west, where nothing else stands, and the road is level by the first of them.
  const bayRadius = LOOP * .95 - HILL_ROAD_WIDTH / 2 - .4 - BAY.depth / 2, bayStep = BAY.width / bayRadius;
  let firstBay = 2.1; while (firstBay < aStart + .8) firstBay += Math.PI * 2;
  const bayAngles = [0, 1, 2, 3].map((k) => firstBay + 12 / LOOP + k * bayStep);
  const aStop = bayAngles[bayAngles.length - 1] + BAY.width / 2 / bayRadius + TURN / LOOP + .05;
  const arc: P[] = [];
  let levelAt = 0;
  // The loop runs on past where the road ends, so that smoothing does not pull the end in.
  for (let a = aStart + 1.9 / LOOP; a < aStop + 12 / LOOP; a += 2 / LOOP) { const r = LOOP + (rEnd - LOOP) * (1 - ease(0, .6, a - aStart)); arc.push({ x: SUMMIT.x + Math.cos(a) * r, z: SUMMIT.z + Math.sin(a) * r }); if (a < firstBay + 8 / LOOP) levelAt++; }
  const stop = { x: SUMMIT.x + Math.cos(aStop) * LOOP, z: SUMMIT.z + Math.sin(aStop) * LOOP };
  // From the ring road: north, then a curve on to the climb.
  const at = raw[join], before = raw[join - 1], after = raw[join + 1], hx = after.x - before.x, hz = after.z - before.z, hl = Math.hypot(hx, hz);
  const j = { x: at.x + 18, z: JUNCTION.z }, pull = 14, bez: P[] = [];
  const c1 = { x: j.x, z: j.z - pull }, c2 = { x: at.x - hx / hl * pull, z: at.z - hz / hl * pull };
  for (let i = 0; i <= 40; i++) { const t = i / 40, u = 1 - t; bez.push({ x: u ** 3 * j.x + 3 * u * u * t * c1.x + 3 * u * t * t * c2.x + t ** 3 * at.x, z: u ** 3 * j.z + 3 * u * u * t * c1.z + 3 * u * t * t * c2.z + t ** 3 * at.z }); }
  // Two extra points back along the ring road keep the junction straight while the rest is smoothed.
  const lead = [{ x: j.x, z: JUNCTION.z + 4 }, { x: j.x, z: JUNCTION.z + 2 }];
  const dense = smooth([...lead, ...bez, ...raw.slice(join + 1), ...arc], 8, 1);
  // Even two-metre spacing, up to the car park's turning circle.
  const cum = [0]; for (let i = 1; i < dense.length; i++) cum.push(cum[i - 1] + Math.hypot(dense[i].x - dense[i - 1].x, dense[i].z - dense[i - 1].z));
  let last = dense.length - 1; for (let i = 0, best = 1e9; i < dense.length; i++) { const e = Math.hypot(dense[i].x - stop.x, dense[i].z - stop.z); if (e < best) { best = e; last = i; } }
  const from = lead.length, total = cum[last] - cum[from], count = Math.round(total / 2), flat: P[] = [];
  for (let k = 0, i = 1; k <= count; k++) {
    const s = cum[from] + total * k / count; while (i < last && cum[i] < s) i++;
    const t = (s - cum[i - 1]) / (cum[i] - cum[i - 1] || 1);
    flat.push({ x: dense[i - 1].x + (dense[i].x - dense[i - 1].x) * t, z: dense[i - 1].z + (dense[i].z - dense[i - 1].z) * t });
  }
  // The road follows the land as far as the grade allows. It starts to climb early enough to be at the height of the land
  // ahead (give or take a cut of a few metres), never climbs faster than MOST, never goes down, and has reached the summit's
  // height by the time the loop is level.
  const along = flat.map((_, i) => total * i / count), sTop = cum[lead.length + bez.length + raw.length - join - 1 + levelAt] - cum[from];
  const land = flat.map((p) => wild(p.x, p.z));
  for (let pass = 0; pass < 8; pass++) for (let i = 1; i < land.length - 1; i++) land[i] = (land[i - 1] + land[i] * 2 + land[i + 1]) / 4;
  const need: number[] = land.map((h) => h - 2.5);
  for (let i = need.length - 2; i >= 0; i--) need[i] = Math.max(need[i], need[i + 1] - MOST * (along[i + 1] - along[i]));
  const start = along[flat.findIndex((p) => p.z < -127)], road: RoadPoint[] = [];
  flat.forEach((p, i) => {
    const must = Math.max(0, SUMMIT.y - MOST * (sTop - along[i])), reach = Math.max(0, MOST * (along[i] - start));
    let y = Math.min(reach, Math.max(must, need[i], 0));
    if (i) y = Math.min(Math.max(y, road[i - 1].y), road[i - 1].y + MOST * (along[i] - along[i - 1]));
    road.push({ x: p.x, y: Math.min(SUMMIT.y, y), z: p.z });
  });
  const bays = bayAngles.map((a) => {
    const x = SUMMIT.x + Math.cos(a) * bayRadius, z = SUMMIT.z + Math.sin(a) * bayRadius;
    return { x, z, heading: Math.atan2(SUMMIT.x - x, SUMMIT.z - z) };
  });
  // The turning circle lies just inside the end of the road, towards the summit, so that it stands on the level top.
  const tail = flat[flat.length - 1], inward = Math.hypot(SUMMIT.x - tail.x, SUMMIT.z - tail.z) || 1;
  return { road, length: total, bays, turn: { x: tail.x + (SUMMIT.x - tail.x) / inward * 3.5, z: tail.z + (SUMMIT.z - tail.z) / inward * 3.5, radius: TURN } };
})();

/** The middle of the road every two metres or so, from where it leaves the ring road to the car park at the top. */
export const HILL_ROAD: readonly RoadPoint[] = built.road;
/** Metres from the junction to the car park along the road. */
export const HILL_ROAD_LENGTH: number = built.length;
/** Marked bays at the top: where a car stands and which way it faces. */
export const HILL_PARKING: readonly { x: number; z: number; heading: number }[] = built.bays.map(({ x, z, heading }) => ({ x, z, heading }));
/** The painted bays in full: centre, which way the nose points, and the size. */
export const HILL_BAYS = built.bays.map(({ x, z, heading }) => ({ x, z, heading, width: BAY.width, depth: BAY.depth }));
/** The level circle at the end of the road where a car can turn round: the road's last point lies on it. */
export const HILL_TURN = built.turn;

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

/** How far a point lies outside the level ground of the car park's bays and turning circle (negative inside); that ground is as high as the summit. */
export function padCut(x: number, z: number) {
  let d = Infinity;
  for (const bay of HILL_BAYS) {
    const sin = Math.sin(bay.heading), cos = Math.cos(bay.heading), dx = x - bay.x, dz = z - bay.z;
    const u = Math.abs(dx * sin + dz * cos) - bay.depth / 2 - 3, v = Math.abs(dx * cos - dz * sin) - bay.width / 2 - 3;
    d = Math.min(d, Math.hypot(Math.max(u, 0), Math.max(v, 0)) + Math.min(Math.max(u, v), 0));
  }
  return { d: Math.min(d, Math.hypot(x - HILL_TURN.x, z - HILL_TURN.z) - HILL_TURN.radius - 3), y: SUMMIT.y };
}
const reach = new Float64Array(HILL_ROAD.length), height = new Float64Array(HILL_ROAD.length);
/**
 * How far a point lies outside the level ground of the road (negative inside), and the height that ground has. Where two
 * parts of the road climb past each other the height is a blend of both, so that the hillside between them has no step.
 */
export function roadCut(x: number, z: number) {
  let nearest = Infinity, at = 1;
  for (let i = 1; i < HILL_ROAD.length; i++) {
    const a = HILL_ROAD[i - 1], b = HILL_ROAD[i], dx = b.x - a.x, dz = b.z - a.z, length = dx * dx + dz * dz || 1;
    const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / length)), e = Math.hypot(x - a.x - dx * t, z - a.z - dz * t);
    reach[i] = e; height[i] = a.y + (b.y - a.y) * t;
    if (e < nearest) { nearest = e; at = i; }
  }
  // Every separate stretch of road near this point (another lap of the hill) counts once, by its closest part.
  const reps: number[] = [];
  for (let i = 1; i < HILL_ROAD.length; i++) if (reach[i] <= (i > 1 ? reach[i - 1] : Infinity) && reach[i] <= (i < HILL_ROAD.length - 1 ? reach[i + 1] : Infinity)) reps.push(i);
  reps.sort((p, q) => reach[p] - reach[q]);
  const chosen: number[] = [];
  for (const i of reps) if (chosen.every((j) => Math.abs(i - j) > 14)) chosen.push(i);
  let sum = 0, weights = 0;
  for (const i of chosen) { const w = Math.exp(-(reach[i] - nearest) * .3); sum += height[i] * w; weights += w; }
  // On the road itself only its own height counts; the blend comes in over a few metres beyond the level ground.
  const outside = ease(0, 5, nearest - HILL_ROAD_LEVEL);
  return { d: nearest - HILL_ROAD_LEVEL, y: height[at] + (sum / (weights || 1) - height[at]) * outside };
}
/** The nearer of the two: anything standing here would stand on the road or the car park. */
export function nearLevel(x: number, z: number) {
  const road = roadCut(x, z);
  return road.d > 40 ? road : (pad => pad.d < road.d ? pad : road)(padCut(x, z));
}

/**
 * Reflector posts on the shoulder wherever the ground falls away beside the road, and round the turning circle:
 * `x`, `z` and the `radius` that stops a car, which is wider than the post so that the row has no gaps.
 */
export const HILL_ROAD_POSTS: { x: number; z: number; radius: number }[] = (() => {
  const out: { x: number; z: number; radius: number }[] = [];
  let sinceLast = 3;
  for (let i = 1; i < HILL_ROAD.length; i++) {
    const a = HILL_ROAD[i - 1], b = HILL_ROAD[i], dx = b.x - a.x, dz = b.z - a.z, length = Math.hypot(dx, dz) || 1, nx = -dz / length, nz = dx / length;
    sinceLast += length;
    if (sinceLast < 3) continue;
    sinceLast = 0;
    for (const side of [-1, 1]) {
      const px = b.x + nx * side * HILL_POST_OFFSET, pz = b.z + nz * side * HILL_POST_OFFSET;
      if (wild(px + nx * side * 3, pz + nz * side * 3) < b.y - .8 && Math.hypot(px - SUMMIT.x, pz - SUMMIT.z) > 8 && HILL_BAYS.every((bay) => Math.hypot(px - bay.x, pz - bay.z) > 4.6)) out.push({ x: px, z: pz, radius: 1.6 });
    }
  }
  const ring = HILL_TURN.radius + 1.2;
  for (let k = 0; k < 14; k++) {
    const a = k / 14 * Math.PI * 2, px = HILL_TURN.x + Math.cos(a) * ring, pz = HILL_TURN.z + Math.sin(a) * ring;
    const end = HILL_ROAD[HILL_ROAD.length - 6], entry = Math.hypot(px - end.x, pz - end.z) < 6.5;
    if (!entry && Math.hypot(px - SUMMIT.x, pz - SUMMIT.z) > Math.hypot(HILL_TURN.x - SUMMIT.x, HILL_TURN.z - SUMMIT.z) && hillRoadAt(px, pz).d > HILL_ROAD_WIDTH / 2 + 1.9 && HILL_BAYS.every((bay) => Math.hypot(px - bay.x, pz - bay.z) > 4.6)) out.push({ x: px, z: pz, radius: 1.6 });
  }
  return out;
})();
