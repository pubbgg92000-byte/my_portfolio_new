// The coast road: a loop round the whole island, from the avenue's south end past the lighthouse, along the water below the hills
// and back. Pure maths: layout, terrain, the grass shader, the map and the car all read the same line. No imports, so layout may use it.

export const COAST = { width: 6.4, /** Height of the surface: just above the lawn and the sand. */ y: .045 } as const;

/** Where the road moves in or out: bearings from the south in degrees (east positive), and by how many metres. */
const BASE = 228, SHIFTS = [
  { from: 24, to: 33, by: 18 }, { from: 48, to: 58, by: -18 }, // round the lighthouse, on the seaward side
  { from: 112, to: 134, by: 28 }, // out to the water below the hills ...
  { from: -132, to: -112, by: -25 }, // ... and back (the west side is read from -180 up)
  { from: -17, to: -9, by: -3 }, // clear of the Lantern Quarter
] as const;
/** The west side starts where the east side ends. */
const WEST = 28;
const ease = (a: number, b: number, v: number) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
/** Distance of the road's middle from the island's, at a bearing in degrees from -180 to 180. */
export function coastRadius(bearing: number) {
  let r = BASE + (bearing < 0 ? WEST : 0);
  for (const s of SHIFTS) if (Math.sign(s.from) === (bearing < 0 ? -1 : 1)) r += s.by * ease(s.from, s.to, bearing);
  return r;
}
const bearingOf = (x: number, z: number) => Math.atan2(x, z) * 180 / Math.PI;
/** Metres from the middle of the road (measured outwards, which is within a few per cent of the true distance). */
export const coastDistance = (x: number, z: number) => Math.hypot(x, z) - coastRadius(bearingOf(x, z));
export const onCoastRoad = (x: number, z: number, pad = 0) => Math.abs(coastDistance(x, z)) < COAST.width / 2 + pad;

/** The line of the road, one point every `step` degrees, closed. `offset`: metres outwards. */
export function coastLine(step = 3, offset = 0): [number, number][] {
  return Array.from({ length: Math.round(360 / step) }, (_, i) => {
    const b = -180 + i * step, a = b * Math.PI / 180, r = coastRadius(b) + offset;
    return [Math.sin(a) * r, Math.cos(a) * r];
  });
}
/** The same radius for a shader: `coastRadius(vec2 p)` in GLSL. */
export const COAST_GLSL = (() => {
  const f = (v: number) => v.toFixed(2), side = (west: boolean) => SHIFTS.filter((s) => (s.from < 0) === west).map((s) => `${s.by < 0 ? "-" : "+"} ${f(Math.abs(s.by))} * smoothstep(${f(s.from)}, ${f(s.to)}, b)`).join(" ");
  return `float coastRadius(vec2 p){ float b = degrees(atan(p.x, p.y)); return b < 0. ? ${f(BASE + WEST)} ${side(true)} : ${f(BASE)} ${side(false)}; }`;
})();
/** The avenue's walls and kerbs leave this gap (z) where the coast road crosses. */
export const COAST_GAP = { from: BASE - COAST.width / 2 - 1.2, to: BASE + COAST.width / 2 + 1.2 } as const;
