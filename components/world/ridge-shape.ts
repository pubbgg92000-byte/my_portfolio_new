/** Outline of the distant hills, shared by the mesh (env-ridge.tsx) and their mirror image in the water (env-water.tsx). */

/** Distance and full height of the near and the far chain, in metres. */
export const RIDGES = [{ radius: 640, height: 74 }, { radius: 830, height: 126 }] as const;
/** The mesh stands this far below the ground, so its foot never shows. */
export const RIDGE_FOOT = -6;

/** Rolling base: strength, frequency, phase per chain. */
const ROLL = [[.17, 5, 2.1], [.08, 11, 1]] as const;
/** Sharp crests, made by folding a sine: strength, frequency, phase per chain. */
const FOLD = [[.24, 7, 1.7], [.15, 17, 3.1], [.08, 37, 1.3]] as const;
const FLOOR = .32;

/** Height above the foot at an angle (0 is north). It dips to nothing in the south, so the pier looks over open water. */
export function crest(angle: number, layer: 0 | 1) {
  const north = Math.max(0, Math.cos(angle)) ** .7;
  let shape = FLOOR;
  for (const [s, k, p] of ROLL) shape += s * Math.sin(angle * k + p * layer);
  for (const [s, k, p] of FOLD) shape += s * (1 - Math.abs(Math.sin(angle * k + p * (layer + 1))));
  return north * Math.max(.04, shape) * RIDGES[layer].height;
}

const f = (n: number) => n.toFixed(4);
/** The same outline in GLSL, written from the same numbers. */
export const RIDGE_FN = /* glsl */ `
float ridgeCrest(float a, float layer, float height){
  float shape = ${f(FLOOR)}${ROLL.map(([s, k, p]) => ` + ${f(s)} * sin(a * ${f(k)} + ${f(p)} * layer)`).join("")}${FOLD.map(([s, k, p]) => ` + ${f(s)} * (1. - abs(sin(a * ${f(k)} + ${f(p)} * (layer + 1.))))`).join("")};
  return pow(max(0., cos(a)), .7) * max(.04, shape) * height;
}
/** x: 1 where a ray that leaves the water at \`from\` meets the chain, 0 where it meets the sky. y: how far away that is. */
vec2 ridgeHit(vec3 from, vec3 dir, float layer, float radius, float height){
  float flat2 = max(length(dir.xz), 1e-4); vec2 d = dir.xz / flat2;
  float b = dot(from.xz, d), t = -b + sqrt(max(b * b - dot(from.xz, from.xz) + radius * radius, 0.));
  vec2 at = from.xz + d * t;
  float top = ${f(RIDGE_FOOT)} + ridgeCrest(atan(at.x, -at.y), layer, height), y = from.y + dir.y / flat2 * t;
  return vec2((1. - smoothstep(top - 5., top + 5., y)) * step(1., top), t);
}`;
