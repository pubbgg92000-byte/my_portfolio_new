/**
 * Everything the mansion needs besides the registry, derived from mansion-rooms.ts: walls with openings,
 * colliders per storey, stair ramps, exhibit frames, viewing spots, light anchors, door signs and the room graph.
 * Pure data (no three.js), so tests can run it in Node.
 */
import { PROPS, ROOMS as ROOMS_REG, STAIRS as STAIRS_REG, STOREY, THEMES, floorY, type Edge, type Exhibit, type Prop, type Room, type Stair } from "./mansion-rooms";

export type Box = { minX: number; maxX: number; minZ: number; maxZ: number };
export const WALL = 0.5;
export const EXT_WALL = 0.8;
const EPS = 0.01;
const box = (minX: number, minZ: number, maxX: number, maxZ: number): Box => ({ minX, maxX, minZ, maxZ });

export type Opening = { c: number; w: number; bottom: number; h: number; arch: boolean; kind: "door" | "window"; style?: string; to?: string };
/** A straight wall piece. axis "x": runs along x at z=line. axis "z": runs along z at x=line. */
export type WallSeg = {
  axis: "x" | "z"; line: number; a: number; b: number; floor: number; t: number;
  rooms: [string, string | null]; exterior: boolean; outward: 1 | -1;
  doors: Opening[]; windows: Opening[];
  /** Bays with no window because work hangs inside: the facade puts a niche there. */ blind: number[];
};

export type Frame = {
  room: string; floor: number; exhibit: Exhibit; id: string;
  x: number; y: number; z: number; rotY: number; w: number; h: number;
  /** Where a visitor stands to see the whole work, and the camera heading (0 = north). */
  view: [number, number]; yaw: number; wall: Edge;
};

export type ResolvedDoor = { room: string; to: string; floor: number; axis: "x" | "z"; line: number; c: number; w: number; edge: Edge; kind: string; seg: WallSeg };

export type Rail = { floor: number; axis: "x" | "z"; line: number; a: number; b: number; room: string };

export type Placed = { room: string; floor: number; m: Prop["m"]; x: number; y: number; z: number; rotY: number; scale: number };

export type Anchor = { room: string; floor: number; x: number; y: number; z: number; color: string };

export type DoorSign = { room: string; floor: number; x: number; y: number; z: number; rotY: number; text: string; /** The room behind the door. */ to: string };


export type EmptyPiece = { kind: "plinth" | "bench"; x: number; z: number; w: number; d: number };
/** Deliberate "space for new work": three plinths down the centre and two benches. Used for drawing and collision. */
export function emptyFurniture(r: Room): EmptyPiece[] {
  const cx = (r.bounds[0] + r.bounds[2]) / 2, cz = (r.bounds[1] + r.bounds[3]) / 2;
  const out: EmptyPiece[] = [];
  const long = r.bounds[2] - r.bounds[0] >= r.bounds[3] - r.bounds[1];
  for (const k of [-1, 0, 1]) out.push({ kind: "plinth", x: cx + (long ? k * 5 : 0), z: cz + (long ? 0 : k * 5), w: 1.2, d: 1.2 });
  for (const k of [-1, 1]) out.push({ kind: "bench", x: cx + (long ? k * 2.5 : 3), z: cz + (long ? 3 : k * 2.5), w: long ? 2.2 : 0.8, d: long ? 0.8 : 2.2 });
  return out;
}

/**
 * The size of each prop's model before it is fitted (m: across, high, deep), read from the GLB files in public/models/mansion.
 * mansion.tsx scales a model to its `h` (or its longest side to `len`), so this gives the footprint that is really drawn.
 */
