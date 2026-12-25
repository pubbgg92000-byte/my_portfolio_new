// What the visitor's avatar is doing (wave, sit, photo). Plain shared state: the HUD writes it, the canvas reads it each frame.
import { BENCH_SPOTS, BUS_STOP_SEATS, groundHeight, resolvePosition } from "./layout";
import { ROOF, ROOF_BENCHES, roomAt } from "./mansion-derive";
import { OBSERVATORY_SEATS } from "./observatory";
import { AUDIENCE, inSight, ROOM_SEATS, THEATRE_SEATS } from "./people-indoor";
import { OUTSIDE_SEATS } from "./people-outside";
import type { HumanGesture } from "./people-assets";

export type ActionId = "wave" | "clap" | "cheer" | "look" | "phone" | "sit" | "jump";
export const ACTIONS: { id: ActionId; label: string; code: string; hint: string; /** Seconds before the avatar relaxes; 0 lasts until the visitor moves. */ seconds: number }[] = [
  { id: "wave", label: "Wave", code: "Digit1", hint: "1", seconds: 2.8 },
  { id: "clap", label: "Clap", code: "Digit2", hint: "2", seconds: 5 },
  { id: "cheer", label: "Cheer", code: "Digit3", hint: "3", seconds: 4.4 },
  { id: "look", label: "Look around", code: "Digit4", hint: "4", seconds: 4.5 },
  { id: "phone", label: "Check phone", code: "Digit5", hint: "5", seconds: 13 },
  { id: "sit", label: "Sit down", code: "Digit6", hint: "6", seconds: 0 },
  { id: "jump", label: "Jump", code: "", hint: "Space", seconds: 0 },
];

/** How close (m) a seat must be before the visitor can sit on it. */
export const SEAT_REACH = 4;
/** `floor` is set for seats indoors (floor height in metres). `stand` is where one stands up: metres in front of the seat, negative for behind it. */
export type Seat = { x: number; z: number; facing: number; floor?: number; stand?: number };
/** Park benches, then the theatre armchairs nobody is sitting in, then the sofas and chairs in the rooms, the café and the beach. */
export const SEATS: Seat[] = [...BENCH_SPOTS, ...THEATRE_SEATS.filter((_, i) => !AUDIENCE.some((a) => a.seat === i)), ...ROOM_SEATS, ...OUTSIDE_SEATS, ...roofSeats(), ...hillSeats(), ...BUS_STOP_SEATS.slice(1)];
/** The three stone benches on the roof, two places on each, looking out over the front of the house. Last, so the other seats keep their numbers. */
function roofSeats(): Seat[] { return ROOF_BENCHES.flatMap((b) => [-.55, .55].map((dx) => ({ x: b.x + dx, z: b.z, facing: 0, floor: ROOF.y }))); }
/** The four benches on the observatory's deck face the rail and the view, so one stands up behind them. After the roof's, so the other seats keep their numbers. */
function hillSeats(): Seat[] { return OBSERVATORY_SEATS.map(({ x, z, facing }) => ({ x, z, facing, stand: -1.3 })); }
/** How high each seat's ground is: its floor indoors, the land outside (a bench on the hill is 27 m up). */
const LEVEL = SEATS.map((seat) => seat.floor ?? groundHeight(seat.x, seat.z));
/** Benches in use by other people, written by the crowd. */
export const seatsTaken = new Set<number>();
/** The people walking about, shared by the crowd so the visitor does not run through them. */
export const crowdNow = { people: [] as readonly { x: number; z: number; floor?: number }[] };
const ELBOW = .55;
/** Pushes a point out of anyone standing on it on the same floor, sideways past them. */
export function giveWay(x: number, z: number, y = 0): [number, number] {
  for (const p of crowdNow.people) {
    if (Math.abs((p.floor ?? 0) - y) > 1.2) continue;
    const dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz);
    if (d < ELBOW && d > 1e-3) { x = p.x + dx / d * ELBOW; z = p.z + dz / d * ELBOW; }
  }
  return [x, z];
}
export function nearestSeat(x: number, z: number, y = 0): { index: number; seat: Seat } | null {
  let best: { index: number; seat: Seat } | null = null, reach = SEAT_REACH;
  SEATS.forEach((seat, index) => {
    if (Math.abs(LEVEL[index] - y) > 1) return;
    // Not through a wall: a sofa in the next room is not in reach.
    if (seat.floor !== undefined && !inSight({ x, z }, seat, Math.round((seat.floor - 3) / 8))) return;
    const d = Math.hypot(seat.x - x, seat.z - z);
    if (d < reach && !seatsTaken.has(index)) { best = { index, seat }; reach = d; }
  });
  return best;
}
/** Clears the bench collision box, which is square to the world while the bench is turned. */
const STAND = 1.6;
/** Where someone standing up from `seat` ends: one step in front of it, or the nearest free place round it that is in the same room, never inside furniture. */
export function standSpot(seat: Seat): [number, number] {
  const floor = seat.floor ?? 0, reach = seat.stand ?? STAND, first = resolvePosition(seat.x + Math.sin(seat.facing) * reach, seat.z + Math.cos(seat.facing) * reach, .38, floor);
  if (seat.floor === undefined) return first;
  const home = roomAt(seat.x, seat.z, floor + .1);
  const fits = (p: [number, number]) => {
    const [rx, rz] = resolvePosition(p[0], p[1], .38, floor), there = roomAt(p[0], p[1], floor + .1);
    return Math.hypot(rx - p[0], rz - p[1]) < .01 && (!home || !there || there.id === home.id);
  };
  if (fits(first)) return first;
  // Turn away from the front in steps, near and far, until there is room.
  for (const reach of [STAND, 1.2, 2]) for (const turn of [0, .5, -.5, 1, -1, 1.6, -1.6, 2.4, -2.4, Math.PI]) {
    const a = seat.facing + turn, p: [number, number] = [seat.x + Math.sin(a) * reach, seat.z + Math.cos(a) * reach];
    if (fits(p)) return p;
  }
  return first;
}

