"use client";

import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import { BackSide, Color, type Mesh, ShaderMaterial, Vector3 } from "three";
import { envState, envUniforms } from "./env-state";
import { SHAFTS } from "./beauty-air";
import { NOISE, SKY_FN } from "./env-glsl";
import { useDispose } from "./use-dispose";

const VERT = (far: boolean) => /* glsl */ `varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);${far ? " gl_Position.z = gl_Position.w;" : ""} }`;
const FRAG = /* glsl */ `varying vec3 vDir;
${NOISE}${SKY_FN}${SHAFTS}
// The closed sky of a rainy day: a low grey layer with darker bellies, drifting, that thins out into the haze along the horizon.
vec3 rainDeck(vec3 col, vec3 d){
  float deck = smoothstep(.55, .85, uOvercast) * smoothstep(-.01, .2, d.y);
  if (deck < .01) return col;
  vec2 q = d.xz / (d.y + .16);
  float broad = eFbm(q * .8 + uTimeSky * vec2(.012, .005)), torn = eFbm(q * 2.6 + broad * 1.6 + uTimeSky * vec2(.02, .01));
  float grey = dot(col, vec3(.3, .5, .2));
  return mix(col, mix(vec3(grey), col, .35) * (.42 + .62 * broad + .4 * torn), deck);
}
void main(){ vec3 d = normalize(vDir); gl_FragColor = vec4(rainDeck(skyColor(d), d) + sunShafts(d), 1.);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`;

export function makeSkyMaterial(hdr: number, far = false) {
  return new ShaderMaterial({
    uniforms: {
      uZenith: { value: new Color() }, uHorizon: { value: new Color() }, uSunDir: { value: new Vector3() }, uSunColor: { value: new Color() },
      uMoonDir: { value: new Vector3() }, uNight: { value: 0 }, uOvercast: { value: 0 }, uHdr: { value: hdr }, uTimeSky: { value: 0 },
    },
    vertexShader: VERT(far), fragmentShader: FRAG, side: BackSide, depthWrite: false, depthTest: far, fog: false,
  });
}
export function syncSkyMaterial(m: ShaderMaterial) {
  const u = m.uniforms;
  u.uZenith.value.copy(envState.zenith); u.uHorizon.value.copy(envState.horizon); u.uSunDir.value.copy(envState.sunDir);
  u.uSunColor.value.copy(envState.sunColor); u.uMoonDir.value.copy(envState.moonDir);
  u.uNight.value = envState.night; u.uOvercast.value = envState.overcast; u.uTimeSky.value = envUniforms.uTime.value;
}

/** Sky dome that follows the camera: gradient, sun disc and glow, moon, stars. Works at every hour and weather. */
export function SkyDome() {
  const material = useMemo(() => makeSkyMaterial(7, true), []);
  const mesh = useRef<Mesh>(null);
  useDispose(() => material.dispose(), [material]);
  useFrame(({ camera }) => { syncSkyMaterial(material); mesh.current?.position.copy(camera.position); });
  return <mesh ref={mesh} material={material} renderOrder={1000} frustumCulled={false}><sphereGeometry args={[2400, 32, 16]} /></mesh>;
}

/** What shiny things see below them: mostly road and paving, tinted by the grass or the snow around it. */
const mirroredGround = () => envState.hemiGround.clone().lerp(ROAD.clone().multiplyScalar(.3 + .7 * envState.day), envState.weather === "snow" ? .45 : .7);
const ROAD = new Color("#6b6a68");

/** Sky for the reflection environment, drawn at mount from the current hour (brighter sun for specular glints). */
export function EnvSky() {
  const material = useMemo(() => { const m = makeSkyMaterial(60); syncSkyMaterial(m); return m; }, []);
  useDispose(() => material.dispose(), [material]);
  return <>
    <mesh scale={100} material={material}><sphereGeometry args={[1, 48, 24]} /></mesh>
    <mesh position-y={-4} rotation-x={-Math.PI / 2} scale={400}><circleGeometry args={[1, 24]} /><meshBasicMaterial color={mirroredGround().multiplyScalar(.9)} /></mesh>
  </>;
}