const NATURAL: Partial<Record<Prop["m"], [number, number, number]>> = {
  sofa: [1.57, .795, .658], armchair: [.848, 1.065, .766], chair: [.434, .973, .576], table: [2.256, .877, 1.39], coffee: [1.54, .523, .973],
  ottoman: [.884, .624, .621], shelf: [1.003, 2.08, .257], console: [1.543, .949, .586], clock: [.626, 2.191, .427], bed: [1.492, 1.534, 2.04],
  cabinet: [2.022, 2.235, .67], plant: [.585, 1.335, .634], plant2: [.701, .84, .65], nightstand: [.568, .7, .424],
};
/** Pieces that stop a walker. Everything else is small, hangs, or stands on one of these. */
export const SOLID_PROPS = new Set<Prop["m"]>(["sofa", "armchair", "chair", "table", "coffee", "ottoman", "shelf", "console", "clock", "bed", "cabinet", "bookcase", "wardrobe", "plant", "plant2", "nightstand"]);
/** The floor outline of a placed prop as it is drawn: centre, half across (hw), half deep (hd, towards its front), and the turn. */
export function propFootprint(p: Pick<Placed, "m" | "x" | "z" | "rotY" | "scale">) {
  const s = p.scale;
  let w: number, d: number, h: number, forward = 0;
  if (p.m === "bookcase") { w = 3 * s; d = .64; h = 5.7; forward = .27; } // addBookcase: the back is at the point and the case stands .6 in front of it
  else if (p.m === "wardrobe") { w = 3.1 * s; d = .7; h = 2.95; forward = .32; } // addWardrobe: the back is at the point as well
  else {
    const n = NATURAL[p.m];
    if (!n) return null;
    const spec = PROPS[p.m] as { h?: number; len?: number };
    const f = spec.h ? spec.h / n[1] : spec.len ? spec.len / Math.max(n[0], n[2]) : 1;
    [w, h, d] = [n[0] * f * s, n[1] * f * s, n[2] * f * s];
  }
  return { x: p.x + Math.sin(p.rotY) * forward, z: p.z + Math.cos(p.rotY) * forward, hw: w / 2, hd: d / 2, rot: p.rotY, h };
}
/** The smallest upright box round a turned rectangle. */
export function footprintBox(f: { x: number; z: number; hw: number; hd: number; rot: number }): Box {
  const c = Math.abs(Math.cos(f.rot)), n = Math.abs(Math.sin(f.rot));
  const hx = f.hw * c + f.hd * n, hz = f.hw * n + f.hd * c;
  return { minX: f.x - hx, maxX: f.x + hx, minZ: f.z - hz, maxZ: f.z + hz };
}

