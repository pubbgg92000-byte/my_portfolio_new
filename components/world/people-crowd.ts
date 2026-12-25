// Pure crowd behaviour for the visitors: where they may stand, where they go and what they do there.
// No three.js and no React, so tests/people.spec.ts can simulate ten minutes in a few seconds.
import { AVENUE, BENCH_SPOTS, CROSSING, MAKER_STREET, PLAZA, PLINTH, PROJECT_SLOTS, RING, resolvePosition, SHOPS, shopSpot, STEPS } from "./layout";
import { arrival, FAST, glanceUp } from "./people-cars";
import { OUTFITS, VISITOR_IDS, type HumanGesture, type Look, type PersonId } from "./people-assets";

export type Pt = [number, number];
export type Segment = [Pt, Pt];

export const AGENT_RADIUS = .3;
export const MIN_GAP = .55;
/** Tour views keep this half-width clear between the camera and ARIA. */
export const CORRIDOR = 2.5;
/** Rooms are narrower than the plaza, so people there may stand closer to the shot, but never in it. */
export const INDOOR_CORRIDOR = 1;
/** The avenue crossing (see env-roads): visitors cross the carriageway only here. */
export const ZEBRA = { x: 0, z: CROSSING.z, halfWidth: 5, depth: CROSSING.depth } as const;
/** Pavement edges along the avenue: between the kerb (x 7.2) and the street benches (x 11.4). */
export const PAVEMENT = { from: 7.3, to: 10.8, center: 9 } as const;
/** Visitors keep this far from a car (stop or step aside), and never closer than the car's own radius. */
export const CAR_CLEARANCE = 6;

/** Park benches the visitors sit on (defined in layout.ts so the player collides with them too). */
export const BENCHES = BENCH_SPOTS;
/** Bench footprints: the shared collision (layout.ts) holds them too, but a sitter may touch their own. */
const BLOCKS = BENCHES.map((b, i) => ({ x: b.x, z: b.z, hx: 1, hz: 1, bench: i }));

export type LookSpot = { x: number; z: number; look: { x: number; y: number; z: number } };
const ring = (cx: number, cz: number, r: number, n: number, a0 = 0): Pt[] =>
  Array.from({ length: n }, (_, i) => [cx + Math.cos(a0 + i / n * Math.PI * 2) * r, cz + Math.sin(a0 + i / n * Math.PI * 2) * r]);

export const LOOK_SPOTS: LookSpot[] = [
  ...ring(PLAZA.x, PLAZA.z, 13, 6).map(([x, z]) => ({ x, z, look: { x: PLAZA.x, y: 2, z: PLAZA.z } })),
  { x: 25, z: 33, look: { x: 42, y: 6, z: 30 } },
  { x: -6, z: 14, look: { x: -2, y: 5, z: -6 } }, { x: 6, z: 14, look: { x: 2, y: 5, z: -6 } },
  ...PROJECT_SLOTS.filter((s) => s.z < ZEBRA.z).map((s) => ({ x: s.x < 0 ? -PAVEMENT.to + .4 : PAVEMENT.to - .4, z: s.z, look: { x: s.x, y: 1.9, z: s.z } })),
];
/** Two standing places 1.1 m apart for a conversation. */
export const CHAT_SPOTS: { a: Pt; b: Pt }[] = [
  [-8, 17, 1], [9, 15, 0], [-15, 30, 1], [16, 38, 0], [-8.6, 66, 0], [8.6, 92, 0], [8.6, 70, 0], [-8.6, 96, 0],
].map(([x, z, v]) => (v ? { a: [x - .55, z] as Pt, b: [x + .55, z] as Pt } : { a: [x, z - .55] as Pt, b: [x, z + .55] as Pt }));

