"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import {
  BufferGeometry, CanvasTexture, Color, DoubleSide, Float32BufferAttribute, type InstancedMesh, LatheGeometry, Matrix4, MeshBasicMaterial, MeshLambertMaterial,
  PlaneGeometry, Quaternion, SRGBColorSpace, Vector2, Vector3,
} from "three";
import { merge, painted } from "./env-geom";
import { envState, envUniforms } from "./env-state";
import { AVENUE_STRINGS, lampSpots, STRING_DROP, STRING_Y } from "./festive";
import { RANGOLI } from "./layout";
import { floorY } from "./mansion-rooms";
import { CELEBRATE_EVENT } from "./mission";
import { Near } from "./model";
import { LOOKS, type Theme } from "./themes";
import { useDispose } from "./use-dispose";

const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Little flags under every light string, apart from the stretch the greeting covers. */
export function flagPoints(): { x: number; y: number; z: number }[] {
  return AVENUE_STRINGS.flatMap((z) => Array.from({ length: 17 }, (_, i) => {
    const t = (i + .5) / 17;
    return { x: -7.4 + 14.8 * t, y: STRING_Y - Math.sin(t * Math.PI) * STRING_DROP - .06, z };
  })).filter(({ x, z }) => z !== BANNERS[0].z || Math.abs(x) > BANNERS[0].width / 2 + FLAG.width / 2);
}
export const FLAG = { width: .56, height: .5 } as const;
/** The lower tip of each flag flutters. They take their colour from the vertices and a plain white strip of the banners' picture, so all the cloth is one draw. */
function flags(colors: readonly string[]) {
  const position: number[] = [], color: number[] = [], loose: number[] = [], uv: number[] = [], c = new Color();
  flagPoints().forEach(({ x, y, z }, i) => {
    position.push(x - FLAG.width / 2, y, z, x, y - FLAG.height, z, x + FLAG.width / 2, y, z);
    c.set(colors[i % colors.length]);
    for (let k = 0; k < 3; k++) { color.push(c.r, c.g, c.b); loose.push(k === 1 ? 1 : 0); uv.push(.5, PLAIN / 2); }
  });
  const g = new BufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute(position, 3)); g.setAttribute("uv", new Float32BufferAttribute(uv, 2));
  g.setAttribute("color", new Float32BufferAttribute(color, 3)); g.setAttribute("aLoose", new Float32BufferAttribute(loose, 1));
  return g;
}

/** Where the greeting hangs: over the avenue, one cloth on each side of the light string, and on the balcony between the middle columns. `off` is how far a cloth hangs from its place. */
export const BANNERS = [
  { x: 0, y: 5.35, z: 86, width: 9, off: .2, back: true },
  { x: 0, y: floorY(1) + .42, z: -1.1, width: 7.8, off: .02, back: false },
] as const;
export const BANNER_RATIO = 8;
/** Height of the white strip under the greeting, as a part of the picture. */
const STRIP = 16, PLAIN = STRIP / (1024 / BANNER_RATIO + STRIP);
function banner({ x, y, z, width, off }: (typeof BANNERS)[number], turn: number) {
  const g = new PlaneGeometry(width, width / BANNER_RATIO).toNonIndexed(), uv = g.attributes.uv, n = uv.count;
  for (let i = 0; i < n; i++) uv.setY(i, PLAIN + uv.getY(i) * (1 - PLAIN));
  g.deleteAttribute("normal"); g.setAttribute("aLoose", new Float32BufferAttribute(new Float32Array(n), 1));
  return painted(g.translate(0, 0, off).rotateY(turn).translate(x, y, z), "#ffffff");
}
function cloth(text: string, colors: readonly string[]) {
  const c = document.createElement("canvas"); c.width = 1024; c.height = 1024 / BANNER_RATIO + STRIP;
  const g = c.getContext("2d")!, tall = c.height - STRIP;
  g.fillStyle = "#fff"; g.fillRect(0, tall, c.width, STRIP);
  // White cloth would swallow white letters, so the ground is the darkest of the festival's colours.
  const ground = [...colors].sort((a, b) => light(a) - light(b))[0];
  g.fillStyle = ground; g.fillRect(0, 0, c.width, tall);
  const edge = colors.filter((v) => v !== ground);
  for (let i = 0; i < 64; i++) { g.fillStyle = edge[i % edge.length]; g.fillRect(i * 16, 0, 16, 9); g.fillRect(i * 16, tall - 9, 16, 9); }
  g.fillStyle = "#fffaf0"; g.textAlign = "center"; g.textBaseline = "middle"; g.font = "600 78px Georgia, 'Times New Roman', serif";
  g.fillText(text, c.width / 2, tall / 2 + 4, c.width - 60);
  const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; t.anisotropy = 4;
  return t;
}
const light = (hex: string) => { const c = new Color(hex); return .2126 * c.r + .7152 * c.g + .0722 * c.b; };

