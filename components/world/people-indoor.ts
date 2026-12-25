// The people inside the mansion: which rooms they visit, where they stand to look at the work, and who sits in the theatre.
// Pure data and geometry like people-crowd.ts, so tests/people-indoor.spec.ts can simulate it.
import { FRAMES, PEDESTALS, PLACED, room, WALLS } from "./mansion-derive";
import { resolvePosition } from "./layout";
import { floorY } from "./mansion-rooms";
import type { Look, PersonId } from "./people-assets";
import type { LookSpot, Pt, Site } from "./people-crowd";

/** Width of a person (m) on either side of the opening, so nobody appears late in a doorway. */
const PEEK = .5;
/** Whether someone at `to` can be seen from `from` on a storey (0, 1, 2): only through doors and windows, not walls. */
export function inSight(from: { x: number; z: number }, to: { x: number; z: number }, storey: number) {
  for (const w of WALLS) {
    if (w.floor !== storey) continue;
    const [fa, ta, fl, tl] = w.axis === "x" ? [from.x, to.x, from.z, to.z] : [from.z, to.z, from.x, to.x];
    if ((fl - w.line) * (tl - w.line) >= 0) continue;
    const at = fa + (ta - fa) * (w.line - fl) / (tl - fl);
    if (at < w.a - .01 || at > w.b + .01) continue;
    if (![...w.doors, ...w.windows].some((o) => Math.abs(at - o.c) < o.w / 2 + PEEK)) return false;
  }
  return true;
}

const EDGE = .7;
/** Exhibits people stop at. Guides, notices and forms are left free for the visitor. */
const WORTH_A_LOOK = new Set(["project", "experiment", "journey", "skill", "painting", "model", "image"]);

/** Up to two places at each exhibit, one on either side of the visitor's own viewing spot, so nobody blocks the picture. In a tight room they move in towards the middle. */
function frameSpots(rooms: string[], inZone: Site["inZone"]): LookSpot[] {
  const taken: Pt[] = [];
  const free = (x: number, z: number, floor: number) => {
    const [rx, rz] = resolvePosition(x, z, .4, floor);
    return inZone(x, z) && Math.hypot(rx - x, rz - z) < .001 && taken.every(([tx, tz]) => Math.hypot(tx - x, tz - z) > 1.2);
  };
  return FRAMES.filter((f) => rooms.includes(f.room) && WORTH_A_LOOK.has(f.exhibit.kind)).flatMap((f) => {
    const [vx, vz] = f.view, d = Math.hypot(f.x - vx, f.z - vz), nx = (f.x - vx) / d, nz = (f.z - vz) / d;
    const closer = Math.min(.5, d - 2);
    return [-1, 1].flatMap((s) => {
      for (let side = Math.max(1.5, f.w * .4); side >= 1.1; side -= .2) {
        const x = vx + nx * closer - nz * side * s, z = vz + nz * closer + nx * side * s;
        if (free(x, z, floorY(f.floor))) { taken.push([x, z]); return [{ x, z, look: { x: f.x, y: f.y, z: f.z } }]; }
      }
      return [];
    });
  });
}
/** Two places by each pedestal, on either side. Those inside furniture, another pedestal or beyond the wing's walls are left out. */
const pedestalSpots = (rooms: string[], inZone: Site["inZone"]): LookSpot[] => PEDESTALS.filter((p) => rooms.includes(p.room)).flatMap((p) =>
  [[1.5, .3], [-1.5, -.3], [.3, 1.5], [-.3, -1.5]].map(([dx, dz]) => ({ x: p.x + dx, z: p.z + dz, look: { x: p.x, y: p.y + 1.25, z: p.z } }))
    .filter((s) => { const [rx, rz] = resolvePosition(s.x, s.z, .4, floorY(p.floor)); return inZone(s.x, s.z) && Math.hypot(rx - s.x, rz - s.z) < .001; }).slice(0, 2));

export type IndoorSite = Site & { id: string; rooms: string[]; indoor: { floor: number }; bounds: [number, number, number, number]; people: number; phone: number; seed: number };

