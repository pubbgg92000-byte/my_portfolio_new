import type { TreeSpot } from "./env-trees";
import { onCoastRoad } from "./coast-road";
import { hillFree, hillHeight, PINES } from "./hills";
import { ISLAND_RADIUS, OBSTACLES, POND, PROJECT_SLOTS, RING, random } from "./layout";
import { MORE_BARE } from "./more-blocks";
import { NORTH_PIECES } from "./north-row";
import { STREET_PIECES } from "./back-streets";
import { PIECES, WALK_TOP } from "./terrace";
import { LOUNGERS, OUTINGS, OUTSIDE_SITES, POSED_SITES } from "./people-outside";

/** Ground kept free of trees so that the work and the sights stay in view: [minX, minZ, maxX, maxZ]. */
const CLEARINGS = [
  [8, 174, 104, 210], // Maker Street
  [-117, 120, -9, 217], // Lantern Quarter
  [27, 122, 107, 152], // the town houses north of the ring road; the trees in their pits have a height of their own
  ...MORE_BARE.map((r) => [r.minX - 1, r.minZ - 1, r.maxX + 1, r.maxZ + 1]), // and the blocks behind them and at the corners
  [62, 42, 101, 74], [-86, 50, -66, 78], // aviation lawn and sculpture, with their viewpoints
  ...PROJECT_SLOTS.map((s) => s.x < 0 ? [-24, s.z - 15, -8, s.z + 5] : [8, s.z - 15, 24, s.z + 5]),
];
const inClearing = ({ x, z }: { x: number; z: number }) => CLEARINGS.some(([x0, z0, x1, z1]) => x > x0 && x < x1 && z > z0 && z < z1);

/** Nor in the way of the people about: their walks, the spots they stop at, and the beach loungers. */
const KEEP: [x: number, z: number, room: number][] = [
  ...OUTINGS.flatMap((o) => o.path.map(([x, z]): [number, number, number] => [x, z, o.path.length > 25 && Math.hypot(x, z) > 240 ? 2.6 : 1.3])),
  ...OUTSIDE_SITES.flatMap((s) => [...s.looks.map((l) => [l.x, l.z, 1.6]), ...s.chats.flatMap((c) => [c.a, c.b]).map(([x, z]) => [x, z, 1.4])] as [number, number, number][]),
  ...POSED_SITES.flatMap((s) => s.people.map((p): [number, number, number] => [p.x, p.z, 1.6])),
  ...LOUNGERS.map((l): [number, number, number] => [l.x, l.z, 3]),
];
const inTheWay = ({ x, z }: { x: number; z: number }) => KEEP.some(([kx, kz, room]) => Math.hypot(x - kx, z - kz) < room);

/** The trunks that stop a visitor. Shrubs can be walked through. */
export const trunks = (spots: TreeSpot[]) => spots.filter((t) => t.kind !== "shrub").map((t) => ({ x: t.x, z: t.z, radius: .34 * t.s }));
export const treeColliders = (phone: boolean) => trunks(treeSpots(phone));

