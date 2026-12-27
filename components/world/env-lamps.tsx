"use client";

import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import { AdditiveBlending, BufferGeometry, Color, Float32BufferAttribute, InstancedBufferAttribute, InstancedBufferGeometry, type Mesh, MeshBasicMaterial, MeshStandardMaterial, Object3D, ShaderMaterial } from "three";
import { glowing } from "./glow";
import { boxAt, cylAt, merge, ringPoints } from "./env-geom";
import { envUniforms } from "./env-state";
import { AVENUE_LAMPS, MAKER_LAMPS, MEDIAN, MEDIAN_LAMP, medianOpen, PLAZA_LAMPS, SURFACE } from "./layout";
import { EVERYWHERE } from "./outdoors";
import { QUARTER_LAMPS } from "./quarter";
import { isPhone } from "./quality";
import { batchShapes } from "./traffic-vehicles";
import { useDispose } from "./use-dispose";
import { ON_KERB, WET_SHINE, WET_STREAK } from "./wet-lights";

type Lamp = { x: number; z: number; yaw: number; y?: number; /** Two arms, on the median of the ring road. */ double?: boolean };
const ARM = 1.45, TOP = 5.9;

function poleGeometry(double: boolean): BufferGeometry {
  const parts = [cylAt(.1, .06, TOP, 0, TOP / 2, 0, 8), cylAt(.16, .16, .35, 0, .18, 0, 8), boxAt(ARM, .07, .07, ARM / 2, TOP, 0), boxAt(.62, .14, .26, ARM, TOP - .02, 0)];
  if (double) parts.push(boxAt(ARM, .07, .07, -ARM / 2, TOP, 0), boxAt(.62, .14, .26, -ARM, TOP - .02, 0));
  return merge(parts);
}
function lensGeometry(double: boolean): BufferGeometry {
  const parts = [boxAt(.5, .03, .18, ARM, TOP - .1, 0)];
  if (double) parts.push(boxAt(.5, .03, .18, -ARM, TOP - .1, 0));
  return merge(parts);
}
/**
 * Three flat quads for each head: the light it throws on the road, its long reflection towards the visitor when the road is wet, and
 * the light on the raised pavement or divider beside it. Light laid higher than the ground would cover the feet of whoever stands in it.
 */
