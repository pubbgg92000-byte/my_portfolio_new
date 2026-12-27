"use client";

import { useFrame } from "@react-three/fiber";
import { useLayoutEffect, useMemo, useRef } from "react";
import {
  type Group, type Mesh,
  BoxGeometry, type BufferGeometry, Color, ConeGeometry, CylinderGeometry, ExtrudeGeometry, IcosahedronGeometry, type InstancedMesh, LatheGeometry, Matrix4,
  MeshBasicMaterial, MeshStandardMaterial, OctahedronGeometry, PlaneGeometry, Points, ShaderMaterial, Shape, SphereGeometry, TorusGeometry, Vector2, BufferAttribute, BufferGeometry as Buffer,
} from "three";
import { merge, painted } from "./env-geom";
import { envUniforms } from "./env-state";
import { glowing } from "./glow";
import { FESTIVE_TREE, GATE, HALL, MARKET_HUTS, PLANTERS, PORTICO } from "./layout";
import { FLOOR_BASE, floorY } from "./mansion-rooms";
import { isPhone } from "./quality";
import { EVERYWHERE } from "./outdoors";
import { HOUSES } from "./quarter";
import { type Look, LOOKS } from "./themes";
import { useDispose } from "./use-dispose";

type P3 = [number, number, number];
const rnd = (i: number, k = 1) => { const v = Math.sin(i * 91.7 + k * 47.3) * 43758.5453; return v - Math.floor(v); };
const flat = (g: BufferGeometry) => (g.index ? g.toNonIndexed() : g);
const at = (g: BufferGeometry, x: number, y: number, z: number, color: string) => painted(flat(g.translate(x, y, z)), color);
const lathe = (points: P3[] | [number, number][], seg = 20) => new LatheGeometry((points as [number, number][]).map(([r, y]) => new Vector2(r, y)), seg);

const TREE_H = 12.5, TREE_Y = .95;
/** Radius of the fir at height t (0 at the lowest branches, 1 at the tip). */
const treeRadius = (t: number) => 3.7 * (1 - t) ** .92 + .08;