export function derive(ROOMS: Room[], STAIRS: Stair[]) {
const room = (id: string) => ROOMS.find((r) => r.id === id)!;
const byId = new Map(ROOMS.map((r) => [r.id, r]));
const roomById = (id: string) => byId.get(id);
const isReal = (r: Room) => !r.open && !r.parent;
const covers = (r: Room, k: number) => k >= r.floor && k < r.floor + (r.storeys ?? 1);
const centre = (r: Room): [number, number] => [(r.bounds[0] + r.bounds[2]) / 2, (r.bounds[1] + r.bounds[3]) / 2];
const ceilingY = (r: Room) => floorY(r.floor) + STOREY * (r.storeys ?? 1);

const edgeInfo = (r: Room, e: Edge) => {
  const [x0, z0, x1, z1] = r.bounds;
  if (e === "n") return { axis: "x" as const, line: z0, a: x0, b: x1, inward: [0, 1] as const };
  if (e === "s") return { axis: "x" as const, line: z1, a: x0, b: x1, inward: [0, -1] as const };
  if (e === "w") return { axis: "z" as const, line: x0, a: z0, b: z1, inward: [1, 0] as const };
  return { axis: "z" as const, line: x1, a: z0, b: z1, inward: [-1, 0] as const };
};
const EDGES: Edge[] = ["n", "s", "w", "e"];
const opposite: Record<Edge, Edge> = { n: "s", s: "n", e: "w", w: "e" };

/** Neighbours across one edge of r on storey k: [{room, lo, hi}] along the edge. */
function across(r: Room, e: Edge, k: number) {
  const mine = edgeInfo(r, e);
  const out: { room: Room; lo: number; hi: number }[] = [];
  for (const o of ROOMS) {
    if (o === r || !isReal(o) || !covers(o, k)) continue;
    const theirs = edgeInfo(o, opposite[e]);
    if (theirs.axis !== mine.axis || Math.abs(theirs.line - mine.line) > EPS) continue;
    const lo = Math.max(mine.a, theirs.a), hi = Math.min(mine.b, theirs.b);
    if (hi - lo > EPS) out.push({ room: o, lo, hi });
  }
  return out.sort((p, q) => p.lo - q.lo);
}

type Raw = Omit<WallSeg, "doors" | "windows" | "blind">;
const raws: Raw[] = [];
for (const r of ROOMS) {
  if (!isReal(r)) continue;
  for (let k = r.floor; k < r.floor + (r.storeys ?? 1); k++) {
    for (const e of EDGES) {
      const m = edgeInfo(r, e);
      const outward = (m.inward[0] + m.inward[1] > 0 ? -1 : 1) as 1 | -1;
      const ns = across(r, e, k);
      let cursor = m.a;
      for (const n of ns) {
        if (n.lo - cursor > EPS) raws.push({ axis: m.axis, line: m.line, a: cursor, b: n.lo, floor: k, t: EXT_WALL, rooms: [r.id, null], exterior: true, outward });
        // Each shared wall is emitted once, from the room whose edge is south or east.
        if (e === "s" || e === "e") raws.push({ axis: m.axis, line: m.line, a: n.lo, b: n.hi, floor: k, t: WALL, rooms: [r.id, n.room.id], exterior: false, outward });
        cursor = Math.max(cursor, n.hi);
      }
      if (m.b - cursor > EPS) raws.push({ axis: m.axis, line: m.line, a: cursor, b: m.b, floor: k, t: EXT_WALL, rooms: [r.id, null], exterior: true, outward });
    }
  }
}

const WALLS: WallSeg[] = raws.map((s) => ({ ...s, doors: [], windows: [], blind: [] }));

/* ------------------------------- doors ------------------------------- */
const DOORS: ResolvedDoor[] = [];
const problems: string[] = [];

for (const r of ROOMS) {
  const owner = r.parent ? room(r.parent) : r;
  for (const d of r.doors ?? []) {
    const toId = d.to;
    let edge: Edge | undefined = d.edge, lo: number, hi: number;
    const w = d.w ?? 2.4;
    if (d.to === "out") {
      if (!edge) { problems.push(`${r.id}: outside door needs edge`); continue; }
      const m = edgeInfo(r, edge); lo = m.a; hi = m.b;
    } else {
      const t = byId.get(d.to);
      if (!t) { problems.push(`${r.id}: door to unknown room ${d.to}`); continue; }
      let found = false; lo = 0; hi = 0;
      for (const e of EDGES) {
        if (edge && e !== edge) continue;
        const m = edgeInfo(r, e), n = edgeInfo(t, opposite[e]);
        if (n.axis !== m.axis || Math.abs(n.line - m.line) > EPS) continue;
        const l = Math.max(m.a, n.a), h = Math.min(m.b, n.b);
        if (h - l > w) { edge = e; lo = l; hi = h; found = true; break; }
      }
      if (!found) { problems.push(`${r.id}: no shared wall with ${d.to}`); continue; }
    }
    const m = edgeInfo(r, edge!);
    const margin = w / 2 + 0.4;
    let c = (lo + hi) / 2 + (d.at ?? 0);
    c = Math.min(Math.max(c, lo + margin), hi - margin);
    const seg = WALLS.find((s) => s.axis === m.axis && Math.abs(s.line - m.line) < EPS && s.floor === r.floor && c >= s.a - EPS && c <= s.b + EPS);
    if (!seg) { problems.push(`${r.id}: no wall for door to ${d.to}`); continue; }
    const ownerOfSeg = seg.rooms.includes(owner.id) || seg.rooms.includes(r.id);
    if (!ownerOfSeg && !seg.rooms.includes(d.to)) { problems.push(`${r.id}: door ${d.to} on unrelated wall`); continue; }
    if (c - w / 2 < seg.a - EPS || c + w / 2 > seg.b + EPS) { problems.push(`${r.id}: door to ${d.to} does not fit its wall segment`); continue; }
    if (seg.doors.some((o) => Math.abs(o.c - c) < (o.w + w) / 2 + 0.3)) continue; // the other room already declared this doorway
    const kind = d.kind ?? (d.to === "out" ? "arch" : "arch");
    const tall = kind === "front" ? 6.9 : kind === "garden" || kind === "double" ? 4.2 : w > 3 ? 4.4 : 3.5;
    seg.doors.push({ c, w, bottom: 0, h: tall, arch: true, kind: "door", style: kind, to: d.to });
    DOORS.push({ room: r.id, to: toId, floor: r.floor, axis: m.axis, line: m.line, c, w, edge: edge!, kind, seg });
  }
}

/* ------------------------------ exhibits ----------------------------- */
const rightOf: Record<Edge, [number, number]> = { n: [1, 0], s: [-1, 0], e: [0, 1], w: [0, -1] };
const rotYOf: Record<Edge, number> = { n: 0, s: Math.PI, e: -Math.PI / 2, w: Math.PI / 2 };
const yawOf: Record<Edge, number> = { n: 0, s: Math.PI, e: -Math.PI / 2, w: Math.PI / 2 };
const TAN = Math.tan((31 * Math.PI) / 180);

const defaults = (x: Exhibit): { w: number; h: number } => {
  if (x.w && x.h) return { w: x.w, h: x.h };
  switch (x.kind) {
    case "project": return { w: x.w ?? 5.8, h: x.h ?? (x.w ?? 5.8) * 0.5625 + 0.2 };
    case "experiment": return { w: x.w ?? 4, h: x.h ?? 2.6 };
    case "resume": return { w: 3.2, h: 4.2 };
    default: return { w: x.w ?? 4, h: x.h ?? 2.6 };
  }
};

/** Room under a frame for its plaque (mansion-labels.ts) and the skirting board (m). */
const PLAQUE: Partial<Record<Exhibit["kind"], number>> = { project: 1.2, experiment: 1.1, painting: 1, image: 1.2, model: 1.2 };
const FRAMES: Frame[] = [];
ROOMS.forEach((r) => (r.exhibits ?? []).forEach((ex, i) => {
  const m = edgeInfo(r, ex.wall);
  const { w, h } = defaults(ex);
  const mid = (m.a + m.b) / 2;
  const t = wallThickness(r, ex.wall) / 2 + 0.06;
  const [rx, rz] = rightOf[ex.wall];
  const along = ex.at;
  const base = m.axis === "x" ? [mid, m.line] : [m.line, mid];
  const x = base[0] + rx * along + m.inward[0] * t;
  const z = base[1] + rz * along + m.inward[1] * t;
  // High enough for the plaque under the frame to clear the skirting board.
  const y = floorY(r.floor) + Math.max(ex.y ?? 2.5, h / 2 + (PLAQUE[ex.kind] ?? 0));
  // A guide is read close up, so it also fits on a shallow landing.
  const dist = ex.kind === "guide" ? 1.9 : Math.min(Math.max(Math.max(h * 1.15 / (2 * TAN), (w * 1.1) / (2 * TAN * 1.6)), 2.4), 7);
  const view: [number, number] = [x + m.inward[0] * (dist + t), z + m.inward[1] * (dist + t)];
  FRAMES.push({ room: r.id, floor: r.floor, exhibit: ex, id: `${r.id}:${i}`, x, y, z, rotY: rotYOf[ex.wall], w, h, view, yaw: yawOf[ex.wall], wall: ex.wall });
}));
function wallThickness(r: Room, e: Edge) {
  return across(r, e, r.floor).length ? WALL : EXT_WALL;
}

/** Exterior windows: evenly spaced bays that avoid doors and exhibits. */
for (const s of WALLS) {
  if (!s.exterior) continue;
  const blocked: [number, number][] = s.doors.map((d) => [d.c - d.w / 2 - 1.1, d.c + d.w / 2 + 1.1]);
  for (const f of FRAMES) {
    if (f.floor !== s.floor) continue;
    const onWall = s.axis === "x" ? Math.abs(f.z - s.line) < 0.6 : Math.abs(f.x - s.line) < 0.6;
    const c = s.axis === "x" ? f.x : f.z;
    if (onWall && c >= s.a - 0.1 && c <= s.b + 0.1) blocked.push([c - f.w / 2 - 0.4, c + f.w / 2 + 0.4]);
  }
  const len = s.b - s.a, n = Math.floor(len / 6);
  const step = len / Math.max(n, 1);
  for (let i = 0; i < Math.max(n, 1); i++) {
    const c = s.a + step * (i + 0.5);
    if (len < 3.4) continue;
    // The ground floor of the front is glass from floor to ceiling.
    const tall = s.floor === 0 && s.axis === "x" && s.outward > 0, w = tall ? 3.4 : 2.4;
    if (blocked.some(([lo, hi]) => c + w / 2 > lo && c - w / 2 < hi)) { if (s.doors.every((d) => Math.abs(c - d.c) > d.w / 2 + 2)) s.blind.push(c); continue; }
    s.windows.push({ c, w, bottom: tall ? .12 : 1.1, h: tall ? 6.3 : 4.6, arch: s.floor < 2, kind: "window" });
  }
}

/* ------------------------------ colliders ---------------------------- */
const sets: Box[][] = [[], [], [], []];
const at = (k: number) => sets[Math.max(0, Math.min(2, k))];
/** The roof deck: its height, and where the spiral stair from the sky lounge comes up (through a small pavilion). */
const ROOF = { y: floorY(3) + 0.4, stair: { x: 9.6, z: -14, radius: 1.3 }, door: { x: 9.6, z: -11.6 } } as const;
// The fourth storey is the open roof: its balustrade, the stair pavilion and the drum of the dome.
sets[3].push(box(-49.7, -51.7, 49.7, -50.4), box(-49.7, -5.6, 49.7, -4.3), box(-49.7, -51.7, -48.4, -4.3), box(48.4, -51.7, 49.7, -4.3), box(ROOF.stair.x - 1.6, ROOF.stair.z - 1.6, ROOF.stair.x + 1.6, ROOF.stair.z + 1.6));
for (const b of ROOF_BENCHES) sets[3].push(box(b.x - 1.1, b.z - .3, b.x + 1.1, b.z + .3));
// The drum of the dome is drawn round (radius 9.3 at the foot). Thirty-six slices, equal steps round the circle and each as wide as
// the circle is at the middle of it: a corner then stands at most 0.2 m outside the drum and leaves at most 0.2 m of it open.
for (let i = 0; i < 36; i++) {
  const a0 = Math.PI * i / 36, a1 = Math.PI * (i + 1) / 36, half = 9.3 * Math.sin((a0 + a1) / 2);
  sets[3].push(box(-half, -41 - 9.3 * Math.cos(a0), half, -41 - 9.3 * Math.cos(a1)));
}
sets[2].push(box(8.5, -15.1, 10.7, -12.9));

for (const s of WALLS) {
  const solids: [number, number][] = [];
  let cur = s.a;
  for (const d of [...s.doors].sort((p, q) => p.c - q.c)) {
    if (d.c - d.w / 2 > cur) solids.push([cur, d.c - d.w / 2]);
    cur = d.c + d.w / 2;
  }
  if (s.b > cur) solids.push([cur, s.b]);
  for (const [lo, hi] of solids) {
    const h = s.t / 2;
    at(s.floor).push(s.axis === "x" ? box(lo, s.line - h, hi, s.line + h) : box(s.line - h, lo, s.line + h, hi));
  }
}

const rampInfo = (st: Stair) => {
  const [x0, z0, x1, z1] = st.rect;
  const along = st.dir === "n" || st.dir === "s" ? "z" : "x";
  const len = along === "z" ? z1 - z0 : x1 - x0;
  return { x0, z0, x1, z1, along, len };
};
for (const st of STAIRS) {
  const { x0, z0, x1, z1, along } = rampInfo(st);
  // The plaster sides are drawn 0.2 m thick inside the ramp's edges (addFlight), with the hand rail on top.
  for (const k of [st.floor, st.floor + 1]) {
    if (along === "z") { at(k).push(box(x0, z0, x0 + 0.2, z1), box(x1 - 0.2, z0, x1, z1)); }
    else { at(k).push(box(x0, z0, x1, z0 + 0.2), box(x0, z1 - 0.2, x1, z1)); }
  }
  // A flight from the ground floor is open underneath at its high end: addFlight closes that end with a plaster wall, which is this.
  if (st.floor === 0) {
    if (st.dir === "n") at(0).push(box(x0, z0 - 0.1, x1, z0 + 0.1));
    if (st.dir === "s") at(0).push(box(x0, z1 - 0.1, x1, z1 + 0.1));
    if (st.dir === "e") at(0).push(box(x1 - 0.1, z0, x1 + 0.1, z1));
    if (st.dir === "w") at(0).push(box(x0 - 0.1, z0, x0 + 0.1, z1));
  }
}

const stairEnds = (st: Stair) => {
  const { x0, z0, x1, z1 } = rampInfo(st);
  const foot = st.dir === "n" ? { axis: "x" as const, line: z1, a: x0, b: x1 } : st.dir === "s" ? { axis: "x" as const, line: z0, a: x0, b: x1 }
    : st.dir === "e" ? { axis: "z" as const, line: x0, a: z0, b: z1 } : { axis: "z" as const, line: x1, a: z0, b: z1 };
  const head = st.dir === "n" ? { axis: "x" as const, line: z0, a: x0, b: x1 } : st.dir === "s" ? { axis: "x" as const, line: z1, a: x0, b: x1 }
    : st.dir === "e" ? { axis: "z" as const, line: x1, a: z0, b: z1 } : { axis: "z" as const, line: x0, a: z0, b: z1 };
  return { foot, head };
};

/** Railings along open edges of landings and terraces, with gaps where a flight arrives. */
const RAILS: Rail[] = [];
for (const r of ROOMS) {
  for (const e of r.rails ?? []) {
    const m = edgeInfo(r, e);
    const gaps: [number, number][] = [];
    for (const st of STAIRS) {
      const { foot, head } = stairEnds(st);
      for (const [end, floorOfEnd] of [[foot, st.floor], [head, st.floor + 1]] as const) {
        if (floorOfEnd === r.floor && end.axis === m.axis && Math.abs(end.line - m.line) < 0.05) gaps.push([end.a, end.b]);
      }
    }
    gaps.sort((p, q) => p[0] - q[0]);
    let cur = m.a;
    for (const [lo, hi] of gaps) { if (lo > cur) RAILS.push({ floor: r.floor, axis: m.axis, line: m.line, a: cur, b: lo, room: r.id }); cur = Math.max(cur, hi); }
    if (m.b > cur) RAILS.push({ floor: r.floor, axis: m.axis, line: m.line, a: cur, b: m.b, room: r.id });
  }
}
for (const rl of RAILS) {
  const h = 0.12;
  at(rl.floor).push(rl.axis === "x" ? box(rl.a, rl.line - h, rl.b, rl.line + h) : box(rl.line - h, rl.a, rl.line + h, rl.b));
}

/* ------------------------------- props ------------------------------- */
const FOOT: Partial<Record<Prop["m"], [number, number]>> = {
  sofa: [2.1, 0.95], armchair: [0.95, 0.95], table: [3.5, 1.5], shelf: [1.6, 0.55], console: [1.5, 0.5], clock: [0.7, 0.5], bed: [2.2, 2.6],
  cabinet: [1.3, 0.6], bookcase: [3, 0.6], wardrobe: [3.1, 0.7], plant: [0.7, 0.7], plant2: [0.7, 0.7], nightstand: [0.55, 0.5],
};
/** Size on the floor (m) of pieces that need no collider, for their contact shadow. */
const SMALL_FOOT: Partial<Record<Prop["m"], [number, number]>> = { coffee: [1.15, .65], ottoman: [.75, .75], chair: [.5, .5] };
const PLACED: Placed[] = [];
/** Soft shadow under everything that stands on a floor: centre, size and turn. */
const SHADES: { room: string; x: number; y: number; z: number; w: number; d: number; rotY: number }[] = [];
/** `h` is the height in metres, for the camera, which may look over low pieces. */
const FURNITURE: { floor: number; box: Box; h: number }[] = [];
const hang = (m: Prop["m"]) => "hang" in PROPS[m];
for (const r of ROOMS) {
  const [cx, cz] = centre(r);
  for (const p of r.props ?? []) {
    const x = cx + p.at[0], z = cz + p.at[1];
    const placed: Placed = { room: r.id, floor: r.floor, m: p.m, x, y: p.y ?? 0, z, rotY: ((p.r ?? 0) * Math.PI) / 180, scale: p.s ?? 1 };
    PLACED.push(placed);
    const shade = FOOT[p.m] ?? SMALL_FOOT[p.m];
    if (shade && !p.y && !hang(p.m)) SHADES.push({ room: r.id, x, y: floorY(r.floor), z, w: shade[0] * placed.scale, d: shade[1] * placed.scale, rotY: placed.rotY });
    if (p.y || hang(p.m) || !SOLID_PROPS.has(p.m)) continue;
    const fp = propFootprint(placed);
    if (fp) FURNITURE.push({ floor: r.floor, box: footprintBox(fp), h: fp.h });
  }
}
const PEDESTALS = ROOMS.flatMap((r) => (r.pedestals ?? []).map((p) => {
  const [cx, cz] = centre(r);
  SHADES.push({ room: r.id, x: cx + p.at[0], y: floorY(r.floor), z: cz + p.at[1], w: .95, d: .95, rotY: 0 });
  return { room: r.id, floor: r.floor, object: p.object, x: cx + p.at[0], y: floorY(r.floor), z: cz + p.at[1] };
}));
for (const p of PEDESTALS) FURNITURE.push({ floor: p.floor, box: box(p.x - .5, p.z - .5, p.x + .5, p.z + .5), h: 1.7 });
for (const r of ROOMS) if (r.empty) for (const e of emptyFurniture(r)) FURNITURE.push({ floor: r.floor, box: box(e.x - e.w / 2, e.z - e.d / 2, e.x + e.w / 2, e.z + e.d / 2), h: 1.2 });
/** Domed towers on the corners of the roof: their middles and half their width. */
const TOWERS = { half: 3.6, top: 13.5, at: [[-43, -11.8], [43, -11.8], [-43, -44.2], [43, -44.2]] } as const;
for (const [x, z] of TOWERS.at) sets[3].push(box(x - TOWERS.half - .3, z - TOWERS.half - .3, x + TOWERS.half + .3, z + TOWERS.half + .3));
/** Double front doors, on walls that run east to west. `y` and `z` are the hinge line; open leaves stand inside the room, clear of the opening. */
const FRONT_DOORS = DOORS.filter((d) => d.kind === "front" && d.axis === "x").map((d) => {
  const inner = d.line - d.seg.outward * (d.seg.t / 2 - 0.06), opening = d.seg.doors.find((o) => o.c === d.c)!;
  const hinge = d.w / 2 - 0.03, leaf = hinge - 0.01;
  for (const side of [-1, 1]) {
    const edge = d.c + side * hinge, tip = inner - d.seg.outward * leaf;
    FURNITURE.push({ floor: d.floor, box: box(Math.min(edge, edge + side * 0.25), Math.min(inner, tip), Math.max(edge, edge + side * 0.25), Math.max(inner, tip)), h: 4 });
  }
  return { x: d.c, y: floorY(d.floor), z: inner, hinge, leaf, height: opening.h };
});
for (const f of FURNITURE) at(f.floor).push(f.box);

const COLLIDERS: readonly Box[][] = sets;

/* -------------------------------- ramps ------------------------------ */
const rampHeight = (st: Stair, x: number, z: number): number | null => {
  const { x0, z0, x1, z1, along, len } = rampInfo(st);
  if (x < x0 || x > x1 || z < z0 || z > z1) return null;
  const pos = along === "z" ? (st.dir === "n" ? z1 - z : z - z0) : st.dir === "e" ? x - x0 : x1 - x;
  return floorY(st.floor) + (STOREY * pos) / len;
};

/** Floor surfaces (storey floors, landings, terraces) at a point. */
function floorsAt(x: number, z: number): number[] {
  const out: number[] = [];
  for (const r of ROOMS) {
    const [x0, z0, x1, z1] = r.bounds;
    if (x >= x0 && x < x1 && z >= z0 && z < z1) {
      const h = floorY(r.floor);
      if (!out.includes(h)) out.push(h);
    }
  }
  if (x > FOOTPRINT.minX && x < FOOTPRINT.maxX && z > FOOTPRINT.minZ && z < FOOTPRINT.maxZ) out.push(ROOF.y);
  return out;
}

const FOOTPRINT = { minX: -48.4, maxX: 48.4, minZ: -50.4, maxZ: -5.6 } as const;

/* ------------------------------ room lookup -------------------------- */
/** The real room around a point at height y (feet). Landings count as their parent. */
function roomAt(x: number, z: number, y: number): Room | null {
  let best: Room | null = null;
  for (const r of ROOMS) {
    if (r.open && !r.parent) continue;
    const [x0, z0, x1, z1] = r.bounds;
    if (x < x0 - 0.3 || x > x1 + 0.3 || z < z0 - 0.3 || z > z1 + 0.3) continue;
    if (y < floorY(r.floor) - 1.2 || y > floorY(r.floor) + STOREY * (r.storeys ?? 1)) continue;
    const real = r.parent ? room(r.parent) : r;
    if (!best || Math.abs(y - floorY(real.floor)) < Math.abs(y - floorY(best.floor))) best = real;
  }
  return best;
}

/** Room graph through doorways (landings link to their parent). */
const LINKS = new Map<string, Set<string>>();
const link = (a: string, b: string) => { (LINKS.get(a) ?? LINKS.set(a, new Set()).get(a)!).add(b); (LINKS.get(b) ?? LINKS.set(b, new Set()).get(b)!).add(a); };
for (const d of DOORS) {
  const a = room(d.room), b = d.to === "out" ? null : room(d.to);
  const ra = a.parent ?? a.id;
  if (b) link(ra, b.parent ?? b.id);
}
for (const r of ROOMS) if (r.parent) link(r.id, r.parent);
for (const st of STAIRS) link(st.room, st.room);
/** Room ids to keep mounted while the visitor is in `id`: the room, its doorway neighbours and children. */
function mountSet(id: string): Set<string> {
  const out = new Set<string>([id]);
  for (const n of LINKS.get(id) ?? []) out.add(n);
  for (const r of ROOMS) if (r.parent && out.has(r.parent)) out.add(r.id);
  for (const id2 of [...out]) for (const d of byId.get(id2)?.doors ?? []) { const t = byId.get(d.to); if (t?.open && !t.parent) out.add(t.id); }
  return out;
}

/* ------------------------- lights, signs, travel --------------------- */
const ANCHORS: Anchor[] = [];
for (const r of ROOMS) {
  if (r.open && !r.parent) continue;
  const hung = PLACED.filter((p) => p.room === r.id && hang(p.m));
  const base = floorY(r.floor);
  const topY = r.parent ? base + STOREY : ceilingY(r);
  const color = THEMES[r.theme].light;
  if (hung.length) for (const p of hung) ANCHORS.push({ room: r.id, floor: r.floor, x: p.x, y: topY - p.y - 1.8 * p.scale, z: p.z, color });
  else { const [cx, cz] = centre(r); ANCHORS.push({ room: r.id, floor: r.floor, x: cx, y: topY - 1.3, z: cz, color }); }
}

const DOOR_SIGNS: DoorSign[] = [];
for (const d of DOORS) {
  if (d.to === "out") continue;
  const a = room(d.room), b = room(d.to);
  const s = d.seg;
  const side = (r: Room, label: Room) => {
    const m = s.rooms.includes(r.id) ? r : room(r.parent ?? r.id);
    const [cx, cz] = centre(m);
    // The sign faces into room r: the side of the wall where r's centre lies.
    const sideSign = s.axis === "x" ? Math.sign(cz - s.line) : Math.sign(cx - s.line);
    const off = (s.t / 2 + 0.16) * sideSign; // in front of the keystone
    const x = s.axis === "x" ? d.c : s.line + off, z = s.axis === "x" ? s.line + off : d.c;
    const rotY = s.axis === "x" ? (sideSign > 0 ? 0 : Math.PI) : sideSign > 0 ? Math.PI / 2 : -Math.PI / 2;
    DOOR_SIGNS.push({ room: r.id, floor: d.floor, x, y: floorY(d.floor) + (d.w > 3 ? 4.9 : 4.2), z, rotY, text: label.name, to: label.id });
  };
  side(a, b); side(b, a);
}

/** Free standing point nearest to the room centre, by sampling. */
function inside(r: Room, x: number, z: number, pad = 0) {
  const [x0, z0, x1, z1] = r.bounds;
  return x > x0 + pad && x < x1 - pad && z > z0 + pad && z < z1 - pad;
}
const outline = ROOMS.filter((r) => !(r.open && !r.parent) && r.floor === 0).map((r) => r.bounds);
const MANSION_OUTLINE = ROOMS.filter(isReal).map((r) => ({ id: r.id, name: r.name, floor: r.floor, bounds: r.bounds }));

  return { room, roomById, isReal, covers, centre, ceilingY, WALLS, DOORS, problems, FRAMES, RAILS, PLACED, SHADES, PEDESTALS, FURNITURE, FRONT_DOORS, TOWERS, COLLIDERS, ROOF, rampHeight, floorsAt, FOOTPRINT, roomAt, LINKS, mountSet, ANCHORS, DOOR_SIGNS, inside, outline, MANSION_OUTLINE };
}

