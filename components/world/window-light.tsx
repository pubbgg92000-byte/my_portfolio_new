"use client";

/**
 * Sunlight (or moonlight) that comes in through the windows of the room the camera is in. No light source and no shadow map: every
 * point of a wall or floor looks back along the beam and asks whether it passes through a window, whose place is known exactly
 * from `WALLS`. A few thin sheets from the same windows make the dusty beams.
 */
import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import { AdditiveBlending, BufferGeometry, Color, Float32BufferAttribute, InstancedBufferGeometry, Mesh, ShaderMaterial, Vector2, Vector3, Vector4 } from "three";
import { NOISE } from "./env-glsl";
import { envState, envUniforms, moonIntensity, sunIntensity } from "./env-state";
import { roomAt, roomById, WALLS } from "./mansion-derive";
import { floorY, STOREY } from "./mansion-rooms";
import { worldQuality } from "./quality";
import { useDispose } from "./use-dispose";

export const MOST = 8;
export type Pane = { axis: "x" | "z"; line: number; c: number; half: number; foot: number; h: number; arch: boolean; outward: number };
const panes = new Map<string, Pane[]>();
/** The windows in the outer walls of a room, on every storey it reaches. */
export function panesOf(id: string): Pane[] {
  let list = panes.get(id);
  if (!list) panes.set(id, list = WALLS.filter((w) => w.exterior && w.rooms.includes(id)).flatMap((w) => w.windows.map((o) =>
    ({ axis: w.axis, line: w.line, c: o.c, half: o.w / 2, foot: floorY(w.floor) + o.bottom, h: o.h, arch: o.arch, outward: w.outward }))));
  return list;
}
type Point = { x: number; y: number; z: number };
/** The windows the light comes in by, nearest first. `sun` points to the light. */
export const litPanes = (id: string, sun: Point, at: Point) => panesOf(id).filter((p) => (p.axis === "x" ? sun.z : sun.x) * p.outward > .03)
  .map((p) => ({ p, d: p.axis === "x" ? Math.hypot(p.c - at.x, p.line - at.z) : Math.hypot(p.line - at.x, p.c - at.z) })).sort((a, b) => a.d - b.d).slice(0, MOST).map(({ p }) => p);

export const windowUniforms = {
  uWinN: { value: 0 }, uWinA: { value: Array.from({ length: MOST }, () => new Vector4()) }, uWinB: { value: Array.from({ length: MOST }, () => new Vector4()) },
  uBeamDir: { value: new Vector3(0, 1, 0) }, uBeam: { value: new Color(0, 0, 0) }, uRoomXZ: { value: new Vector4() }, uRoomY: { value: new Vector2() },
};
const HEAD = /* glsl */ `
uniform int uWinN; uniform vec4 uWinA[${MOST}], uWinB[${MOST}]; uniform vec3 uBeamDir, uBeam; uniform vec4 uRoomXZ; uniform vec2 uRoomY;
bool inRoom(vec3 p){ return p.x > uRoomXZ.x && p.z > uRoomXZ.y && p.x < uRoomXZ.z && p.z < uRoomXZ.w && p.y > uRoomY.x && p.y < uRoomY.y; }`;
/** `windowLight(p)`: how much of the beam reaches a point of the room, 0 to 1, with the bars of the panes and an edge that softens with distance. */
export const WINDOW_LIGHT = `${HEAD}
float windowLight(vec3 p){
  if (uWinN == 0 || !inRoom(p)) return 0.;
  float sum = 0.;
  for (int i = 0; i < ${MOST}; i++) {
    if (i >= uWinN) break;
    vec4 a = uWinA[i], b = uWinB[i];
    bool alongX = b.y < .5;
    float t = (a.x - (alongX ? p.z : p.x)) / (alongX ? uBeamDir.z : uBeamDir.x);
    if (t < 0.) continue;
    float u = (alongX ? p.x + uBeamDir.x * t : p.z + uBeamDir.z * t) - a.y, v = p.y + uBeamDir.y * t - a.w;
    if (abs(u) > a.z + .3 || v < -.3 || v > b.x + .3) continue;
    float soft = .012 + t * .007, top = b.w > .5 ? b.x - a.z + sqrt(max(0., a.z * a.z - u * u)) : b.x;
    float m = (1. - smoothstep(a.z - soft, a.z + soft, abs(u))) * smoothstep(-soft, soft, v) * (1. - smoothstep(top - soft, top + soft, v));
    vec2 cell = vec2(a.z * 2. / 3., .95), d = abs(fract(vec2(u + a.z, v) / cell + .5) - .5) * cell;
    m *= 1. - (1. - smoothstep(.018, .03 + soft, min(d.x, d.y))) * min(1., .05 / soft);
    sum += m;
  }
  return min(sum, 1.);
}`;

