"use client";

import { Ridge } from "./env-ridge";
import { useFrame } from "@react-three/fiber";
import { useLayoutEffect, useMemo, useRef } from "react";
import { BoxGeometry, type BufferGeometry, CircleGeometry, ConeGeometry, CylinderGeometry, Matrix4, MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry, RingGeometry, SphereGeometry, CanvasTexture, Color, InstancedBufferAttribute, InstancedMesh, Object3D, ShaderMaterial } from "three";
import { HALL } from "./layout";
import { Snowfall } from "./festive";
import { Rain } from "./rain";
import { isPhone } from "./quality";
import { PETALS } from "./themes";
import { fresh } from "./dice";
import { mulberry32 } from "./people-crowd";
import { floorY } from "./mansion-rooms";
import { computeSky, envUniforms } from "./env-state";
import { boxAt, cylAt, merge, painted } from "./env-geom";
import { useWorldMaterial } from "./env-materials";
import { hillHeight, HILLTOPS } from "./hills";
import { glowing } from "./glow";
import { batchShapes } from "./traffic-vehicles";
import { useDispose } from "./use-dispose";

export type Season = "spring" | "summer" | "autumn" | "winter";
export type Weather = "clear" | "cloudy" | "rain" | "snow";
/** `south`: below the equator the year runs the other way round. */
export function calendarSeason(date: Date, south = false): Season { return (["winter", "spring", "summer", "autumn"] as Season[])[(Math.floor(((date.getMonth() + 1) % 12) / 3) + (south ? 2 : 0)) % 4]; }
export function daylight(hour: number) { return Math.max(0, Math.sin((hour - 6) / 12 * Math.PI)); }
/** Horizon (haze) colour for the hour; <Lighting> keeps the fog and background in step with weather each frame. */
export function skyColor(hour: number) { return computeSky(hour, "clear").horizon.clone(); }

function cloudColor(hour: number, weather: Weather) {
  const state = computeSky(hour, weather);
  const c = new Color("#f4f3ee").lerp(new Color("#ffb98a"), state.golden * .7).lerp(new Color("#2b3c74"), state.night * .95).lerp(new Color("#7d92c4"), state.blue * .7);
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
    vertexShader: "varying vec2 vUv; uniform float uShift; attribute vec3 aSize; attribute float aFrom; void main(){ vUv = uv; float gone = mod(aFrom + uShift + 420., 840.) - 420. - aFrom; vec4 c = modelViewMatrix * (instanceMatrix * vec4(0., 0., 0., 1.) + vec4(gone, 0., 0., 0.)); c.xy += position.xy * aSize.xy; gl_Position = projectionMatrix * c; }",
    fragmentShader: "varying vec2 vUv; uniform sampler2D uMap; uniform vec3 uColor; uniform float uOpacity; void main(){ vec4 t = texture2D(uMap, vUv); gl_FragColor = vec4(uColor * mix(.8, 1.06, vUv.y), t.a * uOpacity);\n#include <colorspace_fragment>\n}",
  }), [texture]);
  useLayoutEffect(() => {
    const m = mesh.current; if (!m) return;
    const dummy = new Object3D(), sizes = new Float32Array(puffs * 3), from = new Float32Array(puffs), rand = mulberry32(fresh(3)); let k = 0;
    for (let i = 0; i < count; i++) for (let j = 0, x = rand() * 840 - 420, y = 85 + rand() * 45, z = ((i + rand()) / count - .5) * 640, long = 5 + rand() * 4; j < 9; j++) {
      dummy.position.set(x + (j - 4) * long, y + Math.sin(j * 2.4 + i) * 5, z + Math.cos(j * 1.7 + i) * 7); from[k] = x; dummy.updateMatrix(); m.setMatrixAt(k, dummy.matrix);
      sizes[k * 3] = 28 + j % 3 * 7; sizes[k * 3 + 1] = 16 + j % 4 * 4; k++;
    }
    m.geometry.setAttribute("aFrom", new InstancedBufferAttribute(from, 1)); m.geometry.setAttribute("aSize", new InstancedBufferAttribute(sizes, 3)); m.instanceMatrix.needsUpdate = true;
  }, [count, puffs]);
  useDispose(() => { texture.dispose(); material.dispose(); }, [texture, material]);
  useFrame((_, delta) => { material.uniforms.uShift.value = (material.uniforms.uShift.value + Math.min(delta, .1) * (.4 + wind * .9)) % 840; });
  useLayoutEffect(() => { material.uniforms.uColor.value.set(cloudColor(hour, weather)); }, [hour, weather, material]);
  return <instancedMesh key={puffs} ref={mesh} args={[undefined, material, puffs]} frustumCulled={false}><planeGeometry args={[1, 1]} /></instancedMesh>;
}

