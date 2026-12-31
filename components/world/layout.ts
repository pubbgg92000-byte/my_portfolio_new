// World layout in metres. North is -z; the visitor spawns south of the museum facing north.
import { banks, boulders, rails } from "./beauty-pond";
import { OLD_CARS, sizeOf } from "./old-cars";
import { STANDING_CARS, STREET_CARS } from "./street-parking";
import { MORE_BLOCKS, type MoreBlock } from "./more-blocks";
import { NORTH_FRONT, NORTH_PIECES, NORTH_ROWS, NORTH_YARDS, onNorthWalk } from "./north-row";
import { backStreetAt, FENCES, STREET_PIECES } from "./back-streets";
import { DEEP, HOUSE, houseHeight, onTerraceWalk, PIECES, pieceSize, TERRACES, terraceLot, WALK_TOP, YARDS } from "./terrace";
import { WARDROBE } from "./wardrobe";
import { COAST, COAST_GAP, onCoastRoad } from "./coast-road";
import { ENTRANCE_HEDGES, ENTRANCE_TRUNKS } from "./entrance-avenue";
import { HILL_ROAD, HILL_ROAD_WIDTH } from "./hill-road";
import { HILL_BOXES, HILL_CAR_POSTS, HILL_POSTS, hillHeight, SUMMIT } from "./hills";
import { CatmullRomCurve3, Vector3 } from "three";

import { COLLIDERS, FRAMES, MANSION_OUTLINE, ROOF, floorsAt, rampHeight } from "./mansion-derive";
import { FLIGHT_STEPS, flightTop, FLOOR_BASE, STAIRS, STOREY, floorY } from "./mansion-rooms";
import { BANYAN, HOUSES, QUARTER, QUARTER_BOXES, QUARTER_LAMPS } from "./quarter";

export const ISLAND_RADIUS = 236;
export const BEACH_RADIUS = 262;
export const EYE_HEIGHT = 1.7;

export const MUSEUM = { x: 0, z: -28, width: 97, depth: 45, height: 23 } as const;
export const PLAZA = { x: 0, z: 30, radius: 30 } as const;
export const POND = { x: -78, z: -24, radius: 18 } as const;
export const PIER = { x: 0, width: 6, from: 236, to: 300 } as const;

export const RING = { halfWidth: 120, halfDepth: 112, corner: 24, roadWidth: 16 } as const;
/** Lane markings of the ring road, from its middle: two lanes each way, split at `split`. Traffic and the autopilot keep to the outer one. */
export const RING_LANES = { outer: 5.75, split: 4.2 } as const;
export const AVENUE = { x: 0, width: 10, from: 60, to: 238 } as const;
/** The avenue's zebra crossing and its two stop lines, just north of the ring road. Everything about the crossing reads it from here. */
export const CROSSING = { z: 97.8, depth: 3.4, stopNorth: 95.3, stopSouth: 100.4, /** |x| of the signal poles, on the pavement. */ poles: 7.6 } as const;

/** Project Avenue displays, alternating sides of the avenue (avoids the ring-road crossing at z≈112). */
export const PROJECT_SLOTS = [78, 92, 132, 146, 160, 174, 188].map((z, i) => ({ x: i % 2 ? 17 : -17, z }));
/** Where to stand to read a display: on the pavement, a little before it. */
export const projectSpot = (slot: { x: number; z: number }) => ({ x: Math.sign(slot.x) * 10, z: slot.z - 4 });

/**
 * Maker Street: runs east from the avenue between z 187 and 197 to a small café square. One shop per experiment, four a side.
 * `experiments` in content/projects sets the order. Shops face the street; `rotation` turns a front that looks south.
 */
export const MAKER_STREET = { z: 192, halfWidth: 5, from: 8, to: 86, square: { x: 92, z: 192, radius: 9 }, gate: 15 } as const;
export const SHOP = { width: 13, depth: 9 } as const;
export const SHOPS = Array.from({ length: 8 }, (_, i) => {
  const north = i % 2 === 0;
  return { x: 27 + Math.floor(i / 2) * 14.2, z: MAKER_STREET.z + (north ? -1 : 1) * (MAKER_STREET.halfWidth + 1), rotation: north ? 0 : Math.PI };
});
/** In front of the shop window, which sits left of the door. */
export const shopSpot = (shop: (typeof SHOPS)[number]) => ({ x: shop.x + (shop.rotation ? 1.9 : -1.9), z: shop.z + (shop.rotation ? -3 : 3) });
/** Round tables on the café square, and its kiosk (facing west, towards the street). */
export const CAFE_TABLES = [[88.5, 187.4], [88.5, 196.6], [93, 185.6], [93, 198.4]].map(([x, z]) => ({ x, z }));
export const CAFE_KIOSK = { x: 97.4, z: 192, width: 5.4, depth: 3.4 } as const;
/** Street lamps on alternate sides, between the shops. */
export const MAKER_LAMPS = [20, 34.1, 48.3, 62.5, 76.7].map((x, i) => ({ x, z: MAKER_STREET.z + (i % 2 ? -1 : 1) * (MAKER_STREET.halfWidth - .2), north: i % 2 === 1 }));

/** Skills Garden behind the museum: pillars on an arc facing the entry point to the south. */
export const SKILLS = {
  x: 0, z: -72, radius: 15,
  pillars: [-56, -28, 0, 28, 56].map((degrees) => {
    const a = (degrees * Math.PI) / 180;
    return { x: Math.sin(a) * 15, z: -72 - Math.cos(a) * 15, rotation: -a };
  }),
} as const;
/** Journey Walk: milestones west to east, boards facing south. */
export const JOURNEY = { z: -80, stops: [-96, -80, -64, -48] } as const;
export const CONTACT_BOOTH = { x: 0, z: 296 } as const;
export const LIGHTHOUSE = { x: 150, z: 175 } as const;

/** The mansion footprint in world coordinates (outer wall faces). `floor` is the ground-floor level. */
export const HALL = { minX: -48.4, maxX: 48.4, minZ: -50.4, maxZ: -5.6, floor: FLOOR_BASE, door: 5.6 } as const;
/** Within the walls. Pass a height to tell the rooms from the open roof above them. */
export const insideHall = (x: number, z: number, y = 0) => x > HALL.minX && x < HALL.maxX && z > HALL.minZ && z < HALL.maxZ && y < ROOF.y - .7;
/** Room outlines for the minimap and tooling: [minX, minZ, maxX, maxZ] per room with its floor. */
export const MANSION_ROOMS = MANSION_OUTLINE;

/** The raised stone plinth the mansion stands on. Its top is the ground floor. */
export const PLINTH = { minX: -50, maxX: 50, minZ: -54, maxZ: 2 } as const;
/** Flights up to the plinth: half-width and how far they reach out from it (m). `at` is the middle of the west one. */
export const STEPS = { front: { half: 15, run: 6.4 }, back: { half: 8, run: 5.2 }, west: { at: -30, half: 4, run: 5.2 } } as const;
const inPlinth = (x: number, z: number) => x > PLINTH.minX && x < PLINTH.maxX && z > PLINTH.minZ && z < PLINTH.maxZ;
const storeyOf = (previous: number) => Math.max(0, Math.min(3, Math.round((previous - FLOOR_BASE) / STOREY)));

