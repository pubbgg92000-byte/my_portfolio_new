"use client";

import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import { AdditiveBlending, BufferGeometry, Color, Float32BufferAttribute, InstancedBufferAttribute, InstancedBufferGeometry, type Mesh, MeshBasicMaterial, MeshStandardMaterial, Object3D, ShaderMaterial } from "three";
import { glowing } from "./glow";
import { boxAt, cylAt, merge, ringPoints } from "./env-geom";
import { NOISE } from "./env-glsl";
import { envUniforms } from "./env-state";
import { AVENUE_LAMPS, MAKER_LAMPS, MEDIAN_LAMP, medianOpen, PLAZA_LAMPS } from "./layout";
import { QUARTER_LAMPS } from "./quarter";
import { isPhone } from "./quality";
import { batchShapes } from "./traffic-vehicles";
import { useDispose } from "./use-dispose";

type Lamp = { x: number; z: number; yaw: number; y?: number; /** Stands on a raised pavement, which would hide light laid at the height of the road. */ kerb?: boolean; /** Two arms, on the median of the ring road. */ double?: boolean };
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
/** Two flat quads for each head: the light it throws on the ground and, on a wet road, its long reflection towards the visitor. */
function lightGeometry(heads: number[][]) {
  const flat = new BufferGeometry(), at: number[] = [];
  for (const kind of [0, 1]) for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) at.push(x, y, kind);
  flat.setAttribute("position", new Float32BufferAttribute(at, 3));
  const g = new InstancedBufferGeometry(); g.setAttribute("position", flat.attributes.position);
  g.setAttribute("head", new InstancedBufferAttribute(new Float32Array(heads.flat()), 3)); g.instanceCount = heads.length;
  return g;
}
const lightMaterial = () => new ShaderMaterial({
  transparent: true, depthWrite: false, side: 2, blending: AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
  uniforms: { uNight: envUniforms.uNight, uWet: envUniforms.uWet, uTime: envUniforms.uTime },
  vertexShader: /* glsl */ `
    attribute vec3 head; uniform float uWet; varying vec3 vAt; varying vec2 vGround; varying float vFar, vWide;
    void main() {
      vec2 to = head.xz - cameraPosition.xz; float far = length(to), up = cameraPosition.y - head.y;
      vec3 p = vec3(head.x + position.x * 7.5, head.y, head.z - position.y * 7.5); vFar = exp(-far * .006); vWide = 1.;
      if (position.z > .5) {
        // A mirror would show the lamp where the line to its image meets the road. A rough wet road draws that point out along the view.
        vec2 along = to / max(far, .01); float meet = far * up / (up + ${TOP.toFixed(1)}), reach = clamp((far - meet) * .8, .5, 7.);
        vWide = .06 + (meet + position.y * reach) * .021;
        p.xz = cameraPosition.xz + along * (meet + position.y * reach) + vec2(-along.y, along.x) * position.x * vWide;
        vFar *= smoothstep(.2, .9, uWet) * smoothstep(.2, 1., up) * smoothstep(2., 5., far) * (1. - smoothstep(8., 26., up));
        if (vFar < .01) p = head;
      }
      // Times the width, so that the wide near end does not shear the picture along the diagonal.
      vAt = vec3(position.x * vWide, position.yz); vGround = p.xz; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
    }`,
  fragmentShader: /* glsl */ `
    ${NOISE}
    uniform float uNight, uTime; varying vec3 vAt; varying vec2 vGround; varying float vFar, vWide;
    void main() {
      float a;
      if (vAt.z < .5) { float r = dot(vAt.xy, vAt.xy); a = pow(max(0., 1. - r), 2.2) * .34; }
      else {
        // Broken up by the grain of the asphalt and the moving water on it.
        float ripple = eNoise(vGround * vec2(3.1, 3.7) + uTime * .35) * .6 + eNoise(vGround * 11. - uTime * .6) * .4;
        float x = vAt.x / vWide; a = pow(max(0., 1. - x * x), 2.) * pow(max(0., 1. - vAt.y * vAt.y), 1.5) * (.3 + .9 * smoothstep(.2, .8, ripple)) * .22;
      }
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
    [l.x + Math.cos(l.yaw) * ARM * side, .16 + (l.y ?? 0) + (l.kerb ? .28 : 0), l.z - Math.sin(l.yaw) * ARM * side]))), [lamps]);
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
    <mesh ref={pools} geometry={light} material={mats.light} frustumCulled={false} />
  </>;
}

/** Real street lamps (pole, arm, housing, lens) with warm light pools at night: avenue, plaza and the ring-road median. */
export function StreetLamps() {
  const lamps = useMemo(() => {
    const list: Lamp[] = [];
    for (const z of AVENUE_LAMPS) { list.push({ x: -7.5, z, yaw: 0, kerb: true }); list.push({ x: 7.5, z, yaw: Math.PI, kerb: true }); }
    for (const { x, z, angle: a } of PLAZA_LAMPS) list.push({ x, z, yaw: Math.atan2(-Math.sin(a), Math.cos(a)) + Math.PI });
    for (const { x, z, north } of [...MAKER_LAMPS, ...QUARTER_LAMPS]) list.push({ x, z, yaw: north ? -Math.PI / 2 : Math.PI / 2, kerb: true });
    ringPoints().forEach((p, i) => {
      if (i % 12 !== 0 || medianOpen(p.x, p.z, MEDIAN_LAMP)) return;
      list.push({ x: p.x, z: p.z, yaw: Math.atan2(p.tz, -p.tx) + 0, y: .4, double: true });
    });
    return list;
  }, []);
  return <LampSet lamps={lamps} />;
}