/** `chats` are the middle points of two people talking. Everything else comes from the room registry. */
function wing(id: string, rooms: string[], people: number, phone: number, seed: number, chats: Pt[], cast: [PersonId, number][]): IndoorSite {
  const boxes = rooms.map((r) => room(r).bounds);
  const inside = (x: number, z: number) => boxes.some(([x0, z0, x1, z1]) => x >= x0 && x <= x1 && z >= z0 && z <= z1);
  const bounds = [0, 1, 2, 3].map((i) => (i < 2 ? Math.min : Math.max)(...boxes.map((b) => b[i]))) as IndoorSite["bounds"];
  // A margin around the wing keeps people out of the doorways that lead out of it.
  const level = floorY(room(rooms[0]).floor);
  // Also clear of sofas and tables: a straight route that grazed one made people slide along it.
  const inZone = (x: number, z: number) => {
    if (!(inside(x - EDGE, z) && inside(x + EDGE, z) && inside(x, z - EDGE) && inside(x, z + EDGE))) return false;
    const [rx, rz] = resolvePosition(x, z, .4, level);
    return Math.hypot(rx - x, rz - z) < .001;
  };
  const nodes: Pt[] = [];
  for (const [x0, z0, x1, z1] of boxes) {
    const nx = Math.max(2, Math.round((x1 - x0) / 3.0)), nz = Math.max(2, Math.round((z1 - z0) / 3.0));
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
      // A meeting point inside a sofa or a table would send people to push against it for ever.
      const x = x0 + (i + .5) * (x1 - x0) / nx, z = z0 + (j + .5) * (z1 - z0) / nz, [rx, rz] = resolvePosition(x, z, .5, floorY(room(rooms[0]).floor));
      if (Math.hypot(rx - x, rz - z) < .001) nodes.push([x, z]);
    }
  }
  return {
    id, rooms, bounds, people, phone, seed, inZone, nodes, benches: false, indoor: { floor: floorY(room(rooms[0]).floor) },
    looks: [...frameSpots(rooms, inZone), ...pedestalSpots(rooms, inZone)],
    chats: chats.map(([x, z]) => ({ a: [x - .5, z] as Pt, b: [x + .5, z] as Pt })),
    spawn: [[1, (r) => { const [x0, z0, x1, z1] = boxes[Math.floor(r() * boxes.length)]; return [x0 + r() * (x1 - x0), z0 + r() * (z1 - z0)]; }]],
    cast: cast.map(([person, outfit]): Look => ({ person, outfit })),
  };
}

/** Each wing has its own people, so there is always somebody near the work. The cast leaves out the host who stands there. */
export const INDOOR_SITES: IndoorSite[] = [
  wing("hall", ["vestibule", "hall"], 4, 2, 11, [[-7, -20.4], [6.6, -29.4]], [["maya", 1], ["victor", 1], ["omar", 1], ["maya", 3]]),
  wing("west", ["gallery-w1", "gallery-w2"], 4, 2, 12, [[-15.4, -36], [-20.6, -46.4]], [["elena", 1], ["victor", 2], ["maya", 2], ["elena", 3]]),
  wing("east", ["gallery-e1", "gallery-e2"], 4, 2, 13, [[20.6, -36], [15.4, -46.4]], [["victor", 3], ["elena", 2], ["omar", 2], ["victor", 4]]),
  wing("salon", ["art-salon"], 2, 1, 14, [[6.6, -8.4]], [["omar", 3], ["elena", 4]]),
  wing("career", ["timeline", "skills"], 3, 2, 15, [[-15, -37.6]], [["maya", 4], ["victor", 1], ["elena", 1]]),
  wing("trials", ["experiments"], 3, 2, 16, [[15.6, -37.4]], [["omar", 4], ["maya", 1], ["victor", 2]]),
  wing("tools", ["ai-tools"], 2, 1, 18, [[14.8, -43.6]], [["victor", 4], ["maya", 2]]),
  wing("apps", ["apps"], 3, 1, 17, [[29, -19]], [["elena", 2], ["omar", 1], ["maya", 3]]),
];

export type IndoorSeat = { x: number; z: number; facing: number; floor: number };
/** The armchairs in the Video Theatre. A sitter faces the way the chair does. */
export const THEATRE_SEATS: IndoorSeat[] = PLACED.filter((p) => p.room === "theatre" && p.m === "armchair").map((p) => ({ x: p.x, z: p.z, facing: p.rotY, floor: floorY(p.floor) }));
/** Everywhere else to sit in the mansion: two places on a sofa, one on an armchair or dining chair. */
export const ROOM_SEATS: IndoorSeat[] = PLACED.filter((p) => p.room !== "theatre" && !p.y && (p.m === "sofa" || p.m === "armchair" || p.m === "chair")).flatMap((p) =>
  (p.m === "sofa" ? [-.45, .45] : [0]).map((off) => ({ x: p.x + Math.cos(p.rotY) * off, z: p.z - Math.sin(p.rotY) * off, facing: p.rotY, floor: floorY(p.floor) })));
const seatAt = (row: number, column: number) => row * 4 + column;
/** People watching the screen. The first two also come on phones; the other seats stay free for the visitor. */
export const AUDIENCE: (Look & { seat: number; phone?: boolean })[] = [
  { seat: seatAt(2, 2), person: "maya", outfit: 4, phone: true }, { seat: seatAt(1, 2), person: "omar", outfit: 1, phone: true },
  { seat: seatAt(0, 3), person: "elena", outfit: 1 }, { seat: seatAt(1, 0), person: "victor", outfit: 2 }, { seat: seatAt(0, 1), person: "elena", outfit: 3 },
];