/** The outside steps are this many; they are drawn centred on the slope that `groundHeight` gives, the top one flush below the plinth. */
export const STEP_RISERS = 18;
/** Top of outside step `i`, counted from the plinth down. */
export const stepTop = (i: number) => FLOOR_BASE * (STEP_RISERS - i - .5) / STEP_RISERS;
/** Walkable surface height: floors, landings and continuous stair ramps of the mansion, plinth and steps, pier deck, hills. */
/** Height of the sea, and of the sand: level where people walk, then sloping under the water. */
export const SEA_LEVEL = -.35;
/** How far out the sea goes for a swimmer, the boat and the camera (m from the middle of the island). */
export const SEA_REACH = 420;
export const WADE_RADIUS = 280;
export const beachHeight = (r: number) => 0 - Math.max(0, r - 257) * .032 - Math.max(0, r - 267) * .045;

/** Raised pavement on both sides of the ring road (drawn in env-roads.tsx), with gaps at the avenue and the parking bays. */
export const PAVEMENT_HEIGHT = .22;
/** Tops of what env-roads.tsx, terrain.tsx, maker-street.tsx and quarter-view.tsx lay on the lawn (m). Feet and wheels stand on these. */
export const SURFACE = { road: .1, kerb: .4, footpath: .05, plaza: .06, forecourt: .05, street: .055, square: .05, quarter: .07, helipad: .07, sand: .04 } as const;
/** The floors of the open houses in the Lantern Quarter (quarter-build.ts). */
const QUARTER_FLOORS = HOUSES.flatMap((h) => (h.room ? [h.room] : []));
/** Filled by car-route.ts: whether a point is in a parking bay, where the pavement is cut. */
export const pavementGaps: ((x: number, z: number) => boolean)[] = [(x, z) => hillMouth(x, z)];
/** Where the hill road leaves the ring: the pavement is cut there, and asphalt runs from the ring down to the start of the road. */
export function hillMouth(x: number, z: number) {
  const foot = HILL_ROAD[0];
  return !!foot && z < 0 && z > foot.z - 1 && z < 4 - RING.halfDepth && Math.abs(x - foot.x) < HILL_ROAD_WIDTH / 2 + .8;
}
/** Inside a parking bay itself: asphalt, level with the road. Filled by car-route.ts. */
export const parkingBays: ((x: number, z: number) => boolean)[] = [];
/** The ring road with its divider and pavements, or 0 beside it. */
function ringSurface(x: number, z: number) {
  if (Math.abs(Math.abs(x) - RING.halfWidth) > 13 && Math.abs(Math.abs(z) - RING.halfDepth) > 13) return 0;
  const side = ringDistance(x, z), d = Math.abs(side);
  if (d < MEDIAN.half && !medianOpen(x, z)) return SURFACE.kerb;
  if (d < RING.roadWidth / 2) return SURFACE.road;
  if (d < RING.roadWidth / 2 + 2.6 && hillMouth(x, z)) return SURFACE.road * (1 - (d - RING.roadWidth / 2) / 2.6);
  if (d > RING.roadWidth / 2 + 2.7 || (z > 0 && Math.abs(x) < AVENUE.width / 2 + 1.5) || pavementGaps.some((gap) => gap(x, z))) return 0;
  return PAVEMENT_HEIGHT;
}
/** The avenue with its kerbs and the footpaths behind its walls, or 0 beside it. */
function avenueSurface(x: number, z: number) {
  const across = Math.abs(x), ring = RING.halfDepth, half = AVENUE.width / 2;
  if (across > 11.3 || z < 55 || z > AVENUE.to) return 0;
  if (across < half) return z > AVENUE.from ? SURFACE.road : 0;
  const street = x < 0 ? QUARTER.street.z : MAKER_STREET.z, side = x < 0 ? 4 : 5;
  if (across < half + 2.1) {
    const kerb = z > AVENUE.from && z < ring - RING.roadWidth / 2 - 2 || z > ring + RING.roadWidth / 2 + 2 && Math.abs(z - street) > side && (z < COAST_GAP.from || z > COAST_GAP.to);
    return kerb ? SURFACE.kerb : 0;
  }
  const clear = RING.roadWidth / 2 + 2.6;
  return across > 7.6 && (z < ring - clear || z > ring + clear && z < COAST_GAP.from && Math.abs(z - street) > (x < 0 ? 4 : 6.1)) ? SURFACE.footpath : 0;
}
/** Height of the paving at a point outdoors, 0 on lawn: roads, kerbs, pavements, squares and paths as they are drawn. */
export function pavedHeight(x: number, z: number) {
  if (parkingBays.some((bay) => bay(x, z))) return SURFACE.road;
  let h = Math.max(avenueSurface(x, z), ringSurface(x, z));
  if (h >= SURFACE.road) return h;
  const lay = (top: number, on: boolean) => { if (on && top > h) h = top; };
  lay(SURFACE.plaza, Math.hypot(x - PLAZA.x, z - PLAZA.z) < PLAZA.radius);
  lay(SURFACE.forecourt, Math.abs(x) < 40 && z > -4 && z < 16);
  lay(SURFACE.street, x > MAKER_STREET.from - 3.1 && x < MAKER_STREET.to && Math.abs(z - MAKER_STREET.z) < MAKER_STREET.halfWidth + 1.1);
  lay(SURFACE.square, Math.hypot(x - MAKER_STREET.square.x, z - MAKER_STREET.square.z) < MAKER_STREET.square.radius);
  if (z > 120 && x < -20) lay(SURFACE.quarter, QUARTER_FLOORS.some((q) => x > q.minX && x < q.maxX && z > q.minZ && z < q.maxZ));
  if (Math.abs(x) >= 131 || x > 23 && z > 124) { const back = backStreetAt(x, z); lay(back === "lane" ? SURFACE.road : WALK_TOP, !!back || onTerraceWalk(x, z)); }
  lay(WALK_TOP, onNorthWalk(x, z));
  lay(SURFACE.helipad, Math.hypot(x - 73, z - 49) < 7);
  lay(SURFACE.sand, Math.hypot(x - POND.x, z - POND.z) < POND.radius + 2);
  if (Math.hypot(x, z) > 170) lay(COAST.y, onCoastRoad(x, z));
  return h;
}

