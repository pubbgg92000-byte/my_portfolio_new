"use client";

import { Batch } from "./batch";
import { useLayoutEffect, useMemo } from "react";
import { BufferAttribute, RingGeometry, SphereGeometry } from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { Season } from "./climate";
import { GrassField } from "./env-grass";
import { grassUniforms, useWorldMaterial } from "./env-materials";
import { Roads } from "./env-roads";
import { seasonStore } from "./env-state";
import { TreeField, type TreeSpot } from "./env-trees";
import { useWaterMaterial } from "./env-water";
import { Near, Model } from "./model";
import { BEACH_RADIUS, CIRCLE_OBSTACLES, ISLAND_RADIUS, OBSTACLES, PIER, PLAZA, POND, PROJECT_SLOTS, RING, random } from "./layout";
import { Surface } from "./surface";
import { isPhone } from "./quality";
import { useDispose } from "./use-dispose";

export const SUN: [number, number, number] = [120, 160, 90];

const SEASONS: Record<Season, { tint: string; dry: string; dryAmount: number; frost: number; sat: number }> = {
  spring: { tint: "#e6ffb4", dry: "#b3b060", dryAmount: .1, frost: 0, sat: 1.25 },
  summer: { tint: "#f4ffd8", dry: "#a8a05a", dryAmount: .3, frost: 0, sat: 1.15 },
  autumn: { tint: "#f0e6b0", dry: "#a08a45", dryAmount: .45, frost: 0, sat: 1 },
  winter: { tint: "#e0ecd0", dry: "#9aa064", dryAmount: .15, frost: 0, sat: 1.05 },
};

function Water() {
  const sea = useWaterMaterial({ centre: [0, 0], shore: BEACH_RADIUS + 6, span: 70, foam: true });
  return <mesh rotation-x={-Math.PI / 2} position-y={-0.35} material={sea}><circleGeometry args={[1800, 96]} /></mesh>;
}

/** Ground kept free of trees so that the work and the sights stay in view: [minX, minZ, maxX, maxZ]. */
const CLEARINGS = [
  [8, 174, 104, 210], // Maker Street
  [62, 42, 101, 74], [-86, 50, -66, 78], // aviation lawn and sculpture, with their viewpoints
  ...PROJECT_SLOTS.map((s) => s.x < 0 ? [-24, s.z - 15, -8, s.z + 5] : [8, s.z - 15, 24, s.z + 5]),
];
const inClearing = ({ x, z }: { x: number; z: number }) => CLEARINGS.some(([x0, z0, x1, z1]) => x > x0 && x < x1 && z > z0 && z < z1);

/** Natural trees near walkways and the distant forest: one instanced batch per tree shape. */
function useSpots() {
  return useMemo(() => {
    const next = random(7);
    const list: TreeSpot[] = [];
    const tryAdd = (x: number, z: number, kind?: TreeSpot["kind"]) => {
      const d = Math.hypot(x, z);
      if (d > ISLAND_RADIUS - 6) return;
      const onRing = Math.abs(Math.abs(x) - RING.halfWidth) < 10 && Math.abs(z) < RING.halfDepth + 10 || Math.abs(Math.abs(z) - RING.halfDepth) < 10 && Math.abs(x) < RING.halfWidth + 10;
      const blocked = onRing || Math.abs(x) < 56 && z > -58 && z < 64 || Math.abs(x) < 10 && z > 55 || Math.abs(x) > 136 && Math.abs(z) < 118 || Math.hypot(x - POND.x, z - POND.z) < POND.radius + 3 || Math.hypot(x - 62, z + 22) < 18
        || Math.abs(x) > 10 && Math.abs(x) < 25 && z > 66 && z < 200 // Project Avenue
        || Math.hypot(x - 0, z + 66) < 24 // Skills Garden
        || x > -106 && x < -38 && z > -90 && z < -40 // Journey Walk and its viewpoint
        || Math.hypot(x - 150, z - 175) < 10 || Math.hypot(x - 134, z - 157) < 24 // Lighthouse and its viewpoint
        || x > 48 && x < 76 && z > -22 && z < 24; // Pavilion approach
      if (blocked) return;
      const k = kind ?? (next() < .6 ? "oak" : "pine");
      const s = k === "pine" ? .85 + next() * .8 : .9 + next() * .7;
      // Never through a building, an exhibit stand or anything else visitors walk around.
      if (!OBSTACLES.some((o) => x > o.minX - 1.5 && x < o.maxX + 1.5 && z > o.minZ - 1.5 && z < o.maxZ + 1.5)) list.push({ x, z, kind: k, s });
    };
    for (let i = 0; i < 300; i++) tryAdd((next() - 0.5) * 2 * ISLAND_RADIUS, (next() - 0.5) * 2 * ISLAND_RADIUS);
    for (let i = 0; i < 40; i++) { const a = (i / 40) * Math.PI * 2; tryAdd(POND.x + Math.cos(a) * (POND.radius + 7 + next() * 6), POND.z + Math.sin(a) * (POND.radius + 7 + next() * 6), "oak"); }
    // Avenue trees stand behind the hedge wall (|x| >= 10), never on the roadway.
    const benches = [72, 88, 138, 160, 182, 204, 244];
    for (let z = 70; z < 228; z += 12) for (const side of [-1, 1]) if (Math.abs(z - RING.halfDepth) > 12 && !benches.some(b => Math.abs(b - z) < 3.5)) list.push({ x: side * 11.5, z, kind: "oak", s: .78 + next() * .2 });
    // Plaza and park accents (previously the bare tree model).
    [[-29, 48], [29, 48], [POND.x - 23, POND.z + 19], [-16, 215], [19, 232]].forEach(([x, z], i) => list.push({ x, z, kind: "oak", s: 1.1 + (i % 2) * .15 }));
    // Palms along the beach.
    for (let i = 0; i < 34; i++) {
      const a = next() * Math.PI * 2, r = ISLAND_RADIUS + 3 + next() * 14, x = Math.cos(a) * r, z = Math.sin(a) * r;
      if (Math.abs(x) < 12 && z > 200 || Math.abs(x) > 110 && Math.abs(z) < 30) continue;
      list.push({ x, z, kind: "palm", s: .85 + next() * .5 });
    }
    return list.filter((t) => !inClearing(t));
  }, []);
}

