"use client";

import { useTexture } from "@react-three/drei";
import { useLayoutEffect, useMemo } from "react";
import { Color, MeshStandardMaterial, RepeatWrapping, SRGBColorSpace, type Texture } from "three";
import { NOISE } from "./env-glsl";
import { envUniforms } from "./env-state";
import { STREET_VERTEX, streetFragment, type StreetSurface } from "./street-surface";
import { useDispose } from "./use-dispose";

export type PbrName = "asphalt_02" | "coast_sand_01" | "concrete_pavers" | "large_sandstone_blocks" | "rock_05" | "grass";
const URLS = (n: PbrName) => n === "grass"
  ? ["/textures/ground/grass-color.webp", "/textures/ground/grass-normal.webp"]
  : [`/textures/env/${n}-color.webp`, `/textures/env/${n}-normal.webp`, `/textures/env/${n}-rough.webp`];

/** Asks for the ground of the first view at once. Each surface waits for the one before it when the scene asks for them one by one. */
export const preloadGround = () => (["grass", "coast_sand_01", "concrete_pavers", "asphalt_02", "large_sandstone_blocks"] as const).forEach((n) => useTexture.preload(URLS(n)));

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
  hill?: boolean;           // rock on steep ground and earth on the trail, from the `hill` attribute
  tide?: number;            // radius of the waterline: waves run up the sand from there and leave it wet
  street?: StreetSurface;   // a road or pavement with its wear (street-surface.ts); the geometry needs the `street` attribute
};
export const grassUniforms = { uTint: { value: new Color("#ffffff") }, uDry: { value: new Color("#9c8f55") }, uDryAmount: { value: 0 }, uFrost: { value: 0 }, uGrassSat: { value: 1 }, /** Fallen leaves on the streets, 0 to 1. */ uLeaves: { value: 0 }, /** 1 in winter. */ uWinter: { value: 0 } };

/** Height of the lying snow, 0 to 1: long drifts with ripples across them. */
const SNOW_HEIGHT = /* glsl */ `
      float snowHeight(vec2 p){ vec2 q = vec2(p.x * .8 + p.y * .6, p.y * .8 - p.x * .6); return eNoise(q * vec2(.07, .16)) * .55 + eNoise(q * vec2(.3, .75) + 4.) * .3 + eNoise(q * vec2(1.1, 2.9) + 9.) * .15; }`;