/** A fir built from rings of drooping boughs. Some boughs carry snow. */
function fir(light: boolean) {
  const out: BufferGeometry[] = [at(new CylinderGeometry(.16, .3, TREE_H * .9, 8), 0, TREE_Y + TREE_H * .45, 0, "#4d3524")];
  const tiers = light ? 11 : 20, m = new Matrix4(), greens = ["#1d4a33", "#245a3c", "#184029", "#2d6743"];
  for (let k = 0; k < tiers; k++) {
    const t = k / tiers, r = treeRadius(t), n = Math.max(6, Math.round((light ? 12 : 26) * (1 - t * .7)));
    for (let i = 0; i < n; i++) {
      const id = k * 40 + i, a = (i + (k % 2) * .5 + rnd(id) * .35) / n * Math.PI * 2, len = r * (.86 + rnd(id, 2) * .24), droop = .34 + rnd(id, 3) * .16;
      const bough = new ConeGeometry(.34 * (1 - t * .55), len, 4, 1, true).toNonIndexed().scale(1, 1, .42).rotateX(Math.PI / 2 + droop).translate(0, 0, 0);
      bough.translate(0, -Math.sin(droop) * len / 2, Math.cos(droop) * len / 2);
      m.makeRotationY(a).setPosition(0, TREE_Y + .7 + t * (TREE_H - .9), 0);
      out.push(painted(bough.applyMatrix4(m), rnd(id, 5) > .84 ? "#dfe9ec" : greens[id % 4]));
    }
  }
  out.push(at(new ConeGeometry(.28, 1.1, 7), 0, TREE_Y + TREE_H - .35, 0, greens[1]));
  return out;
}
/** Small round things: 32 smooth faces, or 20 flat ones on phones. */
const bauble = (r: number, light: boolean) => (light ? new IcosahedronGeometry(r) : new OctahedronGeometry(r, 1));
const BALLS = ["#c9202f", "#e0b04a", "#c9202f", "#f0ece2", "#1f7a5c"];
function star(r: number) {
  const s = new Shape();
  for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5 + Math.PI / 2, q = i % 2 ? r * .45 : r; if (i) s.lineTo(Math.cos(a) * q, Math.sin(a) * q); else s.moveTo(Math.cos(a) * q, Math.sin(a) * q); }
  return new ExtrudeGeometry(s, { depth: .14, bevelEnabled: true, bevelSize: .05, bevelThickness: .08, bevelSegments: 1 });
}
function gift(x: number, z: number, s: number, h: number, ry: number, paper: string, ribbon: string, light: boolean) {
  const parts = [painted(new BoxGeometry(s, h, s).toNonIndexed(), paper), painted(new BoxGeometry(s * 1.02, h * 1.02, s * .16).toNonIndexed(), ribbon), painted(new BoxGeometry(s * .16, h * 1.02, s * 1.02).toNonIndexed(), ribbon)];
  for (const k of [-1, 1]) parts.push(painted(flat(new TorusGeometry(s * .14, s * .045, 3, light ? 6 : 8).rotateY(k * .6).translate(k * s * .13, h / 2 + s * .12, 0)), ribbon));
  return parts.map((g) => g.rotateY(ry).translate(x, h / 2, z));
}
function snowman(x: number, z: number, y: number, face: number, light: boolean) {
  const round = (n: number) => Math.max(4, Math.round(n * (light ? .55 : .75)));
  const list = [
    at(new SphereGeometry(.62, round(20), round(14)), 0, .55, 0, "#f7fafc"), at(new SphereGeometry(.45, round(18), round(12)), 0, 1.4, 0, "#fbfdff"), at(new SphereGeometry(.32, round(16), round(12)), 0, 2.03, 0, "#ffffff"),
    painted(flat(new ConeGeometry(.055, .36, 8).rotateX(Math.PI / 2).translate(0, 2.02, .45)), "#e8772e"),
    painted(flat(new TorusGeometry(.33, .085, round(8), round(20)).rotateX(Math.PI / 2).translate(0, 1.76, 0)), "#b91f2e"), painted(flat(new BoxGeometry(.16, .5, .07).rotateZ(.12).translate(.18, 1.52, .42)), "#b91f2e"),
    at(new CylinderGeometry(.42, .42, .05, round(18)), 0, 2.29, 0, "#20262c"), at(new CylinderGeometry(.27, .29, .42, round(18)), 0, 2.52, 0, "#20262c"), at(new CylinderGeometry(.295, .295, .09, round(18)), 0, 2.37, 0, "#b91f2e"),
  ];
  for (const k of [-1, 1]) {
    list.push(at(bauble(.04, light), k * .11, 2.11, .29, "#15191d"));
    list.push(painted(flat(new CylinderGeometry(.018, .03, .85, 5).rotateZ(k * -1.05).translate(k * .72, 1.62, 0)), "#5a4030"));
  }
  for (const y0 of [1.2, 1.42, 1.62]) list.push(at(bauble(.035, light), 0, y0, .43 - Math.abs(y0 - 1.42) * .15, "#15191d"));
  return list.map((g) => g.rotateY(face).translate(x, y, z));
}
/** Evergreen wreath with a red bow, facing +z. */
export function wreath(x: number, y: number, z: number, r: number, light: boolean) {
  const list: BufferGeometry[] = [];
  for (let i = 0; i < 26; i++) { const a = i / 26 * Math.PI * 2; list.push(painted(new ConeGeometry(r * .2, r * .5, 4).toNonIndexed().rotateZ(a + (i % 2 ? .5 : -.4)).translate(Math.cos(a) * r, Math.sin(a) * r, 0), ["#1d4a33", "#2d6743"][i % 2])); }
  for (let i = 0; i < 7; i++) { const a = i / 7 * Math.PI * 2 + .3; list.push(painted(flat(bauble(r * .09, light).translate(Math.cos(a) * r, Math.sin(a) * r, r * .16)), i % 2 ? "#e0b04a" : "#c9202f")); }
  for (const k of [-1, 1]) list.push(painted(new ConeGeometry(r * .24, r * .5, 4).toNonIndexed().rotateZ(k * Math.PI / 2).translate(k * -r * .24, -r, r * .16), "#b91f2e"), painted(new BoxGeometry(r * .14, r * .6, r * .05).toNonIndexed().rotateZ(k * .35).translate(k * r * .15, -r * 1.35, r * .14), "#b91f2e"));
  return list.map((g) => g.translate(x, y, z));
}

