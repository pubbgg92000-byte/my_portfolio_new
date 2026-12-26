"use client";

import { useDispose } from "./use-dispose";
import { useFrame } from "@react-three/fiber";
import { useLayoutEffect, useMemo, useRef } from "react";
import { BufferGeometry, CanvasTexture, Color, DoubleSide, Float32BufferAttribute, Frustum, type InstancedMesh, MathUtils, Matrix4, Sphere, MeshStandardMaterial, Object3D, SRGBColorSpace, Vector3 } from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { Season } from "./climate";
import { isPhone } from "./quality";
import { createCone } from "./view-cone";
import { envUniforms } from "./env-state";

export type TreeKind = "oak" | "pine" | "palm" | "shrub";
export type TreeSpot = { x: number; z: number; s: number; kind: TreeKind; rot?: number; sx?: number; y?: number };

// ---------- deterministic randomness ----------
function rng(seed: number) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// ---------- procedural textures (canvas, so there is nothing to download) ----------
function leafTexture(flowering = false) {
  const c = document.createElement("canvas"); c.width = c.height = 256;
  const g = c.getContext("2d")!; const r = rng(5);
  for (let pass = 0; pass < 3; pass++) for (let i = 0; i < 130; i++) {
    // Feather the card edges and orient the outer leaves along the spray.
    const theta = r() * Math.PI * 2, radius = Math.sqrt(r()) * (87 + 8 * Math.sin(theta * 5));
    const x = 128 + Math.cos(theta) * radius, y = 128 + Math.sin(theta) * radius;
    const a = theta + (r() - .5) * 1.9, len = 10 + r() * 11, w = 4 + r() * 3;
    const shade = [125, 180, 238][pass] + r() * 25;
    g.save(); g.translate(x, y); g.rotate(a);
    g.fillStyle = `rgb(${shade * .86},${shade},${shade * .6})`; g.strokeStyle = "rgba(40,70,25,.28)"; g.lineWidth = .8;
    g.beginPath(); g.moveTo(-len, 0); g.quadraticCurveTo(0, -w * 1.5, len, 0); g.quadraticCurveTo(0, w * 1.5, -len, 0); g.fill(); g.stroke();
    g.strokeStyle = "rgba(255,248,170,.36)";
    g.beginPath(); g.moveTo(-len, 0); g.lineTo(len * .65, 0); g.stroke();
    g.restore();
  }
  // Blue marks petals for seasonal tinting in the existing foliage pass.
  if (flowering) for (const [cx, cy] of [[85, 94], [166, 142]]) {
    for (let j = 0; j < 5; j++) {
      const x = cx + Math.cos(j * 2.4) * j * 5, y = cy + Math.sin(j * 2.4) * j * 5;
      g.fillStyle = "#cb84ff";
      for (let k = 0; k < 5; k++) {
        const a = k * Math.PI * .4 + j;
        g.beginPath(); g.ellipse(x + Math.cos(a) * 5, y + Math.sin(a) * 5, 5, 3.6, a, 0, Math.PI * 2); g.fill();
      }
      g.fillStyle = "#ffda57";
      g.beginPath(); g.arc(x, y, 3, 0, Math.PI * 2); g.fill();
    }
  }
  g.fillStyle = "#fff"; g.fillRect(0, 228, 28, 28); // opaque patch: trunk vertices sample this so shadows keep the trunk
  const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; t.anisotropy = 4; t.generateMipmaps = true; return t;
}
function frondTexture() {
  const c = document.createElement("canvas"); c.width = 64; c.height = 256;
  const g = c.getContext("2d")!;
  g.strokeStyle = "rgb(190,215,150)"; g.lineWidth = 3; g.beginPath(); g.moveTo(32, 0); g.lineTo(32, 256); g.stroke();
  for (let y = 4; y < 252; y += 5) {
    const len = 30 * Math.sin((y / 256) * Math.PI * .85 + .25) + 4;
    for (const side of [-1, 1]) {
      g.strokeStyle = `rgb(${150 + (y % 20)},${200 + (y % 30)},${120})`; g.lineWidth = 2.4;
      g.beginPath(); g.moveTo(32, y); g.quadraticCurveTo(32 + side * len * .6, y + 4, 32 + side * len, y + 14); g.stroke();
    }
  }
  g.fillStyle = "#fff"; g.fillRect(0, 232, 14, 24);
  const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; t.anisotropy = 4; return t;
}
// ---------- geometry builder ----------
class Mesh3 {
  pos: number[] = []; nor: number[] = []; uv: number[] = []; rnd: number[] = []; idx: number[] = [];
  vert(p: Vector3, n: Vector3, u: number, v: number, r: number) { this.pos.push(p.x, p.y, p.z); this.nor.push(n.x, n.y, n.z); this.uv.push(u, v); this.rnd.push(r); return this.pos.length / 3 - 1; }
  /** Leaf card whose normals bulge away from the canopy centre, so a flat quad shades like a clump of foliage. */
  card(c: Vector3, u: Vector3, v: Vector3, w: number, h: number, centre: Vector3, r: number) {
    const corners: [number, number][] = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
    const ids = corners.map(([a, b]) => {
      const p = c.clone().addScaledVector(u, a * w / 2).addScaledVector(v, b * h / 2);
      return this.vert(p, p.clone().sub(centre).normalize(), (a + 1) / 2 * .76 + .12, (b + 1) / 2 * .76 + .12, r);
    });
    this.idx.push(ids[0], ids[1], ids[2], ids[0], ids[2], ids[3]);
  }
  tube(path: Vector3[], r0: number, r1: number, sides = 6) {
    const base = this.pos.length / 3;
    path.forEach((p, i) => {
      const t = i / (path.length - 1), rad = MathUtils.lerp(r0, r1, t);
      const dir = (path[Math.min(i + 1, path.length - 1)].clone().sub(path[Math.max(i - 1, 0)])).normalize();
      const side = new Vector3().crossVectors(dir, new Vector3(0, 0, 1)); if (side.lengthSq() < .01) side.set(1, 0, 0); side.normalize();
      const fwd = new Vector3().crossVectors(side, dir).normalize();
      for (let k = 0; k <= sides; k++) {
        const a = k / sides * Math.PI * 2, n = side.clone().multiplyScalar(Math.cos(a)).addScaledVector(fwd, Math.sin(a));
        this.vert(p.clone().addScaledVector(n, rad), n, .05, .05, -1);
      }
    });
    for (let i = 0; i < path.length - 1; i++) for (let k = 0; k < sides; k++) {
      const a = base + i * (sides + 1) + k, b = a + sides + 1;
      this.idx.push(a, b, a + 1, a + 1, b, b + 1);
    }
  }
  build() {
    const g = new BufferGeometry();
    g.setAttribute("position", new Float32BufferAttribute(this.pos, 3)); g.setAttribute("normal", new Float32BufferAttribute(this.nor, 3));
    g.setAttribute("uv", new Float32BufferAttribute(this.uv, 2)); g.setAttribute("aRand", new Float32BufferAttribute(this.rnd, 1)); g.setIndex(this.idx);
    g.computeBoundingSphere(); return g;
  }
}
const V = (x: number, y: number, z: number) => new Vector3(x, y, z);
function randomFrame(r: () => number, flat = 0) {
  const u = V(r() - .5, (r() - .5) * flat, r() - .5).normalize();
  const v = new Vector3().crossVectors(u, V(r() - .5, r() * .6 + .4, r() - .5)).normalize();
  return [u, v] as const;
}

