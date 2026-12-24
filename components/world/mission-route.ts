/**
 * Finds the way to a place on foot: through doorways, up the rotunda stairs and around the house.
 * Pure data and maths (no three.js), covered by tests/mission.spec.ts.
 */
import { DOORS, ROOMS, STAIRS, roomAt } from "./mansion-derive";
import { floorY, STOREY } from "./mansion-rooms";

export type Spot = { x: number; y: number; z: number };
type Node = Spot & { zones: string[] };
export type Route = { next: Spot; distance: number };

const HOUSE = { minX: -48.5, maxX: 48.5, minZ: -50.5, maxZ: -5.5 };
const real = (id: string) => { const r = ROOMS.find((q) => q.id === id); return r?.parent ?? id; };
/** One walkable area: a room on one floor, or the open air. The rotunda has a zone per landing. */
const zone = (id: string, floor: number) => id === "out" || id === "terrace" ? id : `${real(id)}@${floor}`;

const NODES: Node[] = DOORS.map((d) => ({
  x: d.axis === "x" ? d.c : d.line, z: d.axis === "x" ? d.line : d.c, y: floorY(d.floor),
  zones: [zone(d.room, d.floor), zone(d.to, d.floor)],
}));
const EDGES: [number, number][] = [];
const RAMPS: { rect: [number, number, number, number]; low: number; high: number }[] = [];
for (const s of STAIRS) {
  const [x0, z0, x1, z1] = s.rect, up = s.dir === "n";
  const x = (x0 + x1) / 2, south = z1 + 0.5, north = z0 - 0.5;
  const low = NODES.push({ x, z: up ? south : north, y: floorY(s.floor), zones: [zone(s.room, s.floor)] }) - 1;
  const high = NODES.push({ x, z: up ? north : south, y: floorY(s.floor + 1), zones: [zone(s.room, s.floor + 1)] }) - 1;
  EDGES.push([low, high]);
  RAMPS.push({ rect: [x0, z0, x1, z1], low, high });
}
// Corners of the house, so an outdoor route can go around it.
for (const x of [HOUSE.minX - 3, HOUSE.maxX + 3]) for (const z of [HOUSE.minZ - 3, HOUSE.maxZ + 3]) NODES.push({ x, z, y: 0, zones: ["out"] });

const gap = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.z - b.z) + Math.abs(a.y - b.y);

/** Outdoors, a straight line may not cut through the house. */
function crossesHouse(a: Spot, b: Spot) {
  let t0 = 0, t1 = 1;
  for (const [p, d, lo, hi] of [[a.x, b.x - a.x, HOUSE.minX + 1, HOUSE.maxX - 1], [a.z, b.z - a.z, HOUSE.minZ + 1, HOUSE.maxZ - 1]]) {
    if (Math.abs(d) < 1e-6) { if (p <= lo || p >= hi) return false; continue; }
    t0 = Math.max(t0, Math.min((lo - p) / d, (hi - p) / d)); t1 = Math.min(t1, Math.max((lo - p) / d, (hi - p) / d));
  }
  return t0 < t1;
}
const joined = (a: Node, b: Node) => a.zones.some((z) => b.zones.includes(z) && (z !== "out" || !crossesHouse(a, b)));

function place(p: Spot): Node {
  const room = roomAt(p.x, p.z, p.y);
  if (!room) return { ...p, zones: ["out"] };
  return { ...p, zones: [zone(room.id, Math.max(room.floor, Math.round((p.y - floorY(0)) / STOREY)))] };
}

/** Next point to walk to and the length of the whole way. Falls back to the target itself. */
export function findRoute(from: Spot, to: Spot): Route {
  const start = place(from), goal = place(to);
  const ramp = RAMPS.find(({ rect: [x0, z0, x1, z1], low, high }) =>
    from.x > x0 && from.x < x1 && from.z > z0 && from.z < z1 && from.y > NODES[low].y + 0.25 && from.y < NODES[high].y - 0.25);
  const nodes = [...NODES, start, goal], S = nodes.length - 2, G = nodes.length - 1;
  const cost = nodes.map(() => Infinity), back = nodes.map(() => -1), done = nodes.map(() => false);
  cost[S] = 0;
  const linked = (a: number, b: number) => {
    if (a === S && ramp) return b === ramp.low || b === ramp.high;
    return EDGES.some(([p, q]) => (p === a && q === b) || (p === b && q === a)) || joined(nodes[a], nodes[b]);
  };
  for (;;) {
    let at = -1;
    for (let i = 0; i < nodes.length; i++) if (!done[i] && cost[i] < (at < 0 ? Infinity : cost[at])) at = i;
    if (at < 0 || at === G) break;
    done[at] = true;
    for (let i = 0; i < nodes.length; i++) {
      if (done[i] || !linked(at, i)) continue;
      const c = cost[at] + gap(nodes[at], nodes[i]);
      if (c < cost[i]) { cost[i] = c; back[i] = at; }
    }
  }
  if (!Number.isFinite(cost[G])) return { next: to, distance: gap(from, to) };
  const path: number[] = [];
  for (let i = G; i !== S; i = back[i]) path.unshift(i);
  // A doorway or stair foot already reached is behind the visitor: point at the one after it.
  const next = path.find((i) => i === G || gap(from, nodes[i]) > 1.4) ?? G;
  return { next: { x: nodes[next].x, y: nodes[next].y, z: nodes[next].z }, distance: cost[G] };
}
