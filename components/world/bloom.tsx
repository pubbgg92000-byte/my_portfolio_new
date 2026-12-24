"use client";

import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo } from "react";
import {
  BufferAttribute, BufferGeometry, Camera, CustomBlending, FramebufferTexture, HalfFloatType, LinearFilter, LinearMipmapLinearFilter,
  Mesh, NoBlending, OneFactor, OneMinusDstColorFactor, Scene, ShaderMaterial, Vector2, WebGLRenderTarget, ZeroFactor,
} from "three";
import { envState } from "./env-state";
import { glowLevel } from "./glow";
import { insideHall } from "./layout";
import { useDispose } from "./use-dispose";

const vertexShader = "varying vec2 vUv; void main() { vUv = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }";
/** Quarter-size copy of the marked pixels only. */
const pickShader = `uniform sampler2D tFrame; uniform vec2 uTexel; varying vec2 vUv;
vec3 pick(vec2 o) { vec4 c = texture2D(tFrame, vUv + o * uTexel); return pow(c.rgb, vec3(2.2)) * (1. - c.a); }
void main() { gl_FragColor = vec4((pick(vec2(-1., -1.)) + pick(vec2(1., -1.)) + pick(vec2(-1., 1.)) + pick(vec2(1., 1.))) * .25, 1.); }`;
/** The smaller mip levels are the blur, so the halo needs no passes of its own. Bicubic sampling keeps it round. */
const haloShader = `uniform sampler2D tGlow; varying vec2 vUv;
vec3 level(int l) {
  vec2 size = vec2(textureSize(tGlow, l)), p = vUv * size - .5, f = fract(p); p -= f;
  vec2 f2 = f * f, f3 = f2 * f, i = 1. - f;
  vec2 w0 = i * i * i / 6., w1 = (4. - 6. * f2 + 3. * f3) / 6., w3 = f3 / 6., w2 = 1. - w0 - w1 - w3;
  vec2 g0 = w0 + w1, g1 = w2 + w3, a = (p - .5 + w1 / g0) / size, b = (p + 1.5 + w3 / g1) / size;
  float m = float(l);
  return (textureLod(tGlow, a, m).rgb * g0.x + textureLod(tGlow, vec2(b.x, a.y), m).rgb * g1.x) * g0.y
    + (textureLod(tGlow, vec2(a.x, b.y), m).rgb * g0.x + textureLod(tGlow, b, m).rgb * g1.x) * g1.y;
}
void main() {
  vec3 c = level(1) * .2 + level(2) * .4 + level(3) * .6 + level(4) * .8;
  c = pow(c, vec3(1. / 1.9)) * .7;
  float noise = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - .5;
  gl_FragColor = vec4(max(c + noise / 255. * step(.002, c.g), 0.), 1.);
}`;

/**
 * Soft halo around lamps, lit signs and headlights (materials tagged with `glowing`).
 *
 * The world is drawn to the screen exactly as without bloom. The halo is then added on top from a copy of the frame,
 * so white walls and paper never glow and no colour changes. Costs one copy and two draw calls, and only outdoors
 * after dark: indoors the lamps already have painted light, and by day a halo would not show.
 */
export function Bloom() {
  const gl = useThree((s) => s.gl);
  const kit = useMemo(() => {
    const geometry = new BufferGeometry().setAttribute("position", new BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
    const target = new WebGLRenderTarget(1, 1, { type: HalfFloatType, depthBuffer: false, generateMipmaps: true, minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter });
    const pick = new ShaderMaterial({ vertexShader, fragmentShader: pickShader, uniforms: { tFrame: { value: null }, uTexel: { value: new Vector2() } }, blending: NoBlending, depthTest: false, depthWrite: false });
    // Screen blend for colour; alpha is overwritten with 1 to clear the marks.
    const halo = new ShaderMaterial({
      vertexShader, fragmentShader: haloShader, uniforms: { tGlow: { value: target.texture } }, transparent: true, depthTest: false, depthWrite: false,
      blending: CustomBlending, blendSrc: OneMinusDstColorFactor, blendDst: OneFactor, blendSrcAlpha: OneFactor, blendDstAlpha: ZeroFactor,
    });
    const quad = new Mesh(geometry, pick); quad.frustumCulled = false;
    const scene = new Scene(); scene.add(quad);
    return { geometry, target, pick, halo, quad, scene, camera: new Camera(), size: new Vector2(), frame: null as FramebufferTexture | null, level: 0 };
  }, []);
  useDispose(() => { kit.geometry.dispose(); kit.target.dispose(); kit.pick.dispose(); kit.halo.dispose(); kit.frame?.dispose(); kit.frame = null; }, [kit]);
  useEffect(() => {
    // Statistics cover the whole frame, not only its last pass.
    gl.info.autoReset = false;
    return () => { gl.info.autoReset = true; glowLevel.value = 0; };
  }, [gl]);
  // A priority above 0 makes this component draw the frame.
  useFrame(({ scene, camera }, delta) => {
    const level = insideHall(camera.position.x, camera.position.z, camera.position.y) ? 0 : envState.night;
    // Fades over about half a second at the front door.
    kit.level += (level - kit.level) * Math.min(1, delta * 6);
    glowLevel.value = kit.level < 0.03 ? 0 : kit.level;
    gl.info.reset();
    gl.render(scene, camera);
    if (!glowLevel.value) return;
    const { size, target, pick, halo, quad } = kit;
    gl.getDrawingBufferSize(size);
    if (kit.frame?.image.width !== size.x || kit.frame?.image.height !== size.y) {
      kit.frame?.dispose();
      kit.frame = new FramebufferTexture(size.x, size.y);
      kit.frame.minFilter = kit.frame.magFilter = LinearFilter;
      target.setSize(Math.max(1, size.x >> 2), Math.max(1, size.y >> 2));
      pick.uniforms.tFrame.value = kit.frame;
      pick.uniforms.uTexel.value.set(1 / size.x, 1 / size.y);
    }
    gl.copyFramebufferToTexture(kit.frame);
    const clear = gl.autoClear;
    gl.autoClear = false;
    quad.material = pick; gl.setRenderTarget(target); gl.render(kit.scene, kit.camera);
    quad.material = halo; gl.setRenderTarget(null); gl.render(kit.scene, kit.camera);
    gl.autoClear = clear;
  }, 1);
  return null;
}