/** A round pattern in coloured powder, drawn once: rings of petals and dots about the centre. */
function pattern(colors: readonly string[]) {
  const c = document.createElement("canvas"); c.width = c.height = 512;
  const g = c.getContext("2d")!; g.translate(256, 256);
  const petals = (n: number, from: number, to: number, wide: number, color: string, turn = 0) => {
    g.fillStyle = color;
    for (let i = 0; i < n; i++) { g.save(); g.rotate((i + turn) / n * Math.PI * 2); g.beginPath(); g.moveTo(from, 0); g.quadraticCurveTo((from + to) / 2, wide, to, 0); g.quadraticCurveTo((from + to) / 2, -wide, from, 0); g.fill(); g.restore(); }
  };
  const dots = (n: number, r: number, size: number, color: string) => { g.fillStyle = color; for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2; g.beginPath(); g.arc(Math.cos(a) * r, Math.sin(a) * r, size, 0, Math.PI * 2); g.fill(); } };
  const [a, b, d, e] = colors;
  petals(16, 130, 246, 46, a); petals(16, 138, 214, 24, d); petals(16, 130, 196, 30, b, .5); dots(16, 236, 7, e); dots(32, 126, 5, d);
  petals(8, 20, 122, 52, e); petals(8, 28, 100, 28, b); petals(8, 24, 88, 26, a, .5); dots(8, 104, 6, d); dots(1, 0, 20, d); dots(8, 13, 6, a);
  const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; t.anisotropy = 4;
  return t;
}

/** Small clay bowls; their flames are bulbs of the light strings. */
const lamps = () => merge(lampSpots().map(({ x, y, z }) => painted(new LatheGeometry([[0, 0], [.05, 0], [.1, .055], [.085, .05], [0, .03]].map(([r, h]) => new Vector2(r, h)), 7).translate(x, y, z), "#a8522b")));

const KITES = 14;
function kite() {
  const position: number[] = [], normal: number[] = [], color: number[] = [];
  const face = (points: number[][], tone: number) => points.forEach((p) => { position.push(...p); normal.push(0, 0, 1); color.push(tone, tone, tone); });
  face([[0, .8, 0], [-.62, .1, 0], [0, -.9, 0]], 1); face([[0, .8, 0], [0, -.9, 0], [.62, .1, 0]], .72);
  // The tail: small bows on a line.
  for (let i = 0; i < 4; i++) { const y = -1.25 - i * .42, x = Math.sin(i * 1.7) * .16; face([[x - .16, y + .1, 0], [x - .16, y - .1, 0], [x + .16, y + (i % 2 ? .1 : -.1), 0]], .9); }
  const g = new BufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute(position, 3)); g.setAttribute("normal", new Float32BufferAttribute(normal, 3)); g.setAttribute("color", new Float32BufferAttribute(color, 3));
  return g;
}
/** Paper kites high over the lawns on both sides of the avenue, tugging at the wind. One draw. */
function Kites({ colors }: { colors: readonly string[] }) {
  const mesh = useRef<InstancedMesh>(null);
  const kit = useMemo(() => ({ geometry: kite(), material: new MeshBasicMaterial({ vertexColors: true, side: DoubleSide }), m: new Matrix4(), p: new Vector3(), q: new Quaternion(), axis: new Vector3(0, 0, 1), size: new Vector3() }), []);
  useDispose(() => { kit.geometry.dispose(); kit.material.dispose(); }, [kit]);
  useLayoutEffect(() => { const c = new Color(); for (let i = 0; i < KITES; i++) mesh.current?.setColorAt(i, c.set(colors[i % colors.length])); if (mesh.current?.instanceColor) mesh.current.instanceColor.needsUpdate = true; }, [colors]);
  useFrame(() => {
    if (!mesh.current) return;
    // Nobody flies a kite in the dark.
    mesh.current.visible = envState.night < .5;
    if (!mesh.current.visible) return;
    const t = envUniforms.uTime.value;
    for (let i = 0; i < KITES; i++) {
      const side = i % 2 ? 1 : -1, sway = t * .5 + i * 1.9;
      kit.p.set(side * (16 + (i * 7.3) % 26) + Math.sin(sway) * 2.4, 23 + (i * 5.1) % 17 + Math.sin(sway * 1.6) * 1.1, 30 + (i * 23.7) % 66);
      kit.q.setFromAxisAngle(kit.axis, Math.sin(sway * 1.3) * .42 + side * .25);
      mesh.current.setMatrixAt(i, kit.m.compose(kit.p, kit.q, kit.size.setScalar(1.5)));
    }
    mesh.current.instanceMatrix.needsUpdate = true;
  });
  return <instancedMesh ref={mesh} args={[kit.geometry, kit.material, KITES]} frustumCulled={false} />;
}

