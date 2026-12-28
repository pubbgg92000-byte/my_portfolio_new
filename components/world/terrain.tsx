"use client";

import { Ocean } from "./env-beauty-ocean";
import { Batch } from "./batch";
import { useFrame } from "@react-three/fiber";
import { useLayoutEffect, useMemo, useRef } from "react";
import { Path, RingGeometry, Shape } from "three";
import type { Season } from "./climate";
import { HillGround, Hilltop } from "./hilltop";
import { GrassField } from "./env-grass";
import { grassUniforms, useWorldMaterial } from "./env-materials";
import { Roads } from "./env-roads";
import { seasonStore } from "./env-state";
import { TreeField } from "./env-trees";
import { pondIce, useWaterMaterial } from "./env-water";
import { ShoreMirror } from "./shore-mirror";
import { Model, Near } from "./model";
import { LADDER } from "./afloat";
import { BoatView } from "./boat-view";
import { AVENUE, BEACH_RADIUS, beachHeight, CIRCLE_OBSTACLES, ISLAND_RADIUS, PIER, PLAZA, POND } from "./layout";
import { Ripples } from "./ripples";
import { Surface } from "./surface";
import { isPhone } from "./quality";
import { treeSpots, trunks } from "./tree-spots";
import { Squares } from "./squares";

export const SUN: [number, number, number] = [120, 160, 90];

const SEASONS: Record<Season, { tint: string; dry: string; dryAmount: number; frost: number; sat: number; /** Fallen leaves on the streets. */ leaves: number }> = {
  spring: { tint: "#e6ffb4", dry: "#b3b060", dryAmount: .1, frost: 0, sat: 1.25, leaves: .05 },
  summer: { tint: "#f4ffd8", dry: "#a8a05a", dryAmount: .3, frost: 0, sat: 1.15, leaves: .1 },
  autumn: { tint: "#f0e6b0", dry: "#a08a45", dryAmount: .45, frost: 0, sat: 1, leaves: 1 },
  winter: { tint: "#e0ecd0", dry: "#9aa064", dryAmount: .15, frost: 0, sat: 1.05, leaves: 0 },
};

function Forest({ season }: { season: Season }) {
  const spots = useMemo(() => treeSpots(isPhone()), []);
  useLayoutEffect(() => {
    const colliders = trunks(spots);
    CIRCLE_OBSTACLES.push(...colliders);
    return () => { for (const collider of colliders) { const index = CIRCLE_OBSTACLES.indexOf(collider); if (index >= 0) CIRCLE_OBSTACLES.splice(index, 1); } };
  }, [spots]);
  return <TreeField spots={spots} season={season} />;
}

/** Kept for the city: park trees now live in <Forest>; only the far island model remains here. */
export function NatureDetails() {
  return <Near x={0} z={245} radius={80}><Model name="island" length={85} position={[-80, -0.3, 318]} animation={false} /></Near>;
}

