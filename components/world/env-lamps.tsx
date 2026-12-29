"use client";

import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import { AdditiveBlending, BufferGeometry, Color, CylinderGeometry, Float32BufferAttribute, InstancedBufferAttribute, InstancedBufferGeometry, type Mesh, MeshBasicMaterial, MeshStandardMaterial, Object3D, ShaderMaterial } from "three";
import { glowing } from "./glow";
import { boxAt, cylAt, merge, ringPoints } from "./env-geom";
import { envUniforms } from "./env-state";
import { FRONT_LIGHTS, MIRROR_REACH } from "./front-lights";
import { AVENUE_LAMPS, MAKER_LAMPS, MEDIAN, MEDIAN_LAMP, medianOpen, PLAZA_LAMPS, SURFACE } from "./layout";
import { EVERYWHERE } from "./outdoors";
import { QUARTER_LAMPS } from "./quarter";
import { isPhone } from "./quality";
import { batchShapes } from "./traffic-vehicles";
import { useDispose } from "./use-dispose";
import { WALK_TOP } from "./terrace";
import { ON_KERB, WET_SHINE, WET_STREAK } from "./wet-lights";

type Lamp = { x: number; z: number; yaw: number; y?: number; /** Two arms, on the median of the ring road. */ double?: boolean };
const ARM = 1.45, TOP = 5.9;

function poleGeometry(double: boolean): BufferGeometry {
  const parts = [cylAt(.1, .06, TOP, 0, TOP / 2, 0, 8), cylAt(.16, .16, .35, 0, .18, 0, 8), boxAt(ARM, .07, .07, ARM / 2, TOP, 0), boxAt(.62, .14, .26, ARM, TOP - .02, 0)];
  if (double) parts.push(boxAt(ARM, .07, .07, -ARM / 2, TOP, 0), boxAt(.62, .14, .26, -ARM, TOP - .02, 0));
  return merge(parts);
}
/** The same lamp from `PLAIN` metres away, where the post is a pixel wide: three sides to the post and the arm, no foot. */
function plainPole(double: boolean): BufferGeometry {
  const bar = (x: number) => new CylinderGeometry(.045, .045, ARM, 3, 1, true).rotateZ(Math.PI / 2).translate(x, TOP, 0);
  const parts: BufferGeometry[] = [new CylinderGeometry(.1, .06, TOP, 3, 1, true).translate(0, TOP / 2, 0), bar(ARM / 2), boxAt(.62, .14, .26, ARM, TOP - .02, 0)];
  if (double) parts.push(bar(-ARM / 2), boxAt(.62, .14, .26, -ARM, TOP - .02, 0));
  return merge(parts);
}
const PLAIN = 70;
function lensGeometry(double: boolean): BufferGeometry {
  const parts = [boxAt(.5, .03, .18, ARM, TOP - .1, 0)];
  if (double) parts.push(boxAt(.5, .03, .18, -ARM, TOP - .1, 0));
  return merge(parts);
}
/**
 * Three flat quads for each head: the light it throws on the road, its long reflection towards the visitor when the road is wet, and
 * the light on the raised pavement or divider beside it. Light laid higher than the ground would cover the feet of whoever stands in it.
 * Shop windows and front doors (front-lights.ts) use the first two: one for the pavement, one for the lane beyond its kerb.
 */
