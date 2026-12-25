// What the visitor's avatar is doing (wave, sit, photo). Plain shared state: the HUD writes it, the canvas reads it each frame.
import { BENCH_SPOTS, resolvePosition } from "./layout";
import { AUDIENCE, ROOM_SEATS, THEATRE_SEATS } from "./people-indoor";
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
/** `floor` is set for seats indoors (floor height in metres). */
export type Seat = { x: number; z: number; facing: number; floor?: number };
/** Park benches, then the theatre armchairs nobody is sitting in, then the sofas and chairs in the rooms, the café and the beach. */
export const SEATS: Seat[] = [...BENCH_SPOTS, ...THEATRE_SEATS.filter((_, i) => !AUDIENCE.some((a) => a.seat === i)), ...ROOM_SEATS, ...OUTSIDE_SEATS];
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
    if (Math.abs((seat.floor ?? 0) - y) > 1) return;
    const d = Math.hypot(seat.x - x, seat.z - z);
    if (d < reach && !seatsTaken.has(index)) { best = { index, seat }; reach = d; }
  });
  return best;
}
/** Clears the bench collision box, which is square to the world while the bench is turned. */
const STAND = 1.6;
/** Where someone standing up from `seat` ends: one step in front of it. */
export const standSpot = (seat: Seat): [number, number] => resolvePosition(seat.x + Math.sin(seat.facing) * STAND, seat.z + Math.cos(seat.facing) * STAND, .38, seat.floor ?? 0);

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
export const photo = { on: false, me: true, arm: 3.2, fov: 50, capture: null as null | (() => Promise<HTMLCanvasElement>) };
const clamp = (v: number, [lo, hi]: readonly [number, number]) => Math.min(hi, Math.max(lo, v));
/** Zoom by `steps`: positive is closer. */
export function zoomPhoto(steps: number) {
  if (photo.me) photo.arm = clamp(photo.arm * .85 ** steps, LENS.arm);
  else photo.fov = clamp(photo.fov * .85 ** steps, LENS.fov);
}
