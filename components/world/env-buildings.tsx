"use client";

import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import { BoxGeometry, BufferGeometry, CanvasTexture, Color, Float32BufferAttribute, Matrix4, MeshStandardMaterial, SRGBColorSpace, type Mesh } from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { NOISE, SKY_FN } from "./env-glsl";
import { envUniforms } from "./env-state";
import { BUILDINGS } from "./layout";
import { isPhone } from "./quality";
import { useDispose } from "./use-dispose";
import { glowing, glowLevel } from "./glow";

const NAMES = ["NOVA CAFE", "LUMEN BOOKS", "HARBOR & CO", "PIXEL PIZZA", "ORBIT SPORTS", "MAPLE BAKERY", "BYTE BAR", "SOLSTICE"];
const NEON = ["#ff4fa3", "#35e0ff", "#ffb23a", "#7dff6a", "#b278ff", "#ff6b4a"];

function rng(seed: number) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

function signAtlas() {
  const c = document.createElement("canvas"); c.width = 1024; c.height = 512;
  const g = c.getContext("2d")!;
  NAMES.forEach((name, i) => {
    const x = (i % 2) * 512, y = Math.floor(i / 2) * 128, col = NEON[i % NEON.length];
    g.fillStyle = "#14181d"; g.fillRect(x, y, 512, 128);
    g.strokeStyle = col; g.lineWidth = 6; g.strokeRect(x + 8, y + 8, 496, 112);
    g.fillStyle = col; g.font = "700 62px system-ui, sans-serif"; g.textAlign = "center"; g.textBaseline = "middle";
    g.shadowColor = col; g.shadowBlur = 14; g.fillText(name, x + 256, y + 66); g.shadowBlur = 0;
  });
  const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; t.anisotropy = 4; return t;
}

/** One merged mesh for every tower: facade, windows, balconies, shops, roof plant and parapet. */
function buildGeometry() {
  const parts: BufferGeometry[] = [];
  const add = (w: number, h: number, d: number, x: number, y: number, z: number, color: Color, seed: number, kind: number) => {
    const g = new BoxGeometry(w, h, d); g.applyMatrix4(new Matrix4().makeTranslation(x, y, z));
    const n = g.getAttribute("position").count;
    g.setAttribute("color", new Float32BufferAttribute(Array.from({ length: n }, () => [color.r, color.g, color.b]).flat(), 3));
    g.setAttribute("aSeed", new Float32BufferAttribute(new Array(n).fill(seed), 1));
    g.setAttribute("aKind", new Float32BufferAttribute(new Array(n).fill(kind), 1));
    parts.push(g);
  };
  const r = rng(77);
  BUILDINGS.forEach((b, i) => {
    const seed = r(), color = new Color(b.color).multiplyScalar(.95 + r() * .15);
    add(b.width, b.height, b.depth, b.x, b.height / 2, b.z, color, seed, 0);
    add(b.width + .6, .8, b.depth + .6, b.x, b.height + .4, b.z, new Color("#8d949a"), seed, 1);
    // roof plant: air-conditioning units, a stair head and a water tank
    add(b.width * .28, 2.4, b.depth * .3, b.x + (r() - .5) * b.width * .4, b.height + 2, b.z + (r() - .5) * b.depth * .4, new Color("#a6aaad"), seed, 1);
    for (let k = 0; k < 4; k++) add(1.6 + r(), 1 + r() * .6, 1.2 + r(), b.x + (r() - .5) * (b.width - 3), b.height + 1.3, b.z + (r() - .5) * (b.depth - 3), new Color("#c5c8c9"), seed, 1);
    void i;
  });
  const merged = mergeGeometries(parts, false)!; parts.forEach(p => p.dispose()); return merged;
}

