"use client";

import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import { type BufferAttribute, BufferGeometry, Color, Float32BufferAttribute, type Group, MeshStandardMaterial, PlaneGeometry } from "three";
import { boxAt, cylAt, merge, painted, ribbon, ringPoints, streetAt } from "./env-geom";
import { NOISE } from "./env-glsl";
import { useWorldMaterial } from "./env-materials";
import { signal } from "./env-state";
import { bayAt, KERB_BAYS } from "./car-route";
import { PLACE } from "./street-parking";
import { backLanes, backPavement, courtFloor, courtMarks } from "./back-street-geom";
import { NORTH_FRONT, NORTH_WALK, NORTH_WALK_FROM } from "./north-row";
import { FRONT, WALK_FROM, WALK_TOP, WALKS, YARD } from "./terrace";
import { HILL_ROAD, HILL_ROAD_WIDTH } from "./hill-road";
import { COAST, COAST_GAP, coastLine } from "./coast-road";
import { AVENUE, AVENUE_WALL, CROSSING, MAKER_STREET, MEDIAN, hillMouth, medianOpen, RING, RING_LANES, ringMiddle, SURFACE, U_TURNS } from "./layout";
import { QUARTER } from "./quarter";
import type { TreeSpot } from "./env-trees";
import { isPhone } from "./quality";
import { useDispose } from "./use-dispose";
import { Squares } from "./squares";

const ROAD_Y = SURFACE.road;
const nearAvenue = (pad: number) => (x: number, z: number) => Math.abs(x) < AVENUE.width / 2 + pad && z > 0;
/** Z of the zebra crossing and its stop lines on the avenue, just north of the ring road. */
export const ZEBRA = CROSSING;