/** How far a beam shows in the air (m). */
const REACH = 13;
/** Seven sheets for one window: upright ones at four places across it and level ones at three heights. x across (-1 to 1), y up (0 to 1), z along the beam. */
function sheets() {
  const at: number[] = [], kind: number[] = [], add = (corners: number[][], k: number) => { for (const i of [0, 1, 2, 0, 2, 3]) { at.push(...corners[i]); kind.push(k); } };
  for (const x of [-.72, -.26, .22, .68]) add([[x, 0, 0], [x, 1, 0], [x, 1, 1], [x, 0, 1]], 0);
  for (const y of [.2, .5, .8]) add([[-1, y, 0], [1, y, 0], [1, y, 1], [-1, y, 1]], 1);
  const flat = new BufferGeometry(); flat.setAttribute("position", new Float32BufferAttribute(at, 3)); flat.setAttribute("kind", new Float32BufferAttribute(kind, 1));
  const g = new InstancedBufferGeometry(); g.setAttribute("position", flat.attributes.position); g.setAttribute("kind", flat.attributes.kind); g.instanceCount = 0;
  return g;
}
const sun = new Vector3();

export function WindowLight() {
  const mesh = useRef<Mesh>(null), next = useRef(0);
  const [geometry, material] = useMemo(() => [sheets(), new ShaderMaterial({
    transparent: true, depthWrite: false, side: 2, blending: AdditiveBlending, uniforms: { ...windowUniforms, uTime: envUniforms.uTime },
    vertexShader: /* glsl */ `${HEAD}
      attribute float kind; varying vec3 vAt, vPos;
      void main() {
        vec4 a = uWinA[gl_InstanceID], b = uWinB[gl_InstanceID];
        float u = a.y + position.x * a.z, v = a.w + position.y * b.x;
        vec3 p = (b.y < .5 ? vec3(u, v, a.x) : vec3(a.x, v, u)) - uBeamDir * position.z * ${REACH.toFixed(1)};
        vec3 across = kind < .5 ? vec3(0., 1., 0.) : b.y < .5 ? vec3(1., 0., 0.) : vec3(0., 0., 1.);
        // A sheet seen edge-on would be a line.
        vec3 look = normalize(p - cameraPosition), flat3 = normalize(cross(across, uBeamDir));
        vAt = vec3(kind < .5 ? position.y * 2. - 1. : position.x, position.z, smoothstep(.04, .45, abs(dot(look, flat3))) * (.3 + .7 * pow(max(dot(look, uBeamDir), 0.), 3.)));
        vPos = p; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
      }`,
    fragmentShader: /* glsl */ `${HEAD}${NOISE}
      uniform float uTime; varying vec3 vAt, vPos;
      void main() {
        if (!inRoom(vPos)) discard;
        float dust = .55 + .9 * eNoise(vPos.xz * 1.3 + vPos.y * .9 + uTime * vec2(.07, -.04)) * eNoise(vPos.zy * 2.1 - uTime * .05);
        float a = (1. - vAt.x * vAt.x) * pow(1. - vAt.y, 1.4) * vAt.z * dust * smoothstep(.4, 1.6, distance(vPos, cameraPosition));
        // The air never gets as bright as the patch on the floor, however high the sun.
        gl_FragColor = vec4(uBeam * min(1., 1.1 / max(max(uBeam.r, uBeam.g), .001)) * a * .045, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })], []);
  useDispose(() => { geometry.dispose(); material.dispose(); }, [geometry, material]);
  useFrame(({ camera, clock }) => {
    const u = windowUniforms, s = envState, { x, y, z } = camera.position;
    const bySun = s.elevation > -.02, strength = bySun ? Math.min(2.6, sunIntensity() * 2) : moonIntensity() * .3;
    sun.copy(bySun ? s.sunDir : s.moonDir);
    if (clock.elapsedTime > next.current) {
      next.current = clock.elapsedTime + .25;
      const inside = roomAt(x, z, y), room = inside && (roomById(inside.parent ?? inside.id) ?? inside), lit = room && worldQuality.tier !== "low" && strength > .02 ? litPanes(room.id, sun, camera.position) : [];
      u.uWinN.value = geometry.instanceCount = lit.length;
      if (room) { const [x0, z0, x1, z1] = room.bounds; u.uRoomXZ.value.set(x0, z0, x1, z1); u.uRoomY.value.set(floorY(room.floor) - .1, floorY(room.floor) + STOREY * (room.storeys ?? 1)); }
      lit.forEach((p, i) => { u.uWinA.value[i].set(p.line, p.c, p.half, p.foot); u.uWinB.value[i].set(p.h, p.axis === "x" ? 0 : 1, p.outward, Number(p.arch)); });
    }
    u.uBeamDir.value.copy(sun); u.uBeam.value.copy(bySun ? s.sunColor : s.moonColor).multiplyScalar(strength);
    if (mesh.current) mesh.current.visible = u.uWinN.value > 0;
  });
  return <mesh ref={mesh} geometry={geometry} material={material} frustumCulled={false} renderOrder={3} visible={false} />;
}
