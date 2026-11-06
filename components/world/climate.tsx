"use client";

import { Stars, Billboard } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { Suspense, useEffect, useMemo, useRef } from "react";
import { CanvasTexture, Color, Group, InstancedMesh, Object3D } from "three";
import { Model } from "./model";
import { HALL } from "./layout";

export type Season = "spring" | "summer" | "autumn" | "winter";
export type Weather = "clear" | "cloudy" | "rain" | "snow";
export function calendarSeason(date: Date): Season { return (["winter", "spring", "summer", "autumn"] as Season[])[Math.floor(((date.getMonth() + 1) % 12) / 3)]; }
export function daylight(hour: number) { return Math.max(0, Math.sin((hour - 6) / 12 * Math.PI)); }
export function skyColor(hour: number) {
  const light = daylight(hour);
  const twilight = Math.max(0, 1 - Math.min(Math.abs(hour - 6), Math.abs(hour - 18)) / 1.5);
  return new Color("#101a32").lerp(new Color("#a8d4ed"), Math.sqrt(light)).lerp(new Color("#dc957e"), twilight * .7);
}

function Clouds({ weather, wind, hour }: { weather: Weather; wind: number; hour: number }) {
  const texture = useMemo(() => {
    const canvas = document.createElement("canvas"); canvas.width = canvas.height = 128;
    const ctx = canvas.getContext("2d")!;
    const gradient = ctx.createRadialGradient(64, 64, 8, 64, 64, 64);
    gradient.addColorStop(0, "rgba(255,255,255,.85)"); gradient.addColorStop(.45, "rgba(255,255,255,.6)"); gradient.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = gradient; ctx.fillRect(0, 0, 128, 128); return new CanvasTexture(canvas);
  }, []);
  useEffect(() => () => texture.dispose(), [texture]);
  const root = useRef<Group>(null);
  const count = weather === "clear" ? 8 : 24;
  useFrame(({ clock }) => { if (root.current) root.current.position.x = Math.sin(clock.elapsedTime * .003 * wind) * 150; });
  return <group ref={root}>{Array.from({ length: count }, (_, i) => <group key={i} position={[(i * 137 % 600) - 300, 85 + i % 4 * 14, (i * 211 % 600) - 300]}>
    {Array.from({ length: 9 }, (_, j) => <Billboard key={j} position={[j * 7 - 28, Math.sin(j * 2.4 + i) * 5, Math.cos(j * 1.7) * 7]}><mesh scale={[28 + j % 3 * 7, 16 + j % 4 * 4, 1]}><planeGeometry /><meshBasicMaterial map={texture} transparent depthWrite={false} opacity={.65} color={daylight(hour) < .08 ? "#49536e" : weather === "rain" ? "#8796a5" : "#f1f2ee"} /></mesh></Billboard>)}
  </group>)}</group>;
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

export function Windmill({ x, z, wind }: { x: number; z: number; wind: number }) {
  const rotor = useRef<Group>(null);
  useFrame((_, delta) => { if (rotor.current) rotor.current.rotation.z -= Math.min(delta, .1) * (.25 + wind * .6); });
  return <group position={[x, 0, z]}>
    <mesh position-y={15} castShadow><cylinderGeometry args={[.65, 1.3, 30, 12]} /><meshStandardMaterial color="#e2e7e5" /></mesh>
    <mesh position={[0, 30, 0]}><boxGeometry args={[2, 2, 4]} /><meshStandardMaterial color="#e2e7e5" /></mesh>
    <group ref={rotor} position={[0, 30, 2.2]}>
      <mesh><sphereGeometry args={[1, 12, 8]} /><meshStandardMaterial color="#cbd6d7" /></mesh>
      {[0, 1, 2].map(i => <group key={i} rotation-z={i * Math.PI * 2 / 3}><mesh position-y={6} rotation-z={-.08} castShadow><boxGeometry args={[.8, 11, .2]} /><meshStandardMaterial color="#f2f1e7" /></mesh></group>)}
    </group>
  </group>;
}

export function ClockTower({ time }: { time: Date }) {
  const minutes = time.getMinutes() + time.getSeconds() / 60;
  return <group position={[42, 0, 30]}>
    <mesh position-y={8} castShadow><boxGeometry args={[5, 16, 5]} /><meshStandardMaterial color="#cbbda5" /></mesh>
    <mesh position-y={18}><coneGeometry args={[4.3, 5, 4]} /><meshStandardMaterial color="#3c6467" /></mesh>
    {[0, 1, 2, 3].map(side => <group key={side} position-y={13} rotation-y={side * Math.PI / 2}><group position-z={2.55}>
      <mesh><circleGeometry args={[1.8, 32]} /><meshStandardMaterial color="#f6ecd6" emissive="#f6ecd6" emissiveIntensity={.3} /></mesh>
      {Array.from({ length: 12 }, (_, i) => <mesh key={i} position={[Math.sin(i * Math.PI / 6) * 1.5, Math.cos(i * Math.PI / 6) * 1.5, .03]} rotation-z={-i * Math.PI / 6}><boxGeometry args={[.08, .2, .03]} /><meshBasicMaterial color="#243c48" /></mesh>)}
      {[{ a: minutes / 60, l: 1.25 }, { a: (time.getHours() % 12 + minutes / 60) / 12, l: .85 }].map((hand, i) => <group key={i} rotation-z={-hand.a * Math.PI * 2}><mesh position={[0, hand.l / 2, .08 + i * .04]}><boxGeometry args={[.1, hand.l, .05]} /><meshBasicMaterial color="#243c48" /></mesh></group>)}
    </group></group>)}
  </group>;
}

export function Climate({ time, season, weather, wind }: { time: Date; season: Season; weather: Weather; wind: number }) {
  const hour = time.getHours() + time.getMinutes() / 60;
  return <>
    <Clouds hour={hour} weather={weather} wind={wind} />
    {daylight(hour) < .08 && weather === "clear" && <Stars radius={600} depth={100} count={1000} factor={3} fade speed={.1} />}
    {(weather === "rain" || weather === "snow") && <Particles kind={weather} wind={wind} />}
    {season === "autumn" && weather !== "snow" && <Particles kind="leaves" wind={wind} />}
    <ClockTower time={time} />
    {[-60, -10, 45].map((x, i) => <Windmill key={x} x={x} z={-200 - i * 5} wind={wind} />)}
    <Suspense fallback={null}>{[-1, 0, 1].map((v, i) => <Model key={v} name="mountain" length={220} position={[v * 170, -4, -350 - i * 35]} rotation-y={i * 1.8} animation={false} />)}</Suspense>
  </>;
}
