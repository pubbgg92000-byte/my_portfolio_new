/**
 * People on the streets round the blocks of more-blocks.ts: strollers in the lanes and at the two southern corners of the ring road, people
 * on the benches and at the shop windows, a couple on a walk round the block and a runner. Only data; people-outside.ts adds it to its lists.
 */
import { backStreetAt } from "./back-streets";
import type { PersonId } from "./people-assets";
import type { Pt } from "./people-crowd";
import type { Outing, OutsideSite, Posed, PosedSite } from "./people-outside";

type Who = [PersonId, number][];
const paved = (x: number, z: number) => backStreetAt(x, z) !== null;
/** `looks` are [x, z, look x, look y, look z]. */
function streets(id: string, [x0, z0, x1, z1]: OutsideSite["bounds"], nodes: Pt[], looks: number[][], chats: Pt[], people: number, phone: number, seed: number, who: Who): OutsideSite {
  return {
    id, bounds: [x0, z0, x1, z1], nodes, benches: false, people, phone, seed,
    inZone: (x, z) => x > x0 && x < x1 && z > z0 && z < z1 && paved(x, z),
    looks: looks.map(([x, z, lx, ly, lz]) => ({ x, z, look: { x: lx, y: ly, z: lz } })),
    chats: chats.map(([x, z]) => ({ a: [x - .55, z] as Pt, b: [x + .55, z] as Pt })),
    spawn: [[1, (r) => nodes[Math.floor(r() * nodes.length)]]],
    cast: who.map(([person, outfit]) => ({ person, outfit })),
  };
}
/** The free half of each lane: cars stand along the other (street-parking.ts). */
const NORTH = 154.2, SOUTH = 173.5, ACROSS = [25.5, 54, 80, 105];
/** One corner block; `s` is its side of the island. The skip behind it closes the outer pavement halfway. */
const corner = (s: 1 | -1, seed: number, who: Who) => streets(s > 0 ? "corner-east" : "corner-west", s > 0 ? [131, 117, 153, 143] : [-153, 117, -131, 143],
  ([[133, 120.1], [142, 120.1], [151, 120.1], [132.5, 124.6], [132.6, 131], [132.3, 137], [132.2, 142], [142, 142.1], [151.8, 142], [151.9, 131], [151.9, 125]] as Pt[]).map(([x, z]) => [s * x, z]),
  [[142, 124.1, 142, 1.5, 126], [132.6, 134, 135, 1.5, 134], [151.8, 141.9, 150, s > 0 ? 14 : 1, 175]].map(([x, z, lx, ly, lz]) => [s * x, z, s * lx, ly, lz]), [[s * 146, 120.1]], 2, 1, seed, who);

export const NEW_STREET_SITES: OutsideSite[] = [
  streets("lanes", [23.5, 151.6, 108, 176.4],
    [...[...ACROSS, 32, 39, 46, 61, 67, 73, 87, 93, 99].flatMap((x): Pt[] => [[x, NORTH], [x, SOUTH]]), ...ACROSS.flatMap((x) => [159, 164, 169].map((z): Pt => [x, z]))],
    [[31.3, 161.6, 34, 1.5, 161.6], [57, 164, 59, 1.5, 164], [67, 171.9, 67, 1.5, 170], [93, 156.1, 93, 1.5, 158], [102.4, 161, 100, 1.5, 161], [40, 171.9, 40, 1.5, 170]],
    [[80, 160.5], [36, 173.4]], 8, 3, 71, [["kabir", 0], ["maya", 4], ["elena", 4], ["elena", 5], ["leo", 0], ["omar", 2], ["maya", 0], ["victor", 1]]),
  corner(1, 72, [["nina", 0], ["victor", 5]]), corner(-1, 73, [["grace", 0], ["maya", 2]]),
];