/** A few bursts every three quarters of a minute after dark. They wait for a visitor who is indoors, and are left out for reduced motion. */
function NightFireworks() {
  useEffect(() => {
    if (calm()) return;
    const light = () => { if (envState.night > .6 && !document.hidden) window.dispatchEvent(new Event(CELEBRATE_EVENT)); };
    const first = window.setTimeout(light, 7_000), timer = window.setInterval(light, 45_000);
    return () => { window.clearTimeout(first); window.clearInterval(timer); };
  }, []);
  return null;
}

/** What a festival adds to the lights of festive.tsx: flags, two banners, a powder pattern, clay lamps, kites and fireworks. */
export function SeasonDecor({ theme, text }: { theme: Theme; text: string | null }) {
  const look = LOOKS[theme];
  const kit = useMemo(() => {
    const hung = text && look.flags ? {
      map: cloth(text, look.flags),
      geometry: merge([flags(look.flags), ...BANNERS.flatMap((b) => [0, ...(b.back ? [Math.PI] : [])].map((turn) => banner(b, turn)))]),
    } : null;
    const powder = look.rangoli ? { map: pattern(look.rangoli), geometry: new PlaneGeometry(RANGOLI.radius * 2, RANGOLI.radius * 2).rotateX(-Math.PI / 2).translate(RANGOLI.x, .075, RANGOLI.z) } : null;
    return { hung, powder, clay: look.lamps ? lamps() : null };
  }, [look, text]);
  const mats = useMemo(() => {
    const hung = new MeshBasicMaterial({ map: kit.hung?.map ?? null, vertexColors: true, side: DoubleSide });
    hung.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = envUniforms.uTime; shader.uniforms.uWind = envUniforms.uWind;
      shader.vertexShader = "attribute float aLoose; uniform float uTime, uWind;\n" + shader.vertexShader.replace("#include <begin_vertex>",
        "#include <begin_vertex>\n  transformed.z += aLoose * sin(uTime * 3.1 + position.x * 1.7 + position.z) * .16 * uWind;\n  transformed.x += aLoose * sin(uTime * 2.3 + position.x * 2.9) * .05 * uWind;");
    };
    hung.customProgramCacheKey = () => "festival-cloth";
    return {
      hung,
      powder: new MeshLambertMaterial({ map: kit.powder?.map ?? null, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
      clay: new MeshLambertMaterial({ vertexColors: true }),
    };
  }, [kit]);
  useDispose(() => { kit.hung?.geometry.dispose(); kit.hung?.map.dispose(); kit.powder?.geometry.dispose(); kit.powder?.map.dispose(); kit.clay?.dispose(); }, [kit]);
  useDispose(() => Object.values(mats).forEach((m) => m.dispose()), [mats]);
  // The lamps next to it light the cloth at night, so it only dims.
  useFrame(() => mats.hung.color.setScalar(.92 - envState.night * .34 - envState.overcast * .12));
  return <>
    {kit.hung ? <mesh geometry={kit.hung.geometry} material={mats.hung} /> : null}
    <Near x={RANGOLI.x} z={RANGOLI.z} radius={75}>
      {kit.powder ? <mesh geometry={kit.powder.geometry} material={mats.powder} receiveShadow renderOrder={1} /> : null}
      {kit.clay ? <mesh geometry={kit.clay} material={mats.clay} /> : null}
    </Near>
    {look.kites && look.flags ? <Kites colors={look.flags} /> : null}
    {look.fireworks ? <NightFireworks /> : null}
  </>;
}