/** Natural trees near walkways and the distant forest: one instanced batch per tree shape. */
export function treeSpots(phone: boolean): TreeSpot[] {
  const next = random(7);
  const list: TreeSpot[] = [];
  const tryAdd = (x: number, z: number, kind?: TreeSpot["kind"]) => {
    const d = Math.hypot(x, z);
    if (d > ISLAND_RADIUS - 6 || onCoastRoad(x, z, 2.2)) return;
    const onRing = Math.abs(Math.abs(x) - RING.halfWidth) < 12 && Math.abs(z) < RING.halfDepth + 10 || Math.abs(Math.abs(z) - RING.halfDepth) < 12 && Math.abs(x) < RING.halfWidth + 10;
    const blocked = onRing || Math.abs(x) < 56 && z > -58 && z < 64 || Math.abs(x) < 10 && z > 55 || Math.abs(x) > 136 && Math.abs(z) < 118 || Math.hypot(x - POND.x, z - POND.z) < POND.radius + 3 || Math.hypot(x - 62, z + 22) < 18
      || Math.abs(x) > 10 && Math.abs(x) < 25 && z > 66 && z < 200 // Project Avenue
      || Math.hypot(x - 0, z + 66) < 24 // Skills Garden
      || x > -106 && x < -38 && z > -90 && z < -40 // Journey Walk and its viewpoint
      || Math.hypot(x - 150, z - 175) < 10 || Math.hypot(x - 134, z - 157) < 24 // Lighthouse and its viewpoint
      || x > 48 && x < 76 && z > -22 && z < 24; // Pavilion approach
    if (blocked) return;
    const k = kind ?? (next() < .6 ? "oak" : "pine");
    const s = k === "pine" ? .85 + next() * .8 : .9 + next() * .7;
    // Never through a building, an exhibit stand or anything else visitors walk around.
    if (!OBSTACLES.some((o) => x > o.minX - 1.5 && x < o.maxX + 1.5 && z > o.minZ - 1.5 && z < o.maxZ + 1.5)) list.push({ x, z, kind: k, s });
  };
  for (let i = 0; i < 300; i++) tryAdd((next() - 0.5) * 2 * ISLAND_RADIUS, (next() - 0.5) * 2 * ISLAND_RADIUS);
  for (let i = 0; i < 40; i++) { const a = (i / 40) * Math.PI * 2; tryAdd(POND.x + Math.cos(a) * (POND.radius + 7 + next() * 6), POND.z + Math.sin(a) * (POND.radius + 7 + next() * 6), "oak"); }
  // Avenue trees stand behind the hedge wall (|x| >= 10), never on the roadway. They begin south of the ring road: the
  // approach to the gate has the pleached limes of the royal entrance instead (entrance-avenue.ts).
  const benches = [72, 88, 138, 160, 182, 204, 244];
  for (let z = 130; z < 228; z += 12) for (const side of [-1, 1]) if (Math.abs(z - RING.halfDepth) > 12 && !benches.some(b => Math.abs(b - z) < 3.5)) list.push({ x: side * 11.5, z, kind: "oak", s: .78 + next() * .2 });
  // Plaza and park accents (previously the bare tree model).
  [[-29, 48], [29, 48], [POND.x - 23, POND.z + 19], [-16, 215], [20, 235]].forEach(([x, z], i) => list.push({ x, z, kind: "oak", s: 1.1 + (i % 2) * .15 }));
  // Pines on the hills. Phones draw every other one.
  PINES.forEach(({ x, z, size }, i) => { if (!phone || i % 2) list.push({ x, z, kind: "pine", s: size }); });
  // Palms along the beach.
  for (let i = 0; i < 34; i++) {
    const a = next() * Math.PI * 2, r = ISLAND_RADIUS + 3 + next() * 14, x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (Math.abs(x) < 12 && z > 200 || Math.abs(x) > 110 && Math.abs(z) < 30) continue;
    list.push({ x, z, kind: "palm", s: .85 + next() * .5 });
  }
  // Street trees in front of the town houses and round the ball court, each in its bed.
  [...PIECES, ...STREET_PIECES, ...NORTH_PIECES].filter((p) => p.kind === "pit").forEach((p, i) => { if (!phone || i % 2) list.push({ x: p.x, z: p.z, kind: "oak", s: .82 + (i * 5 % 4) * .05, y: WALK_TOP }); });
  return list.filter((t) => (t.y !== undefined || !inClearing(t)) && !inTheWay(t) && !onCoastRoad(t.x, t.z, 2.2) && (hillHeight(t.x, t.z) < .05 || t.kind === "pine" && hillFree(t.x, t.z, 1.4))).map((t) => ({ ...t, y: t.y ?? hillHeight(t.x, t.z) - (t.z < -125 ? .15 : 0) }));
}
