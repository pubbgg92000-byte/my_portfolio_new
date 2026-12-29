"use client";

import { useEffect, useMemo, useRef } from "react";
import { isPhone, worldQuality } from "./quality";
import { type InstancedMesh, CanvasTexture, Color, DoubleSide, DynamicDrawUsage, InstancedBufferAttribute, PlaneGeometry, ShaderLib, ShaderMaterial, SRGBColorSpace, UniformsUtils, type BufferGeometry } from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { Season } from "./climate";
import { NOISE } from "./env-glsl";
import { envUniforms } from "./env-state";
import { COAST, COAST_GLSL } from "./coast-road";
import { ISLAND_RADIUS, LANDMARKS, PLAZA, POND, RING } from "./layout";
import { BARE, BARE_EAST } from "./back-streets";
import { MORE_BARE } from "./more-blocks";
import { NORTH_WALK } from "./north-row";
import { WALKS } from "./terrace";
import { useDispose } from "./use-dispose";
import { useFrame } from "@react-three/fiber";
import { openings } from "./outdoors";
import { createCone } from "./view-cone";
import { GardenBeds } from "./env-beauty-gardens";
import { ApproachPlanting } from "./env-beauty-approach";

const BLADE: Record<Season, string> = { spring: "#8fc24c", summer: "#74a63e", autumn: "#9aa84a", winter: "#86a85a" };

function bladeTexture() {
  const c = document.createElement("canvas"); c.width = c.height = 128;
  const g = c.getContext("2d")!; let seed = 3; const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 30; i++) {
    const x = 8 + r() * 112, h = 44 + r() * 80, w = 1.3 + r() * 2, lean = (r() - .5) * 40;
    const grad = g.createLinearGradient(0, 128, 0, 128 - h); grad.addColorStop(0, "rgb(128,152,92)"); grad.addColorStop(1, `rgb(${200 + r() * 55},${225 + r() * 30},${150 + r() * 40})`);
    g.fillStyle = grad; g.beginPath(); g.moveTo(x - w, 128); g.quadraticCurveTo(x - w * .4 + lean * .3, 128 - h * .6, x + lean, 128 - h); g.quadraticCurveTo(x + w * .4 + lean * .3, 128 - h * .6, x + w, 128); g.fill();
  }
  const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; t.anisotropy = 4; return t;
}
function flowerTexture() {
  const c = document.createElement("canvas"); c.width = c.height = 128;
  const g = c.getContext("2d")!; let seed = 11; const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 9; i++) {
    const x = 12 + r() * 104, top = 18 + r() * 50;
    g.strokeStyle = "rgb(80,130,60)"; g.lineWidth = 2; g.beginPath(); g.moveTo(x, 128); g.quadraticCurveTo(x + (r() - .5) * 14, 90, x, top); g.stroke();
    g.fillStyle = "rgb(95,150,70)"; g.beginPath(); g.ellipse(x + 6, 100 - r() * 14, 9, 3, -.5, 0, Math.PI * 2); g.fill();
    g.fillStyle = "rgb(255,255,255)"; for (let k = 0; k < 8; k++) {
      const a = k * Math.PI / 4 + i;
      g.beginPath(); g.ellipse(x + Math.cos(a) * 5, top + Math.sin(a) * 4, 5, 2.3, a, 0, Math.PI * 2); g.fill();
    }
    g.fillStyle = "#ffb337"; g.beginPath(); g.arc(x, top, 3, 0, Math.PI * 2); g.fill();
  }
  const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; return t;
}
/** Random yaw keeps two crossed planes readable. Grass has more tufts rather than more planes; flowers get three on computers. */
function tuftGeometry(w: number, h: number, full = false): BufferGeometry {
  const angles = !full || isPhone() ? [0, Math.PI / 2] : [0, Math.PI / 3, -Math.PI / 3];
  const planes = angles.map(a => { const p = new PlaneGeometry(w, h); p.translate(0, h / 2, 0); p.rotateY(a); return p; });
  const g = mergeGeometries(planes)!; planes.forEach(p => p.dispose()); return g;
}