/** Standard PBR material projected from world xz, with noise variation, de-tiling and rain response. */
export function createWorldMaterial(maps: Texture[], o: WorldMaterialOptions) {
  const mat = new MeshStandardMaterial({ color: new Color(o.color ?? "#ffffff").multiplyScalar(o.gain ?? 1), map: maps[0], normalMap: maps[1], roughnessMap: maps[2] ?? null, roughness: o.roughness ?? 1, metalness: 0 });
  const ns = o.normalScale ?? .6; mat.normalScale.set(ns, ns);
  const uv = (v: string) => `vec3 wn = abs(mat3(modelMatrix) * normal); vec2 ${v} = (wn.y > .6 ? vWPos.xz : (wn.x > wn.z ? vWPos.zy : vWPos.xy)) * ${o.scale.toFixed(4)};`;
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, envUniforms, grassUniforms);
    s.vertexShader = s.vertexShader.replace("#include <common>", `#include <common>\nvarying vec3 vWPos;${o.hill ? "attribute vec2 hill; varying vec2 vHill;" : ""}${o.street ? STREET_VERTEX.declare : ""}`)
      .replace("#include <uv_vertex>", `#include <uv_vertex>
        vWPos = (modelMatrix * vec4(position, 1.0)).xyz;${o.hill ? "vHill = hill;" : ""}${o.street ? STREET_VERTEX.main : ""}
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
    const wet = (o.wet ?? 0).toFixed(3), street = o.street && streetFragment(o.street);
    s.fragmentShader = s.fragmentShader.replace("#include <common>", `#include <common>
      varying vec3 vWPos;${o.hill ? "varying vec2 vHill;" : ""} uniform float uWet, uRain, uSnow, uNight, uTime, uOvercast; uniform vec3 uTint, uDry; uniform float uDryAmount, uFrost, uGrassSat;
      ${NOISE}${o.grass ? SNOW_HEIGHT : ""}${street ? street.declare : ""}${o.wet ? `
      // Rings of falling drops: each square of a grid has one drop at a time, at its own place and moment. Returns the slope.
      vec2 drops(vec2 p, float t){ vec2 sum = vec2(0.); for (int k = 0; k < 2; k++) { vec2 c = floor(p), h = vec2(eHash(c + 3.1), eHash(c + 7.7)); float age = fract(t + h.x * 9.), d; vec2 f = fract(p) - .3 - .4 * vec2(eHash(c + floor(t + h.x * 9.)), h.y); d = length(f);
        float w = d - age * .42; sum += f / max(d, .02) * sin(w * 60.) * smoothstep(.07, .0, abs(w)) * (1. - age); p = p * 1.37 + 5.3; t *= 1.13; } return sum; }` : ""}`)
      .replace("#include <map_fragment>", `
        vec4 tA = texture2D(map, vMapUv);
        ${o.detile ? `vec4 tB = texture2D(map, mat2(.8,-.6,.6,.8) * vMapUv * .31 + vec2(.31,.7));
        float mixB = smoothstep(.3, .7, eFbm(vWPos.xz * .045));
        tA = mix(tA, tB, mixB);` : ""}
        diffuseColor *= tA;
        float macro = eFbm(vWPos.xz * .02) * .6 + eFbm(vWPos.xz * .17) * .4;
        diffuseColor.rgb *= 1. + (macro - .5) * ${(o.vary ?? .3).toFixed(2)} * 2.;
        ${street ? street.colour : ""}
        ${o.grass ? `
        float lum = dot(diffuseColor.rgb, vec3(.3, .55, .15));
        diffuseColor.rgb = mix(vec3(lum), diffuseColor.rgb, uGrassSat);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(lum * 1.9) * vec3(.42, .78, .22), .62) * uTint;
        float dryN = smoothstep(.35, .75, eFbm(vWPos.xz * .06 + 11.) + (macro - .5) * .4);
        diffuseColor.rgb = mix(diffuseColor.rgb, uDry * (.8 + lum * .9), dryN * uDryAmount);
        ${o.hill ? `
        // Layered rock: bands follow the height, broken up by noise.
        float band = eFbm(vec2(vWPos.y * 1.1 + eFbm(vWPos.xz * .12) * 3., vWPos.x * .06 + vWPos.z * .05));
        float rough = eNoise(vWPos.xz * 1.7 + vWPos.y * 2.3);
        vec3 rock = mix(vec3(.27, .24, .2), vec3(.52, .47, .4), band) * (.72 + .5 * rough);
        diffuseColor.rgb = mix(diffuseColor.rgb, rock, smoothstep(.3, .7, vHill.x + (rough - .5) * .5));
        vec3 earth = mix(vec3(.36, .27, .18), vec3(.5, .4, .28), rough) * (.8 + lum * .5);
        diffuseColor.rgb = mix(diffuseColor.rgb, earth, smoothstep(.35, .75, vHill.y + (rough - .5) * .25) * .9);` : ""}
        float frostN = smoothstep(.5 - uFrost * .3, .62 - uFrost * .25, eFbm(vWPos.xz * .12 + 5.) + eNoise(vWPos.xz * 2.2) * .12);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.78, .82, .84), frostN * max(uFrost, uSnow) * .85${o.hill ? " * (1. - max(smoothstep(.25, .8, vHill.x + (rough - .5) * .7) * .85, smoothstep(.35, .75, vHill.y + (rough - .5) * .25) * .8))" : ""});
        float snowLies = smoothstep(.2, .8, uSnow + (macro - .5)) * uSnow${o.hill ? " * (1. - max(smoothstep(.25, .8, vHill.x + (rough - .5) * .7) * .85, smoothstep(.35, .75, vHill.y + (rough - .5) * .25) * .8))" : ""};
        if (snowLies > .01) {
          // Drifts lie across the wind: lit crests, blue hollows, and a few tufts of grass where the snow is thin.
          float crest = snowHeight(vWPos.xz), near = 1. - smoothstep(25., 70., length(vViewPosition));
          vec3 snow = mix(vec3(.5, .62, .79), vec3(.84, .87, .91), smoothstep(.3, .62, mix(.52, crest, .35 + .65 * near)));
          float thin = smoothstep(.36, .27, crest) * smoothstep(.5, .72, eNoise(vWPos.xz * 5.)) * near;
          float glint = step(.9965, eHash(floor(vWPos.xz * 46.))) * step(.5, fract(eHash(floor(vWPos.xz * 46.) + 9.) * 7. + dot(normalize(vViewPosition), vec3(5., 3., 4.)))) * near;
          diffuseColor.rgb = mix(diffuseColor.rgb, snow + glint * .9, snowLies * (.94 - .7 * thin));
        }
        ` : ""}
        // Shadows of passing clouds, fainter under a closed sky and gone at night.
        float clouds = (.7 + uOvercast * (.9 - 1.5 * uOvercast)) * (1. - uNight);
        if (clouds > .01) diffuseColor.rgb *= 1. - .3 * clouds * smoothstep(.46, .64, eNoise(vWPos.xz * .027 + vec2(uTime * .08, uTime * .03)));
        float puddle = smoothstep(.46, .58, eFbm(vWPos.xz * .33 + 1.3)) * smoothstep(.25, .8, uWet);
        float wetAmt = uWet * ${wet};
        diffuseColor.rgb *= 1. - wetAmt * (.28 + .3 * puddle);
        ${o.tide ? `
        // Each stretch of the beach has its own wave: up quickly, back slowly. The sand it has reached stays dark.
        float fromSea = ${o.tide.toFixed(2)} - length(vWPos.xz), film = 0., damp = 0., lace = 0.;
        if (fromSea > -2. && fromSea < 9.) {
          float along = atan(vWPos.z, vWPos.x) * 14., ragged = eFbm(vWPos.xz * .5) * 1.6 + eNoise(vWPos.xz * 2.6) * .35;
          float beat = fract(uTime * .13 + eNoise(vec2(along, 3.)) * 1.7), run = smoothstep(0., .3, beat) * (1. - smoothstep(.36, 1., beat));
          float front = .3 + 3.4 * run + ragged - .8;
          film = 1. - smoothstep(front - .5, front, fromSea);
          damp = 1. - smoothstep(3., 4.8, fromSea - ragged * .8 + .8);
          float edge = abs(fromSea - front + .1);
          lace = (1. - smoothstep(.03, .2, edge)) * (.35 + .65 * eNoise(vWPos.xz * 9.)) + film * smoothstep(.62, .8, eFbm(vWPos.xz * 2.2 + uTime * .1)) * .5 * run;
          diffuseColor.rgb *= 1. - .42 * damp - .12 * film;
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.9, .94, .94), clamp(lace, 0., 1.) * (1. - .5 * uNight) * .85);
        }` : ""}`)
      .replace("#include <roughnessmap_fragment>", `#include <roughnessmap_fragment>
        ${street ? street.rough : ""}
        roughnessFactor = mix(roughnessFactor, mix(.38, .05, puddle), clamp(wetAmt * 1.3, 0., 1.));${o.tide ? "roughnessFactor = mix(mix(roughnessFactor, .42, damp), .07, film * (1. - lace));" : ""}`);
    if (o.grass) s.fragmentShader = s.fragmentShader.replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
        if (uSnow > .01) {
          // The snow covers the grain of the grass and has its own relief.
          float far = smoothstep(20., 70., length(vViewPosition)), h = snowHeight(vWPos.xz);
          vec2 slope = vec2(snowHeight(vWPos.xz + vec2(.35, 0.)) - h, snowHeight(vWPos.xz + vec2(0., .35)) - h) * 2.6 * (1. - far);
          normal = normalize(mix(normal, normalize(nonPerturbedNormal - mat3(viewMatrix) * vec3(slope.x, 0., slope.y)), uSnow * .9));
        }`);
    if (street) s.fragmentShader = s.fragmentShader.replace("#include <metalnessmap_fragment>", "#include <metalnessmap_fragment>\nmetalnessFactor = streetMetal;");
    if (o.wet) s.fragmentShader = s.fragmentShader.replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
        // Standing water lies flat over the grain of the ground, and shows every drop.
        float water = puddle * clamp(wetAmt * 1.2, 0., 1.);
        if (water > .01) {
          float close = 1. - smoothstep(9., 22., length(vViewPosition));
          normal = normalize(mix(normal, nonPerturbedNormal, water * .92));
          if (close * uRain > .01) { vec2 slope = drops(vWPos.xz * 2.6, uTime * 1.5) * close * uRain * water * .3; normal = normalize(normal + mat3(viewMatrix) * vec3(slope.x, 0., slope.y)); }
        }`);
  };
  // Colour and strength are uniforms: surfaces that differ only in those share one shader program.
  mat.customProgramCacheKey = () => JSON.stringify([o.scale, o.detile, o.wet, o.vary, o.grass, o.street, o.hill, o.tide]);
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
