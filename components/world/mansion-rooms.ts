/**
 * THE MANSION REGISTRY. Everything inside the building is derived from this file:
 * walls, doors, colliders, signs, lights, the minimap outline, travel points and viewing spots.
 * Geometry code never needs to change when you add to it.
 *
 * Coordinates are metres. North is -z. A room is `bounds: [minX, minZ, maxX, maxZ]` (wall centre lines).
 * `floor` is 0, 1 or 2 (storey height 7 m); `storeys: 2` makes a double-height room.
 *
 * ADD A ROOM
 *   Copy the "empty-e2" entry, give it a new `id`, `name`, `floor` and `bounds`. Bounds must touch
 *   a neighbour on one side (shared edge) and must not overlap other rooms on the same floor.
 *   List `doors: [{ to: "other-room-id" }]` for each neighbour you want a doorway to (at the middle of the
 *   shared wall; `at` shifts it along the wall, `w` sets the width). Use `{ to: "out", edge: "n" }` for an
 *   outside door. Rooms that are inside a taller room (landings) use `parent` and `open`.
 *   Run `npx playwright test tests/museum.spec.ts`: it checks overlaps, doors and that every room is reachable.
 *
 * ADD A PICTURE OR PROJECT
 *   Add to the room's `exhibits`: { kind: "project", slug: "...", wall: "w", at: -4 }.
 *   `wall` is the room edge (n, s, e, w). `at` is metres along that wall from its middle, positive to the
 *   viewer's right. kinds: project / experiment (slug from content/projects), image (src, title), model, screen,
 *   board (text lines), guide (what is on each floor), guestbook, skill / journey (index from content/profile), contact, resume.
 *
 * ROOM LABELS
 *   Door signs, floor guides and the on-screen label describe a room by counting its exhibits (mansion-guide.ts).
 *   Set `blurb` only to replace that line.
 *
 * ADD AN OBJECT ON A PEDESTAL
 *   Describe it in mansion-objects.ts, then add `pedestals: [{ object: "laptop", at: [dx, dz] }]` to a room.
 *
 * ADD A GLB
 *   1) Put the raw file in assets-src/models/. 2) `node_modules/.bin/gltf-transform optimize in.glb
 *   public/models/mansion/name-v2.glb --compress meshopt --texture-compress webp --texture-size 1024`.
 *   3) Credit it in public/models/mansion/CREDITS.md. 4) Either add it to PROPS below (furniture, placed with
 *   `props: [{ m: "name", at: [dx, dz] }]` relative to the room centre) or use an exhibit
 *   { kind: "model", glb: "/models/mansion/name-v2.glb", wall, at, w, h, title }.
 */
import { experiments, projects } from "@/content/projects/projects";
import { profile } from "@/content/profile";
import type { ObjectKey } from "./mansion-objects";

export type Edge = "n" | "s" | "e" | "w";
export const FLOOR_BASE = 1.5;
export const STOREY = 7;
export const floorY = (k: number) => FLOOR_BASE + STOREY * k;

export type Theme =
  | "foyer" | "hall" | "rotunda" | "gallery" | "library" | "salon" | "bedroom" | "dining" | "music"
  | "study" | "conservatory" | "theatre" | "lounge" | "corridor" | "empty" | "terrace" | "landing";

export type Door = { to: string; edge?: Edge; at?: number; w?: number; kind?: "arch" | "double" | "garden" | "front" };

type Place = { wall: Edge; at: number; w?: number; h?: number; y?: number };
export type Exhibit = Place & (
  | { kind: "project"; slug: string }
  | { kind: "experiment"; slug: string }
  | { kind: "image"; src: string; title: string; caption?: string }
  | { kind: "painting"; src: string; title: string; artist: string }
  | { kind: "model"; glb: string; title: string; caption?: string }
  | { kind: "screen"; title: string; caption?: string }
  | { kind: "board"; lines: [string, number?][]; accent?: string }
  | { kind: "guide" }
  | { kind: "guestbook" }
  | { kind: "skill"; index: number }
  | { kind: "journey"; index: number }
  | { kind: "contact" }
  | { kind: "resume" }
);

export type Prop = { m: PropKey; at: [number, number]; r?: number; s?: number; y?: number };

export type Room = {
  id: string; name: string; floor: number; bounds: [number, number, number, number];
  theme: Theme; storeys?: number; doors?: Door[]; exhibits?: Exhibit[]; props?: Prop[];
  /** Objects to inspect, in metres from the room centre. See mansion-objects.ts. */
  pedestals?: { object: ObjectKey; at: [number, number] }[];
  /** Landing or balcony that sits inside a taller room: no walls of its own. */
  parent?: string; open?: boolean; rails?: Edge[]; empty?: boolean; blurb?: string;
};

export type Stair = { id: string; floor: number; rect: [number, number, number, number]; dir: Edge; room: string };