function buildSigns() {
  const r = rng(5), parts: BufferGeometry[] = [];
  BUILDINGS.forEach((b, i) => {
    if (r() < .25) return;
    const face = b.x > 0 ? -1 : 1, name = Math.floor(r() * NAMES.length);
    const g = new BoxGeometry(.2, 1.5, 6); // thin sign box facing the island centre
    g.translate(b.x + face * (b.width / 2 + .12), 4.3, b.z + (r() - .5) * (b.depth - 8));
    const uv = g.getAttribute("uv"), col = name % 2, row = Math.floor(name / 2);
    for (let k = 0; k < uv.count; k++) uv.setXY(k, (col + uv.getX(k)) / 2, 1 - (row + 1 - uv.getY(k)) / 4);
    parts.push(g); void i;
  });
  if (!parts.length) return null;
  const merged = mergeGeometries(parts, false)!; parts.forEach(p => p.dispose()); return merged;
}

const FACADE = /* glsl */ `
float aaRect(vec2 f, vec2 a, vec2 b, vec2 w){ vec2 m = smoothstep(a - w, a + w, f) * (1. - smoothstep(b - w, b + w, f)); return m.x * m.y; }
void facade(out vec3 albedo, out float glass, out vec3 emis, vec3 base, float seed){
  vec3 N = normalize(vWN);
  glass = 0.; emis = vec3(0.); albedo = base;
  float grime = eFbm(vWPos.xz * .15 + vWPos.y * .05) * .5 + eNoise(vWPos.xz * 1.5 + vWPos.y * .7) * .2;
  albedo *= .86 + grime * .3;
  if (vKind > .5) { albedo *= .85 + eNoise(vWPos.xz * 3.) * .2; return; }
  if (abs(N.y) > .5) { albedo = vec3(.28, .29, .3) * (.8 + grime * .4); return; }
  float along = abs(N.x) > .5 ? vWPos.z : vWPos.x;
  float cw = 2.8 + fract(seed * 7.3) * 1.2, ch = 3.6;
  vec2 cell = vec2((along + seed * 31.) / cw, vWPos.y / ch);
  vec2 fw = fwidth(cell) * 1.2; vec2 f = fract(cell), id = floor(cell);
  float far = smoothstep(.35, .9, max(fw.x, fw.y));
  float floorNo = id.y;
  vec3 V = normalize(uCam - vWPos);
  float fres = .1 + .9 * pow(1. - max(dot(N, V), 0.), 3.);
  vec3 R = reflect(-V, N);
  vec3 sky = skyColor(R) * (.35 + .65 * fres);
  float hsh = eHash(id + seed * 13.);
  if (vWPos.y < 4.6) {
    // ground floor: shopfront glass between piers, neon fascia above
    float pier = smoothstep(.02, .06, abs(fract((along + seed * 17.) / 2.4) - .5) - .06 + .05);
    float shop = aaRect(vec2(fract((along + seed * 17.) / 2.4), vWPos.y), vec2(.08, .35), vec2(.92, 3.55), fw * vec2(1., 1.));
    glass = shop; albedo = mix(albedo * .85, vec3(.03, .045, .055), shop);
    float lit = step(.28, eHash(vec2(floor((along + seed * 17.) / 2.4), seed * 9.)));
    emis += vec3(1., .78, .5) * shop * lit * (.25 + uNight * 1.6) * (.6 + .4 * smoothstep(3.5, .4, vWPos.y));
    float band = aaRect(vec2(0., vWPos.y), vec2(-1., 3.7), vec2(1., 4.45), vec2(1., .05));
    vec3 neon = .5 + .5 * cos(6.2831 * (vec3(0., .33, .67) + fract(seed * 5. + floor(along / 9.) * .37)));
    albedo = mix(albedo, neon * .35, band);
    emis += neon * band * (.12 + uNight * 1.4);
    emis += sky * shop * .6;
    return;
  }
  float win = aaRect(f, vec2(.16, .2), vec2(.84, .8), fw);
  float inner = aaRect(f, vec2(.2, .24), vec2(.8, .76), fw);
  float slab = aaRect(f, vec2(-1., -.01), vec2(2., .1), fw);
  float sill = aaRect(f, vec2(.12, .12), vec2(.88, .2), fw);
  albedo = mix(albedo, albedo * 1.1 + .04, sill);
  albedo = mix(albedo, albedo * .72, slab);
  albedo = mix(albedo, vec3(.04, .055, .07), win);
  glass = inner;
  float shade = .55 + .45 * smoothstep(.76, .45, f.y) * (.7 + .3 * smoothstep(.2, .45, f.x) * smoothstep(.8, .55, f.x));
  float lit = step(.62, hsh) * (1. - far * .3);
  vec3 warm = mix(vec3(1., .72, .4), vec3(.75, .85, 1.), step(.86, fract(hsh * 7.)));
  emis += sky * inner * shade * (.7 + .3 * hsh);
  emis += warm * inner * lit * (.04 + uNight * 1.7) * (.6 + .4 * smoothstep(.2, .7, f.y));
  float bal = step(.82, eHash(id + 3.3 + seed)) * step(.5, fract(floorNo * .5 + .25));
  float rail = aaRect(f, vec2(.05, .1), vec2(.95, .42), fw) * bal;
  float bars = step(.5, fract(f.x * 14.));
  albedo = mix(albedo, albedo * (.55 + .4 * bars), rail * .85);
  glass *= 1. - rail * .5;
  albedo = mix(albedo, albedo * .9 + .05, far * .8);
}`;

