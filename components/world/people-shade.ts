// How light falls on people. The standard material makes skin look like painted plaster and cloth like card; this adds the few
// things the eye expects of the living: light that wraps softly round a cheek and turns warm where it fades, a little oil on the
// skin, a soft edge on cloth, a sheen along the hair, and enough reflected light that a face in the shade stays a face.
// It costs no texture, no triangle and no draw.
import type { Material, WebGLProgramParametersWithUniforms } from "three";
import { trailing } from "./people-lag";
import { inWindowLight } from "./window-beam";

export function alive(shader: Pick<WebGLProgramParametersWithUniforms, "fragmentShader" | "vertexShader">, /** A shirt to the knees. */ long = false) {
  trailing(shader, long);
  inWindowLight(shader);
  shader.fragmentShader = shader.fragmentShader
    // The clear pixels between the strands of the hair strips are black, and the edge of every strand is mixed with them.
    .replace("#include <color_fragment>", `#include <color_fragment>
#ifdef USE_MAP
if (vMapUv.x < .5 && vMapUv.y > .5) diffuseColor.rgb /= clamp(diffuseColor.a, .5, 1.);
#endif`)
    // Skin is told apart by hue, over the whole atlas: the head has its own tile and the hands lie in the body's.
    .replace("#include <roughnessmap_fragment>", `#include <roughnessmap_fragment>
vec3 pTone = pow(max(diffuseColor.rgb, vec3(0.)), vec3(1. / 2.2));
float pSkin = smoothstep(.07, .16, pTone.r - pTone.b) * smoothstep(.02, .06, pTone.r - pTone.g) * smoothstep(-.03, .02, pTone.g - pTone.b) * smoothstep(.3, .45, pTone.r);
#ifdef USE_MAP
// The right half of the atlas holds the head and the hair; cloth of the same hue lies in the left.
pSkin *= vMapUv.x < .5 ? .6 : 1.;
#endif
float pHair = (1. - smoothstep(.16, .3, pTone.r)) * (1. - pSkin);
roughnessFactor = mix(roughnessFactor, .5, pSkin);`)
    .replace("#include <opaque_fragment>", `
{
  vec3 pView = normalize(vViewPosition);
  float pFace = clamp(dot(normal, pView), 0., 1.);
#ifdef USE_MAP
  // A strip of hair is flat: seen from the side all of it would shine like an edge, a grey band on dark hair.
  if (vMapUv.x < .5 && vMapUv.y > .5) { pFace = max(pFace, .8); outgoingLight -= reflectedLight.indirectSpecular * .75; }
#endif
  float pEdge = pow(1. - pFace, 3.);
  vec3 pSky = reflectedLight.indirectDiffuse;
  vec3 pSun = reflectedLight.directDiffuse;
  float pLit = dot(pSun, vec3(.3, .59, .11)) / max(dot(diffuseColor.rgb, vec3(.3, .59, .11)), .02);
  // Where direct light fades out on skin it goes red before it goes dark.
  float pFade = smoothstep(.0, .12, pLit) * (1. - smoothstep(.12, .7, pLit));
  outgoingLight += diffuseColor.rgb * vec3(.2, .06, .03) * pFade * pSkin;
  // Reflected light from the ground and everything about: more for skin, so that eyes and mouth can be read.
  outgoingLight += pSky * mix(.12, .3, pSkin) * (.4 + .6 * pFace);
  // Cloth fibres and fine hairs catch light at a grazing angle.
  outgoingLight += (pSky * 1.1 + pSun * .35) * pEdge * mix(.9, .45, pSkin);
  // Black cloth has no colour of its own to show that edge with, so it borrows a little of the light's.
  float pAir = min(dot(pSky, vec3(.3, .59, .11)) / max(dot(diffuseColor.rgb, vec3(.3, .59, .11)), .004), 1.);
  outgoingLight += vec3(.8, .9, 1.) * pAir * pEdge * .1 * (1. - pSkin);
  outgoingLight += (pSky + pSun) * vec3(1.15, 1., .85) * pHair * pow(1. - pFace, 1.5) * .8;
}
#include <opaque_fragment>`);
}
const done = new WeakSet<Material>();
/** For a person in the clothes they came in. The material is shared by everybody with that body, so once is enough. */
export function shaded<M extends Material>(m: M): M {
  if (done.has(m)) return m;
  done.add(m);
  m.onBeforeCompile = (shader) => alive(shader);
  m.customProgramCacheKey = () => "person-alive-3";
  m.needsUpdate = true;
  return m;
}
/** The same for a kurta, whose hem swings further. */
export function shadedLong<M extends Material>(m: M): M {
  m.onBeforeCompile = (shader) => alive(shader, true);
  m.customProgramCacheKey = () => "person-alive-long-2";
  m.needsUpdate = true;
  return m;
}
