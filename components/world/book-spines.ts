/**
 * What makes a coloured block a book: a rounded back, gilt lines or raised bands, a title, a label, worn cloth, and paper on top.
 * All of it is drawn by the shader of the `trim` material the books already share, from the numbers `stampBook` leaves in their
 * texture coordinates. So two thousand books cost no texture, no triangle and no draw call.
 */
import type { WebGLProgramParametersWithUniforms } from "three";
import { NOISE } from "./env-glsl";

/** Coordinates from here on belong to books; what else is drawn in `trim` stays far below. */
const FROM = 1000, KINDS = 400;
type Uv = [number, number];
/** x: which book and how far across it. y: how high up the spine (0 to 1), 2 more for the paper on top, 4 more for the boards. */
export function stampBook(id: number, face: "spine" | "top" | "board", corner: number, turned: boolean): Uv {
  const right = corner === 1 || corner === 2 ? 1 : 0, up = corner > 1 ? 1 : 0, [u, v] = face === "top" && turned ? [up, right] : [right, up];
  return [FROM + (id % KINDS) * 2 + u, v + (face === "spine" ? 0 : face === "top" ? 2 : 4)];
}

const SPINE = /* glsl */ `
float bHash(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
/** A line across the spine at height "at", no thinner than a pixel, paler instead. */
float bLine(float v, float at, float half_, float px){ float w = max(half_, px * .6); return (1. - smoothstep(w * .7, w * 1.3, abs(v - at))) * half_ / w; }
vec3 bookColour(vec3 cloth, vec2 at, vec3 p, float px){
  float id = floor((at.x - ${FROM.toFixed(1)}) * .5), u = at.x - ${FROM.toFixed(1)} - id * 2., v = at.y;
  float r1 = bHash(vec2(id, 1.)), r2 = bHash(vec2(id, 2.)), r3 = bHash(vec2(id, 3.)), light = dot(cloth, vec3(.3, .59, .11));
  // Old cloth has lost some of its colour, one book more than the next.
  cloth = mix(cloth, vec3(light), .12 + .22 * r2) * (.82 + .3 * r3) * (1. - .3 * smoothstep(.3, .7, light));
  if (v > 3.5) return cloth * .8;
  if (v > 1.5) { float board = step(.09, u) * step(u, .91), leaf = .9 + .1 * bHash(vec2(floor(u * 24.), id)); return mix(cloth, vec3(.72, .64, .48) * leaf, board); }
  float edge = abs(u - .5) * 2., near = 1. - smoothstep(.012, .05, px);
  vec3 c = cloth * (1. + (eNoise(p.xz * 160. + p.y * 90.) - .5) * .22 * near);
  vec3 gilt = light > .32 ? vec3(.17, .09, .05) : vec3(.72, .5, .2), foil = gilt * (.75 + .5 * eNoise(p.xy * 60. + p.z * 60.));
  float mark = 0.;
  if (r1 < .34) mark = bLine(v, .08, .006, px) + bLine(v, .115, .003, px) + bLine(v, .885, .003, px) + bLine(v, .92, .006, px);
  else if (r1 < .62) for (int i = 0; i < 5; i++) {
    // Raised bands: lit from above, dark below, gilt beside them.
    float h = .14 + float(i) * .18; c *= 1. + .5 * bLine(v, h + .008, .007, px) - .55 * bLine(v, h - .012, .007, px); mark += .7 * bLine(v, h + .024, .0025, px);
  } else if (r1 < .84) {
    vec3 label = r2 < .5 ? vec3(.3, .05, .05) : vec3(.05, .1, .09); if (light < .12) label = vec3(.5, .4, .25);
    float in_ = smoothstep(.62 - px, .62 + px, v) * (1. - smoothstep(.84 - px, .84 + px, v)); c = mix(c, label, in_);
    gilt = vec3(.72, .5, .2); foil = gilt; mark = bLine(v, .625, .004, px) + bLine(v, .835, .004, px) + bLine(v, .1, .005, px);
  }
  // The title runs along the spine. From close by the marks have the size of letters; further off they melt into a pale stripe.
  float from = r1 >= .62 && r1 < .84 ? .65 : .3 + .08 * r3, to = r1 >= .62 && r1 < .84 ? .81 : from + .22 + .2 * r2;
  float inside = step(from, v) * step(v, to) * step(.32, u) * step(u, .68);
  if (inside > 0. && r1 > .1) {
    vec2 cell = vec2(floor((u - .32) / .072), floor(v / .0085)); float letter = mod(cell.y, 4.) < 3. ? step(.42, bHash(cell + id * 7.)) : 0., word = step(.16, bHash(vec2(floor(cell.y / 4.), id)));
    mark += mix(.32, letter * word, 1. - smoothstep(.003, .009, px));
  }
  // On a shelf across the room the gilt would only sparkle.
  c = mix(c, foil, min(mark, 1.) * .9 * (1. - .65 * smoothstep(.02, .07, px)));
  // The cloth is rubbed pale along the joints and at head and tail, and the back is round.
  float worn = smoothstep(.72, .95, edge) * smoothstep(.35, .7, eNoise(vec2(p.y * 46., id * 3.7))) + smoothstep(.975, 1., v) + smoothstep(.02, 0., v);
  c = mix(c, c * 1.35 + .05, min(worn, 1.) * .5 * near);
  return c * mix(1.06 - .52 * pow(edge, 3.5), .95, smoothstep(.04, .12, px));
}`;

/** Teaches a material with vertex colours to draw books. It needs `vRoom`, the place in the world (see mansion-materials.ts). */
export function withBooks(shader: Pick<WebGLProgramParametersWithUniforms, "vertexShader" | "fragmentShader">) {
  shader.vertexShader = "varying vec2 vBook;\n" + shader.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\n  vBook = uv;");
  shader.fragmentShader = shader.fragmentShader.replace("#include <common>", `#include <common>\nvarying vec2 vBook;${NOISE}${SPINE}`)
    .replace("#include <color_fragment>", `#include <color_fragment>\n  float bookPx = fwidth(vBook.y);\n  if (vBook.x > ${(FROM - .5).toFixed(1)}) diffuseColor.rgb = bookColour(diffuseColor.rgb, vBook, vRoom, bookPx);`);
}