/** The three stone benches on the roof, looking out over the front (drawn in mansion-exterior-geo): a seat 2.2 m long and 0.6 m deep. */
export const ROOF_BENCHES = [-9, -3.5, 3.5].map((x) => ({ x, z: -7.6 }));

const D = derive(ROOMS_REG, STAIRS_REG);
export const room = D.room;
export const roomById = D.roomById;
export const isReal = D.isReal;
export const covers = D.covers;
export const centre = D.centre;
export const ceilingY = D.ceilingY;
export const WALLS = D.WALLS;
export const DOORS = D.DOORS;
export const problems = D.problems;
export const FRAMES = D.FRAMES;
export const RAILS = D.RAILS;
export const PLACED = D.PLACED;
export const SHADES = D.SHADES;
export const PEDESTALS = D.PEDESTALS;
export const FURNITURE = D.FURNITURE;
export const FRONT_DOORS = D.FRONT_DOORS;
export const TOWERS = D.TOWERS;
export const COLLIDERS = D.COLLIDERS;
export const rampHeight = D.rampHeight;
export const floorsAt = D.floorsAt;
export const FOOTPRINT = D.FOOTPRINT;
export const roomAt = D.roomAt;
export const ROOF = D.ROOF;
export const LINKS = D.LINKS;
export const mountSet = D.mountSet;
export const ANCHORS = D.ANCHORS;
export const DOOR_SIGNS = D.DOOR_SIGNS;
export const inside = D.inside;
export const outline = D.outline;
export const MANSION_OUTLINE = D.MANSION_OUTLINE;
export const ROOMS = ROOMS_REG;
export const STAIRS = STAIRS_REG;

/** Stretches of a wall between its doorways, leaving room for the door surrounds. For trim that must not cross a doorway. */
export function wallSpans(s: WallSeg, clear = 0.45): [number, number][] {
  const spans: [number, number][] = [];
  let from = s.a;
  for (const d of [...s.doors].sort((p, q) => p.c - q.c)) {
    if (d.c - d.w / 2 - clear > from) spans.push([from, d.c - d.w / 2 - clear]);
    from = Math.max(from, d.c + d.w / 2 + clear);
  }
  if (s.b > from) spans.push([from, s.b]);
  return spans;
}
/** Rooms to draw for a camera outside: those behind a ground-floor outside door within 36 m. Height counts, so flying over the roof loads nothing. */
export function roomsFromOutside(x: number, y: number, z: number) {
  const set = new Set<string>();
  for (const d of DOORS) {
    if (d.to !== "out" || d.floor !== 0) continue;
    const [wx, wz] = d.axis === "x" ? [d.c, d.line] : [d.line, d.c];
    if (Math.hypot(x - wx, y - 2, z - wz) < 36) for (const id of mountSet(d.room)) set.add(id);
  }
  return set;
}
