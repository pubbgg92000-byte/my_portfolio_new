"use client";

// Distant hills behind the sea: one merged mesh, one draw call, with distance-dependent haze.
import { useMemo } from "react";
import { BufferGeometry, Color, DoubleSide, Float32BufferAttribute, MeshStandardMaterial } from "three";
import { AIR } from "./beauty-air";
import { erodeSlope } from "./beauty-erosion";
import { NOISE } from "./env-glsl";
import { envUniforms } from "./env-state";
import { crest, RIDGE_FOOT, RIDGES } from "./ridge-shape";
import { useDispose } from "./use-dispose";
import { Squares } from "./squares";

const SEGMENTS = 220, ROWS = 7;
const wave = (a: number, k: number, p: number) => Math.sin(a * k + p);
export function Ridge() {
  const geometry = useMemo(() => {
    const position: number[] = [], color: number[] = [], index: number[] = [];
    const low = new Color("#52704a"), high = new Color("#8d9384"), c = new Color();
    for (const layer of [0, 1] as const) {
      const base = position.length / 3, radius = RIDGES[layer].radius;
      const heights = new Float32Array((SEGMENTS + 1) * (ROWS + 1));
      for (let i = 0; i <= SEGMENTS; i++) {
        const top = crest((i / SEGMENTS - .5) * Math.PI, layer);
        for (let j = 0; j <= ROWS; j++) heights[i * (ROWS + 1) + j] = top * (j / ROWS) ** 1.25;
      }
      const channels = erodeSlope(heights, SEGMENTS + 1, ROWS + 1);
      for (let i = 0; i <= SEGMENTS; i++) {
        const angle = (i / SEGMENTS - .5) * Math.PI;
        const top = crest(angle, layer);
        for (let j = 0; j <= ROWS; j++) {
          const v = j / ROWS;
          // Spurs and gullies: the slope moves in and out along the ridge.
          const k = i * (ROWS + 1) + j;
          const r = radius - (1 - v) * (110 + 35 * wave(angle, 31, layer + v * 2)) + (1 - v) * 17 * wave(angle, 67, v * 5) + 9 * channels[k] * (1 - v);
          position.push(Math.sin(angle) * r, RIDGE_FOOT + heights[k], -Math.cos(angle) * r);
          c.copy(low).lerp(high, Math.max(0, v * top / 95 - .25)).multiplyScalar(.9 - .35 * channels[k] + .12 * wave(angle, 53, v * 9));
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
    const m = new MeshStandardMaterial({ vertexColors: true, roughness: 1, side: DoubleSide, fog: false });
    m.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, envUniforms);
      shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vRidge, vMountain, vSlope;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvSlope = normal; vMountain = position; vRidge = vec3(atan(position.x, -position.z) * 640., position.y, length(position.xz));");
      shader.fragmentShader = shader.fragmentShader.replace("#include <common>", `#include <common>\nvarying vec3 vRidge, vMountain, vSlope; uniform float uSnow, uNight, uOvercast; uniform vec3 uHorizon, uZenith, uSunDir, uSunColor, uCam;\n${NOISE}${AIR}`)
        .replace("#include <color_fragment>", `#include <color_fragment>
        float broken = eFbm(vec2(vRidge.x * .06, vRidge.y * .11 + vRidge.z * .02));
        float gully = eNoise(vec2(vRidge.x * .055 + broken * 2., vRidge.y * .012));
        float slope = 1. - abs(normalize(vSlope).y);
        float height = vRidge.y + (broken - .5) * 34. + (gully - .5) * 16.;
        float bare = smoothstep(.45, .78, height / 133. + slope * .83);
        float cover = smoothstep(77., 103., height + uSnow * 74. - slope * 29.);
        vec3 turf = diffuseColor.rgb * (.62 + .6 * eNoise(vec2(vRidge.x * .22, vRidge.y * .3)));
        float strata = .9 + .1 * sin(vRidge.y * .82 + broken * 9. + vRidge.x * .05);
        vec3 stone = mix(vec3(.055,.048,.044), vec3(.31,.27,.23), broken) * strata;
        vec3 snow = mix(vec3(.53,.65,.79), vec3(.95,.97,1.), gully);
        diffuseColor.rgb = mix(mix(turf, stone, bare) * (.46 + .91 * gully), snow, cover);`)
        .replace("#include <opaque_fragment>", `
        vec3 ray = vMountain - uCam;
        outgoingLight = mountainAir(outgoingLight, length(ray), vMountain.y, dot(normalize(ray), uSunDir));
        #include <opaque_fragment>`);
    };
    return m;
  }, []);
  useDispose(() => { geometry.dispose(); material.dispose(); }, [geometry, material]);
  return <Squares geometry={geometry} material={material} side={200} matrixAutoUpdate={false} />;
}
