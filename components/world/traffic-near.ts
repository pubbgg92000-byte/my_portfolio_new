/**
 * Which of the passing cars are close enough to deserve their finer model. A phone draws the plain ones far away and never more
 * than `MOST` fine ones, so the picture costs about three thousand triangles more at most, and no draw call.
 */
export const NEAR = { most: 2, /** Metres from the camera: a car turns fine inside `in` and plain again beyond `out`. */ in: 26, out: 31, /** From here on the fine models are worth fetching. */ fetch: 70 } as const;

/** Marks the fine cars in `fine`, which also holds the answer of the last frame. A car that is fine keeps its place against one hardly nearer. */
export function pickFine(cars: readonly { x: number; z: number }[], eye: { x: number; z: number }, fine: boolean[]) {
  let first = -1, second = -1, a = Infinity, b = Infinity;
  for (let i = 0; i < cars.length; i++) {
    const far = Math.hypot(cars[i].x - eye.x, cars[i].z - eye.z), rank = far - (fine[i] ? NEAR.out - NEAR.in : 0);
    if (far > (fine[i] ? NEAR.out : NEAR.in)) continue;
    if (rank < a) { second = first; b = a; first = i; a = rank; } else if (rank < b) { second = i; b = rank; }
  }
  for (let i = 0; i < cars.length; i++) fine[i] = i === first || i === second;
  return fine;
}
