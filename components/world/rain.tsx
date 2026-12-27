"use client";

/** Rain: thin streaks that wrap round the camera, moved on the graphics card, and small splashes where they meet the ground. */
import { useFrame } from "@react-three/fiber";
import { useMemo } from "react";
import { DynamicDrawUsage, Float32BufferAttribute, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, ShaderMaterial } from "three";
import { envUniforms } from "./env-state";
import { DRY } from "./festive";
import { groundHeight, insideHall } from "./layout";
import { mulberry32 } from "./people-crowd";
import { EVERYWHERE } from "./outdoors";
import { playerState } from "./player-state";
import { isPhone } from "./quality";
import { useDispose } from "./use-dispose";

const SPAN = 34, RISE = 20;
/** Seconds a splash lasts. */
const LIFE = .34;

function streaks(count: number, gain: number) {
  const rand = mulberry32(5), g = new InstancedBufferGeometry(), at = new Float32Array(count * 4);
  for (let i = 0; i < at.length; i++) at[i] = rand();
  g.setAttribute("position", new Float32BufferAttribute([-.5, 0, 0, .5, 0, 0, .5, 1, 0, -.5, 0, 0, .5, 1, 0, -.5, 1, 0], 3));
  g.setAttribute("aAt", new InstancedBufferAttribute(at, 4)); g.instanceCount = count;
  const m = new Mesh(g, new ShaderMaterial({
    transparent: true, depthWrite: false, side: 2,
    uniforms: { uTime: envUniforms.uTime, uNight: envUniforms.uNight, uHorizon: envUniforms.uHorizon, uWind: { value: 1 }, uPixel: { value: .002 }, uGain: { value: gain } },
    vertexShader: /* glsl */ `
      attribute vec4 aAt; uniform float uTime, uWind, uPixel, uGain; varying vec3 vRain;
      void main() {
        vec3 size = vec3(${SPAN}., ${RISE}., ${SPAN}.), fall = vec3(uWind * 1.7, -(8.5 + aAt.w * 2.5), uWind * .6);
        vec3 base = vec3(cameraPosition.x - ${SPAN / 2}., max(cameraPosition.y - 8., -.5), cameraPosition.z - ${SPAN / 2}.);
        vec3 p = base + mod(aAt.xyz * size + fall * uTime - base, size);
        float away = distance(p, cameraPosition), real = .0042 + aAt.w * .003, wide = max(real, away * uPixel);
        bool dry = ${DRY};
        // As long as a drop falls while a camera's shutter is open.
        vec3 along = normalize(fall), side = normalize(cross(along, p - cameraPosition));
        p += along * position.y * (.28 + .3 * aAt.w) + side * position.x * wide;
        gl_Position = dry ? vec4(2., 2., 2., 1.) : projectionMatrix * viewMatrix * vec4(p, 1.);
        // Thinner than a pixel is drawn a pixel wide and fainter, so that nothing flickers. A phone has few pixels, so there it stays stronger.
        vRain = vec3(position.xy, min(1., real / wide * uGain) * smoothstep(.5, 1.8, away) * (1. - smoothstep(11., 17., away)));
      }`,
    fragmentShader: /* glsl */ `
      uniform float uNight; uniform vec3 uHorizon; varying vec3 vRain;
      void main() {
        float across = 1. - 4. * vRain.x * vRain.x, along = smoothstep(0., .25, vRain.y) * (1. - smoothstep(.6, 1., vRain.y));
        gl_FragColor = vec4(uHorizon * 1.1 + vec3(.16, .18, .2) * (1. - .5 * uNight), across * along * vRain.z * .62);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  m.frustumCulled = false; m.renderOrder = 4; m.userData = EVERYWHERE;
  return m;
}

function splashes(count: number) {
  const g = new InstancedBufferGeometry(), at = new InstancedBufferAttribute(new Float32Array(count * 4), 4).setUsage(DynamicDrawUsage);
  // A ring that lies on the ground, and a small crown that stands up and faces the camera (z = 1).
  const quad = (z: number) => [-1, -1, z, 1, -1, z, 1, 1, z, -1, -1, z, 1, 1, z, -1, 1, z];
  g.setAttribute("position", new Float32BufferAttribute([...quad(0), ...quad(1)], 3)); g.setAttribute("aAt", at); g.instanceCount = count;
  const m = new Mesh(g, new ShaderMaterial({
    transparent: true, depthWrite: false, side: 2, uniforms: { uTime: envUniforms.uTime, uNight: envUniforms.uNight, uHorizon: envUniforms.uHorizon },
    vertexShader: /* glsl */ `
      attribute vec4 aAt; uniform float uTime; varying vec4 vDrop;
      void main() {
        float age = (uTime - aAt.w) / ${LIFE};
        vec3 p = aAt.xyz, right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
        if (position.z < .5) p += vec3(position.x, 0., position.y) * (.02 + .1 * age);
        else p += right * position.x * (.02 + .035 * age) + vec3(0., (position.y * .5 + .5) * .085 * sin(min(age, 1.) * 3.14), 0.);
        gl_Position = age < 0. || age > 1. ? vec4(2., 2., 2., 1.) : projectionMatrix * viewMatrix * vec4(p, 1.);
        vDrop = vec4(position, age);
      }`,
    fragmentShader: /* glsl */ `
      uniform float uNight; uniform vec3 uHorizon; varying vec4 vDrop;
      void main() {
        float d = length(vDrop.xy), ring = smoothstep(.62, .82, d) * (1. - smoothstep(.86, 1., d));
        // The crown: a few drops thrown up and outward.
        vec2 q = vDrop.xy * vec2(1., .5) + vec2(0., .5); float lean = abs(abs(q.x) - q.y * .75);
        float crown = (1. - smoothstep(.05, .22, lean)) * smoothstep(1., .55, q.y) * (.5 + .5 * sin(q.y * 21. + vDrop.w * 9.));
        gl_FragColor = vec4(uHorizon * 1.15 + vec3(.2) * (1. - .6 * uNight), (vDrop.z < .5 ? ring * .42 : crown * .6) * (1. - vDrop.w));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  m.frustumCulled = false; m.renderOrder = 4; m.userData = EVERYWHERE;
  return { m, at };
}

export function Rain({ wind }: { wind: number }) {
  const parts = useMemo(() => { const phone = isPhone(); return { rain: streaks(phone ? 1500 : 3000, phone ? 3.4 : 1.8), ...splashes(phone ? 110 : 280) }; }, []);
  const rand = useMemo(() => mulberry32(11), []);
  useDispose(() => { for (const mesh of [parts.rain, parts.m]) { mesh.geometry.dispose(); (mesh.material as ShaderMaterial).dispose(); } }, [parts]);
  useFrame(({ camera, clock, size, gl }) => {
    const u = (parts.rain.material as ShaderMaterial).uniforms, now = clock.elapsedTime, a = parts.at.array as Float32Array, e = camera.matrixWorld.elements;
    u.uWind.value = wind;
    u.uPixel.value = 2 / (camera.projectionMatrix.elements[5] * size.height * gl.getPixelRatio());
    const { x, y, z } = camera.position, ahead = Math.atan2(-e[8], -e[10]);
    // From high up the splashes are too small to see.
    parts.m.visible = y - playerState.ground < 14;
    if (!parts.m.visible) return;
    let changed = false;
    for (let i = 0; i < a.length; i += 4) {
      if (now < a[i + 3] + LIFE && a[i + 3] <= now + 1) continue;
      const turn = ahead + (rand() - .5) * 2.4, far = 1.5 + 11 * Math.sqrt(rand()), sx = x + Math.sin(turn) * far, sz = z + Math.cos(turn) * far, h = groundHeight(sx, sz, playerState.y);
      a[i] = sx; a[i + 1] = insideHall(sx, sz, h) ? -60 : h + .012; a[i + 2] = sz; a[i + 3] = now + rand() * .3; changed = true;
    }
    if (changed) parts.at.needsUpdate = true;
  });
  return <><primitive object={parts.rain} /><primitive object={parts.m} /></>;
}