/** Ground where visitors walk: plaza, museum front, the avenue pavements and the zebra crossing. The carriageway is never walkable. */
function inZone(x: number, z: number) {
  if (Math.abs(x) < STEPS.front.half + 1.8 && z < PLINTH.maxZ + STEPS.front.run + .4) return false; // the front steps
  if (Math.hypot(x - PLAZA.x, z - PLAZA.z) < 27) return true;
  if (Math.abs(x) <= 30 && z >= 6 && z <= 22) return true;
  const ax = Math.abs(x);
  if (ax >= PAVEMENT.from && ax <= PAVEMENT.to && z >= 50 && z <= ZEBRA.z + ZEBRA.depth / 2 + .4) return true;
  return ax <= PAVEMENT.to && Math.abs(z - ZEBRA.z) <= ZEBRA.depth / 2 - .1;
}
/** True on asphalt: the avenue carriageway (apart from the zebra) or the ring road. */
export function onRoad(x: number, z: number) {
  const ax = Math.abs(x);
  if (ax < AVENUE.width / 2 + 2.2 && z >= AVENUE.from && z <= AVENUE.to) return Math.abs(z - ZEBRA.z) > ZEBRA.depth / 2;
  const hw = RING.halfWidth, hd = RING.halfDepth, r = RING.roadWidth / 2;
  const az = Math.abs(z);
  const eastWest = ax > hw - r && ax < hw + r && az < hd + r;
  const northSouth = az > hd - r && az < hd + r && ax < hw + r;
  return eastWest || northSouth;
}

function distToSegment(x: number, z: number, [[ax, az], [bx, bz]]: Segment) {
  const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz;
  const t = l2 ? Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / l2)) : 0;
  return Math.hypot(x - (ax + t * dx), z - (az + t * dz));
}

/** A part of the island with its own visitors: where they may walk, and what they do there. */
export type Site = {
  inZone: (x: number, z: number) => boolean;
  looks: LookSpot[]; chats: { a: Pt; b: Pt }[]; nodes: Pt[]; benches: boolean;
  /** Starting places: [share up to this value, random point]. */
  spawn: [number, (r: () => number) => Pt][];
  /** Somewhere across the street, for a visitor who wants to change sides. */
  cross?: (a: { x: number; z: number }, r: () => number) => Pt;
  /** Rooms of the mansion: the floor height (m). People there mostly look at the work, take their time and never run. */
  indoor?: { floor: number };
  /** Who is here. Cycles through everybody unless given. */
  cast?: Look[];
};
const PLAZA_SITE: Site = {
  inZone, looks: LOOK_SPOTS, chats: CHAT_SPOTS, benches: true,
  nodes: [
    ...ring(PLAZA.x, PLAZA.z, 14, 12), ...ring(PLAZA.x, PLAZA.z, 21, 16, .2),
    ...[-24, -16, -8, 0, 8, 16, 24].flatMap((x): Pt[] => [[x, 11], [x, 18]]),
    ...[58, 64, 70, 76, 82, 88, ZEBRA.z].flatMap((z): Pt[] => [[-PAVEMENT.center, z], [PAVEMENT.center, z]]),
    [-3, ZEBRA.z], [0, ZEBRA.z], [3, ZEBRA.z],
  ],
  // Spread starts across the plaza, the avenue and the museum front.
  spawn: [
    [.45, (r) => [PLAZA.x + (r() - .5) * 44, PLAZA.z + (r() - .5) * 44]],
    [.8, (r) => [(r() < .5 ? -1 : 1) * (PAVEMENT.from + r() * (PAVEMENT.to - PAVEMENT.from)), 58 + r() * 42]],
    [1, (r) => [(r() - .5) * 56, 7 + r() * 14]],
  ],
  cross: (a, r) => [a.x < 0 ? PAVEMENT.center : -PAVEMENT.center, 66 + r() * 30],
};
/** Shoppers on Maker Street: they stop at the windows, chat and wander to the café. They never go out to the avenue. */
export const MAKER_SITE: Site = (() => {
  const { z, halfWidth, square } = MAKER_STREET, x0 = 16.4, x1 = square.x - square.radius + 2;
  return {
    inZone: (x, zz) => (x > x0 && x < x1 && Math.abs(zz - z) < halfWidth + .4) || Math.hypot(x - square.x, zz - square.z) < square.radius - .8,
    looks: SHOPS.map((shop) => { const p = shopSpot(shop); return { ...p, look: { x: p.x, y: 2.6, z: shop.z } }; }),
    chats: [24, 41, 55.5, 70].map((x, i) => ({ a: [x - .55, z + (i % 2 ? 1 : -1)] as Pt, b: [x + .55, z + (i % 2 ? 1 : -1)] as Pt })),
    nodes: [...Array.from({ length: 11 }, (_, i) => 18 + i * 6.4).flatMap((x): Pt[] => [[x, z - 2.4], [x, z + 2.4]]), ...ring(square.x, square.z, 4, 6)],
    benches: false,
    spawn: [[1, (r) => [x0 + r() * (x1 - x0), z + (r() - .5) * 8]]],
    cross: (a, r) => [20 + r() * 58, z + (a.z < z ? 3 : -3)],
  };
})();