export function groundHeight(x: number, z: number, previous: number = FLOOR_BASE) {
  if (x < -56 && x > -100 && z < 14 && z > -44) {
    const stone = banks(x, z);
    if (stone) return stone;
    const r = Math.hypot(x - POND.x, z - POND.z);
    if (r < POND.radius) return Math.max(-.31, .04 - (POND.radius - r) * .35);
  }
  const onPier = Math.abs(x - PIER.x) < PIER.width / 2 && z > PIER.from - 2 && z < PIER.to;
  if (onPier) return 0.4;
  if (x < PLINTH.minX - STEPS.west.run || x > PLINTH.maxX + 1 || z < PLINTH.minZ - STEPS.back.run || z > PLINTH.maxZ + STEPS.front.run) return hillHeight(x, z) || pavedHeight(x, z) || beachHeight(Math.hypot(x, z));
  let ramp: number | null = null;
  for (const st of STAIRS) {
    const h = rampHeight(st, x, z);
    if (h !== null && Math.abs(h - previous) <= 0.9 && (ramp === null || Math.abs(h - previous) < Math.abs(ramp - previous))) ramp = h;
  }
  if (ramp !== null) return ramp;
  if (Math.abs(x) < STEPS.front.half && z >= PLINTH.maxZ) return FLOOR_BASE * (1 - (z - PLINTH.maxZ) / STEPS.front.run);
  if (Math.abs(x) < STEPS.back.half && z <= PLINTH.minZ) return FLOOR_BASE * (1 - (PLINTH.minZ - z) / STEPS.back.run);
  if (x <= PLINTH.minX && Math.abs(z - STEPS.west.at) < STEPS.west.half) return FLOOR_BASE * (1 - (PLINTH.minX - x) / STEPS.west.run);
  const surfaces = floorsAt(x, z);
  if (inPlinth(x, z)) surfaces.push(FLOOR_BASE);
  if (!surfaces.length) return pavedHeight(x, z);
  let best = surfaces[0];
  for (const h of surfaces) if (Math.abs(h - previous) < Math.abs(best - previous)) best = h;
  return best;
}

/** Where a sole rests: `groundHeight`, but on stairs the tread that is drawn there (with its carpet) and not the slope through them. */
export function soleHeight(x: number, z: number, previous: number = FLOOR_BASE) {
  const h = groundHeight(x, z, previous), tread = (out: number, run: number) => stepTop(Math.min(STEP_RISERS - 1, Math.floor(out / run * STEP_RISERS)));
  if (h <= 0) return h;
  const front = z - PLINTH.maxZ, back = PLINTH.minZ - z, west = PLINTH.minX - x;
  if (Math.abs(x) < STEPS.front.half && front > 0 && front < STEPS.front.run) return tread(front, STEPS.front.run) + (Math.abs(x) < 2.6 ? .024 : 0);
  if (Math.abs(x) < STEPS.back.half && back > 0 && back < STEPS.back.run) return tread(back, STEPS.back.run);
  if (Math.abs(z - STEPS.west.at) < STEPS.west.half && west > 0 && west < STEPS.west.run) return tread(west, STEPS.west.run);
  for (const st of STAIRS) {
    const r = rampHeight(st, x, z);
    if (r === null || Math.abs(r - h) > .01) continue;
    const mid = (st.rect[0] + st.rect[2]) / 2, wide = st.rect[2] - st.rect[0];
    return floorY(st.floor) + flightTop(Math.min(FLIGHT_STEPS - 1, Math.floor((r - floorY(st.floor)) / STOREY * FLIGHT_STEPS))) + (Math.abs(x - mid) < wide * .275 ? .024 : 0);
  }
  return h;
}

/** `hover` is where flying to the place ends and what it looks at, for places that a spot straight behind them does not show well (fly.ts). */
export type Place = { hover?: { from: [number, number, number]; at: [number, number, number] }; upper?: boolean; floor?: number; pitch?: number; id: string; label: string; position: [number, number]; yaw: number; description?: string };
/** Viewing spots that belong to a picture; quick travel arrives a little further back (see the end of this file). */
const framed: Place["position"][] = [];
const frameView = (room: string, index = 0, upper = false): Pick<Place, "position" | "yaw" | "upper" | "floor"> => {
  const f = FRAMES.filter((fr) => fr.room === room)[index];
  framed.push(f.view);
  return { position: f.view, yaw: f.yaw, floor: floorY(f.floor), upper: upper || f.floor > 0 };
};
/** Quick-travel spots. yaw is the camera heading in radians (0 = looking north). `floor` is the floor height in metres. */
export const PLACES: Place[] = [
  { id: "entrance", label: "Mansion entrance", position: [0, 88], yaw: 0 },
  { id: "museum", label: "Entrance hall", position: [0, -8.6], yaw: 0, floor: FLOOR_BASE, description: "Marble foyer with the front doors behind you" },
  { id: "hall", label: "Grand Hall of Mirrors", position: [0, -18.4], yaw: 0, floor: FLOOR_BASE, description: "Double-height hall, chandeliers and mirrors" },
  { id: "rotunda", label: "Rotunda & double staircase", position: [0, -36.6], yaw: 0, floor: FLOOR_BASE, description: "Under the green dome; stairs climb to three floors" },
  { id: "gallery-w", label: "West gallery", ...frameView("gallery-w1"), description: "Professional projects" },
  { id: "gallery-e", label: "East gallery", ...frameView("gallery-e1"), description: "Full-stack builds" },
  { id: "theatre", label: "Video theatre", position: [27.6, -9.3], yaw: -1.26, floor: FLOOR_BASE, description: "Take a seat in front of the big screen" },
  { id: "library", label: "Library", position: [-30, -10], yaw: 0, floor: FLOOR_BASE },
  { id: "conservatory", label: "Conservatory", position: [-34, -38], yaw: 0.2, floor: FLOOR_BASE, description: "Garden door to the Skills Garden" },
  { id: "guestbook", label: "Guestbook lounge", ...frameView("lounge"), description: "Leave a note for Arvind" },
  { id: "study", label: "Study & résumé", ...frameView("study"), description: "Framed résumé" },
  { id: "art-salon", label: "Art salon · Van Gogh", ...frameView("art-salon"), description: "Two Poplars in the Alpilles" },
  { id: "terrace", label: "Portico terrace", position: [0, -3.4], yaw: Math.PI, floor: floorY(1), upper: true, description: "Balcony behind the columns" },
  { id: "timeline", label: "Timeline corridor", ...frameView("timeline", 1), description: "The journey in four steps" },
  { id: "skills-room", label: "Skills room", ...frameView("skills", 1) },
  { id: "experiments", label: "Experiments gallery", ...frameView("experiments", 1), description: "EDEN, Wild Trails and Mood Clock" },
  { id: "ai-tools", label: "AI tools room", ...frameView("ai-tools", 0), description: "Interview Coach and OpenFlow" },
  { id: "apps", label: "Apps gallery", ...frameView("apps", 0), description: "StudioFlow, NexaDesk and SnowDesk" },
  { id: "sky-lounge", label: "Sky lounge", position: [0, -7.4], yaw: 0, floor: floorY(2), upper: true, description: "Top floor, above the portico" },
  { id: "rooftop", label: "Rooftop terrace", position: [0, -9], yaw: Math.PI, floor: ROOF.y, upper: true, description: "The whole city from above the front doors" },
  { id: "wardrobe", label: "Master bedroom & wardrobe", position: WARDROBE.view, yaw: WARDROBE.yaw, floor: WARDROBE.floor, upper: true, description: "Change what your character wears" },
  { id: "long-gallery", label: "Long gallery", position: [0, -17.5], yaw: 0, floor: floorY(2), upper: true },
  { id: "dock", label: "Arrival dock", position: [0, 270], yaw: 0 },
  { id: "clock", label: "Clock tower · live local time", position: [-8, 47], yaw: -1.244, pitch: .2, description: "Shows your own local time" },
  { id: "plaza", label: "Fountain plaza", position: [11, 43], yaw: 0.7, description: "Three-tier fountain in front of the mansion" },
  { id: "park", label: "Pond park", position: [-56, 6], yaw: 0.9, hover: { from: [-52, 20, -14], at: [-84, 0, -16] }, description: "Benches and reeds round the pond, with deer beyond" },
  { id: "pavilion", label: "Experiments pavilion", position: [62, 16], yaw: 0, hover: { from: [84, 12, -6], at: [62, 3, -22] } },
  { id: "city", label: "City district", position: [60, 124], yaw: -0.93, hover: { from: [70, 16, 112], at: [110, 10, 90] }, description: "Ring road traffic and the city skyline" },
  { id: "beach", label: "Beach & pier", position: [0, 226], yaw: Math.PI, description: "Sand on both sides, and the pier with the contact booth" },
  { id: "projects", label: "Project Avenue", position: [9.2, 70], yaw: 2.67, hover: { from: [0, 12, 68], at: [0, 2, 102] }, description: "A display for every project along the avenue" },
  { id: "makers", label: "Maker Street", position: [12, MAKER_STREET.z], yaw: -Math.PI / 2, description: "Eight shops, one for each experiment, and a café" },
  { id: "quarter", label: "Lantern Quarter", position: [-13, QUARTER.street.z], yaw: Math.PI / 2, hover: { from: [-10, 14, QUARTER.street.z], at: [-60, 2, QUARTER.street.z] }, description: "Old town: narrow alleys with a clockmaker, a bookshop and more to find" },
  { id: "skills", label: "Skills Garden", position: [0, -58], yaw: 0, hover: { from: [0, 9, -55], at: [0, 1.4, -78] }, description: "One glowing pillar per skill group" },
  { id: "journey", label: "Journey Walk", position: [-72, -47], yaw: 0, hover: { from: [-72, 6, -47], at: [-72, 2, -73] }, description: "Career milestones along a lantern path" },
  { id: "contact", label: "Contact Pier", position: [0, 284], yaw: Math.PI, description: "Email, résumé and socials at the end of the pier" },
  { id: "lighthouse", label: "Lighthouse Point", position: [118, 139], yaw: -2.42, hover: { from: [122, 10, 146], at: [LIGHTHOUSE.x, 15, LIGHTHOUSE.z] }, description: "Striped lighthouse with a rotating beam" },
  { id: "aviation", label: "Aviation lawn", position: [65, 68], yaw: -.72, hover: { from: [72, 6, 70], at: [80, 2, 54] }, description: "A helicopter and a vintage plane. Press E beside one to see the island from the air" },
  { id: "sculpture", label: "Sculpture grove", position: [-77, 75], yaw: 0, hover: { from: [-77, 6, 78], at: [-77, 2, 60] }, description: "Creatures among trees" },
  { id: "architecture", label: "Architecture garden", position: [64, -68], yaw: 0, hover: { from: [64, 9, -64], at: [64, 1, -86] }, description: "Downloaded gallery house and loft displays" },
  // Beside the gap in the deck's west rail, looking east at the drum and its dome (observatory.ts DECK and OBSERVATORY).
  { id: "observatory", label: "Hilltop observatory", position: [SUMMIT.x - 3.5, SUMMIT.z - 5.2], yaw: -Math.PI / 2, pitch: .1, description: "A dome that opens after dark, a telescope and a deck over the whole island. Drive up or walk the lantern trail" },
  { id: "coast", label: "Tropical coast", position: [-30, 240], yaw: 2.45, description: "Beach grasses, water and the tropical island" },
];