function Particles({ kind, wind, colors }: { kind: "leaves" | "petals"; wind: number; colors: readonly string[] }) {
  const ref = useRef<InstancedMesh>(null);
  const dummy = useMemo(() => new Object3D(), []);
  const count = isPhone() ? 140 : 240;
  useLayoutEffect(() => {
    const m = ref.current, c = new Color();
    if (!m) return;
    for (let i = 0; i < count; i++) m.setColorAt(i, c.set(colors[i % colors.length]));
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
  }, [colors, count]);
  useFrame(({ camera, clock }) => {
    if (!ref.current) return;
    const t = clock.elapsedTime;
    for (let i = 0; i < count; i++) {
      const fall = kind === "petals" ? .9 : 1.4;
      const x = ((i * 17.31 + t * wind * 1.8) % 70) - 35;
      const y = 32 - ((i * 3.71 + t * fall) % 32);
      dummy.position.set(camera.position.x + x, y, camera.position.z + ((i * 23.19) % 70) - 35);
      dummy.rotation.set(t + i, i, Math.sin(t + i));
      dummy.scale.set(.12, .12, kind === "petals" ? .015 : .035);
      // Weather stays outside the roof footprint, even when the camera enters the hall.
      if (dummy.position.x > HALL.minX - 1 && dummy.position.x < HALL.maxX + 1 && dummy.position.z > HALL.minZ - 1 && dummy.position.z < HALL.maxZ + 1 && y < floorY(3) + .4) dummy.scale.setScalar(0);
      dummy.updateMatrix(); ref.current.setMatrixAt(i, dummy.matrix);
    }
    ref.current.instanceMatrix.needsUpdate = true;
  });
  return <instancedMesh ref={ref} args={[undefined, undefined, count]} frustumCulled={false}><boxGeometry /><meshBasicMaterial transparent opacity={.85} /></instancedMesh>;
}

const WHITE = "#e8ece9";
const spin = new Matrix4();
/** The windmills on the hilltops: towers and turning rotors in one draw call. */
export function Windmills({ wind }: { wind: number }) {
  const turn = useRef(0);
  const kit = useMemo(() => {
    const tower = new CylinderGeometry(.65, 1.3, 30, 12); tower.translate(0, 15, 0);
    const head = new BoxGeometry(2, 2, 4); head.translate(0, 30, 0);
    const hub = new SphereGeometry(1, 12, 8);
    const blades = [0, 1, 2].map(i => { const g = new BoxGeometry(.8, 11, .2); g.translate(0, 6, 0); g.rotateZ(-.08); g.rotateZ(i * Math.PI * 2 / 3); return g; });
    const fixed = merge([tower, head]), rotor = merge([hub, ...blades]), feet = HILLTOPS.map(({ x, z }) => [x, hillHeight(x, z) - .4, z] as const);
    const material = new MeshStandardMaterial(), { mesh, ids } = batchShapes([fixed, rotor], material, [feet.length, feet.length]);
    fixed.dispose(); rotor.dispose();
    const tone = new Color();
    feet.forEach(([x, y, z], i) => { mesh.setMatrixAt(ids[0][i], spin.makeTranslation(x, y, z)); mesh.setColorAt(ids[0][i], tone.set(WHITE)); mesh.setColorAt(ids[1][i], tone.set("#f2f1e7")); });
    return { mesh, material, feet, rotors: ids[1] };
  }, []);
  useDispose(() => { kit.mesh.dispose(); kit.material.dispose(); }, [kit]);
  // Each rotor starts at its own angle, so the three never turn as one.
  const place = () => kit.feet.forEach(([x, y, z], i) => kit.mesh.setMatrixAt(kit.rotors[i], spin.makeRotationZ(turn.current + i * 1.3).setPosition(x, y + 30, z + 2.2)));
  useLayoutEffect(place, [kit]); // eslint-disable-line react-hooks/exhaustive-deps
  useFrame((_, delta) => { turn.current -= Math.min(delta, .1) * (.25 + wind * .6); place(); });
  return <primitive object={kit.mesh} />;
}

