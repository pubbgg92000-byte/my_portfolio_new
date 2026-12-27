"use client";

import { useFrame } from "@react-three/fiber";
import { useMemo } from "react";
import { AdditiveBlending, DynamicDrawUsage, Float32BufferAttribute, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, ShaderMaterial } from "three";
import { currentCar } from "./beauty-car-clearance";
import { driveState } from "./drive-state";
import { pavedHeight, SURFACE } from "./layout";
import { envState, envUniforms, signal } from "./env-state";
import { EVERYWHERE } from "./outdoors";
import type { Car } from "./traffic-sim";
import { useDispose } from "./use-dispose";
import { carLights, signalLights, WET_SHINE, WET_STREAK, type Put } from "./wet-lights";

/** Enough for two lamps of every car and the four signals. */
const MOST = 64, FAR = 110;

/** Car lamps and traffic signals in a wet road: one draw call, and none at all while the road is dry. */
export function WetLights({ cars }: { cars: readonly Car[] }) {
  const kit = useMemo(() => {
    const g = new InstancedBufferGeometry(), attribute = (n: number) => new InstancedBufferAttribute(new Float32Array(MOST * n), n).setUsage(DynamicDrawUsage), lamp = attribute(4), tint = attribute(3);
    g.setAttribute("position", new Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setAttribute("lamp", lamp); g.setAttribute("tint", tint); g.instanceCount = 0;
    const mesh = new Mesh(g, new ShaderMaterial({
      transparent: true, depthWrite: false, side: 2, blending: AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
      uniforms: { uNight: envUniforms.uNight, uWet: envUniforms.uWet, uTime: envUniforms.uTime },
      vertexShader: /* glsl */ `${WET_STREAK}
        attribute vec4 lamp; attribute vec3 tint; varying vec2 vAt, vGround; varying float vWide; varying vec3 vTint;
        void main() {
          float strength; vec3 p = wetStreak(lamp.xyz, lamp.w, position.xy, .62, vWide, strength);
          float far = distance(lamp.xz, cameraPosition.xz);
          vAt = vec2(position.x * vWide, position.y); vGround = p.xz; vTint = tint * strength * exp(-far * .008) * (1. - smoothstep(${FAR - 30}., ${FAR}., far));
          gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
        }`,
      fragmentShader: /* glsl */ `${WET_SHINE}
        uniform float uNight; varying vec2 vAt, vGround; varying float vWide; varying vec3 vTint;
        void main() {
          // By day the sky in the road outshines the lamps.
          gl_FragColor = vec4(vTint * wetShine(vec2(vAt.x / vWide, vAt.y), vGround) * mix(.16, .34, uNight), 1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }));
    mesh.frustumCulled = false; mesh.visible = false; mesh.userData = EVERYWHERE;
    let n = 0;
    const put: Put = (x, y, z, tall, r, g2, b) => { if (n < MOST) { lamp.setXYZW(n, x, y, z, tall); tint.setXYZ(n++, r, g2, b); } };
    return { mesh, put, start: () => { n = 0; }, end: () => { g.instanceCount = n; lamp.needsUpdate = tint.needsUpdate = true; mesh.visible = n > 0; } };
  }, []);
  useDispose(() => { kit.mesh.geometry.dispose(); (kit.mesh.material as ShaderMaterial).dispose(); }, [kit]);
  useFrame(({ camera }) => {
    const eye = camera.position;
    if (envUniforms.uWet.value < .25 || eye.y > 26) { kit.mesh.visible = false; return; }
    const lit = envState.night > .12 || envState.overcast > .65, road = SURFACE.road + .02;
    kit.start();
    if (Math.hypot(eye.x, eye.z - 98) < FAR) signalLights(signal.cars, eye, road, kit.put);
    if (driveState.moving) carLights({ x: driveState.x, z: driveState.z, heading: driveState.heading, width: currentCar.width || 1.8, length: currentCar.length || 4.4, brake: driveState.braking, lit }, eye, pavedHeight(driveState.x, driveState.z) + .02, kit.put);
    for (const c of cars) if (Math.hypot(c.x - eye.x, c.z - eye.z) < FAR) carLights({ x: c.x, z: c.z, heading: c.heading, width: c.width, length: c.length, brake: c.brake, lit }, eye, road, kit.put);
    kit.end();
  });
  return <primitive object={kit.mesh} />;
}