/** `site` is the plaza, the mansion front and the avenue unless given. */
export type World = { corridors: Segment[]; site?: Site };
/** Whether an agent may stand here. `own` is the bench it is allowed to touch. */
export function walkable(w: World, x: number, z: number, own = -2, radius = AGENT_RADIUS + .05) {
  if (!(w.site ?? PLAZA_SITE).inZone(x, z)) return false;
  const mine = BLOCKS.find((b) => b.bench === own);
  const onOwn = !!mine && Math.abs(x - mine.x) < mine.hx + radius && Math.abs(z - mine.z) < mine.hz + radius;
  if (!onOwn) {
    const [rx, rz] = resolvePosition(x, z, radius, w.site?.indoor?.floor ?? 0);
    if (Math.abs(rx - x) > .002 || Math.abs(rz - z) > .002) return false;
  }
  for (const b of BLOCKS) if (b.bench !== own && Math.abs(x - b.x) < b.hx + radius && Math.abs(z - b.z) < b.hz + radius) return false;
  const keep = w.site?.indoor ? INDOOR_CORRIDOR : CORRIDOR;
  for (const s of w.corridors) if (distToSegment(x, z, s) < keep + .2) return false;
  return true;
}
function clearLine(w: World, a: Pt, b: Pt, own = -2) {
  const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / .5));
  for (let i = 1; i < n; i++) if (!walkable(w, a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n, own)) return false;
  return true;
}

export type Graph = { nodes: Pt[]; links: number[][] };
/** Navigation graph over hand-placed pavement nodes, linked where the straight line is clear. */
export function buildGraph(w: World): Graph {
  const nodes = (w.site ?? PLAZA_SITE).nodes.filter(([x, z]) => walkable(w, x, z));
  const links = nodes.map(() => [] as number[]);
  const reach = w.site?.indoor ? 9 : 26;
  for (let i = 0; i < nodes.length; i++) for (let j = i + 1; j < nodes.length; j++) {
    if (Math.hypot(nodes[i][0] - nodes[j][0], nodes[i][1] - nodes[j][1]) < reach && clearLine(w, nodes[i], nodes[j])) { links[i].push(j); links[j].push(i); }
  }
  return { nodes, links };
}

/** Shortest walkable path; null when the goal cannot be reached. */
export function findPath(w: World, g: Graph, from: Pt, to: Pt, own = -2): Pt[] | null {
  if (clearLine(w, from, to, own)) return [to];
  const near = (p: Pt) => g.nodes.map((n, i) => ({ i, d: Math.hypot(n[0] - p[0], n[1] - p[1]) })).sort((a, b) => a.d - b.d).slice(0, 8).filter((c) => clearLine(w, p, g.nodes[c.i], own)).slice(0, 4);
  const starts = near(from), goals = new Map(near(to).map((c) => [c.i, c.d]));
  if (!starts.length || !goals.size) return null;
  const dist = new Map<number, number>(), prev = new Map<number, number>(), open: number[] = [];
  for (const s of starts) { dist.set(s.i, s.d); open.push(s.i); }
  let best = Infinity, end = -1;
  while (open.length) {
    open.sort((a, b) => dist.get(a)! - dist.get(b)!);
    const u = open.shift()!, du = dist.get(u)!;
    if (du >= best) break;
    if (goals.has(u) && du + goals.get(u)! < best) { best = du + goals.get(u)!; end = u; }
    for (const v of g.links[u]) {
      const nd = du + Math.hypot(g.nodes[u][0] - g.nodes[v][0], g.nodes[u][1] - g.nodes[v][1]);
      if (nd < (dist.get(v) ?? Infinity)) { dist.set(v, nd); prev.set(v, u); if (!open.includes(v)) open.push(v); }
    }
  }
  if (end < 0) return null;
  const path: Pt[] = [to];
  for (let u: number | undefined = end; u !== undefined; u = prev.get(u)) path.unshift(g.nodes[u]);
  return path;
}