/** Road paint of every colour: the colour is kept per corner, and the paint glows faintly in its own colour. */
function useMarkMaterial() {
  const m = useMemo(() => {
    const paint = new MeshStandardMaterial({ vertexColors: true, roughness: .55, emissive: "#ffffff", emissiveIntensity: .11, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
    paint.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\nvarying vec2 vAt;").replace("#include <uv_vertex>", "#include <uv_vertex>\nvAt = position.xz;");
      shader.fragmentShader = shader.fragmentShader.replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\ntotalEmissiveRadiance *= vColor.rgb * worn;")
        .replace("#include <common>", `#include <common>\nvarying vec2 vAt;\n${NOISE}`)
        // Years of tyres: chips where it is worn most, the grain of the road showing through the rest. From afar only paler.
        .replace("#include <color_fragment>", `#include <color_fragment>
          float bare = smoothstep(.42, .72, eFbm(vAt * .8 + 6.)), chip = eNoise(vAt * 31.) * .6 + eNoise(vAt * 13.) * .4, near = 1. - smoothstep(.02, .06, length(fwidth(vAt)));
          if (near > .01 && chip < bare * .56 * near) discard;
          float worn = (.72 + .28 * eNoise(vAt * 5.)) * (1. - .3 * bare * (1. - near));
          diffuseColor.rgb *= worn;`);
    };
    paint.customProgramCacheKey = () => "road-paint-worn";
    return paint;
  }, []);
  useDispose(() => m.dispose(), [m]);
  return m;
}

function avenueMarks() {
  const dashes = [];
  const stretches: [number, number][] = [[AVENUE.from + 2, ZEBRA.stopNorth - 2], [RING.halfDepth + RING.roadWidth / 2 + 2, COAST_GAP.from], [COAST_GAP.to, AVENUE.to - 1]];
  for (const [from, to] of stretches) for (let z = from; z < to; z += 6) dashes.push(boxAt(.14, .01, 3, 0, ROAD_Y + .012, z + 1.5));
  const edges = stretches.flatMap(([from, to]) => [-1, 1].map(s => boxAt(.18, .01, to - from, s * (AVENUE.width / 2 - .5), ROAD_Y + .012, (from + to) / 2)));
  const zebra = Array.from({ length: 11 }, (_, i) => boxAt(.55, .01, ZEBRA.depth, -4.4 + i * .88, ROAD_Y + .012, ZEBRA.z));
  const stop = [boxAt(AVENUE.width / 2 - .6, .01, .35, -AVENUE.width / 4 - .2, ROAD_Y + .012, ZEBRA.stopNorth), boxAt(AVENUE.width / 2 - .6, .01, .35, AVENUE.width / 4 + .2, ROAD_Y + .012, ZEBRA.stopSouth)];
  return merge([...dashes, ...edges, ...zebra, ...stop]);
}
/** Asphalt from the ring road down to the start of the hill road, through the gap in the pavement. */
function mouth() {
  const foot = HILL_ROAD[0], from = ringMiddle(foot.x, -RING.halfDepth).z - RING.roadWidth / 2 + .1, long = from - foot.z + .3, drop = ROAD_Y - .03;
  return new PlaneGeometry(HILL_ROAD_WIDTH + 1.4, long).rotateX(-Math.PI / 2 - Math.atan2(drop, long)).translate(foot.x, ROAD_Y - drop / 2, from - long / 2);
}
/** An arrow that turns back, painted in the lane beside the divider on the way to each opening (traffic keeps left). */
function uTurnMarks() {
  return U_TURNS.flatMap((u) => {
    const side = Math.abs(u.x) === RING.halfWidth, flip = side ? Math.sign(u.x) : -Math.sign(u.z);
    return [1, -1].flatMap((way) => {
      // `along` is the way of travel on the outer (way 1) or inner lane, `left` points to the driver's left.
      const y = ROAD_Y + .012, along = side ? [0, flip * way] : [flip * way, 0], left = [along[1], -along[0]], from = ringMiddle(u.x, u.z);
      const at = (a: number, l: number) => [from.x + along[0] * a + left[0] * (2.3 + l), from.z + along[1] * a + left[1] * (2.3 + l)] as const;
      const bar = (a: number, l: number, long: number, wide: number) => { const [x, z] = at(a, l); return side ? boxAt(wide, .01, long, x, y, z) : boxAt(long, .01, wide, x, y, z); };
      const back = -u.half - 9, tip = (k: number) => { const [x, z] = at(back + .75, -.45 + k * .3); return boxAt(.16, .01, .9, x, y, z, Math.atan2(along[0], along[1]) + k * .6); };
      return [bar(back + 1, .45, 3.4, .16), bar(back + 2.65, 0, .16, 1.06), bar(back + 1.7, -.45, 2, .16), tip(1), tip(-1)];
    });
  });
}
function avenueKerbs() {
  const parts = [];
  const north = [AVENUE.from, RING.halfDepth - RING.roadWidth / 2 - 2], start = RING.halfDepth + RING.roadWidth / 2 + 2;
  for (const [side, from, to] of [[-1, ...north], [1, ...north], [-1, start, QUARTER.street.z - 4], [-1, QUARTER.street.z + 4, COAST_GAP.from], [1, start, MAKER_STREET.z - 5], [1, MAKER_STREET.z + 5, COAST_GAP.from], [-1, COAST_GAP.to, AVENUE.to], [1, COAST_GAP.to, AVENUE.to]]) {
    // The kerb stops at each parking bay and goes on behind it.
    const cuts = KERB_BAYS.filter((b) => Math.abs(b.x) < 10 && Math.sign(b.x) === side && b.z > from && b.z < to).sort((a, b) => a.z - b.z);
    let at = from;
    for (const cut of [...cuts, null]) {
      const end = cut ? cut.z - cut.length / 2 : to;
      // Two bays end to end have no kerb between them.
      if (end - at > .1) parts.push(boxAt(2.1, .34, end - at, side * (AVENUE.width / 2 + 1.05), .23, (at + end) / 2));
      if (cut) at = cut.z + cut.length / 2;
    }
  }
  return merge(parts);
}
/** A box in a bay's own axes: `along` metres ahead of its middle, `left` metres to the left. */
const inBay = (b: typeof KERB_BAYS[number], w: number, h: number, d: number, left: number, y: number, along: number) =>
  boxAt(w, h, d, b.x + Math.cos(b.heading) * left + Math.sin(b.heading) * along, y, b.z - Math.sin(b.heading) * left + Math.cos(b.heading) * along, b.heading);
/** Asphalt of the parking bays, level with the road. */
const bayFloors = () => KERB_BAYS.map((b) => inBay(b, b.width, .02, b.length, 0, ROAD_Y - .01, 0));
/** Outline and a painted P, read by a driver coming up the lane. */
const bayMarks = () => KERB_BAYS.flatMap((b) => {
  const y = ROAD_Y + .012, w = b.width / 2 - .15, l = b.length / 2 - .5;
  // A row: a short line between two places, from the kerb.
  if (b.places) return Array.from({ length: b.places + 1 }, (_, i) => inBay(b, b.width - .5, .01, .1, .2, y, (i - b.places! / 2) * PLACE));
  return [
    ...[-1, 1].map((s) => inBay(b, b.width - .3, .01, .12, 0, y, s * l)), ...[-1, 1].map((s) => inBay(b, .12, .01, l * 2, s * w, y, 0)),
    inBay(b, .16, .01, 1.5, .4, y, -2.6), inBay(b, .8, .01, .16, 0, y, -1.93), inBay(b, .8, .01, .16, 0, y, -2.6), inBay(b, .16, .01, .8, -.4, y, -2.26),
  ];
});
/** The ring road's kerb is cut in steps of a few metres, so a block closes each end of the gap. */
const bayEnds = () => KERB_BAYS.filter((b) => Math.abs(b.x) > 10 || b.z < 0).flatMap((b) => [-1, 1].map((s) => inBay(b, b.width, .225, 2.7, 0, .1125, s * (b.length / 2 + 1.35))));
/** Footpaths behind the avenue walls, where people walk past the project boards. */
function footpaths() {
  const ring = RING.halfDepth, clear = RING.roadWidth / 2 + 2.6;
  return merge(([[-1, 55, ring - clear], [1, 55, ring - clear], [-1, ring + clear, QUARTER.street.z - 4], [-1, QUARTER.street.z + 4, COAST_GAP.from], [1, ring + clear, MAKER_STREET.z - 6.1], [1, MAKER_STREET.z + 6.1, COAST_GAP.from]] as const)
    .map(([side, from, to]) => new PlaneGeometry(3.7, to - from).rotateX(-Math.PI / 2).translate(side * 9.45, .05, (from + to) / 2)));
}
/** The pavement in front of the town houses, up to their walls. */
const northWalk = () => { const { x, z, w, d } = NORTH_WALK; return streetAt(boxAt(w, WALK_TOP, d, x, WALK_TOP / 2, z), (px, pz) => [pz - NORTH_WALK_FROM + .4, 100 + NORTH_FRONT - YARD - pz, px]); };
const terraceWalks = () => WALKS.map((w) => streetAt(boxAt(w.w, WALK_TOP, w.d, w.x, WALK_TOP / 2, w.z), (x, z) => [Math.min(FRONT, Math.abs(x)) - WALK_FROM + 2.02, 100 + FRONT - YARD - Math.abs(x), z]));
function avenueWalls() {
  const parts = [];
  for (const [side, from, to] of AVENUE_WALL.stretches) parts.push(boxAt(AVENUE_WALL.width, .88, to - from, side * AVENUE_WALL.x, .34, (from + to) / 2));
  return merge(parts);
}

/** A flat strip along the coast road, `offset` metres outwards from its middle. The avenue lies on top of it where they cross. */
function coastStrip(offset: number, width: number, y: number, dash = false) {
  const step = dash ? 1.5 : 1, a = coastLine(step, offset - width / 2), b = coastLine(step, offset + width / 2), n = a.length, pos: number[] = [], uv: number[] = [], nor: number[] = [], idx: number[] = [];
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    if (dash && i % 2 || y > COAST.y && Math.abs(a[i][0]) < AVENUE.width / 2 + 3 && a[i][1] > 0) continue;
    const at = pos.length / 3;
    for (const [x, z] of [a[i], b[i], b[j], a[j]]) { pos.push(x, y, z); uv.push(x * .1, z * .1); nor.push(0, 1, 0); }
    idx.push(at, at + 1, at + 2, at, at + 2, at + 3);
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute(pos, 3)); g.setAttribute("normal", new Float32BufferAttribute(nor, 3)); g.setAttribute("uv", new Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  return g;
}
const coastMarks = () => [coastStrip(0, .14, COAST.y + .012, true), ...[-1, 1].map((s) => coastStrip(s * (COAST.width / 2 - .3), .14, COAST.y + .012))];

/** The avenue on both sides of the ring road, whose own surface fills the junction. */
const avenueRoad = () => { const { z: middle } = ringMiddle(AVENUE.x, RING.halfDepth), half = RING.roadWidth / 2 - .02; return [[AVENUE.from, middle - half], [middle + half, AVENUE.to]].map(([from, to]) =>
  streetAt(new PlaneGeometry(AVENUE.width, to - from).rotateX(-Math.PI / 2).translate(AVENUE.x, ROAD_Y, (from + to) / 2), (x, z) => [x - AVENUE.x, AVENUE.width / 2, z])); };
/** Four corners to a piece, inner, inner, outer, outer (see `coastStrip`). */
function coastRoad() {
  const g = coastStrip(0, COAST.width, COAST.y), p = g.attributes.position, long: number[] = [0];
  for (let i = 0; i + 3 < p.count; i += 4) long.push(long[i / 4] + Math.hypot(p.getX(i + 1) - p.getX(i), p.getZ(i + 1) - p.getZ(i)));
  return streetAt(g, (_, __, i) => [(i % 4 < 2 ? -1 : 1) * COAST.width / 2, COAST.width / 2, long[Math.floor(i / 4) + (i % 4 === 1 || i % 4 === 2 ? 1 : 0)]]);
}
/** Pavement coordinates of a block beside the avenue or a straight side of the ring road. */
const besideRoad = (x: number, z: number): [number, number, number] => Math.abs(x) < 10 && z > 0
  ? [Math.abs(x - AVENUE.x) - AVENUE.width / 2, 0, z] : [Math.abs(ringMiddle(x, z).d) - RING.roadWidth / 2, 0, Math.abs(Math.abs(x) - RING.halfWidth) < Math.abs(Math.abs(z) - RING.halfDepth) ? z : x];

export function Roads() {
  const asphalt = useWorldMaterial("asphalt_02", { scale: .3, detile: true, wet: .95, street: "road", normalScale: .8 });
  const pavers = useWorldMaterial("asphalt_02", { scale: .45, wet: .7, street: "pavement", normalScale: .3 });
  const concrete = useWorldMaterial("large_sandstone_blocks", { scale: .35, wet: .5, vary: .3, gain: 1.5, color: "#e4dccb" });
  const paint = useMarkMaterial();
  const g = useMemo(() => {
    const gap = medianOpen, gapWide = nearAvenue(1.5);
    const edge = RING.roadWidth / 2 - .5;
    const cut = (x: number, z: number) => gapWide(x, z) || !!bayAt(x, z, 1.3) || hillMouth(x, z);
    return {
      // One mesh per surface: every extra mesh is an extra draw call from almost anywhere outdoors.
      asphalt: merge([ribbon(0, RING.roadWidth, ROAD_Y, 0, { street: "road" }), ...avenueRoad(), coastRoad(), ...[...bayFloors(), mouth()].map((x) => streetAt(x, (px, pz) => [px, -1, pz])), ...backLanes(), courtFloor()]),
      stone: merge([ribbon(0, MEDIAN.half * 2, ROAD_Y, .3, { skip: gap }), avenueWalls()]),
      paving: merge([ribbon(RING.roadWidth / 2 + 1.35, 2.7, 0, .22, { street: "pavement", skip: cut, at: RING.roadWidth / 2 + 1.35 }), ribbon(-RING.roadWidth / 2 - 1.35, 2.7, 0, .22, { street: "pavement", skip: cut, at: -RING.roadWidth / 2 - 1.35 }), ...bayEnds().map((x) => streetAt(x, besideRoad)), streetAt(avenueKerbs(), besideRoad), ...terraceWalks(), northWalk(), ...backPavement(), streetAt(footpaths(), (px, pz) => [Math.abs(px) - 7.28, 0, pz])]),
      marks: merge([painted(merge([avenueMarks(), ...coastMarks(), ...bayMarks(), ribbon(RING_LANES.split, .14, ROAD_Y + .012, 0, { skip: gap, dash: [3, 3] }), ribbon(-RING_LANES.split, .14, ROAD_Y + .012, 0, { skip: gap, dash: [3, 3] }), ribbon(edge, .2, ROAD_Y + .012, 0, { skip: nearAvenue(3) }), ribbon(-edge, .2, ROAD_Y + .012, 0, { skip: nearAvenue(3) }), ...uTurnMarks()]), "#f3f1e8"), painted(merge([ribbon(.95, .12, ROAD_Y + .012, 0, { skip: gap }), ribbon(-.95, .12, ROAD_Y + .012, 0, { skip: gap })]), "#f2c230"), ...courtMarks()]),
    };
  }, []);
  useDispose(() => Object.values(g).forEach(x => x.dispose()), [g]);

  return <group>
    <Squares geometry={g.asphalt} material={asphalt} receiveShadow />
    <Squares geometry={g.stone} material={concrete} castShadow={!isPhone()} receiveShadow />
    <Squares geometry={g.paving} material={pavers} receiveShadow />
    <Squares geometry={g.marks} material={paint} />
    <AvenueSignals />
  </group>;
}

/** The shrubs along the median and the avenue. Drawn by <StreetFurniture>, in one batch with its own. */
export function roadPlanting() {
  const spots: TreeSpot[] = [];
  const pts = ringPointsForPlanting();
  for (const p of pts) spots.push({ x: p.x, z: p.z, s: .62, kind: "shrub", sx: 1.5, rot: Math.atan2(p.tx, p.tz) + Math.PI / 2, y: ROAD_Y + .3 });
  for (const side of [-1, 1]) for (const [from, to] of [[AVENUE.from + 2, ZEBRA.stopNorth - 5], [RING.halfDepth + RING.roadWidth / 2 + 4, COAST_GAP.from - 1.5]]) {
    for (let z = from; z < to; z += 2.6) if (Math.abs(z - (side < 0 ? QUARTER.street.z : MAKER_STREET.z)) > (side < 0 ? 5.6 : 6.4)) spots.push({ x: side * (AVENUE.width / 2 + 2.35), z, s: .7, kind: "shrub", sx: 1.7, rot: Math.PI / 2, y: .78 });
  }
  return spots;
}
function ringPointsForPlanting() {
  return ringPoints().filter((p, i) => i % 3 === 0 && !medianOpen(p.x, p.z, 2));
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
      const x = side * CROSSING.poles;
      poles.push(cylAt(.07, .09, 3.6, x, 1.8, z, 8), boxAt(.42, 1.15, .32, x, 3.55, z), boxAt(.24, .56, .38, x, 2.5, z));
      const dz = z + face * .2;
      for (const [name, y] of [["red", 3.9], ["amber", 3.55], ["green", 3.2]] as const) { const d = cylAt(.12, .12, .05, 0, 0, 0, 14); d.rotateX(Math.PI / 2); d.translate(x, y, dz); sets[name].push(d); }
      // The walking lights look across the road, so a driver never sees red and green on one pole.
      sets.pedR.push(boxAt(.04, .2, .26, x - side * .14, 2.6, z)); sets.pedG.push(boxAt(.04, .2, .26, x - side * .14, 2.38, z));
    }
    // All lamps share one mesh; each lamp group owns a range of vertex colours.
    const ranges = {} as Record<LampName, [number, number]>;
    let at = 0;
    for (const name of LAMP_NAMES) { const n = sets[name].reduce((sum, g) => sum + g.attributes.position.count, 0); ranges[name] = [at, at + n]; at += n; }
    const lights = merge(LAMP_NAMES.flatMap(name => sets[name]));
    lights.setAttribute("color", new Float32BufferAttribute(new Float32Array(at * 3), 3));
    return { poles: merge(poles), lights, ranges };
  }, []);
  const shown = useRef(""), root = useRef<Group>(null);
  useFrame(({ camera }) => {
    if (root.current) root.current.visible = Math.hypot(camera.position.x, camera.position.z - (ZEBRA.stopNorth + ZEBRA.stopSouth) / 2) < 105;
    const now = `${signal.cars}${signal.walk}`;
    if (now === shown.current) return;
    shown.current = now;
    const colour = lights.getAttribute("color") as BufferAttribute;
    const lit: Record<LampName, boolean> = { red: signal.cars === "red", amber: signal.cars === "amber", green: signal.cars === "green", pedR: !signal.walk, pedG: signal.walk };
    for (const name of LAMP_NAMES) { const c = LAMP[name][lit[name] ? 0 : 1]; for (let i = ranges[name][0]; i < ranges[name][1]; i++) colour.setXYZ(i, c.r, c.g, c.b); }
    colour.needsUpdate = true;
  });
  useDispose(() => { poles.dispose(); lights.dispose(); }, [poles, lights]);
  return <group ref={root}>
    <mesh geometry={poles} castShadow={!isPhone()}><meshStandardMaterial color="#2b3236" roughness={.5} metalness={.5} /></mesh>
    <mesh geometry={lights}><meshBasicMaterial vertexColors toneMapped={false} /></mesh>
  </group>;
}