function createMaterial() {
  const mat = new MeshStandardMaterial({ vertexColors: true, roughness: .85, metalness: 0 });
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, envUniforms, { uGlowLevel: glowLevel });
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nattribute float aSeed; attribute float aKind; varying float vSeed; varying float vKind; varying vec3 vWPos; varying vec3 vWN;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvSeed = aSeed; vKind = aKind; vWPos = position; vWN = normal;");
    s.fragmentShader = s.fragmentShader.replace("#include <common>", `#include <common>
      varying float vSeed; varying float vKind; varying vec3 vWPos; varying vec3 vWN; uniform vec3 uCam; uniform float uGlowLevel;
      ${NOISE}${SKY_FN}${FACADE}`)
      .replace("#include <color_fragment>", `#include <color_fragment>
        float gMask; vec3 gEmis; vec3 gAlb; facade(gAlb, gMask, gEmis, diffuseColor.rgb, vSeed); diffuseColor.rgb = gAlb;`)
      .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\nroughnessFactor = mix(.88, .07, gMask);")
      .replace("#include <metalnessmap_fragment>", "#include <metalnessmap_fragment>\nmetalnessFactor = gMask * .35;")
      .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\ntotalEmissiveRadiance += gEmis;")
      // Lit windows glow a little (see glow.ts).
      .replace("#include <dithering_fragment>", "#include <dithering_fragment>\ngl_FragColor.a = 1. - uGlowLevel * .35 * min(1., max(gEmis.r, max(gEmis.g, gEmis.b)));");
  };
  mat.customProgramCacheKey = () => "facade";
  return mat;
}

export function FacadeBuildings() {
  const geometry = useMemo(buildGeometry, []);
  const signs = useMemo(buildSigns, []);
  const material = useMemo(createMaterial, []);
  const atlas = useMemo(signAtlas, []);
  const signMat = useMemo(() => glowing(new MeshStandardMaterial({ map: atlas, emissiveMap: atlas, emissive: new Color("#ffffff"), emissiveIntensity: .4, roughness: .5 }), 0.4), [atlas]);
  const mesh = useRef<Mesh>(null);
  useFrame(() => { signMat.emissiveIntensity = .35 + envUniforms.uNight.value * 1.5; });
  useDispose(() => { geometry.dispose(); signs?.dispose(); material.dispose(); signMat.dispose(); atlas.dispose(); }, [geometry, signs, material, signMat, atlas]);
  return <>
    <mesh ref={mesh} geometry={geometry} material={material} castShadow={!isPhone()} receiveShadow />
    {signs && <mesh geometry={signs} material={signMat} />}
  </>;
}
