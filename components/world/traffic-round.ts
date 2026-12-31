import { MEDIAN, ringDistance } from "./layout";

// Round something that stands in the lane, such as the visitor's car left across it: out into the free lane beside it and back.
// Pure geometry on a trip's own metre samples; traffic-sim.ts decides when to look for a way and gives way to a car on it.
type Pt = { x: number; z: number };
type Circle = Pt & { r: number };
export type RoundPath = { n: number; x: number[]; z: number[]; cum: number[]; hd: number[]; cv: number[]; limit: number[]; len: number; lines: { s: number }[]; spans: { enter: number; exit: number }[] };
export type RoundCar = Pt & { heading: number; length: number; moving: boolean; /** Where it is about to drive. */ ahead: readonly (Pt & { h: number })[] };

/** `ramp`: how far it takes to change lanes, `speed`: how fast it goes there, `near`: how close beside it another car may not come. */
export const ROUND = { ramp: 11, speed: 4.5, near: 2.6, sight: 70, half: .95 };
/** The room a car needs in front of it to swing out (from its nose to what stands there). */
export const ROUND_ROOM = ROUND.ramp + 1.5;

/** The lanes beside a lane: the other half of the avenue, and the inner or outer lane on the same side of the ring road's divider. */
function besideLane(x: number, z: number, from: Pt) {
  const d = ringDistance(x, z), d0 = ringDistance(from.x, from.z);
  if (Math.abs(d0) < 8) return d * d0 > 0 && Math.abs(d) > MEDIAN.half + ROUND.half + .2 && Math.abs(d) < 6.4;
  return Math.abs(x) < 2.8 && z > 134 && z < 226;
}

/**
 * Looks for a way round `solids` for a car at index `at` whose nose is at `front` (m along the path), and bends the path along it.
 * Returns the samples where the detour starts, turns back and ends, and whether it goes to the side cars overtake on; null when there is no clear way yet.
 */
export function goRound(path: RoundPath, at: number, front: number, length: number, solids: readonly Circle[], cars: readonly RoundCar[]): { start: number; back: number; end: number; overtakes: boolean } | null {
  const { x, z, cum, n } = path, half = length / 2;
  const hits = (i: number) => solids.some((o) => Math.hypot(o.x - x[i], o.z - z[i]) < ROUND.half + o.r + .3);
  let first = at;
  while (first < n && cum[first] < front + 30 && !hits(first)) first++;
  if (first >= n || !hits(first)) return null;
  let last = first;
  for (let i = first; i < n && cum[i] < cum[last] + 7; i++) if (hits(i)) last = i;
  // Wholly in the other lane from just before the nose reaches it until the tail is past it.
  const inS = cum[first] - half - .5, outS = cum[last] + half + .8, startS = inS - ROUND.ramp, endS = outS + ROUND.ramp;
  if (startS < front - half - .6 || outS - inS > 22 || endS + 6 > path.len) return null;
  if (path.lines.some((l) => l.s > front - 1 && l.s < endS + 1) || path.spans.some((s) => s.enter < endS + 1 && s.exit > startS)) return null;
  const index = (s: number) => { let i = at; while (i < n - 1 && cum[i] < s) i++; return i; };
  const start = Math.max(at, index(startS) - 1), end = index(endS);
  for (let i = start; i <= end; i++) if (Math.abs(path.cv[i]) > .012) return null;
  const middle = Math.round((start + end) / 2), sin = Math.sin(path.hd[middle]), cos = Math.cos(path.hd[middle]);
  const bend = (i: number) => { const t = Math.min(1, Math.max(0, Math.min(cum[i] - startS, endS - cum[i]) / ROUND.ramp)); return t * t * (3 - 2 * t); };
  for (let m = .4; m <= 5.4; m += .2) for (const side of [1, -1]) {
    const shift = m * side, px = (i: number) => x[i] + cos * shift * bend(i), pz = (i: number) => z[i] - sin * shift * bend(i);
    let clear = true;
    for (let i = start; i <= end && clear; i++) {
      const a = px(i), b = pz(i);
      if (bend(i) === 1 && !besideLane(a, b, { x: x[i], z: z[i] })) clear = false;
      if (solids.some((o) => Math.hypot(o.x - a, o.z - b) < ROUND.half + o.r + .38)) clear = false;
    }
    if (!clear) continue;
    for (const c of cars) {
      const dx = c.x - x[start], dz = c.z - z[start], along = dx * sin + dz * cos, across = dx * cos - dz * sin, same = Math.cos(c.heading - path.hd[middle]);
      const reach = c.length / 2 + ROUND.half, there = Math.abs(across - shift) < 2.6 || Math.min(0, shift) - .5 < across && across < Math.max(0, shift) + .5, way = cum[end] - cum[start];
      // Coming the other way, also from round the corner: it goes first.
      if (c.moving && c.ahead.some((q) => { for (let i = start; i <= end; i += 2) if (Math.hypot(q.x - px(i), q.z - pz(i)) < ROUND.near) return Math.cos(q.h - path.hd[middle]) < .3; return false; })) { clear = false; break; }
      if (!there) continue;
      // Anything in the way of the detour, or on the way to it: from ahead on the avenue, from behind on the ring road.
      const from = c.moving && same > .5 && Math.abs(across - shift) < 2.6 ? -26 : reach - .5, to = way + reach + 5;
      if (along > from && along < to) { clear = false; break; }
    }
    if (!clear) continue;
    const nx: number[] = [], nz: number[] = [];
    for (let i = start; i <= end; i++) { nx.push(px(i)); nz.push(pz(i)); }
    nx.forEach((v, k) => { x[start + k] = v; z[start + k] = nz[k]; path.limit[start + k] = Math.min(path.limit[start + k], ROUND.speed); });
    const lo = Math.max(3, start - 3), hi = Math.min(n - 4, end + 3);
    for (let i = lo; i <= hi; i++) path.hd[i] = Math.atan2(x[i + 3] - x[i - 3], z[i + 3] - z[i - 3]);
    for (let i = Math.max(4, lo); i <= Math.min(n - 5, hi); i++) path.cv[i] = Math.sin(path.hd[i + 3] - path.hd[i - 3]) / Math.max(1, cum[i + 3] - cum[i - 3]);
    return { start, back: index(outS), end, overtakes: shift < 0 };
  }
  return null;
}