export type Box = { minX: number; maxX: number; minZ: number; maxZ: number };
export const box = (x: number, z: number, width: number, depth: number): Box => ({
  minX: x - width / 2, maxX: x + width / 2, minZ: z - depth / 2, maxZ: z + depth / 2,
});

/** Seeded random so the city looks the same on every visit. */
export function random(seed: number) {
  let value = seed;
  return () => {
    value = (value * 16807) % 2147483647;
    return (value - 1) / 2147483646;
  };
}

/** Closed rounded-rectangle path used for the ring road lanes. */
export function ringCurve(offset: number) {
  const hw = RING.halfWidth + offset;
  const hd = RING.halfDepth + offset;
  const r = RING.corner + offset;
  const points: Vector3[] = [];
  const corners: [number, number, number][] = [
    [hw - r, -hd + r, -Math.PI / 2], [hw - r, hd - r, 0], [-hw + r, hd - r, Math.PI / 2], [-hw + r, -hd + r, Math.PI],
  ];
  for (const [cx, cz, start] of corners) {
    for (let step = 0; step <= 6; step++) {
      const angle = start + (step / 6) * (Math.PI / 2);
      points.push(new Vector3(cx + Math.cos(angle) * r, 0, cz + Math.sin(angle) * r));
    }
  }
  return new CatmullRomCurve3(points, true, "centripetal");
}

/** Half-width of the planted ring-road median, and |x| where it opens for the avenue junction (z > 0). */
export const MEDIAN = { half: 0.65, gap: 8 } as const;
/**
 * Openings in the median where a car may turn round (painted with an arrow, and marked on the map): one opposite the foot of the hill
 * road, which is also the way across to it, and one on each side of the island. `half` is half the opening along the road.
 */
export const U_TURNS: readonly { id: string; label: string; x: number; z: number; half: number }[] = [
  { id: "hill", label: "Turn for the hill road", x: -51.4, z: -RING.halfDepth, half: 8 },
  { id: "east", label: "U-turn, east side", x: RING.halfWidth, z: -14, half: 6.5 },
  { id: "west", label: "U-turn, west side", x: -RING.halfWidth, z: 22, half: 6.5 },
];
/** Whether the median is open at a point of the ring's middle line; `pad` widens the opening (m). */
export const medianOpen = (x: number, z: number, pad = 0) => (z > 0 && Math.abs(x) < MEDIAN.gap + pad)
  || U_TURNS.some((u) => Math.abs(x - u.x) < 12 && Math.abs(z - u.z) < 12 && Math.hypot(x - u.x, z - u.z) < u.half + pad);
/** The divider's lamps keep this far from its openings (m). */
export const MEDIAN_LAMP = 3;