function lightGeometry(heads: number[][]) {
  const flat = new BufferGeometry(), at: number[] = [];
  for (const kind of [0, 1, 2]) for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) at.push(x, y, kind);
  flat.setAttribute("position", new Float32BufferAttribute(at, 3));
  const g = new InstancedBufferGeometry(); g.setAttribute("position", flat.attributes.position);
  g.setAttribute("head", new InstancedBufferAttribute(new Float32Array(heads.flatMap((h) => h.slice(0, 3))), 3));
  g.setAttribute("arm", new InstancedBufferAttribute(new Float32Array(heads.flatMap((h) => h.slice(3))), 2)); g.instanceCount = heads.length;
  return g;
}
const lightMaterial = () => new ShaderMaterial({
  transparent: true, depthWrite: false, side: 2, blending: AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
  uniforms: { uNight: envUniforms.uNight, uWet: envUniforms.uWet, uTime: envUniforms.uTime },
  vertexShader: /* glsl */ `${WET_STREAK}
    attribute vec3 head; attribute vec2 arm; varying float vAcross; varying vec3 vAt; varying vec2 vGround; varying float vFar, vWide;
    void main() {
      vec3 p = vec3(head.x + position.x * 7.5, head.y, head.z - position.y * 7.5); vFar = exp(-distance(head.xz, cameraPosition.xz) * .006); vWide = 1.;
      if (position.z > 1.5) p.y = ${(SURFACE.kerb + .02).toFixed(2)};
      else if (position.z > .5) {
        float strength; p = wetStreak(head, ${TOP.toFixed(1)}, position.xy, 1., vWide, strength); vFar *= strength;
        if (vFar < .01) p = head;
      }
      // Times the width, so that the wide near end does not shear the picture along the diagonal.
      vAt = vec3(position.x * vWide, position.yz); vGround = p.xz;
      // Metres from the middle of the divider the lamp stands on. Other lamps stand on none.
      vAcross = dot(arm, arm) > .5 ? dot(p.xz - head.xz, arm) + ${ARM.toFixed(2)} : 99.; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
    }`,
  fragmentShader: /* glsl */ `${WET_SHINE}${ON_KERB}
    uniform float uNight; varying float vAcross; varying vec3 vAt; varying vec2 vGround; varying float vFar, vWide;
    void main() {
      if (vAt.z > 1.5 && !(abs(vGround.x) < 20. && onKerb(vGround)) && abs(vAcross) > ${MEDIAN.half.toFixed(2)}) discard;
      float a = vAt.z < .5 || vAt.z > 1.5 ? pow(max(0., 1. - dot(vAt.xy, vAt.xy)), 2.2) * .27 : wetShine(vec2(vAt.x / vWide, vAt.y), vGround) * .22;
      gl_FragColor = vec4(vec3(1., .74, .42) * a * vFar * min(1., uNight * 1.1), 1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
});

/** Both kinds of lamp together: one draw for the poles, one for the lit lenses and, at night, one for the pools of light and their reflections. */
function LampSet({ lamps }: { lamps: Lamp[] }) {
  const mats = useMemo(() => ({
    pole: new MeshStandardMaterial({ color: "#2f383d", roughness: .5, metalness: .55 }),
    lens: glowing(new MeshBasicMaterial({ color: "#fff1cf", toneMapped: false })),
    light: lightMaterial(),
  }), []);
  const kit = useMemo(() => {
    const one = lamps.filter((l) => !l.double), two = lamps.filter((l) => l.double), copies = [one.length, two.length];
    const shapes = [false, true].flatMap((double) => [poleGeometry(double), lensGeometry(double)]);
    const poles = batchShapes([shapes[0], shapes[2]], mats.pole, copies, !isPhone()), lenses = batchShapes([shapes[1], shapes[3]], mats.lens, copies);
    shapes.forEach((g) => g.dispose());
    const d = new Object3D();
    [one, two].forEach((list, kind) => list.forEach((l, i) => {
      d.position.set(l.x, l.y ?? 0, l.z); d.rotation.set(0, l.yaw, 0); d.updateMatrix();
      poles.mesh.setMatrixAt(poles.ids[kind][i], d.matrix); lenses.mesh.setMatrixAt(lenses.ids[kind][i], d.matrix);
    }));
    return { poles: poles.mesh, lenses: lenses.mesh };
  }, [lamps, mats]);
  const pools = useRef<Mesh>(null);
  const light = useMemo(() => lightGeometry(lamps.flatMap((l) => (l.double ? [1, -1] : [1]).map((side) =>
    [l.x + Math.cos(l.yaw) * ARM * side, SURFACE.road + .02, l.z - Math.sin(l.yaw) * ARM * side, l.double ? Math.cos(l.yaw) * side : 0, l.double ? -Math.sin(l.yaw) * side : 0]))), [lamps]);
  const base = useMemo(() => new Color("#fff1cf"), []);
  useFrame(() => {
    const n = envUniforms.uNight.value;
    mats.lens.color.copy(base).multiplyScalar(.45 + n * 2.2);
    if (pools.current) pools.current.visible = n > .02;
  });
  useDispose(() => { kit.poles.dispose(); kit.lenses.dispose(); light.dispose(); Object.values(mats).forEach(m => m.dispose()); }, [kit, light, mats]);
  return <>
    <primitive object={kit.poles} />
    <primitive object={kit.lenses} />
    <mesh ref={pools} geometry={light} material={mats.light} frustumCulled={false} userData={EVERYWHERE} />
  </>;
}

/** Every street lamp: avenue, plaza, shopping streets and the divider of the ring road. */
export function streetLamps() {
  const list: Lamp[] = [];
  for (const z of AVENUE_LAMPS) { list.push({ x: -7.5, z, yaw: 0 }); list.push({ x: 7.5, z, yaw: Math.PI }); }
  for (const { x, z, angle: a } of PLAZA_LAMPS) list.push({ x, z, yaw: Math.atan2(-Math.sin(a), Math.cos(a)) + Math.PI });
  for (const { x, z, north } of [...MAKER_LAMPS, ...QUARTER_LAMPS]) list.push({ x, z, yaw: north ? -Math.PI / 2 : Math.PI / 2 });
  ringPoints().forEach((p, i) => {
    if (i % 12 !== 0 || medianOpen(p.x, p.z, MEDIAN_LAMP)) return;
    // An arm over each side of the road.
    list.push({ x: p.x, z: p.z, yaw: Math.atan2(p.tx, p.tz), y: SURFACE.kerb, double: true });
  });
  return list;
}
/** Where the light of each lamp hangs. */
export const lampHeads = (l: Lamp) => (l.double ? [1, -1] : [1]).map((side) => ({ x: l.x + Math.cos(l.yaw) * ARM * side, z: l.z - Math.sin(l.yaw) * ARM * side }));

/** Real street lamps (pole, arm, housing, lens) with warm light on the ground at night. */
export function StreetLamps() {
  return <LampSet lamps={useMemo(streetLamps, [])} />;
}