/** Stone planters by the front steps, and the fir on the plaza. They stand here all year. */
function planters() {
  const out: BufferGeometry[] = [];
  const pot = (x: number, z: number, r: number, h: number) => { out.push(painted(flat(lathe([[r * .86, 0], [r * .92, h * .12], [r * .8, h * .2], [r * .9, h * .8], [r, h * .84], [r, h], [r * .88, h], [r * .86, h * .86], [0, h * .86]], 28).translate(x, 0, z)), "#e4d8bd")); };
  pot(FESTIVE_TREE.x, FESTIVE_TREE.z, FESTIVE_TREE.radius, .9);
  for (const p of PLANTERS) pot(p.x, p.z, p.radius, .7);
  return out;
}

/** Clay lamps along the rims of the stone planters, out of the way of feet. Their flames are bulbs of the light strings (see `bulbs`). */
export function lampSpots(): { x: number; y: number; z: number }[] {
  const rim = (p: { x: number; z: number; radius: number }, y: number, n: number) => Array.from({ length: n }, (_, i) => { const a = i / n * Math.PI * 2; return { x: p.x + Math.cos(a) * p.radius * .93, y, z: p.z + Math.sin(a) * p.radius * .93 }; });
  return [...rim(FESTIVE_TREE, .9, 22), ...PLANTERS.flatMap((p) => rim(p, .7, 11))];
}

type Bulb = { p: P3; color: string; size: number };
/** The light strings from lamp to lamp across the avenue, leaving the crossing clear: their z, the height of their ends and how far they sag. */
export const AVENUE_STRINGS = [86, 126, 146, 166, 186, 206] as const, STRING_Y = 6.1, STRING_DROP = .95;
/** Bulbs along a hanging line. */
function swag(a: P3, b: P3, sag: number, gap: number, colors: readonly string[], size = .07): Bulb[] {
  const len = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), n = Math.max(2, Math.round(len / gap));
  return Array.from({ length: n + 1 }, (_, i) => { const t = i / n; return { p: [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - Math.sin(t * Math.PI) * sag, a[2] + (b[2] - a[2]) * t] as P3, color: colors[i % colors.length], size }; });
}
/** Every bulb of a festival: columns, balcony, frieze, roof line, gate and the strings across the avenue; in winter the tree and the market huts too, and the flames of the clay lamps where there are any. */
export function bulbs(light: boolean, look: Look = LOOKS.christmas): Bulb[] {
  const out: Bulb[] = [], k = light ? 1.9 : 1, WARM = look.trim, MIXED = look.strings;
  for (const { x, y, z } of look.lamps ? lampSpots() : []) out.push({ p: [x, y + .12, z], color: "#ffb648", size: .06 });
  const turns = 11, n = Math.round(520 / k);
  if (look.winter) for (let i = 0; i < n; i++) { const t = (i / n) ** 1.25, a = t * turns * Math.PI * 2, r = treeRadius(t) * .97 + .06; out.push({ p: [FESTIVE_TREE.x + Math.cos(a) * r, TREE_Y + .55 + t * (TREE_H - 1.1) - r * .24, FESTIVE_TREE.z + Math.sin(a) * r], color: MIXED[i % 5], size: .085 }); }
  const foot = FLOOR_BASE + 1.5, top = floorY(2) - 2.3;
  for (const x of PORTICO) { const m = Math.round(74 / k); for (let i = 0; i < m; i++) { const t = i / m, a = t * 6 * Math.PI * 2; out.push({ p: [x + Math.cos(a) * .95, foot + t * (top - foot), -1.8 + Math.sin(a) * .95], color: WARM[i % WARM.length], size: .085 }); } }
  const rail = floorY(1) + 1.08;
  for (let i = 0; i < 10; i++) out.push(...swag([-15 + i * 3, rail, -1.28], [-12 + i * 3, rail, -1.28], .5, .28 * k, WARM, .085));
  const frieze = floorY(2) + 2.25;
  for (let i = 0; i < 8; i++) out.push(...swag([-17.4 + i * 4.35, frieze, .45], [-13.05 + i * 4.35, frieze, .45], .45, .36 * k, WARM, .1));
  const eaves = floorY(2) + 8 + .95;
  for (const s of [-1, 1]) for (let i = 0; i < 7; i++) out.push(...swag([s * (18.6 + i * 4.3), eaves, -4.2], [s * (22.9 + i * 4.3), eaves, -4.2], .7, .5 * k, WARM, .13));
  // Gate: around the arch, then down each pier.
  const half = GATE.piers[2] - .6;
  for (let i = 0; i <= 44 / k; i++) { const t = i / (44 / k); out.push({ p: [-half + 2 * half * t, 6.62 + Math.sin(t * Math.PI) * 1.7, GATE.z + .14], color: WARM[i % WARM.length], size: .07 }); }
  for (const z of AVENUE_STRINGS) out.push(...swag([-7.4, STRING_Y, z], [7.4, STRING_Y, z], STRING_DROP, .55 * k, MIXED, .1));
  // Along the front of each market hut's roof.
  if (look.winter) for (const h of MARKET_HUTS) {
    const c = Math.cos(h.facing), s = Math.sin(h.facing), at3 = (x: number, y: number): P3 => [h.x + c * x + s * 1.56, y, h.z - s * x + c * 1.56];
    for (const k of [-1, 1]) out.push(...swag(at3(k * 1.92, 2.1), at3(0, 3.47), .02, .2 * (light ? 1.9 : 1), WARM, .055));
  }
  return out;
}

