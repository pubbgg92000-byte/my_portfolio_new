"use client";

import { Ridge } from "./env-ridge";
import { useFrame } from "@react-three/fiber";
import { useLayoutEffect, useMemo, useRef } from "react";
import { BoxGeometry, CircleGeometry, ConeGeometry, CylinderGeometry, Matrix4, SphereGeometry, CanvasTexture, Color, Group, InstancedBufferAttribute, InstancedMesh, Object3D, ShaderMaterial } from "three";
import { HALL } from "./layout";
import { computeSky, envUniforms } from "./env-state";
import { merge } from "./env-geom";
import { useDispose } from "./use-dispose";

export type Season = "spring" | "summer" | "autumn" | "winter";
export type Weather = "clear" | "cloudy" | "rain" | "snow";
export function calendarSeason(date: Date): Season { return (["winter", "spring", "summer", "autumn"] as Season[])[Math.floor(((date.getMonth() + 1) % 12) / 3)]; }
export function daylight(hour: number) { return Math.max(0, Math.sin((hour - 6) / 12 * Math.PI)); }
/** Horizon (haze) colour for the hour; <Lighting> keeps the fog and background in step with weather each frame. */
export function skyColor(hour: number) { return computeSky(hour, "clear").horizon.clone(); }

function cloudColor(hour: number, weather: Weather) {
  const state = computeSky(hour, weather);
  const c = new Color("#f4f3ee").lerp(new Color("#ffb98a"), state.golden * .7).lerp(new Color("#3a4666"), state.night * .85);
  return c.lerp(new Color("#7f8b98"), weather === "rain" ? .55 : weather === "snow" ? .3 : 0).getStyle();
}

/** All cloud puffs in one instanced draw: puffs face the camera in the vertex shader. */
function Clouds({ weather, wind, hour }: { weather: Weather; wind: number; hour: number }) {
  const texture = useMemo(() => {
    const canvas = document.createElement("canvas"); canvas.width = canvas.height = 128;
    const ctx = canvas.getContext("2d")!;
    const gradient = ctx.createRadialGradient(64, 64, 8, 64, 64, 64);
    gradient.addColorStop(0, "rgba(255,255,255,.85)"); gradient.addColorStop(.45, "rgba(255,255,255,.6)"); gradient.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = gradient; ctx.fillRect(0, 0, 128, 128); return new CanvasTexture(canvas);
  }, []);
  const count = weather === "clear" ? 8 : 24;
  const puffs = count * 9;
  const mesh = useRef<InstancedMesh>(null);
  const material = useMemo(() => new ShaderMaterial({
    uniforms: { uMap: { value: texture }, uColor: { value: new Color() }, uOpacity: { value: .65 }, uShift: { value: 0 } },
    transparent: true, depthWrite: false, fog: false,
    vertexShader: "varying vec2 vUv; uniform float uShift; attribute vec3 aSize; void main(){ vUv = uv; vec4 c = modelViewMatrix * instanceMatrix * vec4(uShift, 0., 0., 1.); c.xy += position.xy * aSize.xy; gl_Position = projectionMatrix * c; }",
    fragmentShader: "varying vec2 vUv; uniform sampler2D uMap; uniform vec3 uColor; uniform float uOpacity; void main(){ vec4 t = texture2D(uMap, vUv); gl_FragColor = vec4(uColor, t.a * uOpacity); }",
  }), [texture]);
  useLayoutEffect(() => {
    const m = mesh.current; if (!m) return;
    const dummy = new Object3D(), sizes = new Float32Array(puffs * 3); let k = 0;
    for (let i = 0; i < count; i++) for (let j = 0; j < 9; j++) {
      dummy.position.set((i * 137 % 600) - 300 + j * 7 - 28, 85 + i % 4 * 14 + Math.sin(j * 2.4 + i) * 5, (i * 211 % 600) - 300 + Math.cos(j * 1.7) * 7); dummy.updateMatrix(); m.setMatrixAt(k, dummy.matrix);
      sizes[k * 3] = 28 + j % 3 * 7; sizes[k * 3 + 1] = 16 + j % 4 * 4; k++;
    }
    m.geometry.setAttribute("aSize", new InstancedBufferAttribute(sizes, 3)); m.instanceMatrix.needsUpdate = true;
  }, [count, puffs]);
  useDispose(() => { texture.dispose(); material.dispose(); }, [texture, material]);
  useFrame(({ clock }) => { material.uniforms.uShift.value = Math.sin(clock.elapsedTime * .003 * wind) * 150; });
  useLayoutEffect(() => { material.uniforms.uColor.value.set(cloudColor(hour, weather)); }, [hour, weather, material]);
  return <instancedMesh key={puffs} ref={mesh} args={[undefined, material, puffs]} frustumCulled={false}><planeGeometry args={[1, 1]} /></instancedMesh>;
}