/** The bench an agent may touch: its own, while it is on or beside it. */
export function ownBench(a: { x: number; z: number; arrival: { bench: number } }) {
  const b = BENCHES[a.arrival.bench];
  return b && Math.hypot(a.x - b.x, a.z - b.z) < 2.4 ? a.arrival.bench : -2;
}

export type AgentState = "walk" | "look" | "chat" | "sit" | "wave" | "wait";
type Arrival = { kind: "look" | "chat" | "sit" | "none"; face: number; look: LookSpot["look"] | null; bench: number; pt: Pt };
export type Agent = {
  id: number; person: PersonId; /** Which of their outfits; 0 is the original. */ outfit: number; /** Floor height (m). */ floor: number; x: number; z: number; heading: number; speed: number; pref: number;
  state: AgentState; timer: number; path: Pt[]; arrival: Arrival; look: { x: number; y: number; z: number } | null;
  /** Speed the feet show (m/s): how fast the body really moved. */ stride: number;
  gesture: HumanGesture; sit: boolean; partner: number; waveCool: number; greeted?: boolean; faceTo: number;
  /** True while stepping onto a bench seat. */ seating: boolean;
  sx: number; sz: number; sT: number;
};
export type Crowd = { agents: Agent[]; world: World; site: Site; graph: Graph; rng: () => number; time: number; /** Bench the player sits on, or -1. */ reserved?: number };
/** `y` is the eye; `height` is there only in flight: metres above the ground below, and nobody makes room for a visitor who flies. */
export type PlayerInfo = { x: number; z: number; y?: number; height?: number } | null;
/** A moving or parked car (circle) the visitors give way to. */
export type Hazard = { x: number; z: number; radius: number; speed: number; /** Where it is going, when known: people step out of the way of a car on course for them. */ vx?: number; vz?: number };