export type TreeGeometry = { all: BufferGeometry };
export function buildTree(kind: TreeKind, seed = 1, phone = false): TreeGeometry {
  const r = rng(seed * 101 + kind.length), trunk = new Mesh3(), leaves = new Mesh3();
  if (kind === "oak") {
    const lean = V((r() - .5) * .5, 0, (r() - .5) * .5);
    trunk.tube([V(0, 0, 0), V(lean.x * .4, 1.3, lean.z * .4), V(lean.x, 2.6, lean.z), V(lean.x * 1.1, 3.6, lean.z * 1.1)], .3, .12, phone ? 5 : 7);
    const centre = V(lean.x, 4.7, lean.z);
    const ends: Vector3[] = [V(lean.x, 5.9, lean.z)];
    for (let i = 0; i < 6; i++) {
      const a = i * 2.4 + r(), len = 1.8 + r() * 1.2, y0 = 2.3 + r() * 1.3;
      const s = V(lean.x, y0, lean.z), e = V(lean.x + Math.cos(a) * len, y0 + 1.1 + r(), lean.z + Math.sin(a) * len);
      // Preserve branch endpoints and the entire crown on phones.
      trunk.tube([s, s.clone().lerp(e, .5).add(V(0, .25, 0)), e], .1, .035, phone ? 3 : 5); ends.push(e);
    }
    ends.forEach((e, k) => { const n = k === 0 ? 14 : 10; for (let i = 0; i < n; i++) {
      const [u, v] = randomFrame(r, .8); const c = e.clone().add(V((r() - .5) * 1.9, (r() - .2) * 1.5, (r() - .5) * 1.9));
      // Bridge each limb to the crown, leaving smaller sprays at the tips.
      if (k && i < 3) c.lerp(centre, .46);
      const sz = 1.52 + r() * .66;
      // Shade individual lobes as well as the whole crown.
      leaves.card(c, u, v, sz, sz, centre.clone().lerp(e, .58), r());
    } });
  } else if (kind === "pine") {
    trunk.tube([V(0, 0, 0), V(.05, 2.5, 0), V(0, 6.8, .05)], .24, .03, 6);
    for (let t = 0; t < 8; t++) {
      const y = 1.5 + t * .72, spread = 1.9 * (1 - t / 8.6) + .2, n = phone ? 7 : 9;
      for (let i = 0; i < n; i++) {
        const a = i / n * Math.PI * 2 + t * .6 + r() * .18;
        const rad = spread * (.91 + r() * .2);
        const radial = V(Math.cos(a), 0, Math.sin(a)), tang = V(-Math.sin(a), 0, Math.cos(a));
        const slope = radial.clone().multiplyScalar(.85).add(V(0, -.36 - r() * .32, 0)).normalize();
        const c = radial.clone().multiplyScalar(rad * .55).add(V(0, y + r() * .22, 0));
        leaves.card(c, tang, slope, rad * (phone ? 1.27 : 1.05), rad * 1.5, V(0, y - 1.4, 0), r());
      }
    }
    for (let i = 0; i < 4; i++) { const [u, v] = randomFrame(r, 0); leaves.card(V(0, 6.7, 0), u, V(0, 1, 0).add(v.multiplyScalar(.2)).normalize(), .7, 1.7, V(0, 5.5, 0), r()); }
  } else if (kind === "palm") {
    const bend = .9, path: Vector3[] = [];
    for (let i = 0; i <= 8; i++) { const t = i / 8; path.push(V(Math.sin(t * 1.4) * bend, t * 6.6, Math.sin(t * 2.2) * .25)); }
    trunk.tube(path, .22, .12, 7);
    const top = path[8];
    for (let f = 0; f < 11; f++) {
      const a = f / 11 * Math.PI * 2 + r() * .3, len = 2.5 + r() * .7, lift = .7 + r() * .5;
      const dir = V(Math.cos(a), 0, Math.sin(a)), side = V(-Math.sin(a), 0, Math.cos(a));
      const ids: number[][] = [];
      for (let i = 0; i <= 7; i++) {
        const t = i / 7, p = top.clone().addScaledVector(dir, t * len).add(V(0, Math.sin(t * 2.4) * lift - t * t * 1.5 + .2, 0));
        const w = .62 * Math.sin(Math.min(1, t * 1.2 + .2) * Math.PI * .6 + .5) * (1 - t * .5);
        const n = V(0, 1, 0).addScaledVector(dir, -t * .5).normalize();
        ids.push([leaves.vert(p.clone().addScaledVector(side, -w), n, 0, t, r()), leaves.vert(p.clone().addScaledVector(side, w), n, 1, t, r())]);
      }
      for (let i = 0; i < 7; i++) leaves.idx.push(ids[i][0], ids[i][1], ids[i + 1][1], ids[i][0], ids[i + 1][1], ids[i + 1][0]);
    }
  } else { // shrub: a dense clump about 1.2 x 0.9 x 0.9 m
    const centre = V(0, .35, 0);
    // Stagger overlapping sprays around a dome. Outward-facing skirts hide
    // gaps along the planter, flatter tips catch light when viewed from above.
    for (let i = 0; i < 30; i++) {
      const t = (i + .5) / 30, a = i * 2.39996 + r() * .3;
      const x = Math.cos(a), z = Math.sin(a), radius = Math.sqrt(1 - t * t);
      const c = V(.56 * radius * x, .19 + .66 * t + r() * .09, .38 * radius * z);
      const u = V(-z, (r() - .5) * .48, x).normalize();
      const v = V(-x * t, radius, -z * t);
      leaves.card(c, u, v, .68 + r() * .13, .56 + r() * .16, centre, r());
    }
    trunk.tube([V(0, 0, 0), V(0, .3, 0)], .03, .03, 4);
  }
  const t = trunk.build(), l = leaves.build(), all = mergeGeometries([t, l])!; t.dispose(); l.dispose();
  return { all };
}