function Particles({ kind, wind }: { kind: "rain" | "snow" | "leaves"; wind: number }) {
  const ref = useRef<InstancedMesh>(null);
  const dummy = useMemo(() => new Object3D(), []);
  const count = kind === "rain" ? 650 : 240;
  useFrame(({ camera, clock }) => {
    if (!ref.current) return;
    const t = clock.elapsedTime;
    for (let i = 0; i < count; i++) {
      const fall = kind === "rain" ? 22 : kind === "snow" ? 2 : 1.4;
      const x = ((i * 17.31 + t * wind * 1.8) % 70) - 35;
      const y = 32 - ((i * 3.71 + t * fall) % 32);
      dummy.position.set(camera.position.x + x, y, camera.position.z + ((i * 23.19) % 70) - 35);
      dummy.rotation.set(kind === "leaves" ? t + i : 0, i, kind === "rain" ? -.12 * wind : Math.sin(t + i));
      dummy.scale.set(kind === "rain" ? .025 : .12, kind === "rain" ? .8 : .12, kind === "leaves" ? .035 : .12);
      // Weather stays outside the roof footprint, even when the camera enters the hall.
      if (dummy.position.x > HALL.minX - 1 && dummy.position.x < HALL.maxX + 1 && dummy.position.z > HALL.minZ - 1 && dummy.position.z < HALL.maxZ + 1 && y < HALL.floor + 18.5) dummy.scale.setScalar(0);
      dummy.updateMatrix(); ref.current.setMatrixAt(i, dummy.matrix);
    }
    ref.current.instanceMatrix.needsUpdate = true;
  });
  return <instancedMesh ref={ref} args={[undefined, undefined, count]} frustumCulled={false}><boxGeometry /><meshBasicMaterial color={kind === "leaves" ? "#cd803c" : kind === "snow" ? "#f6faff" : "#a4c7df"} transparent opacity={kind === "rain" ? .5 : .85} /></instancedMesh>;
}

const WHITE = "#e8ece9";
export function Windmill({ x, z, wind }: { x: number; z: number; wind: number }) {
  const rotor = useRef<Group>(null);
  const parts = useMemo(() => {
    const tower = new CylinderGeometry(.65, 1.3, 30, 12); tower.translate(0, 15, 0);
    const head = new BoxGeometry(2, 2, 4); head.translate(0, 30, 0);
    const hub = new SphereGeometry(1, 12, 8);
    const blades = [0, 1, 2].map(i => { const g = new BoxGeometry(.8, 11, .2); g.translate(0, 6, 0); g.rotateZ(-.08); g.rotateZ(i * Math.PI * 2 / 3); return g; });
    return { fixed: merge([tower, head]), rotor: merge([hub, ...blades]) };
  }, []);
  useDispose(() => { parts.fixed.dispose(); parts.rotor.dispose(); }, [parts]);
  useFrame((_, delta) => { if (rotor.current) rotor.current.rotation.z -= Math.min(delta, .1) * (.25 + wind * .6); });
  return <group position={[x, 0, z]}>
    <mesh geometry={parts.fixed}><meshStandardMaterial color={WHITE} /></mesh>
    <group ref={rotor} position={[0, 30, 2.2]}><mesh geometry={parts.rotor}><meshStandardMaterial color="#f2f1e7" /></mesh></group>
  </group>;
}

/** Clock tower: body, roof, dials, ticks and hands as five draw calls in total. */
export function ClockTower({ time }: { time: Date }) {
  const minutes = time.getMinutes() + time.getSeconds() / 60, hours = time.getHours() % 12 + minutes / 60;
  const face = (side: number) => new Matrix4().makeRotationY(side * Math.PI / 2).multiply(new Matrix4().makeTranslation(0, 13, 2.55));
  const fixed = useMemo(() => {
    const dials = [0, 1, 2, 3].map(side => { const g = new CircleGeometry(1.8, 32); g.applyMatrix4(face(side)); return g; });
    const ticks = [0, 1, 2, 3].flatMap(side => Array.from({ length: 12 }, (_, i) => { const g = new BoxGeometry(.08, .2, .03); g.rotateZ(-i * Math.PI / 6); g.translate(Math.sin(i * Math.PI / 6) * 1.5, Math.cos(i * Math.PI / 6) * 1.5, .03); g.applyMatrix4(face(side)); return g; }));
    const body = new BoxGeometry(5, 16, 5); body.translate(0, 8, 0);
    const roof = new ConeGeometry(4.3, 5, 4); roof.translate(0, 18, 0);
    return { dials: merge(dials), ticks: merge(ticks), body, roof };
  }, []);
  const hands = useMemo(() => {
    const list = [0, 1, 2, 3].flatMap(side => [{ a: minutes / 60, l: 1.25, z: .08 }, { a: hours / 12, l: .85, z: .12 }].map(h => { const g = new BoxGeometry(.1, h.l, .05); g.translate(0, h.l / 2, 0); g.rotateZ(-h.a * Math.PI * 2); g.translate(0, 0, h.z); g.applyMatrix4(face(side)); return g; }));
    return merge(list);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [Math.floor(minutes), Math.floor(hours * 60)]);
  useDispose(() => hands.dispose(), [hands]);
  useDispose(() => Object.values(fixed).forEach(g => g.dispose()), [fixed]);
  return <group position={[42, 0, 30]}>
    <mesh geometry={fixed.body} castShadow><meshStandardMaterial color="#cbbda5" /></mesh>
    <mesh geometry={fixed.roof}><meshStandardMaterial color="#3c6467" /></mesh>
    <mesh geometry={fixed.dials}><meshStandardMaterial color="#f6ecd6" emissive="#f6ecd6" emissiveIntensity={.3} /></mesh>
    <mesh geometry={fixed.ticks}><meshBasicMaterial color="#243c48" /></mesh>
    <mesh geometry={hands}><meshBasicMaterial color="#243c48" /></mesh>
  </group>;
}

export function Climate({ time, season, weather, wind }: { time: Date; season: Season; weather: Weather; wind: number }) {
  const hour = time.getHours() + time.getMinutes() / 60;
  envUniforms.uWind.value = .5 + wind * .8;
  return <>
    <Clouds hour={hour} weather={weather} wind={wind} />
    {(weather === "rain" || weather === "snow") && <Particles kind={weather} wind={wind} />}
    {season === "autumn" && weather !== "snow" && <Particles kind="leaves" wind={wind} />}
    <ClockTower time={time} />
    {[-60, -10, 45].map((x, i) => <Windmill key={x} x={x} z={-200 - i * 5} wind={wind} />)}
    <Ridge />
  </>;
}
