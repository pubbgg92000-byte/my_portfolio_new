"use client";

import { useFrame } from "@react-three/fiber";
import { useLayoutEffect, useMemo, useRef } from "react";
import { type BufferGeometry, type InstancedMesh, MeshBasicMaterial, MeshStandardMaterial, Object3D } from "three";
import { boxAt, cylAt, merge, ribbon, ringPoints } from "./env-geom";
import { useWorldMaterial } from "./env-materials";
import { signal } from "./env-state";
import { AVENUE, RING } from "./layout";
import type { Season } from "./climate";
import { TreeField, type TreeSpot } from "./env-trees";
import { useDispose } from "./use-dispose";

const ROAD_Y = .1;
const nearAvenue = (pad: number) => (x: number, z: number) => Math.abs(x) < AVENUE.width / 2 + pad && z > 0;
/** Z of the zebra crossing and its stop lines on the avenue, just north of the ring road. */
export const ZEBRA = { z: 101.8, depth: 3.4, stopNorth: 99.3, stopSouth: 104.4 } as const;

function useMarkMaterial(color: string, emissive: number) {
  const m = useMemo(() => new MeshStandardMaterial({ color, roughness: .55, emissive: color, emissiveIntensity: emissive, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }), [color, emissive]);
  useDispose(() => m.dispose(), [m]);
  return m;
}