function Pier() {
  const length = PIER.to - PIER.from + 6;
  // The rails start where the avenue ends: the deck's first metres lie on the road, and a car in either lane must get past them.
  const railLength = PIER.to - AVENUE.to, railZ = (AVENUE.to + PIER.to) / 2 - ((PIER.from + PIER.to) / 2 - 3);
  const rails = useMemo(() => Array.from({ length: 11 }, (_, i) => railZ - railLength / 2 + 1 + i * (railLength - 2) / 10), [railLength, railZ]);
  return (
    <group position={[PIER.x, 0, (PIER.from + PIER.to) / 2 - 3]}>
      <mesh position-y={0.25} receiveShadow castShadow><boxGeometry args={[PIER.width, 0.3, length]} /><Surface asset="wood_planks" repeat={[3, 32]} color="#e1be93" /></mesh>
      <Batch>
      {Array.from({ length: 12 }, (_, i) => [-1, 1].map((side) => (
        <mesh key={`${i}${side}`} position={[side * (PIER.width / 2 - 0.2), -0.5, -length / 2 + i * (length / 11)]} castShadow>
          <cylinderGeometry args={[0.18, 0.2, 2, 8]} /><meshStandardMaterial color="#5b4533" roughness={1} />
        </mesh>
      )))}
      {[-1, 1].map(side => <group key={side}>
        <mesh position={[side * (PIER.width / 2 - .1), .95, railZ]}><boxGeometry args={[.08, .08, railLength]} /><meshStandardMaterial color="#8a6a4a" roughness={.9} /></mesh>
        {rails.map((z, i) => <mesh key={i} position={[side * (PIER.width / 2 - .1), .62, z]}><boxGeometry args={[.1, .75, .1]} /><meshStandardMaterial color="#8a6a4a" roughness={.9} /></mesh>)}
      </group>)}
      {/* The ladder on the west side, for whoever comes out of the water: up and over the rail (LADDER in afloat.ts). */}
      <group position={[LADDER.x - .06, 0, LADDER.z - (PIER.from + PIER.to) / 2 + 3]}>
        {[-.32, .32].map((z) => <mesh key={z} position={[0, -.22, z]}><boxGeometry args={[.07, 2.8, .07]} /><meshStandardMaterial color="#8a6a4a" roughness={.9} /></mesh>)}
        {[-1.2, -.85, -.5, -.15, .2, .55].map((y) => <mesh key={y} position={[0, y, 0]}><boxGeometry args={[.06, .05, .6]} /><meshStandardMaterial color="#8a6a4a" roughness={.9} /></mesh>)}
      </group>
      </Batch>
    </group>
  );
}

function BeachFurniture() {
  return <Near x={0} z={236} radius={120}><Batch>{[-1, 1].map(side => [0, 1, 2].map(i =>
    <group key={`${side}-${i}`} position={[side * (18 + i * 12), 0, 240 - i * 4]}>
      <group rotation-y={.25 * side}>
        <mesh position={[0, .4, 0]} castShadow><boxGeometry args={[1.2, .15, 2.4]} /><meshStandardMaterial color="#f1e6cc" roughness={.8} side={2} /></mesh>
        <mesh position={[0, .9, -1.25]} rotation-x={-.55} castShadow><boxGeometry args={[1.2, 1.3, .15]} /><meshStandardMaterial color="#f1e6cc" roughness={.8} side={2} /></mesh>
        {[-.5, .5].map(x => [-.8, .8].map(z => <mesh key={`${x}-${z}`} position={[x, .17, z]} castShadow><boxGeometry args={[.1, .34, .1]} /><meshStandardMaterial color="#926f4b" roughness={.8} side={2} /></mesh>))}
      </group>
      <mesh position={[2, 1.5, 0]} castShadow><cylinderGeometry args={[.06, .08, 3, 8]} /><meshStandardMaterial color="#a58050" roughness={.8} side={2} /></mesh>
      <mesh position={[2, 3, 0]} castShadow><coneGeometry args={[2.1, .7, 16]} /><meshStandardMaterial color={i % 2 ? "#e9b25e" : "#e8674f"} roughness={.8} side={2} /></mesh>
    </group>
  ))}</Batch></Near>;
}

/** Level with the lawn where people walk (feet are at y = 0), then sloping under the sea. */
function beachGeometry() {
  const ring = new RingGeometry(ISLAND_RADIUS - 3, BEACH_RADIUS + 30, 128, 21).rotateX(-Math.PI / 2);
  const p = ring.attributes.position;
  for (let i = 0; i < p.count; i++) p.setY(i, -.015 + beachHeight(Math.hypot(p.getX(i), p.getZ(i))));
  ring.computeVertexNormals();
  return ring;
}