function Forest({ season }: { season: Season }) {
  const spots = useSpots();
  useLayoutEffect(() => {
    const colliders = spots.filter(t => t.kind !== "shrub").map(t => ({ x: t.x, z: t.z, radius: .34 * t.s }));
    CIRCLE_OBSTACLES.push(...colliders);
    return () => { for (const collider of colliders) { const index = CIRCLE_OBSTACLES.indexOf(collider); if (index >= 0) CIRCLE_OBSTACLES.splice(index, 1); } };
  }, [spots]);
  return <TreeField spots={spots} season={season} />;
}

/** Kept for the city: park trees now live in <Forest>; only the far island model remains here. */
export function NatureDetails() {
  return <Near x={0} z={245} radius={80}><Model name="island" length={85} position={[-80, -0.3, 318]} animation={false} /></Near>;
}

function Hills({ season }: { season: Season }) {
  const grass = useWorldMaterial("grass", { scale: .12, detile: true, grass: true, vary: .5, normalScale: .4 });
  const geometry = useMemo(() => {
    const next = random(11);
    const parts = Array.from({ length: 9 }, (_, i) => {
      const angle = ((-150 + i * 15 + next() * 8) * Math.PI) / 180, distance = 196 + next() * 18;
      const r = 18 + next() * 16, h = 6 + next() * 10, seed = next() * 40;
      const g = new SphereGeometry(1, isPhone() ? 18 : 36, isPhone() ? 8 : 16, 0, Math.PI * 2, 0, Math.PI / 2);
      const p = g.getAttribute("position") as BufferAttribute;
      for (let k = 0; k < p.count; k++) {
        const x = p.getX(k), z = p.getZ(k), y = p.getY(k);
        const n = Math.sin(x * 3.1 + seed) * Math.cos(z * 2.7 - seed) * .09 + Math.sin(x * 7.3 + z * 5.1 + seed) * .035;
        p.setY(k, Math.max(0, y * (1 + n * 1.4) + (y > .02 ? n * .08 : 0)));
        p.setX(k, x * (1 + n * .3)); p.setZ(k, z * (1 + n * .3));
      }
      g.scale(r, h, r); g.translate(Math.cos(angle) * distance, -.3, Math.sin(angle) * distance);
      g.deleteAttribute("uv"); return g;
    });
    const merged = mergeGeometries(parts)!; parts.forEach(g => g.dispose()); merged.computeVertexNormals(); return merged;
  }, []);
  useDispose(() => geometry.dispose(), [geometry]);
  void season;
  return <mesh geometry={geometry} material={grass} receiveShadow />;
}

function Pier() {
  const length = PIER.to - PIER.from + 6;
  const rails = useMemo(() => Array.from({ length: 11 }, (_, i) => -length / 2 + 1 + i * (length - 2) / 10), [length]);
  return (
    <group position={[PIER.x, 0, (PIER.from + PIER.to) / 2 - 3]}>
      <mesh position-y={0.25} receiveShadow castShadow><boxGeometry args={[PIER.width, 0.3, length]} /><Surface asset="wood_planks" repeat={[2, 16]} color="#d8c3a2" /></mesh>
      <Batch>
      {Array.from({ length: 12 }, (_, i) => [-1, 1].map((side) => (
        <mesh key={`${i}${side}`} position={[side * (PIER.width / 2 - 0.2), -0.5, -length / 2 + i * (length / 11)]} castShadow>
          <cylinderGeometry args={[0.18, 0.2, 2, 8]} /><meshStandardMaterial color="#5b4533" roughness={1} />
        </mesh>
      )))}
      {[-1, 1].map(side => <group key={side}>
        <mesh position={[side * (PIER.width / 2 - .1), .95, 0]}><boxGeometry args={[.08, .08, length]} /><meshStandardMaterial color="#8a6a4a" roughness={.9} /></mesh>
        {rails.map((z, i) => <mesh key={i} position={[side * (PIER.width / 2 - .1), .62, z]}><boxGeometry args={[.1, .75, .1]} /><meshStandardMaterial color="#8a6a4a" roughness={.9} /></mesh>)}
      </group>)}
      </Batch>
    </group>
  );
}