export function Roads({ season }: { season: Season }) {
  const asphalt = useWorldMaterial("asphalt_02", { scale: .3, detile: true, wet: .95, patches: .22, vary: .22, normalScale: 1.1, gain: 1.25, color: "#c9ccd0" });
  const pavers = useWorldMaterial("concrete_pavers", { scale: .55, wet: .7, vary: .25, gain: 2.1, color: "#ddd8cc" });
  const concrete = useWorldMaterial("large_sandstone_blocks", { scale: .35, wet: .5, vary: .3, gain: 1.5, color: "#e4dccb" });
  const white = useMarkMaterial("#f3f1e8", .1), yellow = useMarkMaterial("#f2c230", .14);
  const g = useMemo(() => {
    const gap = nearAvenue(3), gapWide = nearAvenue(1.5);
    const edge = RING.roadWidth / 2 - .5;
    return {
      ring: ribbon(0, RING.roadWidth, ROAD_Y, 0),
      median: ribbon(0, 1.3, ROAD_Y, .3, { skip: gap }),
      curbOut: ribbon(RING.roadWidth / 2 + 1.35, 2.7, 0, .22, { skip: gapWide }),
      curbIn: ribbon(-RING.roadWidth / 2 - 1.35, 2.7, 0, .22, { skip: gapWide }),
      lanes: merge([ribbon(3.4, .14, ROAD_Y + .012, 0, { skip: gap, dash: [3, 3] }), ribbon(-3.4, .14, ROAD_Y + .012, 0, { skip: gap, dash: [3, 3] }), ribbon(edge, .2, ROAD_Y + .012, 0, { skip: gap }), ribbon(-edge, .2, ROAD_Y + .012, 0, { skip: gap })]),
      medianLines: merge([ribbon(.95, .12, ROAD_Y + .012, 0, { skip: gap }), ribbon(-.95, .12, ROAD_Y + .012, 0, { skip: gap })]),
    };
  }, []);
  useDispose(() => Object.values(g).forEach(x => x.dispose()), [g]);

  const av = useMemo(() => {
    const dashes = [];
    const stretches: [number, number][] = [[AVENUE.from + 2, ZEBRA.stopNorth - 2], [RING.halfDepth + RING.roadWidth / 2 + 2, AVENUE.to - 4]];
    for (const [from, to] of stretches) for (let z = from; z < to; z += 6) dashes.push(boxAt(.14, .01, 3, 0, ROAD_Y + .012, z + 1.5));
    const edges = stretches.flatMap(([from, to]) => [-1, 1].map(s => boxAt(.18, .01, to - from, s * (AVENUE.width / 2 - .5), ROAD_Y + .012, (from + to) / 2)));
    const zebra = Array.from({ length: 11 }, (_, i) => boxAt(.55, .01, ZEBRA.depth, -4.4 + i * .88, ROAD_Y + .012, ZEBRA.z));
    const stop = [boxAt(AVENUE.width / 2 - .6, .01, .35, -AVENUE.width / 4 - .2, ROAD_Y + .012, ZEBRA.stopNorth), boxAt(AVENUE.width / 2 - .6, .01, .35, AVENUE.width / 4 + .2, ROAD_Y + .012, ZEBRA.stopSouth)];
    return merge([...dashes, ...edges, ...zebra, ...stop]);
  }, []);
  useDispose(() => av.dispose(), [av]);

  const kerbs = useMemo(() => {
    const parts = [];
    for (const side of [-1, 1]) for (const [from, to] of [[AVENUE.from, RING.halfDepth - RING.roadWidth / 2 - 2], [RING.halfDepth + RING.roadWidth / 2 + 2, AVENUE.to]]) {
      parts.push(boxAt(2.1, .34, to - from, side * (AVENUE.width / 2 + 1.05), .23, (from + to) / 2));
    }
    return merge(parts);
  }, []);
  const walls = useMemo(() => {
    const parts = [];
    for (const side of [-1, 1]) for (const [from, to] of [[AVENUE.from, RING.halfDepth - RING.roadWidth / 2 - 2], [RING.halfDepth + RING.roadWidth / 2 + 2, AVENUE.to]]) parts.push(boxAt(.5, .72, to - from, side * (AVENUE.width / 2 + 2.35), .42, (from + to) / 2));
    return merge(parts);
  }, []);
  useDispose(() => { kerbs.dispose(); walls.dispose(); }, [kerbs, walls]);

  const manholes = useMemo(() => [[4.2, 40], [-4, 150], [3.9, 212], [-3.8, 120.5], [-1.4, 78], [30, 112 + 3.2], [-52, 112 - 3.4], [120 - 3.3, -20], [-120 + 3.3, 40], [60, -112 + 3.3], [-80, -112 - 3.2]], []);
  const holes = useRef<InstancedMesh>(null);
  useLayoutEffect(() => {
    const d = new Object3D();
    manholes.forEach(([x, z], i) => { d.position.set(x, ROAD_Y + .012, z); d.updateMatrix(); holes.current!.setMatrixAt(i, d.matrix); });
    holes.current!.instanceMatrix.needsUpdate = true;
  }, [manholes]);

  const planting = useMemo(() => {
    const spots: TreeSpot[] = [];
    const pts = ringPointsForPlanting();
    for (const p of pts) spots.push({ x: p.x, z: p.z, s: .62, kind: "shrub", sx: 1.5, rot: Math.atan2(p.tx, p.tz) + Math.PI / 2, y: ROAD_Y + .3 });
    for (const side of [-1, 1]) for (const [from, to] of [[AVENUE.from + 2, ZEBRA.stopNorth - 5], [RING.halfDepth + RING.roadWidth / 2 + 4, AVENUE.to - 3]]) {
      for (let z = from; z < to; z += 2.6) spots.push({ x: side * (AVENUE.width / 2 + 2.35), z, s: .7, kind: "shrub", sx: 1.7, rot: Math.PI / 2, y: .78 });
    }
    return spots;
  }, []);

  return <group>
    <mesh geometry={g.ring} material={asphalt} receiveShadow />
    <mesh position={[AVENUE.x, ROAD_Y, (AVENUE.from + AVENUE.to) / 2]} rotation-x={-Math.PI / 2} material={asphalt} receiveShadow><planeGeometry args={[AVENUE.width, AVENUE.to - AVENUE.from]} /></mesh>
    <mesh geometry={g.median} material={concrete} castShadow receiveShadow />
    <mesh geometry={g.curbOut} material={pavers} receiveShadow castShadow />
    <mesh geometry={g.curbIn} material={pavers} receiveShadow castShadow />
    <mesh geometry={kerbs} material={pavers} receiveShadow castShadow />
    <mesh geometry={walls} material={concrete} receiveShadow castShadow />
    <mesh geometry={g.lanes} material={white} />
    <mesh geometry={av} material={white} />
    <mesh geometry={g.medianLines} material={yellow} />
    <instancedMesh ref={holes} args={[undefined, undefined, manholes.length]}><cylinderGeometry args={[.42, .42, .016, 14]} /><meshStandardMaterial color="#3a3d40" metalness={.7} roughness={.45} /></instancedMesh>
    <TreeField spots={planting} season={season} shadows={false} />
    <AvenueSignals />
  </group>;
}