function lightGeometry(lampHeads: number[][]) {
  const heads = [...lampHeads.map((h) => [...h, 0, 0, 0, 0]), ...FRONT_LIGHTS.map((f) => [f.x, WALK_TOP + .02, f.z, f.edge, f.lane ? f.gain : -f.gain, f.dx, f.dz, f.half, f.depth])];
  const flat = new BufferGeometry(), at: number[] = [];
  for (const kind of [0, 1, 2]) for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) at.push(x, y, kind);
  flat.setAttribute("position", new Float32BufferAttribute(at, 3));
  const g = new InstancedBufferGeometry(); g.setAttribute("position", flat.attributes.position);
  g.setAttribute("head", new InstancedBufferAttribute(new Float32Array(heads.flatMap((h) => h.slice(0, 3))), 3));
  g.setAttribute("arm", new InstancedBufferAttribute(new Float32Array(heads.flatMap((h) => h.slice(3, 5))), 2));
  g.setAttribute("front", new InstancedBufferAttribute(new Float32Array(heads.flatMap((h) => h.slice(5))), 4)); g.instanceCount = heads.length;
  return g;
}
const lightMaterial = () => new ShaderMaterial({
  transparent: true, depthWrite: false, side: 2, blending: AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
  uniforms: { uNight: envUniforms.uNight, uWet: envUniforms.uWet, uTime: envUniforms.uTime },
  vertexShader: /* glsl */ `${WET_STREAK}
    attribute vec3 head; attribute vec2 arm; attribute vec4 front; varying float vAcross; varying vec3 vAt; varying vec2 vGround; varying float vFar, vWide; varying vec4 vFront; varying float vGain; varying vec2 vOut;
    void main() {
      vFront = vec4(0.); vOut = vec2(0.); vGain = 0.;
      vec3 p = vec3(head.x + position.x * 7.5, head.y, head.z - position.y * 7.5); vFar = exp(-distance(head.xz, cameraPosition.xz) * .006); vWide = 1.;
      if (position.z > 1.5) p.y = ${(SURFACE.kerb + .02).toFixed(2)};
      else if (position.z > .5) {
        float strength; p = wetStreak(head, ${TOP.toFixed(1)}, position.xy, 1., vWide, strength); vFar *= strength;
        if (vFar < .01) p = head;
      }
      if (front.w > 0.) {
        // A lit front: out from the wall, first over the pavement (arm.x metres), then over what lies below its kerb.
        float to = position.y * .5 + .5, along = position.x * (front.z + 1.), beyond = step(.5, position.z);
        // In the wet a shop window is seen in the ground farther out than its light falls, but never in grass.
        bool wet = uWet > .25 && front.z > 1.; float far = wet && (arm.y > 0. || beyond < .5) ? ${MIRROR_REACH.toFixed(1)} : front.w, near = min(arm.x, far);
        float away = beyond < .5 ? to * near : mix(near, far, to); vWide = 1.; vFar = exp(-distance(head.xz, cameraPosition.xz) * .006);
        p = vec3(head.x + front.x * away - front.y * along, beyond < .5 ? head.y : ${(SURFACE.road + .02).toFixed(2)}, head.z + front.y * away + front.x * along);
        if (position.z > 1.5 || beyond > .5 && arm.x > far - .05) p = head;
        vFront = vec4(along, away, front.zw); vGain = abs(arm.y); vOut = front.xy;
      }
      // Times the width, so that the wide near end does not shear the picture along the diagonal.
      vAt = vec3(position.x * vWide, position.yz); vGround = p.xz;
      // Metres from the middle of the divider the lamp stands on. Other lamps stand on none.
      vAcross = front.w <= 0. && dot(arm, arm) > .5 ? dot(p.xz - head.xz, arm) + ${ARM.toFixed(2)} : 99.; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
    }`,
  fragmentShader: /* glsl */ `${WET_SHINE}${ON_KERB}
    uniform float uNight, uWet; varying float vAcross; varying vec3 vAt; varying vec2 vGround; varying float vFar, vWide; varying vec4 vFront; varying float vGain; varying vec2 vOut;
    /** The lit window of a shop as the wet ground shows it: the ray that leaves the ground is followed to the wall. */
    float windowInWet(){
      if (vFront.z < 1. || uWet < .25) return 0.;
      vec3 d = vec3(vGround.x, .2, vGround.y) - cameraPosition; float long_ = length(d); d /= long_; d.y = abs(d.y);
      float to = -dot(d.xz, vOut); if (to < .04) return 0.;
      float ripple = eNoise(vGround * vec2(3.1, 3.7) + uTime * .35) - .5 + (eNoise(vGround * 11. - uTime * .6) - .5) * .6, t = vFront.y / to;
      float high = d.y * t * (1. + ripple * .22), aside = vFront.x + dot(d.xz, vec2(-vOut.y, vOut.x)) * t + ripple * .16 * min(t, 4.);
      float soft = .06 + .05 * min(t, 8.), pane = smoothstep(.45 - soft, .45 + soft, high) * (1. - smoothstep(3.1 - soft * 2., 3.1 + soft * 2., high)) * (1. - smoothstep(vFront.z - soft, vFront.z + soft, abs(aside)));
      pane *= 1. - .6 * (1. - smoothstep(.04, .1 + soft, abs(fract(aside / 1.45 + .5) - .5) * 1.45));
      float puddle = smoothstep(.46, .58, eFbm(vGround * .33 + 1.3)), glance = .05 + .95 * pow(1. - d.y, 4.);
      return pane * glance * mix(.34, .85, puddle) * smoothstep(.25, .9, uWet);
    }
    void main() {
      if (vFront.w <= 0. && vAt.z > 1.5 && !(abs(vGround.x) < 20. && onKerb(vGround)) && abs(vAcross) > ${MEDIAN.half.toFixed(2)}) discard;
      float a = vAt.z < .5 || vAt.z > 1.5 ? pow(max(0., 1. - dot(vAt.xy, vAt.xy)), 2.2) * .27 : wetShine(vec2(vAt.x / vWide, vAt.y), vGround) * .22;
      if (vFront.w > 0.) a = vGain * exp(-vFront.y * .3) * (1. - smoothstep(.35, 1., vFront.y / vFront.w)) * (1. - smoothstep(vFront.z - .7, vFront.z + 1., abs(vFront.x) + .12 * vFront.y));
      vec3 glow = (vFront.w > 0. ? vec3(1., .6, .25) : vec3(1., .74, .42)) * a;
      if (vFront.w > 0.) glow += vec3(1., .78, .5) * windowInWet() * .75;
      gl_FragColor = vec4(glow * vFar * min(1., uNight * 1.1), 1.);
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
    const phone = isPhone(), plain = phone ? [plainPole(false), plainPole(true)] : [];
    const poles = batchShapes([shapes[0], shapes[2], ...plain], mats.pole, [...copies, ...plain.map(() => 0)], !phone), lenses = batchShapes([shapes[1], shapes[3]], mats.lens, copies);
    [...shapes, ...plain].forEach((g) => g.dispose());
    const d = new Object3D();
    [one, two].forEach((list, kind) => list.forEach((l, i) => {
      d.position.set(l.x, l.y ?? 0, l.z); d.rotation.set(0, l.yaw, 0); d.updateMatrix();
      poles.mesh.setMatrixAt(poles.ids[kind][i], d.matrix); lenses.mesh.setMatrixAt(lenses.ids[kind][i], d.matrix);
    }));
    const posts = phone ? [one, two].flatMap((list, kind) => list.map((l, i) => ({ x: l.x, z: l.z, kind, id: poles.ids[kind][i], far: false }))) : [];
    return { poles: poles.mesh, lenses: lenses.mesh, posts };
  }, [lamps, mats]);
  const pools = useRef<Mesh>(null);
  const light = useMemo(() => lightGeometry(lamps.flatMap((l) => (l.double ? [1, -1] : [1]).map((side) =>
    [l.x + Math.cos(l.yaw) * ARM * side, SURFACE.road + .02, l.z - Math.sin(l.yaw) * ARM * side, l.double ? Math.cos(l.yaw) * side : 0, l.double ? -Math.sin(l.yaw) * side : 0]))), [lamps]);
  const base = useMemo(() => new Color("#fff1cf"), []);
  const wait = useRef(0);
  useFrame(({ camera }, dt) => {
    if ((wait.current -= dt) <= 0) {
      wait.current = .2;
      for (const p of kit.posts) {
        const far = Math.hypot(p.x - camera.position.x, p.z - camera.position.z) > PLAIN;
        if (far !== p.far) { p.far = far; kit.poles.setGeometryIdAt(p.id, p.kind + (far ? 2 : 0)); }
      }
    }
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
