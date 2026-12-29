import { Color, type Material, type MeshStandardMaterial } from "three";
import { alive, shaded } from "./people-shade";
import { type Outfit, OUTFITS, type PersonId } from "./people-assets";

/** Mean brightness (sRGB) of the cloth each outfit replaces, so folds stay as shading in the new colour. */
const CLOTH_LEVEL: Record<PersonId, number> = { aria: .1, daniel: .1, maya: .52, elena: .4, omar: .24, victor: .12, nina: .3, leo: .3, grace: .3, mia: .3, sam: .3, kabir: .3, rohan: .3, vikram: .3, meera: .3, lakshmi: .3 };

const cache = new WeakMap<Material, Map<number, Material>>();
/**
 * The same person in other clothes. The body is the top left quarter of the atlas (see public/models/people/CREDITS.md);
 * skin is told apart by its warm hue. The textures are shared and every outfit uses one shader program.
 */
export function dressed(material: Material, person: PersonId, outfit: number): Material {
  const spec: Outfit | undefined = OUTFITS[person][outfit - 1];
  if (!spec) return shaded(material);
  const made = cache.get(material) ?? new Map<number, Material>();
  cache.set(material, made);
  const known = made.get(outfit);
  if (known) return known;
  const m = (material as MeshStandardMaterial).clone();
  m.onBeforeCompile = (shader) => {
    alive(shader);
    shader.uniforms.uTint = { value: new Color(spec.tint) };
    shader.uniforms.uCloth = { value: [CLOTH_LEVEL[person], spec.cloth === "warm" ? 1 : 0] };
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform vec3 uTint;\nuniform vec2 uCloth;")
      .replace("#include <map_fragment>", `#include <map_fragment>
if (vMapUv.x < .5 && vMapUv.y < .5) {
  vec3 c = pow(max(diffuseColor.rgb, vec3(0.)), vec3(1. / 2.2));
  float hi = max(c.r, max(c.g, c.b)), chroma = hi - min(c.r, min(c.g, c.b)), level = dot(c, vec3(.3, .59, .11));
  // Pink and red have more blue than green; skin has more green than blue.
  float warm = smoothstep(.07, .16, c.r - c.g) * smoothstep(-.02, .03, c.b - c.g);
  float neutral = (1. - smoothstep(.1, .17, chroma)) * (1. - smoothstep(.5, .64, level));
  float shade = clamp(mix(1., level / uCloth.x, .6), .35, 1.5);
  diffuseColor.rgb = mix(diffuseColor.rgb, uTint * shade * shade, uCloth.y > .5 ? warm : neutral);
}`);
  };
  m.customProgramCacheKey = () => "person-outfit-3";
  made.set(outfit, m);
  return m;
}