// ---------- materials ----------
const WIND_VERT = `
  vec4 ip4 = instanceMatrix * vec4(0., 0., 0., 1.);
  float hh = max(position.y, 0.) * uSway * (aRand < 0. ? .25 : 1.);
  float ph = uTime * (1.2 + uWind * .5) + ip4.x * .21 + ip4.z * .17;
  transformed.x += (sin(ph + position.y * .4) * .05 + sin(uTime * 2.7 + aRand * 31.) * .03) * hh * (.4 + uWind * .6) * uLeafWind;
  transformed.z += (cos(ph * .8 + position.x * .3) * .035 + sin(uTime * 3.1 + aRand * 17.) * .02) * hh * (.4 + uWind * .6) * uLeafWind;
  transformed.y += sin(uTime * 3.3 + aRand * 29.) * .02 * uLeafWind;`;

export function createLeafMaterial(map: CanvasTexture, opts: { sway: number; leafWind: number; shrub?: boolean }) {
  const mat = new MeshStandardMaterial({ map, alphaTest: .3, alphaToCoverage: true, side: DoubleSide, roughness: .85, metalness: 0 });
  const amount = { value: 1 };
  mat.userData.leafAmount = amount;
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uTime: envUniforms.uTime, uWind: envUniforms.uWind, uNight: envUniforms.uNight, uSway: { value: opts.sway }, uLeafWind: { value: opts.leafWind }, uLeaf: amount, uSunI: envUniforms.uSunI, uSunColor: envUniforms.uSunColor });
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nattribute float aRand; varying float vRand; varying vec3 vObj; uniform float uTime, uWind, uSway, uLeafWind;")
      .replace("#include <begin_vertex>", `#include <begin_vertex>\nvRand = aRand; vObj = position;\n${WIND_VERT}`);
    s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nvarying float vRand; varying vec3 vObj; uniform float uLeaf, uSunI, uNight; uniform vec3 uSunColor;")
      .replace("#include <map_fragment>", `#include <map_fragment>\nif (vRand > uLeaf) discard;
        float flowerMask = smoothstep(.08, .45, diffuseColor.b - diffuseColor.g);
        float petals = flowerMask * step(.85, uLeaf);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.55,.75,.32), flowerMask);`)
      .replace("#include <color_fragment>", `#include <color_fragment>
        float isBark = step(vRand, -.5);
        vec3 bark = vec3(.36, .28, .2) * (.7 + .55 * fract(sin(dot(floor(vec2((vObj.x + vObj.z) * 38., vObj.y * 4.)), vec2(12.9898, 78.233))) * 43758.5453));
        diffuseColor.rgb = mix(diffuseColor.rgb * (.8 + .35 * vRand), bark, isBark);
        // Shaded lower boughs and sunlit tips. Shrubs use a shorter height ramp.
        float crown = smoothstep(.1, ${opts.shrub ? "1." : "6."}, vObj.y);
        diffuseColor.rgb *= mix(vec3(.58,.7,.73), vec3(1.18,1.1,.95), crown) * (1. - isBark) + vec3(isBark);
        vec3 blossom = mix(vec3(.94,.16,.21), vec3(1.,.84,.61), smoothstep(.25,.8,vRand));
        diffuseColor.rgb = mix(diffuseColor.rgb, blossom, petals);`)
      .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
        totalEmissiveRadiance += petals * blossom * uNight * .32;
        totalEmissiveRadiance += diffuseColor.rgb * mix(vec3(1.), vec3(.75, .85, 1.), uNight) * ((.07 + uSunI * .035) * (1. - isBark) + uNight * (.22 + .12 * isBark));`)
      .replace("#include <normal_fragment_begin>", "vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;");
  };
  mat.customProgramCacheKey = () => `leaf${opts.sway}${opts.leafWind}${!!opts.shrub}`;
  return mat;
}

const SEASON_LEAF: Record<Season, { oak: string; shrub: string; amount: number }> = {
  spring: { oak: "#93c95a", shrub: "#7fb552", amount: .92 }, summer: { oak: "#6aa842", shrub: "#5e9a3c", amount: 1 },
  autumn: { oak: "#d9892c", shrub: "#a8862e", amount: .9 }, winter: { oak: "#86916d", shrub: "#548367", amount: .8 },
};

type Props = { spots: TreeSpot[]; season: Season; shadows?: boolean };

/** Instanced natural trees (alpha-tested leaf cards on procedural branches) with wind in the vertex shader. */
export function TreeField({ spots, season, shadows = true }: Props) {
  const shrubsOnly = spots.every(s => s.kind === "shrub");
  const mixed = !shrubsOnly && spots.some(s => s.kind === "shrub");
  const assets = useMemo(() => {
    const leafMap = leafTexture(shrubsOnly), shrubMap = mixed ? leafTexture(true) : leafMap, frondMap = frondTexture();
    const phone = isPhone();
    const geo = { oak: [buildTree("oak", 1, phone), buildTree("oak", 2, phone)], pine: [buildTree("pine", 1, phone)], palm: [buildTree("palm", 1)], shrub: [buildTree("shrub", 1)] };
    const mats = { oak: createLeafMaterial(leafMap, { sway: .16, leafWind: 1 }), pine: createLeafMaterial(leafMap, { sway: .06, leafWind: .5 }), palm: createLeafMaterial(frondMap, { sway: .5, leafWind: 1.6 }), shrub: createLeafMaterial(shrubMap, { shrub: true, sway: .5, leafWind: .8 }) };
    return { leafMap, shrubMap, frondMap, geo, mats };
  }, [shrubsOnly, mixed]);
  useDispose(() => {
    const { leafMap, shrubMap, frondMap, geo, mats } = assets;
    new Set([leafMap, shrubMap, frondMap]).forEach(t => t.dispose()); Object.values(mats).forEach(m => m.dispose());
    Object.values(geo).flat().forEach(g => g.all.dispose());
  }, [assets]);
  // One batch per tree shape. Trees out of view are skipped one by one in TreeGroup, so there is no need to split the island.
  const groups = useMemo(() => {
    const out = new Map<string, { kind: TreeKind; variant: number; items: TreeSpot[] }>();
    spots.forEach((sp, i) => {
      const n = assets.geo[sp.kind].length, variant = sp.kind === "pine" ? 0 : i % n;
      const key = `${sp.kind}${variant}`;
      const g = out.get(key) ?? { kind: sp.kind, variant, items: [] }; g.items.push(sp); out.set(key, g);
    });
    return [...out.entries()].map(([key, g]) => ({ key, ...g }));
  }, [spots, assets]);
  return <>{groups.map(({ key, ...g }) => <TreeGroup key={key} {...g} assets={assets} season={season} shadows={shadows} />)}</>;
}

function TreeGroup({ kind, variant, items, assets, season, shadows }: { kind: TreeKind; variant: number; items: TreeSpot[]; assets: ReturnType<typeof useAssetsType>; season: Season; shadows: boolean }) {
  const leaves = useRef<InstancedMesh>(null);
  const geo = assets.geo[kind][variant], mat = assets.mats[kind];
  const phone = useMemo(isPhone, []);
  // Trees this close can cast a shadow into view (see `shadowSize` in lighting.tsx). Small shrubs need less.
  // A bush further off than this is two or three pixels high on a phone.
  const farthest = phone && kind === "shrub" ? 110 : Infinity;
  const shadowReach = !shadows ? 0 : phone ? 22 : 75;
  // Every tree's matrix and colour, so the ones worth drawing can be moved to the front of the buffers.
  const all = useRef<{ matrix: Float32Array; colour: Float32Array } | null>(null);
  // A portrait phone sees only a narrow slice of the horizontal cone. Test
  // the real crown bounds too, leaving nearby shadow casters untouched.
  const clip = useMemo(() => phone ? { view: new Frustum(), vp: new Matrix4(), matrix: new Matrix4(), sphere: new Sphere() } : null, [phone]);
  const pass = useMemo(() => ({ cone: createCone(), wait: 0, view: items.length, shadow: items.length }), [items]);
  useFrame(({ camera }, dt) => {
    const l = leaves.current, saved = all.current;
    if (!l || !saved || !l.instanceColor || (pass.wait -= dt) > 0) return;
    pass.wait = phone ? .06 : .05; pass.cone.aim(camera);
    if (clip) clip.view.setFromProjectionMatrix(clip.vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    let n = 0;
    const put = (i: number) => {
      l.instanceMatrix.array.set(saved.matrix.subarray(i * 16, i * 16 + 16), n * 16);
      l.instanceColor!.array.set(saved.colour.subarray(i * 3, i * 3 + 3), n * 3); n++;
    };
    const close = (t: TreeSpot) => pass.cone.distance(t.x, t.z) < shadowReach;
    items.forEach((t, i) => { if (close(t)) put(i); });
    pass.shadow = n;
    items.forEach((t, i) => {
      const d = pass.cone.distance(t.x, t.z);
      if (d < shadowReach || d >= farthest || !pass.cone.sees(t.x, t.z, 5 * t.s)) return;
      if (clip && geo.all.boundingSphere) {
        clip.matrix.fromArray(saved.matrix, i * 16);
        clip.sphere.copy(geo.all.boundingSphere).applyMatrix4(clip.matrix);
        // Wind, movement and a turn between two culling updates.
        clip.sphere.radius += 1.5 + d * .16;
        if (!clip.view.intersectsSphere(clip.sphere)) return;
      }
      put(i);
    });
    pass.view = l.count = n; l.visible = n > 0;
    l.instanceMatrix.needsUpdate = true; l.instanceColor.needsUpdate = true;
  });
  useLayoutEffect(() => {
    const l = leaves.current; if (!l) return;
    // Only the nearest trees reach the shadow map.
    l.onBeforeShadow = () => { l.count = pass.shadow; };
    l.onAfterShadow = () => { l.count = pass.view; };
  }, [pass]);
  useLayoutEffect(() => {
    const dummy = new Object3D(), col = new Color(), l = leaves.current; if (!l) return;
    const r = rng(items.length * 7 + variant);
    const evergreen = kind === "pine", tint = SEASON_LEAF[season];
    items.forEach((it, i) => {
      dummy.position.set(it.x, it.y ?? 0, it.z); dummy.rotation.set(0, it.rot ?? r() * 6.28, 0);
      dummy.scale.set(it.s * (it.sx ?? 1), it.s * (.9 + r() * .2), it.s); dummy.updateMatrix();
      l.setMatrixAt(i, dummy.matrix);
      const base = kind === "palm" ? "#5a9340" : evergreen ? (season === "winter" ? "#4a6a50" : "#3d6e3e") : kind === "shrub" ? tint.shrub : tint.oak;
      col.set(base).offsetHSL((r() - .5) * .05, (r() - .5) * .1, (r() - .5) * .1); l.setColorAt(i, col);
    });
    l.instanceMatrix.needsUpdate = true; if (l.instanceColor) l.instanceColor.needsUpdate = true;
    l.count = items.length; // the bounds below only cover `count` trees
    l.computeBoundingSphere();
    all.current = l.instanceColor ? { matrix: Float32Array.from(l.instanceMatrix.array), colour: Float32Array.from(l.instanceColor.array) } : null;
    pass.wait = 0;
    (mat.userData.leafAmount as { value: number }).value = kind === "oak" || kind === "shrub" ? tint.amount : 1;
  }, [items, season, kind, variant, mat, pass]);
  return <>
    <instancedMesh ref={leaves} args={[geo.all, mat, items.length]} castShadow={shadows} />
  </>;
}
// eslint-disable-next-line @typescript-eslint/no-unused-vars
declare function useAssetsType(): { leafMap: CanvasTexture; frondMap: CanvasTexture; geo: Record<TreeKind, TreeGeometry[]>; mats: Record<TreeKind, MeshStandardMaterial> };
