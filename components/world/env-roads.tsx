"use client";

import { useFrame } from "@react-three/fiber";
import { useLayoutEffect, useMemo, useRef } from "react";
import { type BufferAttribute, type BufferGeometry, Color, Float32BufferAttribute, type InstancedMesh, MeshStandardMaterial, Object3D, PlaneGeometry } from "three";
import { boxAt, cylAt, merge, ribbon, ringPoints } from "./env-geom";
import { useWorldMaterial } from "./env-materials";
import { signal } from "./env-state";
import { AVENUE, AVENUE_WALL, MAKER_STREET, MEDIAN, RING } from "./layout";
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

function avenueMarks() {
  const dashes = [];
  const stretches: [number, number][] = [[AVENUE.from + 2, ZEBRA.stopNorth - 2], [RING.halfDepth + RING.roadWidth / 2 + 2, AVENUE.to - 4]];
  for (const [from, to] of stretches) for (let z = from; z < to; z += 6) dashes.push(boxAt(.14, .01, 3, 0, ROAD_Y + .012, z + 1.5));
  const edges = stretches.flatMap(([from, to]) => [-1, 1].map(s => boxAt(.18, .01, to - from, s * (AVENUE.width / 2 - .5), ROAD_Y + .012, (from + to) / 2)));
  const zebra = Array.from({ length: 11 }, (_, i) => boxAt(.55, .01, ZEBRA.depth, -4.4 + i * .88, ROAD_Y + .012, ZEBRA.z));
  const stop = [boxAt(AVENUE.width / 2 - .6, .01, .35, -AVENUE.width / 4 - .2, ROAD_Y + .012, ZEBRA.stopNorth), boxAt(AVENUE.width / 2 - .6, .01, .35, AVENUE.width / 4 + .2, ROAD_Y + .012, ZEBRA.stopSouth)];
  return merge([...dashes, ...edges, ...zebra, ...stop]);
}
function avenueKerbs() {
  const parts = [];
  const north = [AVENUE.from, RING.halfDepth - RING.roadWidth / 2 - 2], start = RING.halfDepth + RING.roadWidth / 2 + 2;
  for (const [side, from, to] of [[-1, ...north], [1, ...north], [-1, start, AVENUE.to], [1, start, MAKER_STREET.z - 5], [1, MAKER_STREET.z + 5, AVENUE.to]]) {
    parts.push(boxAt(2.1, .34, to - from, side * (AVENUE.width / 2 + 1.05), .23, (from + to) / 2));
  }
  return merge(parts);
}
/** Footpaths behind the avenue walls, where people walk past the project boards. */
function footpaths() {
  const ring = RING.halfDepth, clear = RING.roadWidth / 2 + 2.6;
  return merge(([[-1, 55, ring - clear], [1, 55, ring - clear], [-1, ring + clear, 236], [1, ring + clear, MAKER_STREET.z - 6.1], [1, MAKER_STREET.z + 6.1, 236]] as const)
    .map(([side, from, to]) => new PlaneGeometry(3.7, to - from).rotateX(-Math.PI / 2).translate(side * 9.45, .05, (from + to) / 2)));
}
function avenueWalls() {
  const parts = [];
  for (const [side, from, to] of AVENUE_WALL.stretches) parts.push(boxAt(AVENUE_WALL.width, .88, to - from, side * AVENUE_WALL.x, .34, (from + to) / 2));
  return merge(parts);
}