/** The ring's middle line as it is drawn: the curve bows out by up to a metre between the corners. */
let middle: { x: number; z: number }[] | null = null;
const CELL = 4, cells = new Map<number, number[]>(), cellOf = (x: number, z: number) => Math.floor(x / CELL + 500) * 1000 + Math.floor(z / CELL + 500);
/** The nearest point of the drawn middle line and the signed distance to it (negative inside the ring), for points within 14 m of it. */
export function ringMiddle(x: number, z: number) {
  const line = (middle ??= ringCurve(0).getSpacedPoints(360).slice(0, 360).map((p) => ({ x: p.x, z: p.z }))), n = line.length, key = cellOf(x, z);
  let near = cells.get(key);
  if (!near) {
    // The stretches that can be the nearest to some point of this cell.
    const cx = (Math.floor(x / CELL) + .5) * CELL, cz = (Math.floor(z / CELL) + .5) * CELL, far = line.map((p) => Math.hypot(p.x - cx, p.z - cz)), least = Math.min(...far);
    cells.set(key, near = far.flatMap((d, i) => (d < least + CELL * 1.5 + 2.6 ? [i, (i + n - 1) % n] : [])).filter((i, k, all) => all.indexOf(i) === k));
  }
  let best = { x, z, d: Infinity };
  for (const i of near) {
    const a = line[i], b = line[(i + 1) % n], dx = b.x - a.x, dz = b.z - a.z, t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz)));
    const px = a.x + dx * t, pz = a.z + dz * t, d = Math.hypot(x - px, z - pz);
    if (d < Math.abs(best.d)) best = { x: px, z: pz, d: dx * (z - pz) - dz * (x - px) < 0 ? d : -d };
  }
  return best;
}
/** Signed distance to the ring-road centre line: negative inside the ring. */
export function ringDistance(x: number, z: number) {
  const qx = Math.abs(x) - (RING.halfWidth - RING.corner), qz = Math.abs(z) - (RING.halfDepth - RING.corner);
  const rough = Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qz), 0) - RING.corner;
  return Math.abs(rough) > 13 ? rough : ringMiddle(x, z).d;
}

type Building = { x: number; z: number; width: number; depth: number; height: number; color: string; /** The size of the lot's first block: a terrace stands there now. */ was?: { width: number; depth: number; height: number }; /** Set for the blocks of more-blocks.ts; the others draw lots for their shape (city-forms.ts). */ more?: MoreBlock };

/** Procedural city blocks east and west of the ring road. */
export const BUILDINGS: Building[] = (() => {
  const next = random(42);
  const palette = ["#d8d2c4", "#c9d3d8", "#b9c2c9", "#e3dccd", "#9fb0ba", "#cfc6b5"];
  const list: Building[] = [];
  for (const side of [-1, 1]) {
    for (let gx = 0; gx < 4; gx++) {
      for (let gz = 0; gz < 9; gz++) {
        const x = side * (150 + gx * 26);
        const z = -104 + gz * 26;
        if (Math.hypot(x, z) > ISLAND_RADIUS - 22) continue;
        if (side === 1 && gx === 0 && gz >= 3 && gz <= 5) continue; // landmark lots
        if (side === -1 && gx === 0 && gz >= 3 && gz <= 5) continue;
        if (next() < 0.12) continue;
        const width = 14 + next() * 6;
        const depth = 14 + next() * 6;
        const near = 1 - Math.hypot(x, z) / ISLAND_RADIUS;
        const height = 10 + next() * 26 + near * 40, color = palette[Math.floor(next() * palette.length)];
        if (terraceLot(x, z)) {
          const row = TERRACES.find((t) => t.z === z && t.side === side)!;
          list.push({ x, z, width: DEEP, depth: HOUSE.width * HOUSE.perLot, height: Math.max(...row.houses.map(houseHeight)), color, was: { width, depth, height } });
        } else list.push({ x, z, width, depth, height, color });
      }
    }
  }
  // The row north of the ring road and the blocks of more-blocks.ts come last, so that the blocks before it keep their looks.
  for (const row of NORTH_ROWS) {
    const size = { width: HOUSE.width * HOUSE.perLot, depth: DEEP, height: Math.max(...row.houses.map(houseHeight)) };
    list.push({ x: row.z, z: NORTH_FRONT + DEEP / 2, ...size, color: palette[0], was: size });
  }
  for (const more of MORE_BLOCKS) list.push({ x: more.x, z: more.z, width: more.width, depth: more.depth, height: more.height, color: palette[0], more });
  return list;
})();

/** Landmark models placed on reserved lots: [x, z, rotationY, footprint]. */
export const LANDMARKS = {
  store: { x: -162, z: -12, rotation: Math.PI / 2 },
  tower: { x: 162, z: -16, rotation: -Math.PI / 2, height: 42 },
  simple: { x: 160, z: 30, rotation: -Math.PI / 2, height: 38 },
  office: { x: -160, z: 34, rotation: Math.PI / 2, length: 26 },
} as const;

/** Park benches the visitors sit on: centre and the direction a sitter faces (0 faces +z). Drawn by people.tsx. */
export const BENCH_SPOTS = [
  { x: -17, z: 21, facing: Math.atan2(17, 9) }, { x: 17, z: 21, facing: Math.atan2(-17, 9) },
  { x: -17, z: 47, facing: Math.atan2(17, -17) }, { x: 17, z: 47, facing: Math.atan2(-17, -17) },
  { x: -10.2, z: 84, facing: Math.PI / 2 },
];
/** The bus shelter behind the pavement south of the ring road, open towards the road (bus-stop.tsx). `sign`: the pole, metres to its left. */
export const BUS_STOP = { x: 50, z: 123.8, facing: Math.PI, width: 4, depth: 1.5, height: 2.45, sign: 3 } as const;
/** Its solid parts: the back wall with the bench, the two glass sides, and the pole of the sign. */
export const BUS_STOP_BOXES: Box[] = (() => {
  const { x, z, width: w, depth: d, sign } = BUS_STOP;
  return [box(x, z + d / 2 - .29, w + .08, .66), box(x - w / 2, z, .1, d + .08), box(x + w / 2, z, .1, d + .08), box(x - sign, z - d / 2, .12, .12)];
})();
/** Where one sits on its bench. */
export const BUS_STOP_SEATS = [-1.1, 0, 1.1].map((dx) => ({ x: BUS_STOP.x + dx, z: BUS_STOP.z + BUS_STOP.depth / 2 - .34, facing: BUS_STOP.facing }));
/** Street benches and stone planters along Project Avenue (drawn in city.tsx StreetFurniture at x = +-12). */
const STREET_FURNITURE_Z = [72, 88, 138, 160, 182, 204, 244];
const STREET_FURNITURE: Box[] = [-1, 1].flatMap((side) => STREET_FURNITURE_Z.flatMap((z) => [box(side * 12.25, z, 1.2, 2.8), box(side * 12, z - 4 * side, 2.1, 3.4)]));

/** Portico columns: x of each, all on z = -1.8. The widest gap frames the front doors. */
export const PORTICO = [-15, -11.9, -5.2, 5.2, 11.9, 15] as const;
/** The columned pavilions at both ends of the front: columns at plus and minus each x, all on `z`, under a balcony. */
export const LOGGIA = { x: [36, 42, 47.4], z: -3.4, radius: .72, from: 34.9, to: 48.5 } as const;
/** The fir on the plaza (dressed at Christmas) and the two planters in front of the steps, drawn in festive.tsx. */
export const FESTIVE_TREE = { x: 15, z: 18.5, radius: 2.5 } as const;
/** Christmas market huts on the lawn beside the plaza, open side to the fountain (festive-market.tsx, in season only). */
export const MARKET_HUTS = [94, 107, 120].map((degrees) => { const a = degrees * Math.PI / 180, r = PLAZA.radius + 3.4; return { x: PLAZA.x + Math.sin(a) * r, z: PLAZA.z + Math.cos(a) * r, facing: a + Math.PI }; });
/** What stops a visitor at each hut. */
export const MARKET_WALLS = MARKET_HUTS.map(({ x, z }) => ({ x, z, radius: 1.95 }));
export const PLANTERS = [{ x: -13.4, z: 11.2, radius: 1.05 }, { x: 13.4, z: 11.2, radius: 1.05 }] as const;
/** Powder pattern on the paving before the front steps at some festivals (season-decor.tsx). Flat: people walk over it. */
export const RANGOLI = { x: 0, z: 15.6, radius: 2.4 } as const;
/** The estate gate across the avenue (drawn in gate.tsx): two piers a side with a path between them, then a fence. */
export const GATE = { z: 65, piers: [-13, -6.6, 6.6, 13], fenceTo: 36 } as const;

