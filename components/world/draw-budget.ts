/**
 * Room left in the picture for what is optional. The world keeps to 150 draw calls on a desktop, and to 100 with
 * 200,000 triangles on a phone. ARIA's shadow, the residents and the dog ask here before they are drawn, nearest first, then the strollers beyond 30 m
 * and the birds, and go without when the place itself already fills the frame.
 */
type Count = { calls: number; triangles: number };
/**
 * Under the gates: the place can grow by a few draws from one frame to the next as the camera turns, and by up to 15,000 triangles
 * on a phone while the camera arrives somewhere new or a ride sets off.
 */
export const LIMIT: Count = { calls: 142, triangles: 178_000 };
/** The same for the draw calls of a phone, whose gate is 100. */
export const PHONE_CALLS = 92;
/** Triangles of a person, the largest of the models: in full and in low detail. Each is one draw, and one more for a shadow. */
export const PERSON = { sharp: 9_000, plain: 3_100 };
/** The dog, its shadow, the lead and the shade under it. */
export const DOG: Count = { calls: 4, triangles: 7_600 };
/** The place counts as this much lighter each second once it has become lighter, so a glance away brings nobody back for a moment. */
const EASE: Count = { calls: 2, triangles: 5_000 };

export const draws = {
  /** What everything else cost, held at its recent worst. */ place: { calls: 0, triangles: 0 },
  /** Still free in this frame. */ room: { calls: 0, triangles: 0 },
  /** Given to the optional people in this frame. */ spent: { calls: 0, triangles: 0 },
};
let stamp = -1, small = false;

/**
 * Start of a frame, from whoever comes first. `info` still holds the renderer's count of the frame before; without what the
 * optional people cost in it, the rest is the place itself.
 */
export function openDraws(info: Count & { frame: number }, dt: number, phone: boolean) {
  if (info.frame === stamp) return;
  stamp = info.frame;
  const { place, room, spent } = draws;
  place.calls = Math.max(info.calls - spent.calls, place.calls - EASE.calls * dt);
  place.triangles = Math.max(info.triangles - spent.triangles, place.triangles - EASE.triangles * dt);
  // Only a phone runs out of triangles.
  small = phone;
  room.calls = (phone ? PHONE_CALLS : LIMIT.calls) - place.calls;
  room.triangles = phone ? LIMIT.triangles - place.triangles : Infinity;
  spent.calls = spent.triangles = 0;
}
/** Something that is drawn whatever happens, counted so that it is not taken for part of the place. */
export function count(calls: number, triangles: number) {
  const { room, spent } = draws;
  room.calls -= calls; room.triangles -= triangles; spent.calls += calls; spent.triangles += triangles;
}
/** Ask for a place in this frame. False when the frame is full. */
export function take(calls: number, triangles: number) {
  if (draws.room.calls < calls || draws.room.triangles < triangles) return false;
  count(calls, triangles);
  return true;
}
/** For somebody close by, who is always drawn: true when the full model fits in this frame, false for the low-detail one. Counts either. */
export function sharpFits() {
  // On a phone only the triangles decide: this person is one draw call either way.
  if (small && draws.room.triangles >= PERSON.sharp) { count(1, PERSON.sharp); return true; }
  if (!small && take(1, PERSON.sharp)) return true;
  count(1, PERSON.plain);
  return false;
}
