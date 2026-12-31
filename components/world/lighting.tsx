"use client";

import { frameInfo } from "./frame-stats";
import { Environment } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState } from "react";
import { Color, type DirectionalLight, type HemisphereLight, Object3D, Vector3 } from "three";
import type { Weather } from "./climate";
import { EnvSky, SkyDome } from "./env-sky";
import { isPhone, QUALITY_EVENT, worldQuality } from "./quality";
import { computeSky, envState, envUniforms, moonIntensity, sunIntensity } from "./env-state";

/** One element for good: drei bakes again whenever its children change, and the clock renders <Lighting> every second. */
const ENV_SKY = <EnvSky />;
/** Half the width of the area around the camera that has cast shadows, in metres. */
const shadowSize = () => isPhone() ? 20 : 44;
const shadowMap = () => worldQuality.tier === "high" ? 2048 : 1024;
const dir = new Vector3(), right = new Vector3(), up = new Vector3(), centre = new Vector3(), forward = new Vector3(), UP = new Vector3(0, 1, 0);

/** Sky, sun/moon, hemisphere fill and reflections for the current hour and weather. Shadows follow the camera without shimmer. */
export function Lighting({ hour, weather, shadows }: { hour: number; weather: Weather; shadows: boolean }) {
  computeSky(hour, weather);
  const sun = useRef<DirectionalLight>(null);
  const hemi = useRef<HemisphereLight>(null);
  const target = useMemo(() => new Object3D(), []);
  const frame = useRef(0);
  const fill = useRef<DirectionalLight>(null);
  const SHADOW_SIZE = useMemo(shadowSize, []);
  const [tier, setTier] = useState(worldQuality.tier);
  useFrame(({ camera, scene, clock, gl }, delta) => {
    (window as unknown as { __worldInfo?: unknown }).__worldInfo = gl.info; frameInfo.render = gl.info.render; // read by dev/perf checks
    const s = envState, u = envUniforms;
    const dt = Math.min(delta, .1);
    const wetGoal = s.weather === "rain" ? 1 : 0;
    s.wetness += (wetGoal - s.wetness) * Math.min(1, dt * (wetGoal > s.wetness ? .25 : .03));
    u.uRain.value += ((s.weather === "rain" ? s.rainfall : 0) - u.uRain.value) * Math.min(1, dt * .8);
    // A visitor arrives in a winter that has been going on for a while; only a change of the weather is seen happening.
    const snowGoal = s.weather === "snow" ? 1 : 0;
    s.snow = frame.current ? s.snow + (snowGoal - s.snow) * Math.min(1, dt * .15) : snowGoal;
    u.uWet.value = Math.max(s.wetness, s.night * .2 * (1 - s.overcast * .5)); u.uSnow.value = s.snow; u.uNight.value = s.night; u.uTime.value = clock.elapsedTime;
    u.uSunI.value = sunIntensity(); u.uSunDir.value.copy(s.sunDir); u.uSunColor.value.copy(s.sunColor); u.uZenith.value.copy(s.zenith); u.uHorizon.value.copy(s.horizon);
    u.uAmbient.value.copy(s.hemiSky).multiplyScalar(.45 + .35 * s.day);
    u.uCam.value.copy(camera.position); u.uMoonDir.value.copy(s.moonDir); u.uOvercast.value = s.overcast;
    gl.toneMappingExposure = 1 + s.night * .45 - s.day * s.golden * 0; // brighter night; noon stays at 1
    if (scene.fog) scene.fog.color.copy(s.horizon);
    if (scene.background instanceof Color) scene.background.copy(s.horizon);
    if (hemi.current) { hemi.current.color.copy(s.hemiSky); hemi.current.groundColor.copy(s.hemiGround); hemi.current.intensity = .5 + s.day * .4 + s.night * (.85 + .3 * s.wetness); }
    // The fill goes along with the visitor: wet ground would show it as a lamp that is not there, so the sky takes over in the rain.
    if (fill.current) { fill.current.intensity = s.night * .5 * (1 - s.overcast * .3) * (1 - s.wetness * .9); fill.current.position.set(camera.position.x + 30, 40, camera.position.z + 60); }
    const light = sun.current;
    if (!light) return;
    const useSun = s.elevation > -.02;
    const sunI = sunIntensity(), moonI = moonIntensity();
    light.intensity = useSun ? sunI : moonI;
    light.color.copy(useSun ? s.sunColor : s.moonColor);
    dir.copy(useSun ? s.sunDir : s.moonDir);
    // Shadow box centred a little ahead of the camera, snapped to shadow texels (light space) so edges never crawl.
    camera.getWorldDirection(forward); forward.y = 0; forward.normalize();
    centre.set(camera.position.x + forward.x * SHADOW_SIZE * .32, 0, camera.position.z + forward.z * SHADOW_SIZE * .32);
    right.crossVectors(UP, dir).normalize(); up.crossVectors(dir, right);
    const texel = SHADOW_SIZE * 2 / light.shadow.mapSize.x;
    const a = centre.dot(right), b = centre.dot(up);
    centre.addScaledVector(right, Math.round(a / texel) * texel - a).addScaledVector(up, Math.round(b / texel) * texel - b);
    target.position.copy(centre);
    light.position.copy(centre).addScaledVector(dir, 220);
    target.updateMatrixWorld();
    light.castShadow = shadows && light.intensity > .05;
    // Shadow map refreshed every other frame: moving things still animate at 30 Hz, texel-snapped statics never crawl.
    light.shadow.autoUpdate = false; frame.current++; if (frame.current % 2 === 0 || !light.shadow.map) light.shadow.needsUpdate = true;
  });
  // Reflections are rebaked per half hour of world time and when the weather changes.
  useEffect(() => {
    const on = () => { const l = sun.current; if (!l) return; const n = shadowMap(); if (l.shadow.mapSize.x !== n) { l.shadow.mapSize.set(n, n); l.shadow.map?.dispose(); l.shadow.map = null; } setTier(worldQuality.tier); };
    window.addEventListener(QUALITY_EVENT, on); return () => window.removeEventListener(QUALITY_EVENT, on);
  }, []);
  const envKey = `${Math.floor(hour * 2)}-${weather}-${tier}`;
  return (
    <>
      <SkyDome />
      <hemisphereLight ref={hemi} args={["#e4f2ff", "#6f8a52", .4]} />
      <directionalLight
        ref={sun} target={target} castShadow={shadows} shadow-mapSize={[shadowMap(), shadowMap()]} shadow-bias={-0.00025} shadow-normalBias={.05}
        shadow-camera-left={-SHADOW_SIZE} shadow-camera-right={SHADOW_SIZE} shadow-camera-top={SHADOW_SIZE} shadow-camera-bottom={-SHADOW_SIZE} shadow-camera-near={1} shadow-camera-far={460}
      />
      <primitive object={target} />
      <directionalLight ref={fill} intensity={0} color="#aebfff" position={[30, 40, 60]} />
      <Environment key={envKey} resolution={tier === "low" ? 64 : 128} frames={1} background={false}>{ENV_SKY}</Environment>
    </>
  );
}