export function Roads({ season }: { season: Season }) {
  const asphalt = useWorldMaterial("asphalt_02", { scale: .3, detile: true, wet: .95, patches: .22, vary: .22, normalScale: 1.1, gain: 1.25, color: "#c9ccd0" });
  const pavers = useWorldMaterial("concrete_pavers", { scale: .55, wet: .7, vary: .25, gain: 2.1, color: "#ddd8cc" });
  const concrete = useWorldMaterial("large_sandstone_blocks", { scale: .35, wet: .5, vary: .3, gain: 1.5, color: "#e4dccb" });
  const white = useMarkMaterial("#f3f1e8", .1), yellow = useMarkMaterial("#f2c230", .14);
  const g = useMemo(() => {
    const gap = nearAvenue(MEDIAN.gap - AVENUE.width / 2), gapWide = nearAvenue(1.5);
    const edge = RING.roadWidth / 2 - .5;
    return {
      // One mesh per surface: every extra mesh is an extra draw call from almost anywhere outdoors.
      asphalt: merge([ribbon(0, RING.roadWidth, ROAD_Y, 0), new PlaneGeometry(AVENUE.width, AVENUE.to - AVENUE.from).rotateX(-Math.PI / 2).translate(AVENUE.x, ROAD_Y, (AVENUE.from + AVENUE.to) / 2)]),
      stone: merge([ribbon(0, MEDIAN.half * 2, ROAD_Y, .3, { skip: gap }), avenueWalls()]),
      paving: merge([ribbon(RING.roadWidth / 2 + 1.35, 2.7, 0, .22, { skip: gapWide }), ribbon(-RING.roadWidth / 2 - 1.35, 2.7, 0, .22, { skip: gapWide }), avenueKerbs(), footpaths()]),
      white: merge([avenueMarks(), ribbon(3.4, .14, ROAD_Y + .012, 0, { skip: gap, dash: [3, 3] }), ribbon(-3.4, .14, ROAD_Y + .012, 0, { skip: gap, dash: [3, 3] }), ribbon(edge, .2, ROAD_Y + .012, 0, { skip: gap }), ribbon(-edge, .2, ROAD_Y + .012, 0, { skip: gap })]),
      medianLines: merge([ribbon(.95, .12, ROAD_Y + .012, 0, { skip: gap }), ribbon(-.95, .12, ROAD_Y + .012, 0, { skip: gap })]),
    };
  }, []);
  useDispose(() => Object.values(g).forEach(x => x.dispose()), [g]);

  const manholes = useMemo(() => [[-4, 150], [3.9, 212], [-3.8, 120.5], [-1.4, 78], [30, 112 + 3.2], [-52, 112 - 3.4], [120 - 3.3, -20], [-120 + 3.3, 40], [60, -112 + 3.3], [-80, -112 - 3.2]], []);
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
      for (let z = from; z < to; z += 2.6) if (side < 0 || Math.abs(z - MAKER_STREET.z) > 6.4) spots.push({ x: side * (AVENUE.width / 2 + 2.35), z, s: .7, kind: "shrub", sx: 1.7, rot: Math.PI / 2, y: .78 });
    }
    return spots;
  }, []);

  return <group>
    <mesh geometry={g.asphalt} material={asphalt} receiveShadow />
    <mesh geometry={g.stone} material={concrete} castShadow receiveShadow />
    <mesh geometry={g.paving} material={pavers} receiveShadow />
    <mesh geometry={g.white} material={white} />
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
const LAMP_NAMES = ["red", "amber", "green", "pedR", "pedG"] as const;
type LampName = typeof LAMP_NAMES[number];
/** Lit and unlit colour of each lamp. */
const LAMP: Record<LampName, [Color, Color]> = {
  red: [new Color("#ff2a1a"), new Color("#3a0f0c")], amber: [new Color("#ffa81a"), new Color("#3a2a0c")], green: [new Color("#2cff6a"), new Color("#0c2f18")],
  pedR: [new Color("#ff2a1a"), new Color("#3a0f0c")], pedG: [new Color("#2cff6a"), new Color("#0c2f18")],
};
/** Four signal poles at the zebra. `signal` (env-state) drives the lamps; see setAvenueSignal. */
function AvenueSignals() {
  const { poles, lights, ranges } = useMemo(() => {
    const poles: BufferGeometry[] = [], sets: Record<LampName, BufferGeometry[]> = { red: [], amber: [], green: [], pedR: [], pedG: [] };
    for (const [z, face] of [[ZEBRA.stopNorth - 1.2, -1], [ZEBRA.stopSouth + 1.2, 1]] as const) for (const side of [-1, 1]) {
      const x = side * 6.1;
      poles.push(cylAt(.07, .09, 3.6, x, 1.8, z, 8), boxAt(.42, 1.15, .32, x, 3.55, z), boxAt(.5, .5, .1, x, 2.5, z + face * .12));
      const dz = z + face * .2;
      for (const [name, y] of [["red", 3.9], ["amber", 3.55], ["green", 3.2]] as const) { const d = cylAt(.12, .12, .05, 0, 0, 0, 14); d.rotateX(Math.PI / 2); d.translate(x, y, dz); sets[name].push(d); }
      sets.pedR.push(boxAt(.26, .2, .04, x, 2.58, z + face * .18)); sets.pedG.push(boxAt(.26, .2, .04, x, 2.38, z + face * .18));
    }
    // All lamps share one mesh; each lamp group owns a range of vertex colours.
    const ranges = {} as Record<LampName, [number, number]>;
    let at = 0;
    for (const name of LAMP_NAMES) { const n = sets[name].reduce((sum, g) => sum + g.attributes.position.count, 0); ranges[name] = [at, at + n]; at += n; }
    const lights = merge(LAMP_NAMES.flatMap(name => sets[name]));
    lights.setAttribute("color", new Float32BufferAttribute(new Float32Array(at * 3), 3));
    return { poles: merge(poles), lights, ranges };
  }, []);
  const shown = useRef("");
  useFrame(() => {
    const now = `${signal.cars}${signal.walk}`;
    if (now === shown.current) return;
    shown.current = now;
    const colour = lights.getAttribute("color") as BufferAttribute;
    const lit: Record<LampName, boolean> = { red: signal.cars === "red", amber: signal.cars === "amber", green: signal.cars === "green", pedR: !signal.walk, pedG: signal.walk };
    for (const name of LAMP_NAMES) { const c = LAMP[name][lit[name] ? 0 : 1]; for (let i = ranges[name][0]; i < ranges[name][1]; i++) colour.setXYZ(i, c.r, c.g, c.b); }
    colour.needsUpdate = true;
  });
  useDispose(() => { poles.dispose(); lights.dispose(); }, [poles, lights]);
  return <group>
    <mesh geometry={poles} castShadow><meshStandardMaterial color="#2b3236" roughness={.5} metalness={.5} /></mesh>
    <mesh geometry={lights}><meshBasicMaterial vertexColors toneMapped={false} /></mesh>
  </group>;
}