/** A bulb is a round disc that always faces the camera: two triangles, and never an edge to see. */
function Lights({ look }: { look: Look }) {
  const list = useMemo(() => bulbs(isPhone(), look), [look]);
  const mesh = useRef<InstancedMesh>(null);
  const material = useMemo(() => {
    const m = new MeshBasicMaterial({ toneMapped: false });
    m.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = envUniforms.uTime; shader.uniforms.uNight = envUniforms.uNight;
      shader.vertexShader = "varying float vTwinkle; varying vec2 vDisc; uniform float uTime;\n" + shader.vertexShader.replace("#include <project_vertex>", `
        vDisc = position.xy;
        vec4 mvPosition = modelViewMatrix * vec4(instanceMatrix[3].xyz, 1.);
        mvPosition.xy += position.xy * vec2(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz));
        gl_Position = projectionMatrix * mvPosition;`).replace("#include <begin_vertex>", "#include <begin_vertex>\n  vTwinkle = .62 + .38 * sin(uTime * 2.2 + float(gl_InstanceID % 7) * .9);");
      shader.fragmentShader = "varying float vTwinkle; varying vec2 vDisc; uniform float uNight;\n" + shader.fragmentShader.replace("#include <color_fragment>", "#include <color_fragment>\n  if (dot(vDisc, vDisc) > 1.) discard;\n  diffuseColor.rgb *= vTwinkle * (.8 + uNight * .75);");
    };
    m.customProgramCacheKey = () => "festive-bulb-discs";
    return glowing(m, .8);
  }, []);
  const geometry = useMemo(() => new PlaneGeometry(2, 2), []);
  useLayoutEffect(() => {
    const m = mesh.current; if (!m) return;
    const matrix = new Matrix4(), color = new Color();
    list.forEach((b, i) => { m.setMatrixAt(i, matrix.makeScale(b.size, b.size * 1.25, b.size).setPosition(...b.p)); m.setColorAt(i, color.set(b.color)); });
    m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; m.computeBoundingSphere();
  }, [list]);
  useDispose(() => { material.dispose(); geometry.dispose(); }, [material, geometry]);
  return <instancedMesh ref={mesh} args={[geometry, material, list.length]} />;
}

