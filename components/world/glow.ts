import type { Material } from "three";

/**
 * How strongly tagged lights glow, 0 to 1, set every frame by <Bloom>.
 *
 * Tagged materials mark their pixels by writing alpha below 1; everything else in the world writes 1. <Bloom> reads
 * that mark, adds the halo and sets alpha back to 1. While this is 0 (no bloom) tagged materials write 1 as well.
 */
export const glowLevel = { value: 0 };

/** Marks an opaque material as a light source for <Bloom>. Call it once, before the first render. */
export function glowing<T extends Material>(material: T, amount = 1): T {
  // Alpha of a see-through material is its opacity, so it cannot carry the mark.
  if (material.transparent || material.userData.glow) return material;
  material.userData.glow = true;
  const before = material.onBeforeCompile, key = material.customProgramCacheKey();
  material.onBeforeCompile = (shader, renderer) => {
    before.call(material, shader, renderer);
    shader.uniforms.uGlowLevel = glowLevel;
    shader.fragmentShader = "uniform float uGlowLevel;\n" + shader.fragmentShader.replace(
      "#include <dithering_fragment>",
      `#include <dithering_fragment>\n  gl_FragColor.a = 1.0 - uGlowLevel * ${amount.toFixed(3)};`,
    );
  };
  material.customProgramCacheKey = () => `${key}-glow-${amount.toFixed(3)}`;
  return material;
}
/** `ref` for lights written as JSX. */
export const glowRef = (material: Material | null) => { if (material) glowing(material); };