/** Water: a body wades the pond's shallows and is stopped where its deep middle begins, as the sea stops waders at WADE_RADIUS. */
export const POND_DEEP = { x: POND.x, z: POND.z, radius: POND.radius - 6 } as const;
/** z of the street lamps on both sides of the avenue: none in the junction or where the coast road crosses. */
export const AVENUE_LAMPS = [66, 86, 126, 146, 166, 186, 206] as const;
/** Pole of a street lamp: the housing is wider but out of reach. */
const POLE = .13;
/** Crossing signals at the zebra (env-roads AvenueSignals): z of the poles. */
export const SIGNAL_POLES = [CROSSING.stopNorth - 1.2, CROSSING.stopSouth + 1.2].flatMap((z) => [-CROSSING.poles, CROSSING.poles].map((x) => ({ x, z })));
/** Circles that fill a rotated rectangle's outline, for things a box would fatten at the corners (a bench, a kiosk, a display base). */
function outline(x: number, z: number, width: number, depth: number, rotation: number, radius: number) {
  const c = Math.cos(rotation), s = Math.sin(rotation), out: { x: number; z: number; radius: number }[] = [];
  const hw = Math.max(0, width / 2 - radius), hd = Math.max(0, depth / 2 - radius);
  const at = (lx: number, lz: number) => out.push({ x: x + lx * c + lz * s, z: z - lx * s + lz * c, radius });
  const nx = Math.max(1, Math.ceil(hw * 2 / (radius * 1.5))), nz = Math.max(1, Math.ceil(hd * 2 / (radius * 1.5)));
  for (let i = 0; i <= nx; i++) { const lx = -hw + hw * 2 * i / nx; at(lx, -hd); if (hd > 0) at(lx, hd); }
  for (let j = 1; j < nz; j++) { const lz = -hd + hd * 2 * j / nz; at(-hw, lz); at(hw, lz); }
  return out;
}

/** z of the two signposts beside the avenue, at x 11.5. */
export const SIGNPOSTS = [219, 124.6] as const;
export const OBSTACLES: Box[] = [
  ...rails,
  ...QUARTER_BOXES,
  ...HILL_BOXES, // the observatory deck's rails and benches (observatory.ts)
  ...ENTRANCE_HEDGES, // the clipped hedges behind the estate fence (entrance-avenue.ts)
  ...SIGNPOSTS.map(z=>box(11.5,z,.25,.25)), // signposts (museum.tsx)
  box(42, 30, 6.4, 6.4), // clock tower
  ...SHOPS.map((s) => box(s.x, s.z + (s.rotation ? 1 : -1) * SHOP.depth / 2, SHOP.width + .4, SHOP.depth + .4)),
  box(CAFE_KIOSK.x, CAFE_KIOSK.z, CAFE_KIOSK.depth, CAFE_KIOSK.width),
  ...[-1, 1].map((side) => box(MAKER_STREET.gate, MAKER_STREET.z + side * (MAKER_STREET.halfWidth - .4), .7, .7)), // street gate
  // Plinth edges: the stone rail along the edge (.5 thick, a post .7 square at each end), with gaps for the steps.
  box(-33.2, 2, 34.3, .5), box(33.2, 2, 34.3, .5),
  box(-29, -54, 42.7, .5), box(29, -54, 42.7, .5),
  box(50, -26, .5, 56.7), box(-50, -44, .5, 20.7), box(-50, -12, .5, 28.7),
  // Walls beside the front steps, the portico columns, and the piers and fence of the estate gate.
  ...[-1, 1].map((side) => box(side * (STEPS.front.half + .7), PLINTH.maxZ + STEPS.front.run / 2, 1.4, STEPS.front.run)),
  ...PORTICO.map((x) => box(x, -1.8, 1.9, 1.9)),
  ...LOGGIA.x.flatMap((x) => [-x, x].map((at) => box(at, LOGGIA.z, 1.6, 1.6))),
  ...GATE.piers.map((x) => box(x, GATE.z, 1.9, 1.9)),
  ...[-1, 1].map((side) => box(side * GATE.fenceTo, GATE.z, .8, .8)), // end post of each fence
  ...[-1, 1].map((side) => box(side * (AVENUE.width / 2 + .3), GATE.z - 3.1, .1, 4.4)), // the open leaves, folded back along the drive
  ...[-1, 1].map((side) => box(side * (GATE.piers[3] + GATE.fenceTo) / 2, GATE.z, GATE.fenceTo - GATE.piers[3], .3)),
  ...BUILDINGS.map((b) => box(b.x, b.z, b.width + .6, b.depth + .6)), // the ledge under the roof sticks out .25 to .45 well above head height
  ...[...YARDS, ...NORTH_YARDS].map((y) => box(y.x, y.z, y.w, y.d)), ...[...PIECES, ...STREET_PIECES, ...NORTH_PIECES].map((p) => box(p.x, p.z, ...pieceSize(p))), ...FENCES, // the town houses' steps and railings, and what stands on their pavement (terrace.ts)
  box(LANDMARKS.store.x - .9, LANDMARKS.store.z, 27.2, 45.6), // market hall and its stalls
  box(LANDMARKS.tower.x, LANDMARKS.tower.z, 30, 30),
  box(LANDMARKS.simple.x, LANDMARKS.simple.z, 18, 18),
  box(LANDMARKS.office.x, LANDMARKS.office.z, 22, 26),
  box(62, -22, 24, 22), // pavilion
  box(73, 49, 17, 12), // helicopter display
  box(92, 52, 14, 12), // vintage plane
  box(-76, 57, 9, 8), // sculpture display
  box(62, -86, 20, 17), // gallery house
  box(87, -85, 16, 15), // loft display
  ...SKILLS.pillars.map((p) => box(p.x, p.z, 2, 2)),
  box(SKILLS.x, SKILLS.z + 10, 6.4, 1), // skills sign
  ...JOURNEY.stops.map((x) => box(x, JOURNEY.z, 6.8, 0.8)),
  box(CONTACT_BOOTH.x, CONTACT_BOOTH.z - .05, 5, 2.7),
  ...STREET_FURNITURE,
  ...BUS_STOP_BOXES,
];
/** Ground-floor walls and furniture of the mansion join the outdoor obstacles for tools that want one list. */
export const ALL_GROUND_OBSTACLES: Box[] = [...OBSTACLES, ...COLLIDERS[0]];