/** The fir and planters all year; lights at every festival; baubles, gifts, snowmen and wreaths at Christmas and New Year. */
export function Festive({ look }: { look: Look | null }) {
  const on = look?.winter ?? false;
  const parts = useMemo(() => {
    const light = isPhone(), { x, z } = FESTIVE_TREE;
    const solid = [...planters(), ...fir(light).map((g) => g.translate(x, 0, z))];
    if (!on) {
      for (const p of PLANTERS) for (let i = 0; i < 7; i++) { const a = i / 7 * Math.PI * 2, r = i ? p.radius * .48 : 0; solid.push(painted(new IcosahedronGeometry(p.radius * .42, 1).translate(p.x + Math.cos(a) * r, .85 + rnd(i) * .2, p.z + Math.sin(a) * r), ["#2f6b41", "#3b7a4b", "#285c38"][i % 3])); }
      return { solid: merge(solid), star: null };
    }
    const n = light ? 46 : 130;
    for (let i = 0; i < n; i++) { const t = ((i + .5) / n) ** 1.3, a = i * 2.399, r = treeRadius(t) * (.94 + rnd(i) * .08); solid.push(painted(bauble(.11 + rnd(i, 2) * .07, light).translate(x + Math.cos(a) * r, TREE_Y + .5 + t * (TREE_H - 1.5) - r * .3, z + Math.sin(a) * r), BALLS[i % BALLS.length])); }
    // Gifts stand round the tree on the rim of its planter.
    const papers = [["#b91f2e", "#e8c46a"], ["#1f5a4d", "#f3ead8"], ["#f3ead8", "#b91f2e"], ["#274b7d", "#e8c46a"]];
    for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2 + rnd(i) * .2, r = FESTIVE_TREE.radius * .7, [p, q] = papers[i % 4]; solid.push(...gift(x + Math.cos(a) * r, z + Math.sin(a) * r, .42 + rnd(i, 2) * .3, .36 + rnd(i, 3) * .36, a * 1.7, p, q, light).map((g) => g.translate(0, .8, 0))); }
    for (const p of PLANTERS) solid.push(at(new CylinderGeometry(p.radius * .86, p.radius * .86, .14, 24), p.x, .68, p.z, "#f4f8fb"), ...snowman(p.x, p.z, .62, p.x < 0 ? .35 : -.35, light));
    solid.push(...wreath(-4.05, FLOOR_BASE + 4.3, -4.9, .55, light), ...wreath(4.05, FLOOR_BASE + 4.3, -4.9, .55, light), ...GATE.piers.flatMap((px, i) => wreath(px, i % 3 ? 4.2 : 2.9, GATE.z + .84, .62, light)));
    // Evergreen garland along the balcony rail.
    const rail = floorY(1) + 1.05;
    for (let i = 0; i < 10; i++) for (let j = 0; j < (light ? 7 : 13); j++) { const t = j / (light ? 7 : 13); solid.push(painted(new ConeGeometry(.13, .46, 4).toNonIndexed().rotateZ(Math.PI / 2 + (j % 2 ? .5 : -.5)).translate(-15 + (i + t) * 3, rail - Math.sin(t * Math.PI) * .5, -1.36), j % 2 ? "#1d4a33" : "#2d6743")); }
    return { solid: merge(solid), star: star(.62).translate(x, TREE_Y + TREE_H + .5, z - .07) };
  }, [on]);
  const mats = useMemo(() => ({
    solid: new MeshStandardMaterial({ vertexColors: true, roughness: .7 }),
    star: glowing(new MeshBasicMaterial({ color: "#ffdf7e", toneMapped: false }), .7),
  }), []);
  useDispose(() => { parts.solid.dispose(); parts.star?.dispose(); }, [parts]);
  useDispose(() => Object.values(mats).forEach((m) => m.dispose()), [mats]);
  const solid = useRef<Mesh>(null), all = useRef<Group>(null);
  useFrame(({ camera }) => {
    // All of it stands in front of the house: nothing to draw for somebody indoors who looks the other way.
    if (all.current) all.current.visible = !(camera.position.z < -5.2 && camera.matrixWorld.elements[10] > .8);
    // From across the island a phone shows the lights only.
    if (solid.current && isPhone()) solid.current.visible = Math.hypot(camera.position.x, camera.position.z - 30) < 130;
  });
  return <group ref={all}>
    <mesh ref={solid} geometry={parts.solid} material={mats.solid} castShadow={!isPhone()} receiveShadow />
    {parts.star ? <mesh geometry={parts.star} material={mats.star} /> : null}
    {look ? <Lights key={look.label} look={look} /> : null}
  </group>;
}

