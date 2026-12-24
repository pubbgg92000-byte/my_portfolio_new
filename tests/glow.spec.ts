import { expect, test } from "@playwright/test";
import { type Material, MeshBasicMaterial, MeshStandardMaterial, ShaderLib, type WebGLProgramParametersWithUniforms, type WebGLRenderer } from "three";
import { glowing, glowLevel } from "../components/world/glow";

const compile = (material: Material, fragmentShader: string) => {
  const shader = { uniforms: {}, vertexShader: "", fragmentShader } as unknown as WebGLProgramParametersWithUniforms;
  material.onBeforeCompile(shader, null as unknown as WebGLRenderer);
  return shader;
};

test("glow: tagged lights mark their alpha in three's own shaders and keep earlier shader changes", () => {
  const plain = new MeshBasicMaterial();
  const changed = new MeshStandardMaterial();
  changed.onBeforeCompile = (shader) => { shader.fragmentShader = `// kept\n${shader.fragmentShader}`; };
  for (const [material, source] of [[plain, ShaderLib.basic], [changed, ShaderLib.standard]] as const) {
    const shader = compile(glowing(material, 0.5), source.fragmentShader);
    expect(shader.fragmentShader).toContain("gl_FragColor.a = 1.0 - uGlowLevel * 0.500;");
    expect(shader.uniforms.uGlowLevel).toBe(glowLevel);
  }
  expect(compile(changed, ShaderLib.standard.fragmentShader).fragmentShader).toContain("// kept");
  expect(plain.customProgramCacheKey()).not.toBe(new MeshBasicMaterial().customProgramCacheKey());
});

test("glow: see-through materials are left alone, and nothing is marked without bloom", () => {
  const glass = new MeshBasicMaterial({ transparent: true });
  expect(compile(glowing(glass), ShaderLib.basic.fragmentShader).fragmentShader).toBe(ShaderLib.basic.fragmentShader);
  expect(glowLevel.value).toBe(0);
});