export const PROPS = {
  sofa: { file: "Sofa_01", h: 0.95 }, armchair: { file: "ArmChair_01", h: 1.0 }, chair: { file: "dining_chair_02", h: 0.95 },
  table: { file: "dining_table", len: 3.4 }, coffee: { file: "CoffeeTable_01", h: 0.5 }, console: { file: "ClassicConsole_01", h: 0.95 },
  shelf: { file: "Shelf_01", h: 2.3 }, chandelier: { file: "Chandelier_01", h: 1.8, hang: true }, chandelier2: { file: "Chandelier_03", h: 2.2, hang: true },
  vase: { file: "ceramic_vase_01", h: 0.6 }, brass: { file: "brass_vase_01", h: 0.55 }, plant: { file: "potted_plant_01", h: 1.5 },
  plant2: { file: "potted_plant_02", h: 1.3 }, bust: { file: "marble_bust_01", h: 0.75 }, clock: { file: "vintage_grandfather_clock_01", h: 2.4 },
  bed: { file: "GothicBed_01", len: 2.6 }, nightstand: { file: "ClassicNightstand_01", h: 0.65 }, ottoman: { file: "Ottoman_01", h: 0.45 },
  bookcase: { file: "", h: 5.6, proc: true }, cabinet: { file: "vintage_cabinet_01", h: 1.6 }, lamp: { file: "modern_ceiling_lamp_01", h: 0.7, hang: true },
} as const;
export type PropKey = keyof typeof PROPS;
const V3 = new Set(["potted_plant_01", "potted_plant_02", "Chandelier_03", "Chandelier_01", "CoffeeTable_01", "dining_chair_02"]);
export const propUrl = (key: PropKey) => `/models/mansion/${PROPS[key].file}-${V3.has(PROPS[key].file) ? "v3" : "v2"}.glb`;

/** Visual themes: surfaces and light colour for each room type. */
export const THEMES: Record<Theme, { floor: "marble" | "parquet" | "wood" | "carpet"; wall: string; trim: string; accent: string; light: string; rug?: string }> = {
  foyer: { floor: "marble", wall: "#f1e8d6", trim: "#fff8e8", accent: "#1f5a4d", light: "#ffe4b0" },
  hall: { floor: "marble", wall: "#f4ecdc", trim: "#fff9ea", accent: "#c9a45c", light: "#ffe2a8", rug: "#8b2e2e" },
  rotunda: { floor: "marble", wall: "#efe6d2", trim: "#fff8e4", accent: "#1f5a4d", light: "#ffe0a0" },
  gallery: { floor: "parquet", wall: "#efe7d8", trim: "#fff9ec", accent: "#1f5a4d", light: "#ffe6b8" },
  library: { floor: "parquet", wall: "#d8cdb6", trim: "#6b4a2d", accent: "#7a3b2a", light: "#ffd9a0", rug: "#6f2f35" },
  salon: { floor: "parquet", wall: "#e7dcc6", trim: "#fff4dc", accent: "#b88a4a", light: "#ffe2ab", rug: "#2f4d58" },
  bedroom: { floor: "wood", wall: "#e6dccf", trim: "#fff6e6", accent: "#86a08b", light: "#ffe0b0", rug: "#8a6f58" },
  dining: { floor: "parquet", wall: "#e9dcc0", trim: "#fff4d8", accent: "#7a2f2f", light: "#ffdba2", rug: "#5a2a2a" },
  music: { floor: "parquet", wall: "#dfd3dc", trim: "#fff6ee", accent: "#6a4a7a", light: "#ffe0b6", rug: "#47355a" },
  study: { floor: "wood", wall: "#cdbd9c", trim: "#5d4129", accent: "#3b5a44", light: "#ffd79c", rug: "#35503d" },
  conservatory: { floor: "marble", wall: "#eef0e2", trim: "#fdfbf0", accent: "#3f7a52", light: "#fff0c4" },
  theatre: { floor: "carpet", wall: "#5a2330", trim: "#d9b46a", accent: "#d9b46a", light: "#ffd9a0", rug: "#6a1f2a" },
  lounge: { floor: "parquet", wall: "#ebe1cc", trim: "#fff6e2", accent: "#2f6a5b", light: "#ffe1ac", rug: "#35505a" },
  corridor: { floor: "parquet", wall: "#f0e8d8", trim: "#fff8ea", accent: "#c9a45c", light: "#ffe4b4" },
  empty: { floor: "wood", wall: "#f0ebe0", trim: "#fffaf0", accent: "#9a9a8a", light: "#fff0d0" },
  terrace: { floor: "marble", wall: "#f2ead8", trim: "#fff8e8", accent: "#c9a45c", light: "#ffe8bc" },
  landing: { floor: "marble", wall: "#efe6d2", trim: "#fff8e4", accent: "#c9a45c", light: "#ffe0a0" },
};

const exp = (slug: string) => experiments.find((e) => e.slug === slug) ? slug : experiments[0].slug;
const emptyBoard = (name: string, at: number): Exhibit => ({ kind: "board", wall: "n", at, w: 5, h: 1.6, y: 2.4, lines: [["SPACE FOR NEW WORK", 50], [name, 28]], accent: "#c9a45c" });
/** Public-domain painting (Met Open Access, CC0). `ratio` = width / height of the image. */
const ART = {
  wheat: ["wheat-field-cypresses", 1.256, "Wheat Field with Cypresses", "Vincent van Gogh"], berceuse: ["la-berceuse", 0.795, "La Berceuse", "Vincent van Gogh"],
  wave: ["great-wave", 1.49, "Under the Wave off Kanagawa", "Katsushika Hokusai"], paulin: ["madame-paulin", 1.23, "Woman Seated beside a Vase of Flowers", "Edgar Degas"],
  dance: ["dance-class", 0.928, "The Dance Class", "Edgar Degas"], harvest: ["harvesters", 1.36, "The Harvesters", "Pieter Bruegel the Elder"],
  roulin: ["madame-roulin", 0.803, "Madame Roulin and Her Baby", "Vincent van Gogh"], monet: ["monet-family-garden", 1.59, "The Monet Family in Their Garden", "Edouard Manet"],
} as const;
const art = (k: keyof typeof ART, wall: Edge, at: number, h = 2.2): Exhibit => {
  const [file, ratio, title, artist] = ART[k];
  return { kind: "painting", src: `/textures/mansion/art/${file}-v1.webp`, title, artist, wall, at, w: Math.round(h * ratio * 10) / 10, h, y: 3.2 };
};
const pr = (i: number) => projects[i]?.slug ?? projects[0].slug;