/** Round things that never move. The navigation mesh is baked from these (nav-source.ts). */
export const FIXED_CIRCLES: readonly { x: number; z: number; radius: number }[] = [
  ...boulders,
  { x: BANYAN.x, z: BANYAN.z, radius: BANYAN.seat }, FESTIVE_TREE, ...PLANTERS, ...HILL_POSTS,
  { x: 14.5, z: 60.5, radius: .6 }, // the welcome sign inside the gate (visitor-count.ts VISITOR_SIGN, which imports this file)
  ...ENTRANCE_TRUNKS, // the pleached limes of the approach, outside and inside the gate (entrance-avenue.ts)
  // Beach loungers (terrain.tsx BeachFurniture): a seat 1.2 x 2.4 turned a quarter of a radian, its backrest reaching .4 behind it, and a parasol pole 2 m off.
  ...[-1, 1].flatMap((side) => [0, 1, 2].flatMap((i) => {
    const x = side * (18 + i * 12), z = 240 - i * 4, turn = .25 * side;
    return [...outline(x - Math.sin(turn) * .2, z - Math.cos(turn) * .2, 1.2, 2.8, turn, .6), { x: x + 2, z, radius: .12 }];
  })),
  ...[[-29, 48], [29, 48], [POND.x - 23, POND.z + 19], [20, 235]].map(([x, z]) => ({ x, z, radius: .4 })), // trunks (the trees add their own at their size; the one at -16, 215 stands in the quarter's clearing and is never drawn)
  POND_DEEP,
  // The cars parked along the kerbs.
  ...STANDING_CARS.flatMap((c) => outline(c.x, c.z, STREET_CARS[c.model].width, STREET_CARS[c.model].length, c.heading, .72)),
  // The old cars in the back streets.
  ...OLD_CARS.flatMap((c) => outline(c.x, c.z, sizeOf(c).width, sizeOf(c).length, c.heading, .72)),
  // The fountain basin (fountain.tsx: base radius 7.6), the lighthouse's base (places.tsx: radius 5.4 and .8 high) and the ticket pavilion.
  { x: PLAZA.x, z: PLAZA.z, radius: 7.8 }, { x: LIGHTHOUSE.x, z: LIGHTHOUSE.z, radius: 5.5 },
  ...outline(-20, 13, 4.4, 3.6, .35, .9),
  // The project displays: a base 8.4 x 2, turned a quarter and .6 (places.tsx kioskProps).
  ...PROJECT_SLOTS.flatMap((s) => outline(s.x, s.z, 8.4, 2, s.x < 0 ? Math.PI / 2 + .6 : -Math.PI / 2 - .6, 1)),
  // Park benches: 1.8 x .8, the long side across the way a sitter faces.
  ...BENCH_SPOTS.flatMap((b) => outline(b.x, b.z, 1.8, .8, b.facing, .42)),
  // Lamp posts: along the avenue (env-lamps StreetLamps), round the plaza, in the ring-road median, and the crossing signals.
  ...AVENUE_LAMPS.flatMap((z) => [-7.5, 7.5].map((x) => ({ x, z, radius: POLE }))),
  ...Array.from({ length: 10 }, (_, i) => ({ x: PLAZA.x + Math.cos(i / 10 * Math.PI * 2) * 29, z: PLAZA.z + Math.sin(i / 10 * Math.PI * 2) * 29, radius: POLE })),
  ...ringCurve(0).getSpacedPoints(360).slice(0, 360).flatMap((p, i) => i % 12 !== 0 || medianOpen(p.x, p.z, MEDIAN_LAMP) ? [] : [{ x: p.x, z: p.z, radius: POLE }]),
  ...SIGNAL_POLES.map((p) => ({ ...p, radius: .1 })),
  ...CAFE_TABLES.map(({ x, z }) => ({ x, z, radius: 1.15 })),
  ...[...MAKER_LAMPS, ...QUARTER_LAMPS].map(({ x, z }) => ({ x, z, radius: POLE })),
];
/** Everything round that stops a visitor just now: the trees and the Christmas huts add themselves while they are drawn. */
export const CIRCLE_OBSTACLES: { x: number; z: number; radius: number }[] = [...FIXED_CIRCLES];

/** Keep the visitor on the island, at most waist-deep in the sea (or on the pier; `reach` lets a swimmer go further) and outside every obstacle, using the colliders of their storey. */
/** `feet` is the height of somebody in the air: what is lower than that does not stop them. */
export function resolvePosition(x: number, z: number, radius = 0.45, previous: number = FLOOR_BASE, reach: number = WADE_RADIUS, feet = 0): [number, number] {
  const onPier = Math.abs(x - PIER.x) < PIER.width / 2 && z > PIER.from - 4 && z < PIER.to;
  if (!onPier) {
    const distance = Math.hypot(x, z);
    const limit = reach;
    if (distance > limit) { x = (x / distance) * limit; z = (z / distance) * limit; }
  }
  const near = x > -53 && x < 53 && z > -58 && z < 6;
  const push = (o: Box) => {
    if (feet > 0 && (LOW_TOPS.get(o) ?? Infinity) <= feet) return;
    if (x > o.minX - radius && x < o.maxX + radius && z > o.minZ - radius && z < o.maxZ + radius) {
      const pushes = [o.minX - radius - x, o.maxX + radius - x, o.minZ - radius - z, o.maxZ + radius - z];
      const smallest = pushes.reduce((best, value) => (Math.abs(value) < Math.abs(best) ? value : best));
      if (smallest === pushes[0] || smallest === pushes[1]) x += smallest; else z += smallest;
    }
  };
  for (const o of OBSTACLES) push(o);
  for (const o of WALKER_BARRIERS) push(o);
  if (near) { const set = COLLIDERS[storeyOf(previous)]; for (let pass = 0; pass < 2; pass++) for (const o of set) push(o); }
  for (const c of CIRCLE_OBSTACLES) {
    const dx = x - c.x;
    const dz = z - c.z;
    const distance = Math.hypot(dx, dz);
    if (distance < c.radius + radius) {
      const scale = (c.radius + radius) / (distance || 1);
      x = c.x + (distance ? dx * scale : c.radius + radius);
      z = c.z + dz * scale;
    }
  }
  return [x, z];
}

/** Low stone walls with a hedge on top, both sides of the avenue (drawn in env-roads). The zebra crossing, ring junction, Maker Street and the coast road stay open. */
export const AVENUE_WALL = {
  x: AVENUE.width / 2 + 2.35, width: 0.5,
  /** [side, from, to]: side -1 is west. */
  stretches: [
    [-1, AVENUE.from, 93.2], [-1, 123, QUARTER.street.z - 4.6], [-1, QUARTER.street.z + 4.6, COAST_GAP.from], [-1, COAST_GAP.to, AVENUE.to],
    [1, AVENUE.from, 93.2], [1, 123, MAKER_STREET.z - 5.4], [1, MAKER_STREET.z + 5.4, COAST_GAP.from], [1, COAST_GAP.to, AVENUE.to],
  ],
} as const;
/** The avenue's hedge wall and the pier rails stop a visitor too: both are drawn in full, and nobody can step through them. */
export const WALKER_BARRIERS: Box[] = [
  ...AVENUE_WALL.stretches.map(([side, from, to]) => box(side * AVENUE_WALL.x, (from + to) / 2, AVENUE_WALL.width, to - from)),
  // The pier's rails start where the avenue ends, so its last metres stay clear for a car in either lane (terrain.tsx Pier: rails at 2.9 each side).
  ...[-1, 1].map((side) => box(side * (PIER.width / 2 - .1), (AVENUE.to + PIER.to) / 2, .2, PIER.to - AVENUE.to)),
];
/** Things low enough to jump over, with the height the feet have to clear: the avenue's hedge wall and the planters beside its benches. */
export const LOW_TOPS: ReadonlyMap<Box, number> = new Map<Box, number>([
  ...WALKER_BARRIERS.slice(0, AVENUE_WALL.stretches.length).map((o): [Box, number] => [o, .95]),
  ...STREET_FURNITURE.filter((_, i) => i % 2 === 1).map((o): [Box, number] => [o, .95]),
]);
/** How near (m) a low thing must be for a jump to go over it. */
const VAULT_REACH = 1.5;
/**
 * The low thing ahead of somebody at (x, z) who faces (dx, dz): the height to clear, the way across it (straight over its narrow side)
 * and how far it is to the ground behind it. Null when there is none, or no room to land.
 */