export const hero = {
  gesture: "none" as HumanGesture,
  /** Seconds left of the current gesture. */
  left: 0,
  seat: null as Seat | null,
  seatIndex: -1,
  /** Set for one frame by the jump button. */
  jump: false,
};
export function relax() { hero.gesture = "none"; hero.left = 0; hero.seat = null; hero.seatIndex = -1; }
/** Starts an action. Returns false when it is not possible here (no free bench in reach). */
export function act(id: ActionId, at: { x: number; y: number; z: number }) {
  if (id === "jump") { relax(); hero.jump = true; return true; }
  if (id === "sit") {
    const found = nearestSeat(at.x, at.z, at.y);
    if (!found) return false;
    relax();
    hero.seat = found.seat; hero.seatIndex = found.index;
    return true;
  }
  relax();
  hero.gesture = id;
  hero.left = ACTIONS.find((a) => a.id === id)!.seconds;
  return true;
}

/** Photo mode. `me` keeps the avatar in the picture; without it the camera is a zoom lens at eye height. */
export const LENS = { arm: [1.3, 9], fov: [14, 68] } as const;
export const photo = { on: false, me: true, arm: 3.2, fov: 50, capture: null as null | (() => Promise<HTMLCanvasElement>),
  /** The wardrobe is open: he keeps the way he first faced, so that a drag shows his back. `lift` moves him up in the picture (m). */
  dressing: false, facing: null as number | null, lift: 0 };
const clamp = (v: number, [lo, hi]: readonly [number, number]) => Math.min(hi, Math.max(lo, v));
/** Zoom by `steps`: positive is closer. */
export function zoomPhoto(steps: number) {
  if (photo.me) photo.arm = clamp(photo.arm * .85 ** steps, LENS.arm);
  else photo.fov = clamp(photo.fov * .85 ** steps, LENS.fov);
}
