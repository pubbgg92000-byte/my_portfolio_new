"use client";

// Distant hills behind the sea: one merged mesh, one draw call, tinted toward the sky by the fog.
import { useMemo } from "react";
import { BufferGeometry, Color, DoubleSide, Float32BufferAttribute, MeshStandardMaterial } from "three";
import { NOISE } from "./env-glsl";
import { envUniforms } from "./env-state";
import { crest, RIDGE_FOOT, RIDGES } from "./ridge-shape";
import { useDispose } from "./use-dispose";

const SEGMENTS = 220, ROWS = 7;
const wave = (a: number, k: number, p: number) => Math.sin(a * k + p);
export function Ridge() {
  const geometry = useMemo(() => {
    const position: number[] = [], color: number[] = [], index: number[] = [];
    const low = new Color("#52704a"), high = new Color("#8d9384"), c = new Color();
    for (const layer of [0, 1] as const) {
      const base = position.length / 3, radius = RIDGES[layer].radius;
      for (let i = 0; i <= SEGMENTS; i++) {
        const angle = (i / SEGMENTS - .5) * Math.PI;
        const top = crest(angle, layer);
        for (let j = 0; j <= ROWS; j++) {
          const v = j / ROWS;
          // Spurs and gullies: the slope moves in and out along the ridge.
          const r = radius - (1 - v) * (110 + 35 * wave(angle, 31, layer + v * 2)) + 12 * wave(angle, 67, v * 5);
          position.push(Math.sin(angle) * r, RIDGE_FOOT + top * v ** 1.25, -Math.cos(angle) * r);
          c.copy(low).lerp(high, Math.max(0, v * top / 95 - .25)).multiplyScalar(.9 + .12 * wave(angle, 53, v * 9));
          color.push(c.r, c.g, c.b);
          if (i < SEGMENTS && j < ROWS) {
            const a = base + i * (ROWS + 1) + j, b = a + ROWS + 1;
            index.push(a, b, a + 1, b, b + 1, a + 1);
          }
        }
      }
    }
    const g = new BufferGeometry();
    g.setAttribute("position", new Float32BufferAttribute(position, 3));
    g.setAttribute("color", new Float32BufferAttribute(color, 3));
    g.setIndex(index);
    g.computeVertexNormals();
    return g;
  }, []);
  // Woods below, broken rock above, gullies running down the slope. Snow settles from the tops down while it is snowing.
  const material = useMemo(() => {
    const m = new MeshStandardMaterial({ vertexColors: true, roughness: 1, side: DoubleSide });
    m.onBeforeCompile = (shader) => {
      shader.uniforms.uSnow = envUniforms.uSnow;
      shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vRidge;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvRidge = vec3(atan(position.x, -position.z) * 640., position.y, length(position.xz));");
      shader.fragmentShader = shader.fragmentShader.replace("#include <common>", `#include <common>\nvarying vec3 vRidge; uniform float uSnow;\n${NOISE}`)
        .replace("#include <color_fragment>", `#include <color_fragment>
        float broken = eFbm(vec2(vRidge.x * .06, vRidge.y * .11 + vRidge.z * .02));
        float gully = eNoise(vec2(vRidge.x * .055 + broken * 2., vRidge.y * .012));
        float bare = smoothstep(.52, .6, broken * .7 + vRidge.y / 170.);
        vec3 woods = diffuseColor.rgb * (.62 + .6 * eNoise(vec2(vRidge.x * .22, vRidge.y * .3)));
        vec3 stone = mix(vec3(.05, .05, .045), vec3(.27, .25, .21), smoothstep(.25, .7, broken)) * (.6 + .7 * gully);
        diffuseColor.rgb = mix(woods, stone, bare * .85) * (.78 + .34 * gully);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.86, .9, .95), uSnow * smoothstep(8., 62., vRidge.y + (gully - .5) * 26.) * .85);`);
    };
    return m;
  }, []);
  useDispose(() => { geometry.dispose(); material.dispose(); }, [geometry, material]);
  return <mesh geometry={geometry} material={material} frustumCulled={false} matrixAutoUpdate={false} />;
}