export function vaultAhead(x: number, z: number, dx: number, dz: number, radius: number): { top: number; dx: number; dz: number; span: number } | null {
  for (const [o, top] of LOW_TOPS) {
    const w = o.maxX - o.minX, d = o.maxZ - o.minZ, px = Math.max(o.minX, Math.min(o.maxX, x)), pz = Math.max(o.minZ, Math.min(o.maxZ, z));
    if (Math.hypot(px - x, pz - z) > radius + VAULT_REACH) continue;
    const alongX = w <= d, sign = Math.sign(alongX ? (o.minX + o.maxX) / 2 - x : (o.minZ + o.maxZ) / 2 - z) || 1, ax = alongX ? sign : 0, az = alongX ? 0 : sign;
    // Facing it, and beside its long side.
    if (ax * dx + az * dz < .45 || (alongX ? z < o.minZ || z > o.maxZ : x < o.minX || x > o.maxX)) continue;
    const span = (alongX ? (sign > 0 ? o.maxX - x : x - o.minX) : (sign > 0 ? o.maxZ - z : z - o.minZ)) + radius + .08, lx = x + ax * span, lz = z + az * span, [rx, rz] = resolvePosition(lx, lz, radius, 0);
    if (Math.hypot(rx - lx, rz - lz) < .01) return { top, dx: ax, dz: az, span };
  }
  return null;
}
/** Ten lamps around the plaza (drawn in env-lamps). */
export const PLAZA_LAMPS = Array.from({ length: 10 }, (_, i) => {
  const angle = (i / 10) * Math.PI * 2;
  return { x: PLAZA.x + Math.cos(angle) * 29, z: PLAZA.z + Math.sin(angle) * 29, angle };
});
/** The rounded ends of the median at every opening. */
const medianEnds = () => [
  ...[-1, 1].map((side) => ({ x: side * (MEDIAN.gap + MEDIAN.half), z: RING.halfDepth })),
  ...U_TURNS.flatMap((u) => [-1, 1].map((side) => (Math.abs(u.x) === RING.halfWidth ? { x: u.x, z: u.z + side * (u.half + MEDIAN.half) } : { x: u.x + side * (u.half + MEDIAN.half), z: u.z }))),
].map((p) => { const line = ringMiddle(p.x, p.z); return { x: line.x, z: line.z, radius: MEDIAN.half }; });

/** Things only a car must not cross: a visitor may climb the steps and step over the low walls. */
const CAR_BOXES: Box[] = [
  ...AVENUE_WALL.stretches.map(([side, from, to]) => box(side * AVENUE_WALL.x, (from + to) / 2, AVENUE_WALL.width, to - from)),
  // The mansion plinth with its front, rear and west steps.
  { minX: PLINTH.minX, maxX: PLINTH.maxX, minZ: PLINTH.minZ, maxZ: PLINTH.maxZ },
  { minX: -STEPS.front.half, maxX: STEPS.front.half, minZ: 0, maxZ: PLINTH.maxZ + STEPS.front.run }, { minX: -STEPS.back.half, maxX: STEPS.back.half, minZ: PLINTH.minZ - STEPS.back.run, maxZ: -52 },
  { minX: PLINTH.minX - STEPS.west.run, maxX: -48, minZ: STEPS.west.at - STEPS.west.half, maxZ: STEPS.west.at + STEPS.west.half },
  // Pier rails.
  ...[-1, 1].map((side) => box(side * (PIER.width / 2 - 0.1), (AVENUE.to + PIER.to) / 2, 0.2, PIER.to - AVENUE.to)),
];
const CAR_POSTS: { x: number; z: number; radius: number }[] = [
  ...PLAZA_LAMPS.map(({ x, z }) => ({ x, z, radius: 0.15 })),
  ...SIGNAL_POLES.map((p) => ({ ...p, radius: 0.15 })), // crossing signals
  ...medianEnds(),
  ...HILL_CAR_POSTS, // reflector posts beside the hill road and round the car park at the top (hill-road.ts)
];

/** `resolvePosition` for a car, which is also stopped by walls, steps, posts, rails and the planted median. */
export function resolveCar(x: number, z: number, radius: number): [number, number] {
  [x, z] = resolvePosition(x, z, radius);
  // Visitors may wade, cars stay on dry sand and on the coast road, whose outer edge is 259 m out in the north.
  const out = Math.hypot(x, z), dry = BEACH_RADIUS - 2.6;
  if (out > dry && !(Math.abs(x - PIER.x) < PIER.width / 2 && z > PIER.from - 4 && z < PIER.to)) { x *= dry / out; z *= dry / out; }
  for (const o of CAR_BOXES) {
    const left = x - (o.minX - radius), right = o.maxX + radius - x, back = z - (o.minZ - radius), front = o.maxZ + radius - z;
    const least = Math.min(left, right, back, front);
    if (least <= 0) continue;
    if (least === left) x -= left; else if (least === right) x += right; else if (least === back) z -= back; else z += front;
  }
  for (const c of CAR_POSTS) {
    const dx = x - c.x, dz = z - c.z, distance = Math.hypot(dx, dz) || 1e-6;
    if (distance < c.radius + radius) { const scale = (c.radius + radius) / distance; x = c.x + dx * scale; z = c.z + dz * scale; }
  }
  const d = ringDistance(x, z), reach = MEDIAN.half + radius;
  if (Math.abs(d) < reach && !medianOpen(x, z, MEDIAN.half)) {
    const e = 0.01;
    const gx = ringDistance(x + e, z) - ringDistance(x - e, z), gz = ringDistance(x, z + e) - ringDistance(x, z - e);
    const push = ((d < 0 ? -reach : reach) - d) / (Math.hypot(gx, gz) || 1);
    x += gx * push; z += gz * push;
  }
  return [x, z];
}

// Arrive far enough back to see the whole picture and its label.
for (const place of PLACES) {
  if (!framed.includes(place.position)) continue;
  const back = 2.2;
  place.position = resolvePosition(place.position[0] + Math.sin(place.yaw) * back, place.position[1] + Math.cos(place.yaw) * back, 0.45, place.floor);
}