export function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}
const wrapPi = (a: number) => ((a + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;

export function createCrowd(count: number, seed: number, corridors: Segment[] = [], site: Site = PLAZA_SITE): Crowd {
  const world: World = { corridors, site };
  const graph = buildGraph(world);
  const rng = mulberry32(seed);
  const crowd: Crowd = { agents: [], world, site, graph, rng, time: 0 };
  for (let i = 0; i < count; i++) {
    let spot: Pt = graph.nodes[i % graph.nodes.length];
    for (let tries = 0; tries < 300; tries++) {
      const u = rng();
      const p = site.spawn.find(([w]) => u < w)![1](rng);
      if (walkable(world, p[0], p[1]) && crowd.agents.every((a) => Math.hypot(a.x - p[0], a.z - p[1]) > 2.5)) { spot = p; break; }
    }
    const person = VISITOR_IDS[i % VISITOR_IDS.length];
    const look = site.cast?.[i % site.cast.length] ?? { person, outfit: Math.floor(i / VISITOR_IDS.length) % (OUTFITS[person].length + 1) };
    crowd.agents.push({
      id: i, ...look, floor: site.indoor?.floor ?? 0, x: spot[0], z: spot[1], heading: rng() * Math.PI * 2 - Math.PI, speed: 0, stride: 0,
      pref: 1 + rng() * .35, state: "wait", timer: .2 + rng() * 3, path: [], arrival: { kind: "none", face: 0, look: null, bench: -1, pt: spot },
      look: null, gesture: "none", sit: false, partner: -1, waveCool: rng() * 30, faceTo: 0, seating: false, sx: spot[0], sz: spot[1], sT: 0,
    });
  }
  // Indoors everybody is already looking at something when the visitor walks in.
  const looks = site.indoor ? site.looks.filter((s) => walkable(world, s.x, s.z)) : [];
  if (looks.length) for (const a of crowd.agents) {
    const s = looks[Math.floor((a.id + .5) * looks.length / count)];
    if (crowd.agents.some((o) => o.id < a.id && Math.hypot(o.x - s.x, o.z - s.z) < 1.2)) continue;
    a.x = a.sx = s.x; a.z = a.sz = s.z; a.heading = a.faceTo = Math.atan2(s.look.x - s.x, s.look.z - s.z);
    a.state = "look"; a.look = s.look; a.timer = 6 + a.timer * 8; a.arrival = { kind: "look", face: a.heading, look: s.look, bench: -1, pt: [s.x, s.z] };
  }
  return crowd;
}

function go(c: Crowd, a: Agent, to: Pt, arrival: Partial<Arrival>, own = -2) {
  const path = findPath(c.world, c.graph, [a.x, a.z], to, own);
  if (!path) return false;
  a.path = path; a.seating = false;
  a.arrival = { kind: "none", face: a.heading, look: null, bench: -1, pt: to, ...arrival };
  a.state = "walk"; a.sx = a.x; a.sz = a.z; a.sT = 0;
  a.pref = c.site.indoor ? .85 + c.rng() * .3 : c.rng() < .1 ? 2.9 : 1 + c.rng() * .4;
  return true;
}

/** Choose what to do next: look at an exhibit, chat, sit, cross at the zebra, or stroll. */
export function pickNext(c: Crowd, a: Agent) {
  a.gesture = "none"; a.sit = false; a.look = null; a.seating = false;
  if (a.partner >= 0) { const p = c.agents[a.partner]; if (p?.partner === a.id) p.partner = -1; a.partner = -1; }
  const r = c.rng(), looking = c.site.indoor ? .66 : .3;
  for (let attempt = 0; attempt < 8; attempt++) {
    if (r < looking && attempt < 6) {
      const s = c.site.looks[Math.floor(c.rng() * c.site.looks.length)];
      const taken = c.agents.some((o) => o !== a && Math.hypot(o.arrival.pt[0] - s.x, o.arrival.pt[1] - s.z) < 1.5);
      if (!taken && go(c, a, [s.x, s.z], { kind: "look", look: s.look, face: Math.atan2(s.look.x - s.x, s.look.z - s.z) })) return;
    } else if (r < looking + .15) {
      const free = c.agents.filter((o) => o !== a && o.partner < 0 && (o.state === "walk" || o.state === "wait") && o.arrival.kind !== "chat" && !o.seating);
      const spot = c.site.chats[Math.floor(c.rng() * c.site.chats.length)];
      const other = free[Math.floor(c.rng() * free.length)];
      const busy = c.agents.some((o) => o.arrival.kind === "chat" && Math.hypot(o.arrival.pt[0] - spot.a[0], o.arrival.pt[1] - spot.a[1]) < 3);
      if (other && !busy && walkable(c.world, ...spot.a) && walkable(c.world, ...spot.b)) {
        const face = Math.atan2(spot.b[0] - spot.a[0], spot.b[1] - spot.a[1]);
        if (go(c, a, spot.a, { kind: "chat", face }) && go(c, other, spot.b, { kind: "chat", face: face + Math.PI })) {
          a.partner = other.id; other.partner = a.id; other.gesture = "none"; other.sit = false; return;
        }
      }
    } else if (r < .58 && c.site.benches) {
      const free = BENCHES.map((_, i) => i).filter((i) => i !== c.reserved && !c.agents.some((o) => (o.arrival.kind === "sit" || o.sit || o.seating) && o.arrival.bench === i));
      const i = free[Math.floor(c.rng() * free.length)];
      if (i !== undefined) {
        const b = BENCHES[i];
        const front: Pt = [b.x + Math.sin(b.facing) * 2, b.z + Math.cos(b.facing) * 2];
        if (go(c, a, front, { kind: "sit", bench: i, face: b.facing, pt: [b.x, b.z] })) return;
      }
    } else if (r < .7 && c.site.cross) {
      // Change sides; on the avenue the only way over is the zebra.
      if (go(c, a, c.site.cross(a, c.rng), {})) return;
    }
    // Indoors, try the next exhibit before settling for a stroll.
    if (c.site.indoor && r < looking && attempt < 5) continue;
    const n = c.graph.nodes[Math.floor(c.rng() * c.graph.nodes.length)];
    const to: Pt = [n[0] + (c.rng() - .5) * 3, n[1] + (c.rng() - .5) * 3];
    if (walkable(c.world, ...to) && go(c, a, to, {})) return;
  }
  a.state = "wait"; a.timer = 2;
}

function arrive(c: Crowd, a: Agent) {
  const { kind, face, look, bench } = a.arrival;
  a.faceTo = face;
  if (kind === "look") {
    a.state = "look"; a.look = look;
    if (c.site.indoor) a.timer = 18 + c.rng() * 26;
    else { a.timer = 4 + c.rng() * 6; a.gesture = c.rng() < .3 ? "talk" : "none"; }
  }
  else if (kind === "chat") { a.state = "wait"; a.timer = 25; }
  else if (kind === "sit") {
    const b = BENCHES[bench];
    a.path = [[b.x, b.z]]; a.state = "walk"; a.pref = .6; a.seating = true;
  } else { a.state = "wait"; a.timer = .4 + c.rng() * 2.5; }
}

export function stepCrowd(c: Crowd, rawDt: number, visitor: PlayerInfo = null, cars: Hazard[] = []) {
  const dt = Math.min(rawDt, .1);
  // A visitor in flight is not on the ground: nobody makes room for them.
  const player = visitor && visitor.height === undefined ? visitor : null;
  c.time += dt;
  const { agents, world, rng } = c;
  // People looking at the work indoors only turn to the visitor when they come right up to them.
  const notice = c.site.indoor ? 1.8 : 6;
  const from = agents.map((a) => [a.x, a.z]);
  for (const a of agents) {
    a.waveCool -= dt;
    const dp = player ? Math.hypot(player.x - a.x, player.z - a.z) : Infinity;
    let want = 0, dir = a.heading;
    if (a.state === "walk") {
      const next = a.path[0];
      if (!next) {
        if (a.seating) {
          a.seating = false; a.state = "sit"; a.sit = true; a.timer = 14 + rng() * 25; a.speed = 0;
          a.heading = a.faceTo = BENCHES[a.arrival.bench].facing; a.look = null; continue;
        }
        arrive(c, a);
      } else {
        const dx = next[0] - a.x, dz = next[1] - a.z, d = Math.hypot(dx, dz), last = a.path.length === 1;
        if (d < (last ? .12 : .6)) a.path.shift();
        else {
          dir = Math.atan2(dx, dz);
          want = Math.min(a.pref, last ? .25 + d * 1.1 : a.pref);
          want *= Math.max(.25, 1 - Math.abs(wrapPi(dir - a.heading)) / 2.2);
        }
        if (!a.seating && player && a.waveCool <= 0 && dp < 8 && dp > 2.2 && rng() < dt * .6) {
          a.state = "wave"; a.timer = 2.8; a.waveCool = 70;
          // Somebody who has waved knows the visitor by now: next time they stop for a look, without waving again.
          a.gesture = a.greeted ? "none" : "wave"; a.greeted = true; a.faceTo = Math.atan2(player.x - a.x, player.z - a.z);
        }
      }
      if (a.state === "walk") a.look = !a.seating && player && dp < 8 ? { x: player.x, y: player.y ?? 1.7, z: player.z } : null;
      a.sT += dt;
      if (a.sT > 3.5) {
        if (a.state === "walk" && Math.hypot(a.x - a.sx, a.z - a.sz) < .4) { a.speed = 0; pickNext(c, a); }
        a.sx = a.x; a.sz = a.z; a.sT = 0;
      }
    } else {
      a.timer -= dt;
      if (a.state !== "sit") {
        dir = a.faceTo;
        if (player && dp < notice && a.state !== "chat") { dir = Math.atan2(player.x - a.x, player.z - a.z); a.look = { x: player.x, y: player.y ?? 1.7, z: player.z }; }
      }
      if (a.state === "wait" && a.arrival.kind === "chat" && a.partner >= 0) {
        const p = agents[a.partner];
        if (p.state === "wait" && p.arrival.kind === "chat" && p.partner === a.id) {
          for (const o of [a, p]) { o.state = "chat"; o.timer = 9 + rng() * 10; o.arrival = { ...o.arrival, kind: "none" }; }
        }
      }
      if (a.state === "chat") {
        const p = agents[a.partner];
        if (p) { a.faceTo = Math.atan2(p.x - a.x, p.z - a.z); a.look = { x: p.x, y: a.floor + 1.6, z: p.z }; }
        a.gesture = Math.floor((c.time + a.id * 2.3) / 3.1) % 2 ? "talk" : "none";
      }
      if (a.state === "sit") { a.heading = a.faceTo; a.speed = 0; }
      if (a.timer <= 0) {
        if (a.state === "wave" && a.path.length) { a.gesture = "none"; a.look = null; a.state = "walk"; }
        else pickNext(c, a);
      }
    }
    // Steering: keep apart from others and the visitor, passing on the right.
    let ax = 0, az = 0, slow = 1;
    if (!a.sit && want > 0) {
      const hx = Math.sin(a.heading), hz = Math.cos(a.heading), space = 1.9;
      for (const o of agents) {
        if (o === a) continue;
        const dx = a.x - o.x, dz = a.z - o.z, d = Math.hypot(dx, dz);
        if (d > space || d < 1e-4) continue;
        const w = (space - d) / space;
        ax += dx / d * w * 1.1; az += dz / d * w * 1.1;
        if (-(dx * hx + dz * hz) / d > .2) { ax += hz * w * .9; az += -hx * w * .9; slow = Math.min(slow, 1 - w * .7); }
      }
      if (player) {
        const dx = a.x - player.x, dz = a.z - player.z, d = Math.hypot(dx, dz);
        if (d < 2.6 && d > 1e-4) {
          const w = (2.6 - d) / 2.6;
          ax += dx / d * w * 1.6; az += dz / d * w * 1.6;
          if (-(dx * hx + dz * hz) / d > .2) { ax += hz * w; az += -hx * w; slow = Math.min(slow, 1 - w * .6); }
        }
      }
      for (const car of cars) {
        const dx = a.x - car.x, dz = a.z - car.z, d = Math.hypot(dx, dz), lim = car.radius + (car.speed > 1.5 ? CAR_CLEARANCE : 3);
        if (d >= lim || d < 1e-4) continue;
        // Stop short of a car coming close, and lean away from it.
        slow = Math.min(slow, Math.max(0, (d - car.radius - 1) / (lim - car.radius - 1)));
        const w = (lim - d) / lim;
        ax += dx / d * w * 1.5; az += dz / d * w * 1.5;
      }
      dir = Math.atan2(Math.sin(dir) + ax, Math.cos(dir) + az);
    }
    // A car on course for them within a second and a half: a quick step to the side, and a look at it.
    if (!a.sit) for (const car of cars) {
      if (car.vx === undefined || car.speed < FAST || arrival(car, a.x, a.z, car.radius + AGENT_RADIUS + .4, 1.5) >= 1.5) continue;
      const sp = Math.hypot(car.vx, car.vz ?? 0) || 1, nx = -(car.vz ?? 0) / sp, nz = car.vx / sp, s = (a.x - car.x) * nx + (a.z - car.z) * nz >= 0 ? 1 : -1;
      for (const k of [s, -s]) { const px = a.x + nx * k * 2.8 * dt, pz = a.z + nz * k * 2.8 * dt; if (walkable(world, px, pz, ownBench(a))) { a.x = px; a.z = pz; break; } }
      a.look = { x: car.x, y: 1, z: car.z };
    }
    // Anyone standing near a car steps aside, away from it.
    if (!a.sit && a.state !== "walk") for (const car of cars) {
      const dx = a.x - car.x, dz = a.z - car.z, d = Math.hypot(dx, dz);
      if (d < car.radius + (car.speed > 1.5 ? CAR_CLEARANCE : 2.5) && d > 1e-4) {
        const nx = a.x + dx / d * 2 * dt, nz = a.z + dz / d * 2 * dt;
        if (walkable(world, nx, nz, ownBench(a))) { a.x = nx; a.z = nz; }
      }
    }
    want *= slow;
    a.speed += Math.max(-3.2 * dt, Math.min(2.2 * dt, want - a.speed));
    if (a.speed < .01 && want === 0) a.speed = 0;
    const turnRate = a.speed > .3 ? 5 : 3.2;
    if (a.state !== "sit") a.heading = wrapPi(a.heading + Math.max(-turnRate * dt, Math.min(turnRate * dt, wrapPi(dir - a.heading))));
    if (a.speed > 0) {
      const v = a.speed * Math.max(.1, Math.cos(wrapPi(dir - a.heading)));
      const nx = a.x + Math.sin(a.heading) * v * dt, nz = a.z + Math.cos(a.heading) * v * dt;
      const own = ownBench(a);
      if (walkable(world, nx, nz, own)) { a.x = nx; a.z = nz; }
      else if (walkable(world, nx, a.z, own)) a.x = nx;
      else if (walkable(world, a.x, nz, own)) a.z = nz;
      else a.speed *= .5;
    }
  }
  // Nobody is driven through: anyone inside a car's circle is pushed out, even off the pavement.
  for (const car of cars) for (const a of agents) {
    const dx = a.x - car.x, dz = a.z - car.z, d = Math.hypot(dx, dz), min = car.radius + AGENT_RADIUS + .15;
    if (d < min) { const k = d > 1e-4 ? (min - d) / d : 0; a.x += d > 1e-4 ? dx * k : min; a.z += dz * k; if (a.sit) { a.sit = false; a.state = "wait"; a.timer = 1; } }
  }
  // Hard separation so nobody walks through anybody, or through the visitor.
  for (let pass = 0; pass < 3; pass++) {
    for (let i = 0; i < agents.length; i++) {
      const a = agents[i];
      for (let j = i + 1; j < agents.length; j++) {
        const b = agents[j];
        const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz), gap = a.sit || b.sit ? .4 : MIN_GAP;
        if (d >= gap) continue;
        const push = (gap - d) / 2 + .001, nx = d > 1e-5 ? dx / d : 1, nz = d > 1e-5 ? dz / d : 0;
        for (const [o, s] of [[a, -1], [b, 1]] as const) {
          if (o.sit) continue;
          const px = o.x + nx * push * s, pz = o.z + nz * push * s;
          if (walkable(world, px, pz, ownBench(o))) { o.x = px; o.z = pz; }
        }
      }
      if (player && !a.sit) {
        const dx = a.x - player.x, dz = a.z - player.z, d = Math.hypot(dx, dz);
        if (d < .75) { const px = a.x + (dx / (d || 1)) * (.75 - d), pz = a.z + (dz / (d || 1)) * (.75 - d); if (walkable(world, px, pz)) { a.x = px; a.z = pz; } }
      }
    }
  }
  // Sliding along a wall or being nudged aside moves people off their heading. Turn them the way they really go, so nobody glides sideways.
  agents.forEach((a, i) => {
    const dx = a.x - from[i][0], dz = a.z - from[i][1], v = dt > 0 ? Math.hypot(dx, dz) / dt : 0;
    a.stride += (Math.min(v, 3) - a.stride) * Math.min(1, dt * 12);
    if (a.sit || v < .2) return;
    const off = wrapPi(Math.atan2(dx, dz) - a.heading);
    a.heading = wrapPi(a.heading + Math.sign(off) * Math.min(Math.abs(off), Math.max(9 * dt, Math.abs(off) - .5)));
  });
  // Somebody flying low overhead draws a look, now and then from one person.
  if (visitor && visitor.height !== undefined) for (const a of agents) {
    if (glanceUp(a.id, c.time, Math.hypot(visitor.x - a.x, visitor.z - a.z), visitor.height)) a.look = { x: visitor.x, y: visitor.y ?? 1.7, z: visitor.z };
  }
}

/** Segments from each tour camera spot to ARIA, to keep visitors out of the shot. Give a floor height for the rooms on that floor. */
export function corridorsFor(stops: { view: Pt; robot: Pt; upper?: boolean; floor?: number }[], floor?: number): Segment[] {
  return stops.filter((s) => floor === undefined ? !s.upper : s.floor === floor).map((s) => [s.view, s.robot] as Segment);
}