export function Terrain({ season = "summer", frozen = false }: { night?: boolean; season?: Season; frozen?: boolean }) {
  const grass = useWorldMaterial("grass", { scale: .19, detile: true, grass: true, vary: .55, wet: .3, normalScale: .45 });
  const beach = useMemo(beachGeometry, []);
  const sand = useWorldMaterial("coast_sand_01", { scale: .2, detile: true, vary: .25, wet: .6, gain: 2.1, color: "#ffeccb", normalScale: .6, tide: BEACH_RADIUS + 5.4 });
  const paving = useWorldMaterial("concrete_pavers", { scale: .6, vary: .12, wet: .8, gain: 2.4, color: "#efe6d4", normalScale: .6 });
  const forecourt = useWorldMaterial("concrete_pavers", { scale: .5, vary: .12, wet: .8, gain: 2.6, color: "#e8e0d0" });
  // A real opening in the lawn and a sloped sand bed above sea level.
  const lawn = useMemo(() => {
    const outline = new Shape(), hole = new Path();
    outline.absarc(0,0,ISLAND_RADIUS,0,2*Math.PI,false);
    hole.absarc(POND.x,-POND.z,POND.radius,0,2*Math.PI,true);
    outline.holes.push(hole);
    return outline;
  }, []);
  const basin = useMemo(() => {
    const bed = new RingGeometry(0, POND.radius + 2, 64, 3);
    const p = bed.attributes.position;
    for (let i=0; i<p.count; i++) {
      const radius = [0, POND.radius - 1, POND.radius, POND.radius + 2][Math.floor(i / 65)];
      const scale = radius / (Math.hypot(p.getX(i), p.getY(i)) || 1);
      p.setXY(i, p.getX(i) * scale, p.getY(i) * scale);
      p.setZ(i, Math.min(.04, Math.max(-.31, .04-(POND.radius-radius)*.35)));
    }
    bed.computeVertexNormals();
    return bed;
  }, []);
  const pond = useWaterMaterial({ centre: [POND.x, POND.z], shore: POND.radius, span: 1, pond: true, shallow: "#5cb8ae", deep: "#1c6578", waveAmp: .3, freezes: true, opacity: .46 });
  // The pond is already frozen when the world opens in December; changing the setting lets it freeze or thaw in a few seconds.
  const opened = useRef(false);
  useFrame((_, dt) => {
    const to = frozen ? 1 : 0;
    pondIce.value = opened.current ? pondIce.value + Math.max(-dt / 4, Math.min(dt / 4, to - pondIce.value)) : to;
    pond.uniforms.uOpacity.value = .46 + .54 * pondIce.value;
    opened.current = true;
  });
  useLayoutEffect(() => {
    seasonStore.set(season);
    const s = SEASONS[season];
    grassUniforms.uTint.value.set(s.tint); grassUniforms.uDry.value.set(s.dry); grassUniforms.uDryAmount.value = s.dryAmount; grassUniforms.uFrost.value = s.frost; grassUniforms.uGrassSat.value = s.sat; grassUniforms.uLeaves.value = s.leaves; grassUniforms.uWinter.value = season === "winter" ? 1 : 0;
  }, [season]);
  return (
    <group>
      <Ocean />
      <ShoreMirror season={season} />
      <Ripples />
      <Squares geometry={beach} receiveShadow material={sand} side={60} />
      <mesh rotation-x={-Math.PI / 2} position-y={0} receiveShadow material={grass}><shapeGeometry args={[lawn, 64]} /></mesh>
      <Roads />
      <mesh rotation-x={-Math.PI / 2} position={[PLAZA.x, 0.06, PLAZA.z]} receiveShadow material={paving}><circleGeometry args={[PLAZA.radius, 64]} /></mesh>
      <mesh rotation-x={-Math.PI / 2} position={[0, 0.05, 6]} receiveShadow material={forecourt}><planeGeometry args={[80, 20]} /></mesh>
      <mesh rotation-x={-Math.PI / 2} position={[POND.x, 0, POND.z]} receiveShadow material={sand} geometry={basin} />
      <mesh rotation-x={-Math.PI / 2} position={[POND.x, 0.08, POND.z]} material={pond}><circleGeometry args={[POND.radius, 48]} /></mesh>
      <Forest season={season} />
      <HillGround />
      <Hilltop festive={frozen} />
      {/* From the mansion it is a line on the horizon. */}
      <Near x={PIER.x} z={(PIER.from + PIER.to) / 2} radius={185}><Pier /></Near>
      <BeachFurniture />
      <BoatView />
      <GrassField season={season} />
    </group>
  );
}