function BeachFurniture() {
  return <Near x={0} z={236} radius={120}><Batch>{[-1, 1].map(side => [0, 1, 2].map(i =>
    <group key={`${side}-${i}`} position={[side * (18 + i * 12), 0, 240 - i * 4]}>
      <group rotation-y={.25 * side}>
        <mesh position={[0, .55, 0]} castShadow><boxGeometry args={[1.2, .15, 2.4]} /><meshStandardMaterial color="#f1e6cc" roughness={.8} side={2} /></mesh>
        <mesh position={[0, 1.05, -1.25]} rotation-x={-.55} castShadow><boxGeometry args={[1.2, 1.3, .15]} /><meshStandardMaterial color="#f1e6cc" roughness={.8} side={2} /></mesh>
        {[-.5, .5].map(x => [-.8, .8].map(z => <mesh key={`${x}-${z}`} position={[x, .25, z]} castShadow><boxGeometry args={[.1, .5, .1]} /><meshStandardMaterial color="#926f4b" roughness={.8} side={2} /></mesh>))}
      </group>
      <mesh position={[2, 1.5, 0]} castShadow><cylinderGeometry args={[.06, .08, 3, 8]} /><meshStandardMaterial color="#a58050" roughness={.8} side={2} /></mesh>
      <mesh position={[2, 3, 0]} castShadow><coneGeometry args={[2.1, .7, 16]} /><meshStandardMaterial color={i % 2 ? "#e9b25e" : "#e8674f"} roughness={.8} side={2} /></mesh>
    </group>
  ))}</Batch></Near>;
}

/** Level with the lawn where people walk (feet are at y = 0), then sloping under the sea. */
function beachGeometry() {
  const edge = BEACH_RADIUS - 5, ring = new RingGeometry(ISLAND_RADIUS - 3, BEACH_RADIUS + 16, 128, 21).rotateX(-Math.PI / 2);
  const p = ring.attributes.position;
  for (let i = 0; i < p.count; i++) p.setY(i, -.015 - Math.max(0, Math.hypot(p.getX(i), p.getZ(i)) - edge) * .032);
  ring.computeVertexNormals();
  return ring;
}

export function Terrain({ season = "summer" }: { night?: boolean; season?: Season }) {
  const grass = useWorldMaterial("grass", { scale: .19, detile: true, grass: true, vary: .55, wet: .3, normalScale: .45 });
  const beach = useMemo(beachGeometry, []);
  const sand = useWorldMaterial("coast_sand_01", { scale: .2, detile: true, vary: .25, wet: .6, gain: 2.1, color: "#ffeccb", normalScale: .6 });
  const paving = useWorldMaterial("concrete_pavers", { scale: .6, vary: .12, wet: .8, gain: 2.4, color: "#efe6d4", normalScale: .6 });
  const forecourt = useWorldMaterial("concrete_pavers", { scale: .5, vary: .12, wet: .8, gain: 2.6, color: "#e8e0d0" });
  const pond = useWaterMaterial({ centre: [POND.x, POND.z], shore: POND.radius, span: 1, pond: true, shallow: "#5cb8ae", deep: "#1c6578", waveAmp: .4 });
  useLayoutEffect(() => {
    seasonStore.set(season);
    const s = SEASONS[season];
    grassUniforms.uTint.value.set(s.tint); grassUniforms.uDry.value.set(s.dry); grassUniforms.uDryAmount.value = s.dryAmount; grassUniforms.uFrost.value = s.frost; grassUniforms.uGrassSat.value = s.sat;
  }, [season]);
  return (
    <group>
      <Water />
      <mesh geometry={beach} receiveShadow material={sand} />
      <mesh rotation-x={-Math.PI / 2} position-y={0} receiveShadow material={grass}><circleGeometry args={[ISLAND_RADIUS, 128]} /></mesh>
      <Roads season={season} />
      <mesh rotation-x={-Math.PI / 2} position={[PLAZA.x, 0.06, PLAZA.z]} receiveShadow material={paving}><circleGeometry args={[PLAZA.radius, 64]} /></mesh>
      <mesh rotation-x={-Math.PI / 2} position={[0, 0.05, 6]} receiveShadow material={forecourt}><planeGeometry args={[80, 20]} /></mesh>
      <mesh rotation-x={-Math.PI / 2} position={[POND.x, 0.04, POND.z]} receiveShadow material={sand}><circleGeometry args={[POND.radius + 2, 48]} /></mesh>
      <mesh rotation-x={-Math.PI / 2} position={[POND.x, 0.08, POND.z]} material={pond}><circleGeometry args={[POND.radius, 48]} /></mesh>
      <Forest season={season} />
      <Hills season={season} />
      <Pier />
      <BeachFurniture />
      <GrassField season={season} />
    </group>
  );
}
