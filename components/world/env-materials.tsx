"use client";

import { useTexture } from "@react-three/drei";
import { useLayoutEffect, useMemo } from "react";
import { Color, MeshStandardMaterial, RepeatWrapping, SRGBColorSpace, type Texture } from "three";
import { NOISE } from "./env-glsl";
import { envUniforms } from "./env-state";
import { useDispose } from "./use-dispose";

export type PbrName = "asphalt_02" | "coast_sand_01" | "concrete_pavers" | "large_sandstone_blocks" | "rock_05" | "grass";
const URLS = (n: PbrName) => n === "grass"
  ? ["/textures/ground/grass-color.webp", "/textures/ground/grass-normal.webp"]
  : [`/textures/env/${n}-color.webp`, `/textures/env/${n}-normal.webp`, `/textures/env/${n}-rough.webp`];

/** Loads one CC0 PBR set (colour, normal, roughness) with repeat wrapping. */
export function usePbr(name: PbrName) {
  const maps = useTexture(URLS(name)) as Texture[];
  useLayoutEffect(() => { maps.forEach((m, i) => { m.wrapS = m.wrapT = RepeatWrapping; m.anisotropy = 8; if (i === 0) m.colorSpace = SRGBColorSpace; m.needsUpdate = true; }); }, [maps]);
  return maps;
}

export type WorldMaterialOptions = {
  scale: number;            // texture repeats per metre (world-space xz projection, so planes need no UVs)
  color?: string; roughness?: number; normalScale?: number;
  detile?: boolean;         // blend a rotated second sample by low-frequency noise: no visible tiling
  wet?: number;             // 0..1: how strongly rain/night dampness darkens and glosses this surface
  vary?: number;            // large-scale colour variation strength
  grass?: boolean;          // season colouring, frost and snow
  gain?: number;            // brightness multiplier on the albedo
  patches?: number;         // darker repair patches (roads)
};
export const grassUniforms = { uTint: { value: new Color("#ffffff") }, uDry: { value: new Color("#9c8f55") }, uDryAmount: { value: 0 }, uFrost: { value: 0 }, uGrassSat: { value: 1 } };

/** Standard PBR material projected from world xz, with noise variation, de-tiling and rain response. */
export function createWorldMaterial(maps: Texture[], o: WorldMaterialOptions) {
  const mat = new MeshStandardMaterial({ color: new Color(o.color ?? "#ffffff").multiplyScalar(o.gain ?? 1), map: maps[0], normalMap: maps[1], roughnessMap: maps[2], roughness: o.roughness ?? 1, metalness: 0 });
  const ns = o.normalScale ?? .6; mat.normalScale.set(ns, ns);
  const uv = (v: string) => `vec3 wn = abs(mat3(modelMatrix) * normal); vec2 ${v} = (wn.y > .6 ? vWPos.xz : (wn.x > wn.z ? vWPos.zy : vWPos.xy)) * ${o.scale.toFixed(4)};`;
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, envUniforms, grassUniforms);
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vWPos;")
      .replace("#include <uv_vertex>", `#include <uv_vertex>
        vWPos = (modelMatrix * vec4(position, 1.0)).xyz;
        ${uv("wuv")}
        #ifdef USE_MAP
          vMapUv = wuv;
        #endif
        #ifdef USE_NORMALMAP
          vNormalMapUv = wuv;
        #endif
        #ifdef USE_ROUGHNESSMAP
          vRoughnessMapUv = wuv;
        #endif`);
    const wet = (o.wet ?? 0).toFixed(3);
    s.fragmentShader = s.fragmentShader.replace("#include <common>", `#include <common>
      varying vec3 vWPos; uniform float uWet, uSnow, uNight; uniform vec3 uTint, uDry; uniform float uDryAmount, uFrost, uGrassSat;
      ${NOISE}`)
      .replace("#include <map_fragment>", `
        vec4 tA = texture2D(map, vMapUv);
        ${o.detile ? `vec4 tB = texture2D(map, mat2(.8,-.6,.6,.8) * vMapUv * .31 + vec2(.31,.7));
        float mixB = smoothstep(.3, .7, eFbm(vWPos.xz * .045));
        tA = mix(tA, tB, mixB);` : ""}
        diffuseColor *= tA;
        float macro = eFbm(vWPos.xz * .02) * .6 + eFbm(vWPos.xz * .17) * .4;
        diffuseColor.rgb *= 1. + (macro - .5) * ${(o.vary ?? .3).toFixed(2)} * 2.;
        ${o.patches ? `float wearP = smoothstep(.58, .64, eFbm(vWPos.xz * .11 + 3.7)); diffuseColor.rgb *= 1. - wearP * ${o.patches.toFixed(2)};
        diffuseColor.rgb *= .94 + .1 * eNoise(vWPos.xz * 7.);` : ""}
        ${o.grass ? `
        float lum = dot(diffuseColor.rgb, vec3(.3, .55, .15));
        diffuseColor.rgb = mix(vec3(lum), diffuseColor.rgb, uGrassSat);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(lum * 1.9) * vec3(.42, .78, .22), .62) * uTint;
        float dryN = smoothstep(.35, .75, eFbm(vWPos.xz * .06 + 11.) + (macro - .5) * .4);
        diffuseColor.rgb = mix(diffuseColor.rgb, uDry * (.8 + lum * .9), dryN * uDryAmount);
        float frostN = smoothstep(.5 - uFrost * .3, .62 - uFrost * .25, eFbm(vWPos.xz * .12 + 5.) + eNoise(vWPos.xz * 2.2) * .12);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.78, .82, .84), frostN * max(uFrost, uSnow) * .85);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.86, .9, .93), smoothstep(.2, .8, uSnow + (macro - .5)) * uSnow * .8);
        ` : ""}
        float puddle = smoothstep(.46, .58, eFbm(vWPos.xz * .33 + 1.3)) * smoothstep(.25, .8, uWet);
        float wetAmt = uWet * ${wet};
        diffuseColor.rgb *= 1. - wetAmt * (.28 + .3 * puddle);`)
      .replace("#include <roughnessmap_fragment>", `#include <roughnessmap_fragment>
        roughnessFactor = mix(roughnessFactor, mix(.38, .05, puddle), clamp(wetAmt * 1.3, 0., 1.));`);
  };
  // Colour and strength are uniforms: surfaces that differ only in those share one shader program.
  mat.customProgramCacheKey = () => JSON.stringify([o.scale, o.detile, o.wet, o.vary, o.grass, o.patches]);
  return mat;
}

export function useWorldMaterial(name: PbrName, o: WorldMaterialOptions) {
  const maps = usePbr(name);
  const key = JSON.stringify(o);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const material = useMemo(() => createWorldMaterial(maps, o), [maps, key]);
  useDispose(() => material.dispose(), [material]);
  return material;
}