const SPAN = 46, RISE = 26;
/** The rooms of the Lantern Quarter, which the snow stays out of too. */
const INDOORS = HOUSES.flatMap(({ room: r }) => r ? [` || p.y < 4. && p.x > ${r.minX.toFixed(1)} && p.x < ${r.maxX.toFixed(1)} && p.z > ${r.minZ.toFixed(1)} && p.z < ${r.maxZ.toFixed(1)}`] : []).join("");
/** GLSL: true where a point `p` of falling snow or rain would be under a roof. */
export const DRY = `(p.x > ${(HALL.minX - 1).toFixed(1)} && p.x < ${(HALL.maxX + 1).toFixed(1)} && p.z > ${(HALL.minZ - 1).toFixed(1)} && p.z < -.4 && p.y < ${(floorY(3) + .4).toFixed(1)}${INDOORS})`;
/** Soft snow, moved entirely on the graphics card. Flakes wrap round the camera and stay out of the house. */
export function Snowfall({ wind }: { wind: number }) {
  const points = useMemo(() => {
    const n = isPhone() ? 1100 : 3200, pos = new Float32Array(n * 3), seed = new Float32Array(n);
    for (let i = 0; i < n; i++) { pos.set([rnd(i) * SPAN, rnd(i, 2) * RISE, rnd(i, 3) * SPAN], i * 3); seed[i] = rnd(i, 4); }
    const g = new Buffer(); g.setAttribute("position", new BufferAttribute(pos, 3)); g.setAttribute("aSeed", new BufferAttribute(seed, 1));
    const m = new ShaderMaterial({
      transparent: true, depthWrite: false,
      uniforms: { uTime: envUniforms.uTime, uNight: envUniforms.uNight, uWind: { value: 1 }, uScale: { value: 1 } },
      vertexShader: /* glsl */ `
        attribute float aSeed; uniform float uTime, uWind, uScale; varying float vFade;
        void main() {
          float t = uTime * (.75 + aSeed * .7);
          vec3 p = position + vec3(uTime * uWind * 1.1 + sin(t * .9 + aSeed * 40.) * .6, -t * 1.5, cos(t * .7 + aSeed * 60.) * .6);
          vec3 base = vec3(cameraPosition.x - ${SPAN / 2}., max(cameraPosition.y - 12., 0.), cameraPosition.z - ${SPAN / 2}.);
          p = base + mod(p - base, vec3(${SPAN}., ${RISE}., ${SPAN}.));
          bool house = ${DRY};
          vec4 mv = viewMatrix * vec4(p, 1.);
          gl_Position = house ? vec4(2., 2., 2., 1.) : projectionMatrix * mv;
          gl_PointSize = clamp((.055 + aSeed * .075) * uScale / max(-mv.z, .5), 1., 26.);
          vFade = smoothstep(.6, 2.2, -mv.z) * (1. - smoothstep(17., 23., -mv.z));
        }`,
      fragmentShader: /* glsl */ `
        uniform float uNight; varying float vFade;
        void main() { float d = length(gl_PointCoord - .5); gl_FragColor = vec4(mix(vec3(1.), vec3(.82, .88, 1.), uNight), smoothstep(.5, .12, d) * .92 * vFade); }`,
    });
    const p = new Points(g, m); p.frustumCulled = false; p.userData = EVERYWHERE; return p;
  }, []);
  useDispose(() => { points.geometry.dispose(); (points.material as ShaderMaterial).dispose(); }, [points]);
  useFrame(({ gl, size }) => { const u = (points.material as ShaderMaterial).uniforms; u.uScale.value = size.height * gl.getPixelRatio() * .9; u.uWind.value = wind; });
  return <primitive object={points} />;
}