const WEST = -Math.PI / 2;
const talk = (on: number, off: number): Posed["act"] => ({ gesture: "talk", on, off });
/** Two on one of the benches in MORE_PIECES: `facing` as the bench, each `k` of half a metre to the side of its middle. */
const seat = (x: number, z: number, facing: number, k: 1 | -1) => ({ x: x + Math.cos(facing) * k * .46, z: z - Math.sin(facing) * k * .46, facing, sit: true });
export const NEW_STREET_POSED: PosedSite[] = [
  { id: "loft", at: [30, 164], reach: 42, people: [
    { person: "omar", outfit: 5, ...seat(28.7, 164, WEST, 1), look: [20, 1.4, 162], phone: true },
    { person: "elena", outfit: 1, ...seat(28.7, 164, WEST, -1), look: [18, 1.6, 168], act: talk(4, 8), phone: true },
    { person: "meera", outfit: 0, x: 31.4, z: 166.6, facing: -WEST, look: [34, 1.5, 166.4], act: { gesture: "look", on: 5, off: 9 } },
    { person: "sam", outfit: 0, x: 31.5, z: 167.5, facing: -WEST, look: [34, 1.2, 167.4] },
  ] },
  { id: "north-lane", at: [61, 156], reach: 40, people: [
    { person: "maya", outfit: 3, x: 60.4, z: 156.2, facing: 1.4, look: [61.8, 1.5, 156], act: talk(5, 7), phone: true },
    { person: "victor", outfit: 4, x: 61.8, z: 156.2, facing: -1.5, look: [60.4, 1.5, 156.2], act: talk(4, 8), phone: true },
    { person: "mia", outfit: 0, x: 61.1, z: 155.6, facing: 0, look: [61, 1.5, 158] },
  ] },
  { id: "delivery", at: [53, 168], reach: 34, people: [
    { person: "vikram", outfit: 0, x: 52.6, z: 169, facing: Math.PI, look: [52.8, 1.5, 167.4], act: talk(4, 7) },
    { person: "victor", outfit: 3, x: 52.8, z: 167.5, facing: 0, look: [52.6, 1.6, 169], act: talk(5, 8) },
  ] },
  { id: "phone-booth", at: [83, 170], reach: 34, people: [{ person: "rohan", outfit: 0, x: 83, z: 169.9, facing: WEST, look: [78, 1.4, 168], act: { gesture: "look", on: 6, off: 9 } }] },
  { id: "bench-east", at: [142, 122], reach: 40, people: [
    { person: "maya", outfit: 5, ...seat(142, 122.2, Math.PI, 1), look: [138, 1.4, 112], phone: true },
    { person: "kabir", outfit: 0, ...seat(142, 122.2, Math.PI, -1), look: [146, 1.4, 112], act: talk(4, 9), phone: true },
  ] },
  { id: "bench-west", at: [-142, 122], reach: 40, people: [
    { person: "victor", outfit: 2, ...seat(-142, 122.2, Math.PI, 1), look: [-138, 1.4, 112], phone: true },
    { person: "omar", outfit: 1, ...seat(-142, 122.2, Math.PI, -1), look: [-146, 1.4, 112], act: talk(5, 8) },
  ] },
  { id: "bench-north", at: [176, -94], reach: 40, people: [
    { person: "elena", outfit: 2, ...seat(176, -94.2, 0, 1), look: [172, 1.4, -84], phone: true },
    { person: "leo", outfit: 0, x: 178.4, z: -92.4, facing: -2.2, look: [176.4, 1.3, -94.2], act: talk(4, 7) },
  ] },
];

/** A closed way round a rectangle with rounded corners. */
function round(x0: number, z0: number, x1: number, z1: number, r: number): Pt[] {
  const out: Pt[] = [];
  ([[x1 - r, z1 - r, 0], [x0 + r, z1 - r, 1], [x0 + r, z0 + r, 2], [x1 - r, z0 + r, 3]] as const).forEach(([cx, cz, k]) => {
    for (let i = 0; i <= 8; i++) { const a = (k + i / 8) * Math.PI / 2; out.push([cx + Math.cos(a) * r, cz + Math.sin(a) * r]); }
  });
  return out;
}
export const NEW_STREET_OUTINGS: Outing[] = [
  { id: "block-walk", path: round(54, NORTH, 80, SOUTH, 1.8), speed: 1.05, phone: true, group: [{ person: "elena", outfit: 3, left: .4, back: 0 }, { person: "omar", outfit: 3, left: -.4, back: .12 }] },
  { id: "lane-run", path: round(24.7, 154.4, 105.1, 173.4, 1.6), speed: 2.7, group: [{ person: "nina", outfit: 0, left: 0, back: 0 }] },
];