const MASK = /* glsl */ `
float ringSdf(vec2 p){ vec2 q = abs(p) - vec2(${RING.halfWidth}. - ${RING.corner}., ${RING.halfDepth}. - ${RING.corner}.); return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - ${RING.corner}.; }
${COAST_GLSL}
/* 0 = no vegetation here, 1 = full, with a bias towards the verges of roads. */
float growMask(vec2 p){
  if (abs(p.y-8.3)<1.6 && abs(p.x+88.4)<4.) return 0.;
  if (p.y > -10. && p.y < 12.3 && abs(p.x+88.4-.55*sin((p.y+3.)*.47)) < 1.68+.18*cos(p.y*.68)) return 0.;
  float rs = abs(ringSdf(p));
  if (rs < ${RING.roadWidth / 2 + 3.2}) return 0.; // with its pavement, which bows out a little, and the parking places
  ${[...WALKS, NORTH_WALK].map((w) => `if (abs(p.x - ${w.x.toFixed(2)}) < ${(w.w / 2 + .3).toFixed(2)} && abs(p.y - ${w.z.toFixed(1)}) < ${(w.d / 2 + .3).toFixed(1)}) return 0.;`).join("\n  ")} // town houses
  if (abs(p.x) > 130. && abs(p.y) < 118.) { // the lanes behind them
    ${BARE.map((r) => `if (abs(p.x) > ${r.minX.toFixed(1)} && abs(p.x) < ${r.maxX.toFixed(1)} && p.y > ${r.minZ.toFixed(1)} && p.y < ${r.maxZ.toFixed(1)}) return 0.;`).join("\n    ")}
    if (p.x > ${BARE_EAST.minX.toFixed(1)} && p.x < ${BARE_EAST.maxX.toFixed(1)} && p.y > ${BARE_EAST.minZ.toFixed(1)} && p.y < ${BARE_EAST.maxZ.toFixed(1)}) return 0.;
  }
  if (p.y > 116. && p.y < 187.) { // more-blocks.ts
    ${MORE_BARE.map((r) => `if (p.x > ${r.minX.toFixed(1)} && p.x < ${r.maxX.toFixed(1)} && p.y > ${r.minZ.toFixed(1)} && p.y < ${r.maxZ.toFixed(1)}) return 0.;`).join("\n    ")}
  }
  if (abs(p.x) < 56. && p.y > -58. && p.y < 18.) return 0.;
  if (length(p - vec2(${PLAZA.x}., ${PLAZA.z}.)) < ${(PLAZA.radius + 3.5).toFixed(1)}) return 0.;
  // Follow the 4.2 m driveway in garage.ts with clearance for leaning stems.
  if (p.x > 8. && p.x < 40. && p.y > 17. && p.y < 58.) {
    float lane = 37. - .235 * clamp(p.y - 34., 0., 15.);
    float bend = 54.2 - .33 * max(p.x - 26., 0.);
    if ((p.y < 53. && abs(p.x - lane) < 3.) ||
        (p.x < 35. && abs(p.y - bend) < 3.)) return 0.;
  }
  if (abs(p.x) < 11.5 && p.y > 53.) return 0.;
  if (length(p) > ${ISLAND_RADIUS - 5}. || abs(length(p) - coastRadius(p)) < ${(COAST.width / 2 + .5).toFixed(2)}) return 0.;
  if (length(p - vec2(${POND.x}., ${POND.z}.)) < ${POND.radius + 2}.) return 0.;
  if (p.y > 225. && abs(p.x) < 8.) return 0.;
  if (abs(p.x - ${(LANDMARKS.store.x + 1.8).toFixed(1)}) < 17. && abs(p.y - ${LANDMARKS.store.z.toFixed(1)}) < 23.4) return 0.; // market hall and its paving
  if (length(p - vec2(73., 49.)) < 7.6) return 0.; // helipad
  if (abs(p.x - 92.) < 6.6 && abs(p.y - 52.) < 5.6) return 0.; // vintage plane stand
  if (abs(p.x + 76.) < 4.1 && abs(p.y - 57.) < 3.6) return 0.; // sculpture stand
  if (abs(p.x - 87.) < 7.6 && abs(p.y + 85.) < 7.1) return 0.; // loft stand
  if (p.x > 8. && p.x < 103. && abs(p.y - 192.) < 16.5) return 0.; // Maker Street
  if (p.x > -95. && p.x < -8. && abs(p.y - 172.) < 4.4 || p.x > -95. && p.x < -23. && p.y > 123. && p.y < 212. || length(p - vec2(-103., 172.)) < 11.) return 0.; // Lantern Quarter
  if (length(p - vec2(0., -72.)) < 20.6) return 0.; // Skills Garden
  float verge = 1. - smoothstep(0., 14., rs - ${RING.roadWidth / 2 + 3.2});
  return .55 + .45 * verge;
}`;