export const ROOMS: Room[] = [
  /* ------------------------------ ground floor ------------------------------ */
  { id: "vestibule", name: "Entrance Hall", floor: 0, bounds: [-12, -16, 12, -6], theme: "foyer",
    doors: [{ to: "out", edge: "s", w: 4.6, kind: "front" }, { to: "hall", w: 5.2, kind: "arch" }, { to: "lounge" }, { to: "reception" }],
    exhibits: [
      { kind: "board", wall: "n", at: -7.5, w: 5, h: 2.5, y: 2.6, lines: [["WELCOME", 56], [`${profile.shortName} · Portfolio Mansion`, 28], ["Walk up to any frame and press E", 24]] },
      { kind: "contact", wall: "n", at: 7.5, w: 5, h: 2.5, y: 2.6 },
    ],
    props: [{ m: "console", at: [-8.8, -0.8], r: 90 }, { m: "console", at: [8.8, -0.8], r: -90 }, { m: "vase", at: [-8.8, -0.8], y: 0.95 }, { m: "brass", at: [8.8, -0.8], y: 0.95 },
      { m: "plant", at: [-10.4, 3.6] }, { m: "plant", at: [10.4, 3.6] }, { m: "bust", at: [-4.2, 4.2], y: 1.1 }, { m: "chandelier", at: [0, 0] }] },
  { id: "hall", name: "Grand Hall of Mirrors", floor: 0, storeys: 2, bounds: [-12, -32, 12, -16], theme: "hall",
    doors: [{ to: "rotunda", w: 6, kind: "arch" }, { to: "gallery-w1", w: 3.6, kind: "arch" }, { to: "gallery-e1", w: 3.6, kind: "arch" }],
    pedestals: [{ object: "laptop", at: [-4.2, 3.4] }, { object: "board", at: [4.2, 3.4] }, { object: "radio", at: [-4.2, -3.8] }, { object: "toolbox", at: [4.2, -3.8] }],
    props: [{ m: "chandelier2", at: [0, -4], y: 5, s: 2.4 }, { m: "chandelier2", at: [0, 4], y: 5, s: 2.4 }, { m: "bust", at: [-9.6, -10.8], y: 1.2 }, { m: "bust", at: [9.6, -10.8], y: 1.2 },
      { m: "sofa", at: [-9.4, -5.6], r: 90 }, { m: "sofa", at: [9.4, -5.6], r: -90 }, { m: "sofa", at: [-9.4, 5.6], r: 90 }, { m: "sofa", at: [9.4, 5.6], r: -90 },
      { m: "plant2", at: [-10.4, -7.2] }, { m: "plant2", at: [10.4, -7.2] }, { m: "plant2", at: [-10.4, 7.2] }, { m: "plant2", at: [10.4, 7.2] }] },
  { id: "rotunda", name: "Rotunda", floor: 0, storeys: 3, bounds: [-12, -50, 12, -32], theme: "rotunda", blurb: "Stairs to every floor",
    exhibits: [{ kind: "guide", wall: "n", at: 3.95, w: 2.2, h: 3.05, y: 2.3 }],
    doors: [{ to: "out", edge: "n", w: 4.4, kind: "garden" }, { to: "gallery-w2", w: 3.6, kind: "arch" }, { to: "gallery-e2", w: 3.6, kind: "arch" }],
    props: [{ m: "coffee", at: [0, 0], s: 1.6 }, { m: "vase", at: [0, 0], y: 0.8, s: 1.6 }, { m: "armchair", at: [-3.2, 0.5], r: 60 }, { m: "armchair", at: [3.2, 0.5], r: -60 }] },
  { id: "lounge", name: "Guestbook Lounge", floor: 0, bounds: [-24, -16, -12, -6], theme: "lounge",
    doors: [{ to: "library", w: 2.6 }, { to: "gallery-w1", w: 2.4 }],
    exhibits: [{ kind: "guestbook", wall: "n", at: -3.6, w: 3.9, h: 2.7, y: 2.5 }, { kind: "contact", wall: "n", at: 3.6, w: 3.4, h: 2.4, y: 2.5 }],
    props: [{ m: "sofa", at: [-1, 2.6], r: 180 }, { m: "coffee", at: [-1, 0.4] }, { m: "armchair", at: [-4, 0.6], r: 90 }, { m: "plant", at: [-5, 3.8] }] },
  { id: "gallery-w1", name: "Gallery 01 · Professional Work", floor: 0, bounds: [-24, -32, -12, -16], theme: "gallery",
    doors: [{ to: "gallery-w2", w: 2.6 }],
    exhibits: [{ kind: "project", slug: pr(0), wall: "w", at: -4, w: 5.8 }, { kind: "project", slug: pr(1), wall: "w", at: 4, w: 5.8 }],
    props: [{ m: "sofa", at: [0, 0], r: 90 }, { m: "plant", at: [3.6, -6.8] }, { m: "plant", at: [3.6, 6.8] }] },
  { id: "gallery-w2", name: "Gallery 02 · Web & Applications", floor: 0, bounds: [-24, -50, -12, -32], theme: "gallery",
    doors: [{ to: "conservatory", w: 3 }],
    exhibits: [{ kind: "project", slug: pr(2), wall: "n", at: -3.6, w: 5.2 }, { kind: "project", slug: pr(3), wall: "n", at: 3.6, w: 5.2 }],
    props: [{ m: "sofa", at: [0, -1], r: 0 }, { m: "plant", at: [-4.6, 7.4] }, { m: "plant", at: [4.6, 7.4] }] },
  { id: "library", name: "Library", floor: 0, bounds: [-48, -24, -24, -6], theme: "library",
    doors: [{ to: "music", at: 6, w: 3 }, { to: "out", edge: "w", at: 4, w: 2.6, kind: "garden" }],
    exhibits: [{ kind: "board", wall: "s", at: 4.5, w: 5, h: 2.2, y: 2.6, lines: [["THE LIBRARY", 52], ["Case-study reading corner", 26]] }],
    props: [{ m: "bookcase", at: [-10.4, -8.6] }, { m: "bookcase", at: [-7.2, -8.6] }, { m: "bookcase", at: [-4, -8.6] }, { m: "bookcase", at: [-0.8, -8.6] }, { m: "bookcase", at: [2.4, -8.6] }, { m: "bookcase", at: [9.6, -8.6] },
      { m: "armchair", at: [-4, 1.5], r: 40 }, { m: "armchair", at: [4, 1.5], r: -40 }, { m: "coffee", at: [0, 1.8] }, { m: "sofa", at: [0, 5.4], r: 180 }, { m: "clock", at: [-11.3, -6.2], r: 90 }, { m: "chandelier", at: [0, 0] }] },
  { id: "music", name: "Music Room", floor: 0, bounds: [-48, -36, -24, -24], theme: "music",
    doors: [{ to: "conservatory", at: -6, w: 3 }],
    props: [{ m: "sofa", at: [-6, 3.4], r: 180 }, { m: "armchair", at: [3, 0.5], r: -70 }, { m: "armchair", at: [7, 0.5], r: -110 }, { m: "ottoman", at: [5, 3] }, { m: "cabinet", at: [0, -4.6] }, { m: "plant", at: [-10.5, -4.6] }, { m: "chandelier", at: [0, 0] }] },
  { id: "conservatory", name: "Conservatory", floor: 0, bounds: [-48, -50, -24, -36], theme: "conservatory", blurb: "Way out to the Skills Garden",
    doors: [{ to: "out", edge: "n", at: -2, w: 4, kind: "garden" }, { to: "out", edge: "w", at: 0, w: 2.6, kind: "garden" }],
    props: [{ m: "plant", at: [-9, -5] }, { m: "plant", at: [-5, -5.6] }, { m: "plant", at: [5, -5.6] }, { m: "plant", at: [9, -5] }, { m: "plant2", at: [-10.5, 2] }, { m: "plant2", at: [10.5, 5] },
      { m: "plant2", at: [-6, 5.4] }, { m: "plant2", at: [6, 5.4] }, { m: "coffee", at: [0, 0], s: 1.5 }, { m: "armchair", at: [-3, 0], r: 90 }, { m: "armchair", at: [3, 0], r: -90 }, { m: "lamp", at: [0, 0] }] },
  { id: "reception", name: "Reception", floor: 0, bounds: [12, -16, 24, -6], theme: "lounge",
    doors: [{ to: "theatre", w: 2.6 }, { to: "gallery-e1", w: 2.4 }],
    exhibits: [{ kind: "board", wall: "n", at: 3.6, w: 3.4, h: 2.4, y: 2.5, lines: [["RECEPTION", 44], ["Free entry · Collect a ticket outside", 24]] }],
    props: [{ m: "console", at: [2.5, -3.2] }, { m: "armchair", at: [-2, 1.8], r: 150 }, { m: "armchair", at: [2.5, 1.8], r: 210 }, { m: "coffee", at: [0, 1.6] }, { m: "plant", at: [5, 3.8] }] },
  { id: "gallery-e1", name: "Gallery 03 · Full-Stack Builds", floor: 0, bounds: [12, -32, 24, -16], theme: "gallery",
    doors: [{ to: "gallery-e2", w: 2.6 }],
    exhibits: [{ kind: "project", slug: pr(4), wall: "e", at: -4, w: 5.8 }, { kind: "project", slug: pr(5), wall: "e", at: 4, w: 5.8 }],
    props: [{ m: "sofa", at: [0, 0], r: -90 }, { m: "plant", at: [-3.6, -6.8] }, { m: "plant", at: [-3.6, 6.8] }] },
  { id: "gallery-e2", name: "Gallery 04 · Creative Work", floor: 0, bounds: [12, -50, 24, -32], theme: "gallery",
    doors: [{ to: "study", w: 3 }],
    exhibits: [{ kind: "project", slug: pr(6), wall: "n", at: -3.6, w: 5.2 }, { kind: "board", wall: "n", at: 3.6, w: 4.4, h: 2.4, y: 2.5, lines: [["MORE SOON", 50], ["Space for the next project", 24]] }],
    props: [{ m: "sofa", at: [0, -1], r: 0 }, { m: "plant", at: [-4.6, 7.4] }, { m: "plant", at: [4.6, 7.4] }] },
  { id: "theatre", name: "Video Theatre", floor: 0, bounds: [24, -24, 48, -6], theme: "theatre",
    doors: [{ to: "dining", at: -8, w: 3 }, { to: "out", edge: "s", at: 10, w: 2.4, kind: "garden" }],
    pedestals: [{ object: "camera", at: [4, -6] }],
    exhibits: [{ kind: "screen", wall: "e", at: 0, w: 11, h: 6.2, y: 3.6, title: "SHOWREEL", caption: "Project screenshots" }],
    props: [...[-3, 0, 3].flatMap((dz) => [-10, -7, -4, -1].map((dx): Prop => ({ m: "armchair", at: [dx, dz], r: -90, s: 0.9 }))), { m: "plant", at: [-1, -8] }, { m: "plant", at: [-1, 8] }, { m: "lamp", at: [-4, 0] }] },
  { id: "dining", name: "Dining Room", floor: 0, bounds: [24, -36, 48, -24], theme: "dining",
    doors: [{ to: "study", at: 8, w: 3 }, { to: "out", edge: "e", at: 0, w: 2.8, kind: "garden" }],
    props: [{ m: "table", at: [0, 0], r: 0, s: 2 }, ...[-3.6, -1.2, 1.2, 3.6].flatMap((dx): Prop[] => [{ m: "chair", at: [dx, -1.9], r: 180 }, { m: "chair", at: [dx, 1.9], r: 0 }]),
      { m: "chandelier2", at: [0, 0] }, { m: "cabinet", at: [-10.5, 0], r: 90 }, { m: "console", at: [4.5, -4.6] }, { m: "brass", at: [4.5, -4.6], y: 0.95 }, { m: "plant", at: [-10.5, -5] }, { m: "plant", at: [-10.5, 5] }] },
  { id: "study", name: "Study", floor: 0, bounds: [24, -50, 48, -36], theme: "study",
    exhibits: [{ kind: "resume", wall: "s", at: 5, w: 3.2, h: 4.2, y: 2.9 }],
    props: [{ m: "table", at: [0, -3], s: 0.9 }, { m: "chair", at: [0, -1.4], r: 0 }, { m: "bookcase", at: [-9, -6.4] }, { m: "bookcase", at: [-6, -6.4] }, { m: "bookcase", at: [6, -6.4] }, { m: "bookcase", at: [9, -6.4] },
      { m: "armchair", at: [-6, 2.6], r: 140 }, { m: "armchair", at: [-2, 2.6], r: 220 }, { m: "coffee", at: [-4, 2.4], s: 0.9 }, { m: "clock", at: [11, 3] }, { m: "lamp", at: [0, 0] }] },

  /* ------------------------------- first floor ------------------------------ */
  { id: "art-salon", name: "Art Salon", floor: 1, bounds: [-12, -16, 12, -6], theme: "salon",
    doors: [{ to: "terrace", w: 3.8, kind: "double" }, { to: "guest-1", w: 2.4 }, { to: "suite-3", w: 2.4 }],
    exhibits: [
      { kind: "model", glb: "/models/world/art-poplars-v2.glb", wall: "n", at: 0, w: 5.2, h: 4.2, y: 3.0, title: "VINCENT VAN GOGH · TWO POPLARS IN THE ALPILLES, 1889", caption: "3D scan courtesy of the Cleveland Museum of Art (CC0)" },
      { kind: "image", src: profile.portraitUrl, title: profile.name.toUpperCase(), caption: `${profile.role} · ${profile.location}`, wall: "n", at: -8.2, w: 2.6, h: 3.4, y: 3.0 },
      { kind: "board", wall: "n", at: 8.2, w: 3.6, h: 3.4, y: 3.0, lines: [["CERTIFICATIONS", 36], ...profile.certifications.slice(0, 6).map((c): [string, number] => [c, 22])] },
    ],
    props: [{ m: "sofa", at: [0, 2.2], r: 180 }, { m: "coffee", at: [0, 0.4] }, { m: "armchair", at: [-4, 0.5], r: 70 }, { m: "armchair", at: [4, 0.5], r: -70 }, { m: "chandelier", at: [0, 0] }] },
  { id: "terrace", name: "Portico Terrace", floor: 1, bounds: [-15, -6, 15, -1.5], theme: "terrace", blurb: "Balcony over the plaza", open: true, rails: ["s", "e", "w"],
    props: [{ m: "plant", at: [-12.5, 0] }, { m: "plant", at: [12.5, 0] }] },
  { id: "landing-1", name: "Rotunda Landing", floor: 1, bounds: [-12, -50, 12, -46.5], theme: "landing", parent: "rotunda", open: true, rails: ["s"], blurb: "Stairs up and down",
    exhibits: [{ kind: "guide", wall: "n", at: 3.6, w: 1.9, h: 2.6, y: 2.1 }],
    doors: [{ to: "skills", w: 2.4 }, { to: "ai-tools", w: 2.4 }],
    props: [{ m: "plant", at: [0, 0] }] },
  { id: "guest-1", name: "Guest Suite I", floor: 1, bounds: [-24, -16, -12, -6], theme: "bedroom",
    doors: [{ to: "timeline", w: 2.4 }, { to: "guest-2", w: 2.4 }],
    props: [{ m: "bed", at: [-2, -3], r: 0 }, { m: "nightstand", at: [-5, -4.6] }, { m: "nightstand", at: [4.2, -4.6] }, { m: "armchair", at: [3.6, 2.4], r: 200 }, { m: "plant", at: [-5, 3.8] }, { m: "lamp", at: [0, 0] }] },
  { id: "timeline", name: "Timeline Corridor", floor: 1, bounds: [-24, -42, -12, -16], theme: "corridor",
    doors: [{ to: "skills", w: 2.4 }],
    pedestals: [{ object: "compass", at: [1.2, 0] }],
    exhibits: [0, 1, 2, 3].map((i): Exhibit => ({ kind: "journey", index: i, wall: "w", at: -9 + i * 6, w: 4.6, h: 3 })),
    props: [{ m: "sofa", at: [3.2, 0], r: -90 }, { m: "console", at: [4.6, 8.6], r: -90 }, { m: "plant", at: [4.4, -11.6] }, { m: "chandelier", at: [0, -6] }, { m: "chandelier", at: [0, 6] }] },
  { id: "skills", name: "Skills Room", floor: 1, bounds: [-24, -50, -12, -42], theme: "salon",
    exhibits: [{ kind: "skill", index: 0, wall: "n", at: -4.2, w: 3.6, h: 3.4 }, { kind: "skill", index: 1, wall: "n", at: 0, w: 3.6, h: 3.4 }, { kind: "skill", index: 2, wall: "n", at: 4.2, w: 3.6, h: 3.4 },
      { kind: "skill", index: 3, wall: "w", at: -1.8, w: 3.4, h: 3.4 }, { kind: "skill", index: 4, wall: "w", at: 1.8, w: 3.4, h: 3.4 }],
    props: [{ m: "ottoman", at: [1.5, 0] }, { m: "plant", at: [4.6, 2.6] }] },
  { id: "guest-2", name: "Guest Suite II", floor: 1, bounds: [-48, -24, -24, -6], theme: "bedroom",
    doors: [{ to: "empty-w1", at: 6, w: 2.4 }],
    props: [{ m: "bed", at: [-6, -5], r: 0 }, { m: "nightstand", at: [-9, -6.6] }, { m: "nightstand", at: [-3, -6.6] }, { m: "sofa", at: [5, 4.6], r: 180 }, { m: "coffee", at: [5, 2] }, { m: "armchair", at: [9, 1], r: -80 }, { m: "plant", at: [10.4, -6.6] }, { m: "chandelier", at: [0, 0] }] },
  { id: "empty-w1", name: "Future Gallery W1", floor: 1, bounds: [-48, -36, -24, -24], theme: "empty", empty: true, doors: [{ to: "empty-w2", at: -6, w: 2.4 }], exhibits: [emptyBoard("Future gallery W1", 8)] },
  { id: "empty-w2", name: "Future Gallery W2", floor: 1, bounds: [-48, -50, -24, -36], theme: "empty", empty: true, exhibits: [emptyBoard("Future gallery W2", 8)] },
  { id: "suite-3", name: "Guest Suite III", floor: 1, bounds: [12, -16, 24, -6], theme: "bedroom",
    doors: [{ to: "experiments", w: 2.4 }, { to: "apps", w: 2.4 }],
    props: [{ m: "bed", at: [2, -3], r: 0 }, { m: "nightstand", at: [5, -4.6] }, { m: "nightstand", at: [-4.2, -4.6] }, { m: "armchair", at: [-3.6, 2.4], r: 160 }, { m: "plant", at: [5, 3.8] }, { m: "lamp", at: [0, 0] }] },
  { id: "experiments", name: "Experiments Gallery", floor: 1, bounds: [12, -42, 24, -16], theme: "gallery",
    pedestals: [{ object: "gamepad", at: [-2.4, 6] }],
    exhibits: ["forest-life", "titan-temp-mail", "3d-animal-world", "desktop-organizer", "shoot-asset"].map((slug, i): Exhibit => ({ kind: "experiment", slug: exp(slug), wall: "e", at: -10 + i * 5, w: 4 })),
    props: [{ m: "sofa", at: [-2.8, 0], r: 90 }, { m: "chandelier", at: [0, -6] }, { m: "chandelier", at: [0, 6] }, { m: "plant", at: [-4.6, -11.6] }] },
  { id: "ai-tools", name: "AI Tools Room", floor: 1, bounds: [12, -50, 24, -42], theme: "salon",
    exhibits: ["iopaint-bulk", "auto-job-search-apply", "fit-ai-pro"].map((slug, i): Exhibit => ({ kind: "experiment", slug: exp(slug), wall: "n", at: -4.2 + i * 4.2, w: 3.6, h: 2.3 })),
    props: [{ m: "ottoman", at: [0, 0] }, { m: "plant", at: [-4.6, 2.6] }] },
  { id: "apps", name: "Apps & AI Gallery", floor: 1, bounds: [24, -24, 48, -6], theme: "gallery", doors: [{ to: "products", w: 2.4 }],
    exhibits: [...["snowdesk", "openflow", "mood-clock"].map((slug, i): Exhibit => ({ kind: "experiment", slug: exp(slug), wall: "s", at: -7.5 + i * 7.5, w: 4 })),
      ...["interview-coach", "jobforge", "stock-intelligence"].map((slug, i): Exhibit => ({ kind: "experiment", slug: exp(slug), wall: "e", at: -5.6 + i * 5.6, w: 4 }))],
    props: [{ m: "sofa", at: [0, 0], r: 0 }, { m: "coffee", at: [0, -2.2] }, { m: "chandelier", at: [-6, 0] }, { m: "chandelier", at: [6, 0] }, { m: "plant", at: [-10.6, 7.6] }, { m: "plant", at: [10.6, 7.6] }, { m: "plant", at: [10.6, -7.6] }] },
  { id: "products", name: "Products Gallery", floor: 1, bounds: [24, -36, 48, -24], theme: "gallery", doors: [{ to: "empty-e2", at: 6, w: 2.4 }],
    exhibits: [...["nexadesk", "restaurant-os", "studioflow"].map((slug, i): Exhibit => ({ kind: "experiment", slug: exp(slug), wall: "n", at: -8 + i * 5.2, w: 4 })),
      ...["eden-nursery", "codes-locker"].map((slug, i): Exhibit => ({ kind: "experiment", slug: exp(slug), wall: "e", at: -2.6 + i * 5.2, w: 4 }))],
    props: [{ m: "sofa", at: [-3, 1], r: 0 }, { m: "chandelier", at: [0, 0] }, { m: "plant", at: [-10.6, 4.6] }, { m: "plant", at: [10.6, 4.6] }] },
  { id: "empty-e2", name: "Future Gallery E2", floor: 1, bounds: [24, -50, 48, -36], theme: "empty", empty: true, exhibits: [emptyBoard("Future gallery E2", -8)] },

  /* ------------------------------- second floor ----------------------------- */
  { id: "sky-lounge", name: "Sky Lounge", floor: 2, bounds: [-12, -16, 12, -6], theme: "lounge",
    doors: [{ to: "long-gallery", w: 3.6 }],
    props: [{ m: "sofa", at: [-4, 2.4], r: 180 }, { m: "sofa", at: [4, 2.4], r: 180 }, { m: "coffee", at: [0, 0.4], s: 1.4 }, { m: "armchair", at: [-8, 0], r: 90 }, { m: "armchair", at: [8, 0], r: -90 }, { m: "chandelier", at: [0, 0] }] },
  { id: "long-gallery", name: "Long Gallery", floor: 2, bounds: [-12, -32, 12, -16], theme: "corridor",
    doors: [{ to: "master", w: 2.6 }, { to: "guest-e", w: 2.6 }],
    exhibits: [{ kind: "guide", wall: "s", at: 4.6, w: 2.2, h: 3.05, y: 2.3 }, { kind: "board", wall: "w", at: -5, w: 4.4, h: 2.6, y: 2.6, lines: [["THE LONG GALLERY", 44], ["Room for more exhibits", 26]] }],
    props: [{ m: "chandelier2", at: [0, -4] }, { m: "chandelier2", at: [0, 4] }, { m: "sofa", at: [-9, 0], r: 90 }, { m: "sofa", at: [9, 0], r: -90 }, { m: "bust", at: [-9.6, -6.6], y: 1.1 }, { m: "bust", at: [9.6, -6.6], y: 1.1 }] },
  { id: "landing-2", name: "Rotunda Upper Landing", floor: 2, bounds: [-12, -34, 12, -32], theme: "landing", parent: "rotunda", open: true, rails: ["n"], blurb: "Stairs down",
    doors: [{ to: "long-gallery", w: 3.6 }, { to: "reading-w", w: 1.6 }, { to: "reading-e", w: 1.6 }], props: [] },
  { id: "master", name: "Master Bedroom", floor: 2, bounds: [-24, -32, -12, -6], theme: "bedroom",
    doors: [{ to: "bedroom-2", at: 4, w: 2.4 }],
    props: [{ m: "bed", at: [-1, -8], r: 0, s: 1.15 }, { m: "nightstand", at: [-4.6, -11.6] }, { m: "nightstand", at: [2.6, -11.6] }, { m: "sofa", at: [0, 7.4], r: 180 }, { m: "armchair", at: [-3.6, 3], r: 120 }, { m: "plant", at: [4.6, 11.6] }, { m: "chandelier", at: [0, 0] }] },
  { id: "reading-w", name: "Reading Room", floor: 2, bounds: [-24, -50, -12, -32], theme: "library",
    doors: [{ to: "empty-w3", w: 2.6 }],
    props: [{ m: "shelf", at: [-3, -8.4], r: 0 }, { m: "shelf", at: [0, -8.4] }, { m: "shelf", at: [3, -8.4] }, { m: "armchair", at: [-2, 2.4], r: 150 }, { m: "armchair", at: [2, 2.4], r: 210 }, { m: "coffee", at: [0, 2.2], s: 0.9 }, { m: "lamp", at: [0, 0] }] },
  { id: "bedroom-2", name: "Bedroom II", floor: 2, bounds: [-48, -24, -24, -6], theme: "bedroom",
    doors: [{ to: "empty-w3", at: -6, w: 2.4 }],
    props: [{ m: "bed", at: [-6, -5], r: 0 }, { m: "nightstand", at: [-9, -6.6] }, { m: "nightstand", at: [-3, -6.6] }, { m: "sofa", at: [5, 4.6], r: 180 }, { m: "armchair", at: [9, 1], r: -80 }, { m: "plant", at: [10.4, -6.6] }, { m: "chandelier", at: [0, 0] }] },
  { id: "empty-w3", name: "Future Gallery W3", floor: 2, bounds: [-48, -50, -24, -24], theme: "empty", empty: true, exhibits: [emptyBoard("Future gallery W3", 8)] },
  { id: "guest-e", name: "Guest Bedroom", floor: 2, bounds: [12, -32, 24, -6], theme: "bedroom",
    doors: [{ to: "bedroom-3", at: 4, w: 2.4 }],
    props: [{ m: "bed", at: [1, -8], r: 0, s: 1.1 }, { m: "nightstand", at: [4.6, -11.6] }, { m: "nightstand", at: [-2.6, -11.6] }, { m: "sofa", at: [0, 7.4], r: 180 }, { m: "armchair", at: [3.6, 3], r: 240 }, { m: "plant", at: [-4.6, 11.6] }, { m: "chandelier", at: [0, 0] }] },
  { id: "reading-e", name: "Music Reading Room", floor: 2, bounds: [12, -50, 24, -32], theme: "library",
    doors: [{ to: "empty-e3", w: 2.6 }],
    props: [{ m: "shelf", at: [-3, -8.4], r: 0 }, { m: "shelf", at: [0, -8.4] }, { m: "shelf", at: [3, -8.4] }, { m: "armchair", at: [-2, 2.4], r: 150 }, { m: "armchair", at: [2, 2.4], r: 210 }, { m: "coffee", at: [0, 2.2], s: 0.9 }, { m: "lamp", at: [0, 0] }] },
  { id: "bedroom-3", name: "Bedroom III", floor: 2, bounds: [24, -24, 48, -6], theme: "bedroom",
    doors: [{ to: "empty-e3", at: 6, w: 2.4 }],
    props: [{ m: "bed", at: [6, -5], r: 0 }, { m: "nightstand", at: [9, -6.6] }, { m: "nightstand", at: [3, -6.6] }, { m: "sofa", at: [-5, 4.6], r: 180 }, { m: "armchair", at: [-9, 1], r: 80 }, { m: "plant", at: [-10.4, -6.6] }, { m: "chandelier", at: [0, 0] }] },
  { id: "empty-e3", name: "Future Gallery E3", floor: 2, bounds: [24, -50, 48, -24], theme: "empty", empty: true, exhibits: [emptyBoard("Future gallery E3", -8)] },
];

