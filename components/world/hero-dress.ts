// Paints the wardrobe's choice on the visitor's character: the shader recolours the cloth in his texture, so other clothes cost no
// download and no draw. The body is the top left quarter of the atlas (public/models/people/CREDITS.md); every piece has its own place there.
import { Color, type Material } from "three";
import { alive } from "./people-shade";
import { LOOKS, PATTERNS, PIECES, same, wardrobe } from "./wardrobe";

const uniforms = { uWear: { value: PIECES.map(() => new Color()) }, uWorn: { value: [0, 0] } };
function paint() {
  const now = wardrobe.get();
  PIECES.forEach((p, i) => uniforms.uWear.value[i].set(now[p]));
  // The original clothes are the untouched texture.
  uniforms.uWorn.value[0] = same(now, LOOKS[0].clothes) ? 0 : 1;
  uniforms.uWorn.value[1] = PATTERNS.indexOf(now.pattern);
}
wardrobe.subscribe(paint);
if (typeof window !== "undefined") wardrobe.load();

/** For the suit of the visitor's character: a material that is his alone. A change of clothes only changes uniforms. */
export function dressHero(material: Material) {
  material.onBeforeCompile = (shader) => {
    alive(shader);
    Object.assign(shader.uniforms, uniforms);
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform vec3 uWear[5];\nuniform vec2 uWorn;")
      .replace("#include <map_fragment>", `#include <map_fragment>
if (uWorn.x > .5 && vMapUv.x < .5 && vMapUv.y < .5) {
  vec2 q = vMapUv * 2.;
  float dx = abs(q.x - .5);
  vec3 c = pow(max(diffuseColor.rgb, vec3(0.)), vec3(1. / 2.2));
  float level = dot(c, vec3(.3, .59, .11));
  float red = smoothstep(.05, .1, c.r - c.g);
  float shirt = smoothstep(.2, .3, level);
  float shoes = (q.y > .697 && dx > .18 && dx < .272) || (q.y > .846 && dx > .08) ? 1. : 0.;
  float legs = q.y < .43 && dx > .2246 ? 1. : 0.;
  vec3 cloth = mix(mix(uWear[0], uWear[1], legs), uWear[4], shoes);
  float mean = mix(mix(.08, .045, legs), .105, shoes);
  float shade = clamp(mix(1., level / mean, mix(.4, .16, legs)), .5, 1.45);
  // Woven patterns, fading out before they get finer than a pixel.
  vec2 w = q * vec2(uWorn.y < 1.5 ? 78. : 34.), f = fwidth(w), l = 1. - smoothstep(vec2(.035), vec2(.035) + f, abs(fract(w) - .5));
  l *= clamp(1.4 - f * 2.2, 0., 1.) * step(.5, uWorn.y) * (1. - shoes);
  float thread = uWorn.y < 1.5 ? l.x * .17 : max(l.x, l.y) * .13;
  cloth = mix(cloth * shade * shade, vec3(.75, .72, .66), thread);
  vec3 light = uWear[2] * clamp(mix(1., level / .62, .7), .5, 1.2);
  vec3 dressed = mix(cloth, light, shirt);
  // The tie is the only red cloth; the hands beside it are skin and stay as they are.
  float tie = red * step(.84, q.y) * step(dx, .15);
  dressed = mix(dressed, uWear[3] * clamp(level / .24, .55, 1.5), tie);
  diffuseColor.rgb = mix(diffuseColor.rgb, dressed, max(1. - red, tie));
}`);
  };
  material.customProgramCacheKey = () => "hero-dress-3";
  paint();
}