type Kind = "grass" | "flower";
const CELLS = 10;
export const PER_CELL: Record<Kind, number> = { grass: 76, flower: 24 };
const RADIUS: Record<Kind, number> = { grass: 20, flower: 18 };

/** Picks the cells that can be on screen and lists the ids of their tufts, so nothing behind the camera is drawn. */
export function createPatch(kind: Kind) {
  const per = PER_CELL[kind], radius = RADIUS[kind], size = 2 * radius / CELLS, reach = size * Math.SQRT1_2;
  const ids = new InstancedBufferAttribute(new Float32Array(CELLS * CELLS * per), 1);
  ids.setUsage(DynamicDrawUsage);
  const seen = new Uint8Array(CELLS * CELLS), wrap = (v: number, c: number) => c + ((v - c + radius) % (2 * radius) + 2 * radius) % (2 * radius) - radius;
  let last = -1, count = 0;
  return {
    ids,
    /** `density` from 0 to 1 thins every cell evenly. Returns how many tufts to draw. */
    update(cone: ReturnType<typeof createCone>, cx: number, cz: number, density: number) {
      const keep = Math.round(per * density);
      let changed = keep !== last;
      for (let i = 0; i < seen.length; i++) {
        const x = wrap((i % CELLS + .5) * size, cx), z = wrap((Math.floor(i / CELLS) + .5) * size, cz);
        const show = cone.distance(x, z) < radius + reach && cone.sees(x, z, reach, 2) ? 1 : 0;
        if (show !== seen[i]) { seen[i] = show; changed = true; }
      }
      if (!changed) return count;
      last = keep; count = 0;
      for (let i = 0; i < seen.length; i++) if (seen[i]) for (let k = 0; k < keep; k++) ids.array[count++] = i * per + k;
      ids.needsUpdate = true;
      return count;
    },
  };
}
function makeMaterial(kind: Kind, map: CanvasTexture, radius: number) {
  const uniforms = UniformsUtils.merge([ShaderLib.basic.uniforms]);
  Object.assign(uniforms, { uMap: { value: map }, uBlade: { value: new Color() }, uRadius: { value: radius }, uSeasonGrow: { value: 1 }, uTime: envUniforms.uTime, uWind: envUniforms.uWind, uCam: envUniforms.uCam, uAmbient: envUniforms.uAmbient, uSunColor: envUniforms.uSunColor, uSunI: envUniforms.uSunI, uNight: envUniforms.uNight, uSnow: envUniforms.uSnow, uWet: envUniforms.uWet });
  return new ShaderMaterial({
    uniforms, side: DoubleSide, fog: true, transparent: false,
    defines: { CELLS: CELLS.toFixed(1), PER_CELL: PER_CELL[kind].toFixed(1) },
    vertexShader: /* glsl */ `
      uniform float uTime, uWind, uRadius, uSeasonGrow, uSnow; uniform vec3 uCam; attribute float aId; varying vec2 vUv; varying float vShade; varying vec3 vW;
      ${NOISE}${MASK}
      #include <fog_pars_vertex>
      float h1(float n){ return fract(sin(n * 12.9898) * 43758.5453); }
      void main(){
        float id = aId;
        // The field is a square of cells that wraps round the camera; ids count through the cells (see createPatch).
        float cellId = floor(id / PER_CELL);
        vec2 base = (vec2(mod(cellId, CELLS), floor(cellId / CELLS)) + vec2(h1(id + 1.1), h1(id * 1.7 + 4.2))) * 2. * uRadius / CELLS;
        vec2 w = uCam.xz + mod(base - uCam.xz + uRadius, 2. * uRadius) - uRadius;
        float cell = floor(w.x * 3.) * 31. + floor(w.y * 3.) * 17.;
        float dist = length(w - uCam.xz);
        // keep is 0 where nothing may grow. The hash below can be exactly 0, hence the small offset on it.
        float keep = growMask(w);
        float dens = h1(cell + id);
        ${kind === "flower" ? `
          // Drifts follow the banks and plaza rim, always inside growMask.
          float patchTone = eNoise(w * .09 + 4.);
          float bank = abs(length(w - vec2(${POND.x}., ${POND.z}.)) - ${POND.radius + 4}.);
          float rim = abs(length(w - vec2(${PLAZA.x}., ${PLAZA.z}.)) - ${PLAZA.radius + 5}.);
          float bed = 1. - smoothstep(.65, 1.9, min(bank, rim) + .65 - patchTone);
          keep *= max(bed * 1.75, smoothstep(.56, .72, patchTone) * step(h1(cell + 8.), .7) * 1.2);
        ` : "keep *= step(dens, .9);"}
        float fade = 1. - smoothstep(uRadius * .72, uRadius, dist);
        float sc = (${kind === "flower" ? ".7 + h1(id + 9.) * .5" : "(.5 + h1(id + 9.) * .75) * mix(.6, 1.35, smoothstep(.25, .8, eNoise(w * .28 + 9.)))"}) * fade * step(h1(id + 13.) + .002, keep) * uSeasonGrow * (1. - uSnow * .9);
        float a = h1(id + 5.) * 6.2831;
        vec3 p = position; p.xz = mat2(cos(a), -sin(a), sin(a), cos(a)) * p.xz;
        float bend = uv.y * uv.y;
        float ph = uTime * (1.4 + uWind * .5) + w.x * .35 + w.y * .27;
        p.x += (sin(ph) * .11 + sin(uTime * 3.1 + id) * .03) * bend * (.5 + uWind * .7);
        p.z += cos(ph * .8) * .08 * bend * (.5 + uWind * .7);
        vec3 world = vec3(w.x, 0., w.y) + p * sc;
        vW = world; vUv = uv; vShade = ${kind === "flower" ? "fract(patchTone * 2. + .12 * h1(id + 21.))" : "h1(id + 21.)"};
        vec4 mvPosition = viewMatrix * vec4(world, 1.);
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D uMap; uniform vec3 uBlade, uAmbient, uSunColor; uniform float uSunI, uSnow, uWet, uNight; varying vec2 vUv; varying float vShade; varying vec3 vW;
      #include <fog_pars_fragment>
      void main(){
        vec4 t = texture2D(uMap, vUv);
        if (t.a < .45) discard;
        vec3 c = t.rgb;
        ${kind === "flower" ? `
          float bloom = smoothstep(.32, .85, min(t.r, t.b));
          vec3 pal = vShade < .25 ? vec3(1., .56, .08) : vShade < .5 ? vec3(1., .94, .79)
            : vShade < .75 ? vec3(.98, .21, .34) : vec3(.48, .32, .94);
          c = mix(c, c * pal * .82, bloom);
        ` : `c *= uBlade * (.72 + .4 * vShade);
        // Duller than paint, dry in places, and at the root the colour of the lawn they stand in.
        c = mix(c, vec3(dot(c, vec3(.3, .59, .11))) * vec3(1.12, 1.04, .62), .38 + .22 * smoothstep(.6, 1., vShade));
        c *= mix(mix(.74, .95, uNight), 1.06, smoothstep(0., .7, vUv.y)) * (1. + uNight * .8);`}
        c = mix(c, vec3(.85, .9, .93), uSnow * .5);
        c *= 1. - uWet * .2;
        // The lawn is lit by the moon as well; without its share the tufts turn black at night.
        vec3 light = uAmbient * (1.15 + uNight * 1.1) + uSunColor * uSunI * .5 * (.55 + .45 * vUv.y);
        ${kind === "flower" ? "light = mix(light, min(light, vec3(1.18)) + vec3(.27, .23, .2) * uNight, bloom);" : ""}
        gl_FragColor = vec4(c * light, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  });
}

/** Wind-moving grass tufts and wild flowers around the camera. The graphics card places them; the page only picks which cells are in view. */
export function GrassField({ season }: { season: Season }) {
  const assets = useMemo(() => {
    const blade = bladeTexture(), flower = flowerTexture();
    const grassMat = makeMaterial("grass", blade, RADIUS.grass);
    const flowerMats = [makeMaterial("flower", flower, RADIUS.flower)];
    const patches = [createPatch("grass"), createPatch("flower")], tuft = tuftGeometry(.46, .27), bloom = tuftGeometry(.55, .55, true);
    tuft.setAttribute("aId", patches[0].ids); bloom.setAttribute("aId", patches[1].ids);
    return { blade, flower, grassMat, flowerMats, patches, tuft, bloom, cone: createCone() };
  }, []);
  useDispose(() => { const a = assets; a.blade.dispose(); a.flower.dispose(); a.grassMat.dispose(); a.flowerMats.forEach(m => m.dispose()); a.tuft.dispose(); a.bloom.dispose(); }, [assets]);
  useEffect(() => {
    assets.grassMat.uniforms.uBlade.value.set(BLADE[season]);
    const grow = season === "spring" || season === "summer" ? 1 : .7;
    assets.flowerMats.forEach(m => { m.uniforms.uSeasonGrow.value = grow; });
  }, [season, assets]);
  const meshes = useRef<(InstancedMesh | null)[]>([]);
  const phone = useMemo(isPhone, []);
  useFrame(({ camera }) => {
    const { x, y, z } = camera.position;
    // Seen through a door, grass is a few pixels: phones skip it indoors.
    const show = !phone || !openings(x, y, z);
    // Density follows the quality tier: low keeps about a third of the tufts.
    const density = phone ? (i: number) => (i ? .15 : .1) : () => worldQuality.tier === "low" ? .33 : worldQuality.tier === "medium" ? .66 : 1;
    if (show) assets.cone.aim(camera);
    meshes.current.forEach((m, i) => {
      if (!m) return;
      if (show) m.count = assets.patches[i].update(assets.cone, x, z, density(i));
      m.visible = show && m.count > 0;
    });
  });
  return <>
    <GardenBeds season={season} />
    <ApproachPlanting season={season} />
    <instancedMesh ref={el => { meshes.current[0] = el; }} args={[assets.tuft, assets.grassMat, CELLS * CELLS * PER_CELL.grass]} frustumCulled={false} />
    {assets.flowerMats.map((m, i) => <instancedMesh key={i} ref={el => { meshes.current[i + 1] = el; }} args={[assets.bloom, m, 2400]} frustumCulled={false} />)}
  </>;
}