/** Paintings for walls that would otherwise be bare (public-domain works, credited in public/textures/mansion/art/CREDITS.md). */
const WALL_ART: Record<string, Exhibit[]> = {
  music: [art("dance", "s", 4), art("paulin", "s", 8.5, 2), art("monet", "n", 6, 1.9)],
  library: [art("berceuse", "s", -5, 2.4), art("harvest", "e", 0, 2)],
  dining: [art("harvest", "n", -4, 2.4), art("wheat", "n", 2, 2.3)],
  study: [art("wheat", "n", -4, 2.2)],
  "guest-1": [art("roulin", "s", 0, 2)],
  "suite-3": [art("berceuse", "s", 0, 2)],
  "guest-2": [art("wheat", "s", -4, 2.2), art("wave", "s", 5, 2)],
  "sky-lounge": [art("monet", "s", -6, 2.2), art("wave", "s", 6, 2.2)],
  master: [art("roulin", "w", 4, 2.2), art("dance", "w", 8.5, 2.4)],
  "bedroom-2": [art("paulin", "s", -4, 2), art("harvest", "s", 4, 2)],
  "bedroom-3": [art("berceuse", "s", -4, 2.2), art("wave", "s", 4, 2)],
  "reading-w": [art("harvest", "e", 0, 2)],
  "reading-e": [art("monet", "w", 0, 2)],
  "guest-e": [art("dance", "w", -6, 2.2)],
};
for (const r of ROOMS) if (WALL_ART[r.id]) r.exhibits = [...(r.exhibits ?? []), ...WALL_ART[r.id]];

/**
 * Two mirrored double staircases in the rotunda. Each side has a flight from the ground floor up to the first-floor
 * landing, and a second flight (next to it) from that landing up to the second floor. `dir` is the climbing direction.
 */
export const STAIRS: Stair[] = [-1, 1].flatMap((side) => [
  { id: `stair-${side}-a`, floor: 0, dir: "n" as Edge, room: "rotunda", rect: (side < 0 ? [-11.4, -46.5, -8.6, -34] : [8.6, -46.5, 11.4, -34]) as Stair["rect"] },
  { id: `stair-${side}-b`, floor: 1, dir: "s" as Edge, room: "rotunda", rect: (side < 0 ? [-7.9, -46.5, -5.1, -34] : [5.1, -46.5, 7.9, -34]) as Stair["rect"] },
]);