function ringPointsForPlanting() {
  const gap = nearAvenue(5);
  return ringPoints().filter((p, i) => i % 3 === 0 && !gap(p.x, p.z));
}

// ---------- pedestrian crossing signals ----------
const lamp = (color: string) => new MeshBasicMaterial({ color, toneMapped: false });
/** Four signal poles at the zebra. `signal` (env-state) drives the lamps; see setAvenueSignal. */
function AvenueSignals() {
  const parts = useMemo(() => {
    const poles: BufferGeometry[] = [], red: BufferGeometry[] = [], amber: BufferGeometry[] = [], green: BufferGeometry[] = [], pedR: BufferGeometry[] = [], pedG: BufferGeometry[] = [];
    for (const [z, face] of [[ZEBRA.stopNorth - 1.2, -1], [ZEBRA.stopSouth + 1.2, 1]] as const) for (const side of [-1, 1]) {
      const x = side * 6.1;
      poles.push(cylAt(.07, .09, 3.6, x, 1.8, z, 8), boxAt(.42, 1.15, .32, x, 3.55, z), boxAt(.5, .5, .1, x, 2.5, z + face * .12));
      const dz = z + face * .2;
      for (const [arr, y] of [[red, 3.9], [amber, 3.55], [green, 3.2]] as const) { const d = cylAt(.12, .12, .05, 0, 0, 0, 14); d.rotateX(Math.PI / 2); d.translate(x, y, dz); arr.push(d); }
      pedR.push(boxAt(.26, .2, .04, x, 2.58, z + face * .18)); pedG.push(boxAt(.26, .2, .04, x, 2.38, z + face * .18));
    }
    return { poles: merge(poles), red: merge(red), amber: merge(amber), green: merge(green), pedR: merge(pedR), pedG: merge(pedG) };
  }, []);
  const mats = useMemo(() => ({ red: lamp("#ff2a1a"), amber: lamp("#ffa81a"), green: lamp("#2cff6a"), pedR: lamp("#ff2a1a"), pedG: lamp("#2cff6a"), off: lamp("#241513") }), []);
  const refs = { red: useRef<MeshBasicMaterial>(null), amber: useRef<MeshBasicMaterial>(null), green: useRef<MeshBasicMaterial>(null), pedR: useRef<MeshBasicMaterial>(null), pedG: useRef<MeshBasicMaterial>(null) };
  const dark = useMemo(() => ({ red: "#3a0f0c", amber: "#3a2a0c", green: "#0c2f18" }), []);
  const bright = useMemo(() => ({ red: "#ff2a1a", amber: "#ffa81a", green: "#2cff6a" }), []);
  useFrame(() => {
    (["red", "amber", "green"] as const).forEach(k => refs[k].current?.color.set(signal.cars === k ? bright[k] : dark[k]));
    refs.pedR.current?.color.set(signal.walk ? "#3a0f0c" : "#ff2a1a");
    refs.pedG.current?.color.set(signal.walk ? "#2cff6a" : "#0c2f18");
  });
  useDispose(() => { Object.values(parts).forEach(p => p.dispose()); Object.values(mats).forEach(m => m.dispose()); }, [parts, mats]);
  return <group>
    <mesh geometry={parts.poles} castShadow><meshStandardMaterial color="#2b3236" roughness={.5} metalness={.5} /></mesh>
    <mesh geometry={parts.red}><meshBasicMaterial ref={refs.red} color="#ff2a1a" toneMapped={false} /></mesh>
    <mesh geometry={parts.amber}><meshBasicMaterial ref={refs.amber} color="#3a2a0c" toneMapped={false} /></mesh>
    <mesh geometry={parts.green}><meshBasicMaterial ref={refs.green} color="#0c2f18" toneMapped={false} /></mesh>
    <mesh geometry={parts.pedR}><meshBasicMaterial ref={refs.pedR} color="#ff2a1a" toneMapped={false} /></mesh>
    <mesh geometry={parts.pedG}><meshBasicMaterial ref={refs.pedG} color="#0c2f18" toneMapped={false} /></mesh>
  </group>;
}