const DIAL_Y = 14.2;
/** Clock tower in stone with a copper spire: walls, trim and lit parts (with the hands before them) are three draw calls. */
export function ClockTower({ time }: { time: Date }) {
  const minutes = time.getMinutes(), hours = time.getHours() % 12 + minutes / 60;
  const stone = useWorldMaterial("large_sandstone_blocks", { scale: .32, wet: .3, vary: .2, gain: 3.6, color: "#f1e4ca" });
  const side = (k: number, y: number, z: number) => new Matrix4().makeRotationY(k * Math.PI / 2).multiply(new Matrix4().makeTranslation(0, y, z));
  const fixed = useMemo(() => {
    const four = (make: () => BufferGeometry[], y: number, z: number) => [0, 1, 2, 3].flatMap((k) => make().map((g) => { g.applyMatrix4(side(k, y, z)); return g; }));
    const arch = (w: number, h: number) => { const top = new CylinderGeometry(w / 2, w / 2, .1, 20, 1, false, -Math.PI / 2, Math.PI); top.rotateX(Math.PI / 2); top.translate(0, h, 0); return [boxAt(w, h, .1, 0, h / 2, 0), top]; };
    const flat = (list: BufferGeometry[]) => merge(list.map((g) => g.index ? g.toNonIndexed() : g));
    const spire = new ConeGeometry(3.15, 7.2, 4); spire.rotateY(Math.PI / 4); spire.translate(0, 24.4, 0);
    const ball = new SphereGeometry(.3, 14, 10); ball.translate(0, 28.2, 0);
    const corners = (half: number, w: number, h: number, y: number) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, z]) => boxAt(w, h, w, x * half, y, z * half));
    const walls = flat([
      boxAt(6.2, .5, 6.2, 0, .25, 0), boxAt(5.7, .9, 5.7, 0, .9, 0), boxAt(4.5, 10.6, 4.5, 0, 6.2, 0), ...corners(2.2, .75, 10.6, 6.2),
      boxAt(5.2, 5, 5.2, 0, 14, 0), ...corners(2.55, .6, 5, 14),
      // Belfry: four corner piers and arches, open in the middle.
      boxAt(4.4, .5, 4.4, 0, 17.2, 0), ...corners(1.75, .9, 3, 18.9), boxAt(4.4, .7, 4.4, 0, 20, 0),
    ]);
    const trim = flat([
      ...[[5.6, .3, 1.5], [5.7, .35, 11.5], [6, .4, 16.7], [5, .35, 20.5]].map(([w, h, y]) => painted(boxAt(w, h, w, 0, y, 0), "#f2ead8")),
      painted(spire, "#4e8f80"), painted(ball, "#d6a546"), painted(cylAt(.05, .05, 1.2, 0, 28.9, 0, 6), "#d6a546"),
      painted(boxAt(3.2, 3.2, 3.2, 0, 18.7, 0), "#2a2f33"), // shade inside the belfry
      ...four(() => { const ring = new RingGeometry(1.86, 2.16, 40); ring.translate(0, 0, .06); return [painted(ring, "#c99b45")]; }, DIAL_Y, 2.62),
      ...arch(1.9, 2.6).map((g) => painted(g.translate(0, .5, 2.9), "#f2ead8")), ...arch(1.5, 2.4).map((g) => painted(g.translate(0, .5, 2.95), "#5a3b26")),
      ...four(() => [painted(boxAt(.95, 2.1, .08, 0, 0, 0), "#f2ead8")], 5.9, 2.27), ...four(() => [painted(boxAt(.95, 2.1, .08, 0, 0, 0), "#f2ead8")], 9.2, 2.27),
    ]);
    const lit = flat([
      ...four(() => [painted(new CircleGeometry(1.88, 40), "#fff3d6")], DIAL_Y, 2.64),
      ...four(() => [painted(new PlaneGeometry(.65, 1.8), "#ffc67a")], 5.9, 2.32), ...four(() => [painted(new PlaneGeometry(.65, 1.8), "#ffc67a")], 9.2, 2.32),
    ]);
    return { walls, trim, lit };
  }, []);
  const face = useMemo(() => {
    const list = [0, 1, 2, 3].flatMap((k) => {
      const at = side(k, DIAL_Y, 2.66), out: BufferGeometry[] = [];
      for (let i = 0; i < 12; i++) out.push(new BoxGeometry(i % 3 ? .07 : .13, i % 3 ? .2 : .32, .03).translate(0, 1.56, 0).rotateZ(-i * Math.PI / 6));
      out.push(new BoxGeometry(.1, 1.5, .05).translate(0, .62, .05).rotateZ(-minutes / 60 * Math.PI * 2), new BoxGeometry(.16, 1, .05).translate(0, .4, .09).rotateZ(-hours / 12 * Math.PI * 2), new CylinderGeometry(.13, .13, .14, 14).rotateX(Math.PI / 2).translate(0, 0, .06));
      return out.map((g) => g.applyMatrix4(at));
    });
    // `glass` dims by day to .62: the hands are painted that much lighter, so they keep their colour.
    const dark = `#${new Color("#243c48").multiplyScalar(1 / .62).getHexString()}`;
    return merge([fixed.lit.clone(), ...list.map((g) => { const flat = painted(g.toNonIndexed(), dark); g.dispose(); return flat; })]);
  }, [minutes, hours, fixed]);
  const glass = useMemo(() => glowing(new MeshBasicMaterial({ vertexColors: true }), .35), []);
  useFrame(() => { glass.color.setScalar(.62 + envUniforms.uNight.value * .4); });
  useDispose(() => face.dispose(), [face]);
  useDispose(() => { Object.values(fixed).forEach(g => g.dispose()); glass.dispose(); }, [fixed, glass]);
  return <group position={[42, 0, 30]}>
    <mesh geometry={fixed.walls} material={stone} castShadow receiveShadow />
    <mesh geometry={fixed.trim} castShadow><meshStandardMaterial vertexColors roughness={.7} /></mesh>
    <mesh geometry={face} material={glass} />
  </group>;
}

const LEAVES = ["#cd803c"];
/** `falling`: a festival's own colours in the air, in place of the leaves or petals of the season. */
export function Climate({ time, season, weather, wind, falling }: { time: Date; season: Season; weather: Weather; wind: number; falling?: readonly string[] }) {
  const hour = time.getHours() + time.getMinutes() / 60;
  envUniforms.uWind.value = .5 + wind * .8;
  return <>
    {/* When it rains the sky itself is closed: see `rainDeck` in env-sky.tsx. */}
    {weather !== "rain" && <Clouds hour={hour} weather={weather} wind={wind} />}
    {weather === "rain" && <Rain wind={wind} />}
    {weather === "snow" && <Snowfall wind={wind} />}
    {season === "autumn" && !falling && weather !== "snow" && <Particles kind="leaves" wind={wind} colors={LEAVES} />}
    {(falling || season === "spring") && (weather === "clear" || weather === "cloudy") && <Particles kind="petals" wind={wind} colors={falling ?? PETALS} />}
    <ClockTower time={time} />
    <Windmills wind={wind} />
    <Ridge />
  </>;
}
