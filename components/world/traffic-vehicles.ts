// Procedural vehicle geometry (cars, boats). Nose points to +z, ground is y = 0.
// Brand-free: side profiles extruded across the width, with separate wheels so they spin and steer.
import { useEffect, useRef } from "react";
import {
  BatchedMesh, Box3, BoxGeometry, BufferGeometry, Color, type Material, type Mesh, type Object3D, Vector3, CircleGeometry, CylinderGeometry, DoubleSide, ExtrudeGeometry, Float32BufferAttribute,
  Matrix4, MeshBasicMaterial, MeshPhysicalMaterial, MeshStandardMaterial, Quaternion, Shape, TorusGeometry, Vector2,
} from "three";
import { mergeGeometries, mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { painted } from "./env-geom";
import { NOISE } from "./env-glsl";
import { envUniforms } from "./env-state";
import { glowing } from "./glow";
import { DOOR_THICK, doorZone, type CarSpec, type CarShape, SHAPES, SILL } from "./garage";

export type BodyType = "sedan" | "hatch" | "suv" | "van" | "coupe";
export type BodySpec = {
  length: number; width: number; wheelbase: number; wheelRadius: number;
  belt: number; roof: number; hood: number; nose: number; trunk: number;
  /** x of the glass: windscreen base, windscreen top, rear-window top, rear-window base. */
  gFrontBase: number; gFrontTop: number; gRearTop: number; gRearBase: number;
};

export const BODIES: Record<BodyType, BodySpec> = {
  sedan: { length: 4.6, width: 1.82, wheelbase: 2.75, wheelRadius: 0.33, belt: 0.93, roof: 1.43, hood: 0.86, nose: 0.62, trunk: 0.92, gFrontBase: 0.95, gFrontTop: 0.35, gRearTop: -0.85, gRearBase: -1.45 },
  hatch: { length: 3.95, width: 1.74, wheelbase: 2.52, wheelRadius: 0.31, belt: 0.9, roof: 1.45, hood: 0.84, nose: 0.6, trunk: 1.1, gFrontBase: 0.8, gFrontTop: 0.3, gRearTop: -1.05, gRearBase: -1.5 },
  suv: { length: 4.7, width: 1.92, wheelbase: 2.82, wheelRadius: 0.37, belt: 1.08, roof: 1.72, hood: 1.0, nose: 0.72, trunk: 1.12, gFrontBase: 1.0, gFrontTop: 0.4, gRearTop: -1.45, gRearBase: -1.75 },
  van: { length: 5.1, width: 1.95, wheelbase: 3.2, wheelRadius: 0.34, belt: 1.0, roof: 2.0, hood: 0.95, nose: 0.7, trunk: 1.95, gFrontBase: 1.5, gFrontTop: 1.12, gRearTop: -2.2, gRearBase: -2.3 },
  coupe: { length: 4.35, width: 1.9, wheelbase: 2.6, wheelRadius: 0.33, belt: 0.82, roof: 1.2, hood: 0.7, nose: 0.5, trunk: 0.84, gFrontBase: 0.78, gFrontTop: 0.2, gRearTop: -0.7, gRearBase: -1.35 },
};

type P = [number, number];
function chaikin(points: P[], rounds: number): P[] {
  let pts = points;
  for (let r = 0; r < rounds; r++) {
    const out: P[] = [];
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i], b = pts[(i + 1) % pts.length];
      out.push([a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25], [a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75]);
    }
    pts = out;
  }
  return pts;
}

function arch(cx: number, radius: number, rise: number, floor: number): P[] {
  const phi0 = Math.asin((floor - radius) / rise);
  const out: P[] = [];
  for (let i = 0; i <= 14; i++) {
    const phi = phi0 + (i / 14) * (Math.PI - 2 * phi0);
    out.push([cx + Math.cos(phi) * rise, radius + Math.sin(phi) * rise]);
  }
  return out;
}

const smoothGeo = (g: BufferGeometry) => {
  g.deleteAttribute("uv");
  g.deleteAttribute("normal");
  const m = mergeVertices(g, 1e-4);
  m.computeVertexNormals();
  return m;
};

/** Extrude a closed (x, y) polygon across the width and turn it so the nose faces +z. */
function solid(poly: P[], width: number, bevel: number, taper?: { from: number; to: number; amount: number }): BufferGeometry {
  const shape = new Shape(poly.map(([x, y]) => new Vector2(x, y)));
  const depth = Math.max(0.02, width - bevel * 2);
  const g = new ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 3, curveSegments: 4, steps: 1 });
  g.translate(0, 0, -depth / 2);
  if (taper) {
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const t = Math.min(1, Math.max(0, (pos.getY(i) - taper.from) / (taper.to - taper.from)));
      pos.setZ(i, pos.getZ(i) * (1 - taper.amount * t * t * (3 - 2 * t)));
    }
  }
  const out = smoothGeo(g);
  out.rotateY(-Math.PI / 2);
  return out;
}

export type CarGeometry = { spec: BodySpec; body: BufferGeometry; glass: BufferGeometry; trim: BufferGeometry; head: BufferGeometry; tail: BufferGeometry };

/** The side of the lower body, nose to tail, as the polygon `solid` extrudes across the width. */
export function lowerOutline(s: BodySpec): P[] {
  const h = s.length / 2, wb = s.wheelbase / 2, floor = 0.26, ra = s.wheelRadius + 0.09;
  return [
    [-h, floor + 0.04], [-h - 0.01, s.trunk - 0.28], [-h + 0.06, s.trunk], [s.gRearBase - 0.05, s.belt],
    [s.gFrontBase + 0.08, s.belt - 0.02], [h - 0.55, s.hood], [h - 0.12, s.hood - 0.06], [h, s.nose],
    [h - 0.01, floor + 0.12], [h - 0.06, floor],
    ...arch(wb, s.wheelRadius, ra, floor), ...arch(-wb, s.wheelRadius, ra, floor),
    [-h + 0.06, floor],
  ];
}

export function buildCar(type: BodyType): CarGeometry {
  const s = BODIES[type];
  const h = s.length / 2;
  const floor = 0.26;
  const lower = lowerOutline(s);
  const cab: P[] = [[s.gRearBase, s.belt - 0.02], [s.gRearTop, s.roof - 0.02], [s.gFrontTop, s.roof - 0.02], [s.gFrontBase, s.belt - 0.02]];
  const roof: P[] = [[s.gRearTop - 0.04, s.roof - 0.07], [s.gRearTop + 0.02, s.roof + 0.01], [s.gFrontTop - 0.02, s.roof + 0.01], [s.gFrontTop + 0.06, s.roof - 0.07]];
  const bodyShell = solid(chaikin(lower, 2), s.width, 0.07);
  const roofGeo = solid(chaikin(roof, 1), s.width - 0.16, 0.025, { from: s.roof - 0.1, to: s.roof + 0.02, amount: 0.02 });
  const glass = solid(chaikin(cab, 1), s.width - 0.1, 0.03, { from: s.belt - 0.05, to: s.roof, amount: 0.2 });
  const body = mergeGeometries([bodyShell, roofGeo], false)!;
  const box = (w: number, hgt: number, d: number, x: number, y: number, z: number) => new BoxGeometry(w, hgt, d).translate(x, y, z);
  // Same vertex layout as the wheels, so both can share a batch.
  const trim = painted(mergeGeometries([
    box(s.width - 0.18, 0.12, 0.2, 0, floor + 0.12, h - 0.06), box(s.width - 0.18, 0.12, 0.2, 0, floor + 0.12, -h + 0.06),
    box(s.width * 0.55, 0.1, 0.05, 0, s.nose - 0.04, h + 0.01),
    box(0.05, 0.1, s.wheelbase + 0.4, s.width / 2 - 0.02, floor + 0.1, 0), box(0.05, 0.1, s.wheelbase + 0.4, -s.width / 2 + 0.02, floor + 0.1, 0),
  ].map((g) => { g.deleteAttribute("uv"); return g; }), false)!.toNonIndexed(), "#111214");
  const lamp = (w: number, y: number, z: number, inset: number) => mergeGeometries([-1, 1].map((k) => { const g = box(w, 0.1, 0.06, k * (s.width / 2 - inset), y, z); g.deleteAttribute("uv"); g.deleteAttribute("normal"); return g; }), false)!;
  return { spec: s, body, glass, trim, head: lamp(0.34, s.nose + 0.08, h - 0.03, 0.3), tail: lamp(0.4, s.trunk - 0.2, -h + 0.04, 0.28) };
}

/** One wheel (rolls about x). Vertex colours: tyre, rim and dark hub. */
export function buildWheel(radius: number, width = 0.22, round = 22): BufferGeometry {
  const paint = (g: BufferGeometry, hex: string) => {
    const c = new Color(hex);
    const n = g.attributes.position.count;
    const arr = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { arr[i * 3] = c.r; arr[i * 3 + 1] = c.g; arr[i * 3 + 2] = c.b; }
    g.setAttribute("color", new Float32BufferAttribute(arr, 3));
    g.deleteAttribute("uv");
    return g.index ? g.toNonIndexed() : g;
  };
  const cyl = (r: number, w: number, x: number, hex: string, seg = round) => paint(new CylinderGeometry(r, r, w, seg, 1).rotateZ(Math.PI / 2).translate(x, 0, 0), hex);
  const parts: BufferGeometry[] = [cyl(radius, width, 0, "#0d0d0e")];
  for (const k of [-1, 1]) {
    parts.push(cyl(radius * 0.8, 0.02, k * (width / 2 + 0.002), "#1b1b1d"), cyl(radius * 0.62, 0.02, k * (width / 2 + 0.012), "#b9bdc2"), cyl(radius * 0.3, 0.03, k * (width / 2 + 0.02), "#35373a", 10));
    for (let i = 0; i < 5; i++) {
      const g = new BoxGeometry(0.012, radius * 0.5, radius * 0.1).translate(k * (width / 2 + 0.03), radius * 0.36, 0).rotateX((i / 5) * Math.PI * 2);
      parts.push(paint(g, "#4a4d52"));
    }
  }
  return mergeGeometries(parts, false)!;
}

/**
 * A wheel for the light models, four triangles for each of its `round` sides: the tyre, and on the outside (`side`, the sign of the
 * hub's x) its wall and the rim, whose dark gaps show that it turns. Vertex colours.
 */
export function plainWheel(radius: number, side: number, round = 12): BufferGeometry {
  const width = .23, gap = new Color("#1d1e21"), every = round > 12 ? 3 : 2;
  const disc = (r: number, out: number) => new CircleGeometry(r, round).rotateY(side * Math.PI / 2).translate(side * (width / 2 + out), 0, 0);
  const parts = ([[new CylinderGeometry(radius, radius, width, round, 1, true).rotateZ(Math.PI / 2), "#0d0d0e"], [disc(radius, 0), "#141416"], [disc(radius * .69, .006), "#a9adb3"]] as const).map(([g, hex]) => {
    g.deleteAttribute("uv");
    const flat = painted(g.toNonIndexed(), hex);
    g.dispose();
    return flat;
  });
  const rim = parts[2].attributes.color;
  for (let i = 0; i < rim.count; i++) if (Math.floor(i / 3) % every === 0) rim.setXYZ(i, gap.r, gap.g, gap.b);
  const out = mergeGeometries(parts, false)!;
  parts.forEach((g) => g.dispose());
  return out;
}

const WHEEL_TURN = new Matrix4();
/**
 * How far a steered wheel moves in under the bodywork (m): as far as its corner would otherwise swing out of the arch, so that its
 * outermost point stays where it is while the car goes straight on. .115 is half the width of a tyre.
 */
export const wheelTuck = (radius: number, steer: number) => radius * Math.sin(Math.abs(steer)) - .115 * (1 - Math.cos(steer));
/**
 * Where a wheel stands on its car: on its hub, steered (radians, positive to the left) and rolled forwards by `spin`. Every model
 * carries its right-hand wheels already mirrored, with the rim on the outside, so no side is ever turned round. A hub is as high as
 * its wheel's radius.
 */
export const turnWheel = (out: Matrix4, hub: readonly [number, number, number], steer: number, spin: number) => {
  out.makeTranslation(hub[0] - Math.sign(hub[0]) * wheelTuck(hub[1], steer), hub[1], hub[2]);
  if (steer) out.multiply(WHEEL_TURN.makeRotationY(steer));
  return out.multiply(WHEEL_TURN.makeRotationX(spin));
};

/** Different shapes that share a material, drawn in one call. `copies` instances of each shape: ids[shape][copy]. */
export function batchShapes(shapes: BufferGeometry[], material: Material, copies: number[], shadow = false) {
  const vertices = shapes.reduce((n, g) => n + g.attributes.position.count, 0), indices = shapes.reduce((n, g) => n + (g.index?.count ?? 0), 0);
  const mesh = new BatchedMesh(Math.max(1, copies.reduce((a, b) => a + b, 0)), vertices, indices, material);
  const ids = shapes.map((g, i) => { const shape = mesh.addGeometry(g); return Array.from({ length: copies[i] }, () => mesh.addInstance(shape)); });
  // Moving instances: the shapes are culled one by one, never as a whole.
  mesh.frustumCulled = false; mesh.sortObjects = false; mesh.castShadow = shadow;
  return { mesh, ids };
}

/** Snow settles on roofs, bonnets and boot lids, thinner towards the edges and broken where the wind took it. */
function snowed<T extends MeshPhysicalMaterial>(material: T) {
  material.onBeforeCompile = (s) => {
    s.uniforms.uSnow = envUniforms.uSnow;
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying vec2 vLie;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvLie = position.xz;");
    s.fragmentShader = s.fragmentShader.replace("#include <common>", `#include <common>\nvarying vec2 vLie; uniform float uSnow; float cover = 0.;\n${NOISE}`)
      .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
      if (uSnow > .01) {
        float up = inverseTransformDirection(normal, viewMatrix).y;
        cover = smoothstep(.86, .97, up + (eNoise(vLie * 5.) - .5) * .16) * smoothstep(.22, .4, eNoise(vLie * 2.3 + 7.)) * uSnow;
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.88, .92, .96), cover);
        roughnessFactor = mix(roughnessFactor, .9, cover); metalnessFactor *= 1. - cover;
      }`)
      .replace("#include <lights_physical_fragment>", "#include <lights_physical_fragment>\nmaterial.clearcoat *= 1. - cover;");
  };
  return material;
}

export function carMaterials() {
  return {
    paint: snowed(new MeshPhysicalMaterial({ color: "#ffffff", metalness: 0.35, roughness: 0.28, clearcoat: 1, clearcoatRoughness: 0.04, envMapIntensity: 1.35 })),
    glass: new MeshPhysicalMaterial({ color: "#0b1117", metalness: 0.55, roughness: 0.06, clearcoat: 1, clearcoatRoughness: 0.02, envMapIntensity: 2.2 }),
    wheel: new MeshStandardMaterial({ color: "#ffffff", vertexColors: true, roughness: 0.78, metalness: 0.35 }),
    lamps: glowing(new MeshBasicMaterial({ color: "#ffffff", toneMapped: false }), 0.8),
  };
}

/** Real paint colours: white, black and silver as on any street, and clear blues, reds and greens between them. */
export const PAINTS = ["#f1efe9", "#16181c", "#a3a9af", "#1d4e89", "#8f1d2a", "#1f5a43", "#cdb68f", "#c0392b", "#565d66", "#dde0e4", "#23395b", "#a86b2d"];

// ---- Boats ----------------------------------------------------------------------------------

export type BoatKind = "sail" | "yacht" | "fisher";
export type BoatGeometry = { boat: BufferGeometry; length: number };

function hullShape(length: number, beam: number): Shape {
  const h = length / 2, b = beam / 2;
  const s = new Shape();
  s.moveTo(-h, -b * 0.85);
  s.lineTo(-h, b * 0.85);
  s.bezierCurveTo(-h * 0.2, b * 1.1, h * 0.55, b * 0.95, h, 0);
  s.bezierCurveTo(h * 0.55, -b * 0.95, -h * 0.2, -b * 1.1, -h, -b * 0.85);
  return s;
}

const corners = (g: BufferGeometry) => { const n = g.index ? g.toNonIndexed() : g; n.deleteAttribute("uv"); return n; };
export function buildBoat(kind: BoatKind): BoatGeometry {
  const length = kind === "sail" ? 11 : kind === "yacht" ? 16 : 9;
  const beam = kind === "sail" ? 3.4 : kind === "yacht" ? 4.6 : 3.2;
  const freeboard = kind === "yacht" ? 1.5 : 1.0;
  const draft = 0.7;
  // Plan shape in (x, y) extruded along z, laid flat so the bow points to +z.
  const make = (shape: Shape, depth: number, y0: number, bevel: number) => {
    const g = new ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 2, curveSegments: 14 });
    g.rotateX(-Math.PI / 2);
    g.rotateY(-Math.PI / 2);
    g.translate(0, y0, 0);
    return smoothGeo(g);
  };
  const hull = make(hullShape(length, beam), freeboard + draft - 0.3, -draft, 0.12);
  const deck = make(hullShape(length - 0.9, beam - 0.8), 0.06, freeboard - 0.2, 0.03);
  const cw = kind === "sail" ? 3.2 : kind === "yacht" ? 7.5 : 3.0;
  const cx = kind === "fisher" ? -1.6 : -0.6;
  const cwid = beam * (kind === "sail" ? 0.55 : 0.7);
  const cb = new Shape();
  cb.moveTo(cx - cw / 2, -cwid / 2); cb.lineTo(cx + cw / 2 - 0.5, -cwid / 2); cb.lineTo(cx + cw / 2, 0); cb.lineTo(cx + cw / 2 - 0.5, cwid / 2); cb.lineTo(cx - cw / 2, cwid / 2); cb.closePath();
  const cabin = make(cb, kind === "sail" ? 0.7 : kind === "yacht" ? 1.9 : 1.8, freeboard - 0.15, 0.05);
  let sail: BufferGeometry | null = null, mast: BufferGeometry | null = null;
  if (kind === "sail") {
    mast = new CylinderGeometry(0.06, 0.09, 12.5, 6).translate(0, 6.3 + freeboard - 0.2, 0.8);
    const g = new BufferGeometry();
    const y0 = freeboard + 0.4;
    g.setAttribute("position", new Float32BufferAttribute([0, y0, 0.55, 0, 12.2, 0.8, 0, y0 + 0.2, -4.4, 0, y0 + 0.2, 1.1, 0, 11.5, 0.95, 0, y0 + 0.4, 4.8], 3));
    g.setIndex([0, 1, 2, 3, 4, 5]);
    g.computeVertexNormals();
    sail = g;
  }
  const parts: [BufferGeometry | null, string][] = [[hull, "#f1f1ee"], [deck, "#b79a73"], [cabin, "#e6e8ea"], [mast, "#c9ccd1"], [sail, "#f4f0e6"]];
  const boat = mergeGeometries(parts.flatMap(([g, colour]) => g ? [painted(corners(g), colour)] : []), false)!;
  return { boat, length };
}

export const boatMaterial = () => new MeshStandardMaterial({ vertexColors: true, roughness: 0.45, side: DoubleSide });

// ---- Detailed GLB cars (split in Blender: wheels are separate nodes with their origin at the hub) ----

export const GLB_CARS = {
  /** `lod` has half the triangles and goes to phones. */
  sports: { url: "/models/vehicles/concept-car-v1.glb", lod: "/models/vehicles/concept-car-lod-v1.glb", length: 4.4, width: 2.04, wheelbase: 2.83, wheelRadius: 0.387 },
  retro: { url: "/models/vehicles/retro-car-v1.glb", length: 3.9, width: 2.02, wheelbase: 2.21, wheelRadius: 0.3 },
} as const;

export type BakedPart = { geometry: BufferGeometry; material: MeshStandardMaterial };
export type BakedVehicle = {
  bodies: BakedPart[];
  /** Order: front-left, front-right, rear-left, rear-right. Parts are centred on the hub. */
  wheels: { parts: BakedPart[]; hub: [number, number, number] }[];
  /** The driver's door (-X) and the passenger's (+X): each turns about `hinge`, its parts are centred on it. */
  doors?: { parts: BakedPart[]; hinge: [number, number, number] }[];
  /** The steering wheel, centred on its middle. */
  steering?: { parts: BakedPart[]; at: [number, number, number]; /** How the node is turned at rest (parts are in the node's own frame); its local Z is the column. */ basis?: Matrix4 };
};

const WHEEL = /wheel_(f|r)(l|r)/;

/** Copy with float attributes: quantised (normalised int) attributes would clamp world-space values to +-1. */
function floatGeometry(src: BufferGeometry): BufferGeometry {
  const g = src.clone();
  for (const name of Object.keys(g.attributes)) {
    const a = g.attributes[name];
    if (a.array instanceof Float32Array && !(a as { isInterleavedBufferAttribute?: boolean }).isInterleavedBufferAttribute) continue;
    const out = new Float32Array(a.count * a.itemSize);
    for (let i = 0; i < a.count; i++) for (let k = 0; k < a.itemSize; k++) out[i * a.itemSize + k] = [a.getX, a.getY, a.getZ, a.getW][k].call(a, i);
    g.setAttribute(name, new Float32BufferAttribute(out, a.itemSize));
  }
  return g;
}

/** Bake node transforms into geometry (meshopt/quantisation add some) and centre each wheel on its hub. Doors and the steering wheel are found by node name too. */
export function bakeVehicle(scene: Object3D): BakedVehicle {
  scene.updateMatrixWorld(true);
  const bodies: BakedPart[] = [];
  const found: Record<string, BakedPart[]> = {};
  const origin: Record<string, Vector3> = {};
  scene.traverse((o) => { if (/^(door_f[lr]|steering)$/.test(o.name)) origin[o.name] = o.getWorldPosition(new Vector3()); });
  scene.traverse((o) => {
    const mesh = o as Mesh;
    if (!mesh.isMesh) return;
    const geometry = floatGeometry(mesh.geometry).applyMatrix4(mesh.matrixWorld);
    const part = { geometry, material: mesh.material as MeshStandardMaterial };
    let key: string | null = null;
    // The outermost name counts: a front and a rear wheel can share one mesh, and what is inside then carries the name of the front one.
    for (let n: Object3D | null = o; n; n = n.parent) key = n.name.match(WHEEL)?.[0] ?? n.name.match(/^(door_f[lr]|steering)$/)?.[0] ?? key;
    if (key) (found[key] ??= []).push(part); else bodies.push(part);
  });
  const wheels = ["wheel_fl", "wheel_fr", "wheel_rl", "wheel_rr"].filter((k) => found[k]).map((k) => {
    const box = new Box3();
    found[k].forEach((p) => { p.geometry.computeBoundingBox(); box.union(p.geometry.boundingBox!); });
    const c = box.getCenter(new Vector3());
    found[k].forEach((p) => p.geometry.translate(-c.x, -c.y, -c.z));
    return { parts: found[k], hub: [c.x, c.y, c.z] as [number, number, number] };
  });
  const about = (key: string) => { const at = origin[key]; found[key].forEach((p) => p.geometry.translate(-at.x, -at.y, -at.z)); return at.toArray() as [number, number, number]; };
  // The steering node has a rest rotation of its own: its parts go into its frame, and the car turns them about that frame's Z.
  let basis: Matrix4 | undefined;
  if (found.steering) {
    const node = scene.getObjectByName("steering")!, rotation = new Matrix4().extractRotation(node.matrixWorld);
    basis = rotation.clone(); const inverse = rotation.clone().invert();
    found.steering.forEach((p) => p.geometry.translate(-origin.steering.x, -origin.steering.y, -origin.steering.z).applyMatrix4(inverse));
    origin.steering.set(0, 0, 0);
  }
  const baked: BakedVehicle = { bodies, wheels };
  if (found.door_fr && found.door_fl) baked.doors = [{ parts: found.door_fr, hinge: about("door_fr") }, { parts: found.door_fl, hinge: about("door_fl") }];
  else for (const k of ["door_fl", "door_fr"]) if (found[k]) bodies.push(...found[k]);
  if (found.steering) baked.steering = { parts: found.steering, at: scene.getObjectByName("steering")!.getWorldPosition(new Vector3()).toArray() as [number, number, number], basis };
  return baked;
}

/** Run `dispose` only if the owner really unmounted (React StrictMode and Fast Refresh remount straight away). */
export function useDeferredDispose(dispose: () => void) {
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const fn = useRef(dispose);
  fn.current = dispose;
  useEffect(() => {
    // A remount cancels the pending disposal; otherwise a second unmount within 50 ms would dispose twice.
    clearTimeout(timer.current);
    return () => { timer.current = setTimeout(() => fn.current(), 50); };
  }, []);
}

// ---- Luxury cars built in code: a cabin with real doors ------------------------------------------------------------------------
// The shell of `buildCar` is one solid piece, so nothing could get in. These cars cut the middle out of it: the nose, the tail and a
// sill stay, the doors are parts of their own that swing on a hinge, and the interior stands in the opening. Materials are named as
// the Blender contract names them, so the same rig draws both.

const rotateYQuarter = (g: BufferGeometry) => g.rotateY(-Math.PI / 2);
/** Triangles without indices, with nothing but positions and normals: any two such geometries can share a batch. */
export const plain = (g: BufferGeometry) => {
  const n = g.index ? g.toNonIndexed() : g.clone();
  for (const key of Object.keys(n.attributes)) if (key !== "position" && key !== "normal") n.deleteAttribute(key);
  if (!n.attributes.normal) n.computeVertexNormals();
  return n;
};
export const dark = (g: BufferGeometry, hex: string) => painted(plain(g), hex);
const box = (w: number, h: number, d: number, x: number, y: number, z: number, rx = 0) => new BoxGeometry(w, h, d).rotateX(rx).translate(x, y, z);
/** A bar of square section between two points of the car's middle plane (or off it, by `x`). */
function strut(a: Vector3, b: Vector3, thick: number, deep = thick) {
  const way = b.clone().sub(a), length = way.length();
  const m = new Matrix4().compose(a.clone().add(b).multiplyScalar(.5), new Quaternion().setFromUnitVectors(new Vector3(0, 0, 1), way.normalize()), new Vector3(1, 1, 1));
  return new BoxGeometry(thick, deep, length).applyMatrix4(m);
}
/** A thin plate in the (z, y) plane, `t` thick, with its middle at x. `poly` is [z, y] pairs. */
function plate(poly: P[], x: number, t: number) {
  const g = new ExtrudeGeometry(new Shape(poly.map(([a, b]) => new Vector2(a, b))), { depth: t, bevelEnabled: false });
  return rotateYQuarter(g.translate(0, 0, -t / 2)).translate(x, 0, 0);
}
/** The part of a polygon on one side of a line (Sutherland-Hodgman). `inside` says which side. */
function cut(poly: P[], axis: 0 | 1, at: number, keepAbove: boolean): P[] {
  const inside = (p: P) => keepAbove ? p[axis] >= at : p[axis] <= at;
  const out: P[] = [];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length], ia = inside(a), ib = inside(b);
    if (ia) out.push(a);
    if (ia !== ib) { const t = (at - a[axis]) / (b[axis] - a[axis]); out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); }
  }
  return out;
}

/** The contract's materials, tinted. `paint` is what the owner can change. */
export function luxuryMaterials(paint: string) {
  const named = <T extends MeshStandardMaterial>(m: T, name: string) => { m.name = name; return m; };
  return {
    PAINT: named(new MeshPhysicalMaterial({ color: paint, metalness: .45, roughness: .3, clearcoat: 1, clearcoatRoughness: .05, envMapIntensity: 1.3 }), "PAINT"),
    GLASS: named(new MeshPhysicalMaterial({ color: "#10161c", metalness: .3, roughness: .05, clearcoat: 1, envMapIntensity: 2, transparent: true, opacity: .42, depthWrite: false }), "GLASS"),
    TRIM: named(new MeshStandardMaterial({ vertexColors: true, roughness: .72, metalness: .25 }), "TRIM"),
    LAMP_HEAD: named(new MeshStandardMaterial({ color: "#f4f1e8", roughness: .2 }), "LAMP_HEAD"),
    LAMP_TAIL: named(new MeshStandardMaterial({ color: "#7a1510", roughness: .3 }), "LAMP_TAIL"),
  };
}

export type LuxuryCar = { baked: BakedVehicle; spec: CarSpec; triangles: number };
/** The built shape of a CarSpec as a baked vehicle (`url` models bake the same through `bakeVehicle`). */
export function buildLuxury(spec: CarSpec): LuxuryCar {
  const s = SHAPES[spec.id], m = luxuryMaterials(spec.paint);
  const { back, front } = doorZone(s), w = s.width, belt = s.belt;
  const part = (geometry: BufferGeometry, material: MeshStandardMaterial): BakedPart => ({ geometry, material });
  const body: BakedPart[] = [], glass = (g: BufferGeometry) => part(plain(g), m.GLASS), paint = (g: BufferGeometry) => part(plain(g), m.PAINT), trim = (g: BufferGeometry, hex: string) => part(dark(g, hex), m.TRIM);

  // The shell: nose and tail whole, a sill between them.
  const outline = chaikin(lowerOutline(s), 2);
  const shell = (poly: P[]) => paint(solid(poly, w, .07));
  body.push(shell(cut(outline, 0, front, true)), shell(cut(outline, 0, back, false)), shell(cut(cut(cut(outline, 0, back, true), 0, front, false), 1, SILL, false)));
  // Roof, pillars and glass.
  const aTop = new Vector3(0, s.roof - .02, s.gFrontTop), aBase = new Vector3(0, belt, s.gFrontBase);
  const lean = (p: Vector3, x: number) => p.clone().setX(x);
  for (const k of [-1, 1]) body.push(paint(strut(lean(aBase, k * (w / 2 - .12)), lean(aTop, k * (w / 2 - .14)), .07, .09)));
  body.push(glass(strut(lean(aBase, 0), lean(aTop, 0), w - .3, .016)));
  if (!s.open) {
    const roof: P[] = [[s.gRearTop - .04, s.roof - .07], [s.gRearTop + .02, s.roof + .01], [s.gFrontTop - .02, s.roof + .01], [s.gFrontTop + .06, s.roof - .07]];
    body.push(paint(solid(chaikin(roof, 1), w - .16, .025, { from: s.roof - .1, to: s.roof + .02, amount: .02 })));
    const rTop = new Vector3(0, s.roof - .04, s.gRearTop), rBase = new Vector3(0, belt, s.gRearBase);
    body.push(glass(strut(lean(rBase, 0), lean(rTop, 0), w - .3, .016)));
    for (const k of [-1, 1]) {
      body.push(paint(strut(lean(rBase, k * (w / 2 - .13)), lean(rTop, k * (w / 2 - .15)), .08, .09)));
      // The fixed side behind the door: a solid quarter below the belt of the glass and a pane above it.
      body.push(paint(plate([[s.gRearBase, belt], [back, belt], [back, s.roof - .1], [s.gRearTop, s.roof - .1]], k * (w / 2 - .06), .05)));
    }
  }
  const interior = buildInterior(spec, s);
  body.push(...interior.fixed.map((g) => trim(g.geometry, g.color)));
  // Lamps and the plain bumpers of the nose and tail, laid out as on the plain cars.
  const h = s.length / 2;
  const lamp = (x: number, y: number, z: number, wd: number, material: MeshStandardMaterial) => part(plain(box(wd, .1, .06, x, y, z)), material);
  for (const k of [-1, 1]) {
    body.push(lamp(k * (w / 2 - .3), s.nose + .08, h - .03, .34, m.LAMP_HEAD), lamp(k * (w / 2 - .28), s.trunk - .2, -h + .04, .4, m.LAMP_TAIL));
  }
  const bar = (wd: number, y: number, z: number, d: number) => trim(box(wd, .12, d, 0, y, z), "#111214");
  body.push(bar(w - .18, .38, h - .06, .2), bar(w - .18, .38, -h + .06, .2), trim(box(w * .55, .1, .05, 0, s.nose - .04, h + .01), "#111214"));

  // Wheels: centred on their hubs, front-left first (the left side is +X).
  const hubs = [[1, 1], [-1, 1], [1, -1], [-1, -1]].map(([sx, sz]) => [sx * spec.track / 2, s.wheelRadius, sz * s.wheelbase / 2] as [number, number, number]);
  const wheels = hubs.map((hub) => ({ parts: [{ geometry: buildWheel(s.wheelRadius, .22), material: m.TRIM }], hub }));

  // Doors: panel, glass, inner card and mirror, all measured from the hinge.
  const doors = ([-1, 1] as const).map((k) => {
    const hinge = (k < 0 ? spec.doorFr : spec.doorFl).hinge, cx = k * (w / 2 - DOOR_THICK / 2 - .005), top = s.roof - .1;
    const parts: BakedPart[] = [paint(box(DOOR_THICK, belt - SILL, front - back, cx, (SILL + belt) / 2, (front + back) / 2))];
    if (!s.open) {
      const zTop = s.gFrontBase + (s.gFrontTop - s.gFrontBase) * (top - belt) / (s.roof - belt);
      parts.push(glass(plate([[back + .03, belt], [front - .02, belt], [Math.max(back + .1, zTop), top], [back + .03, top]], k * (w / 2 - .05), .014)));
    }
    parts.push(trim(box(.03, belt - SILL - .1, front - back - .1, k * (w / 2 - DOOR_THICK - .018), (SILL + belt) / 2, (front + back) / 2), "#2a2b2f"));
    parts.push(trim(box(.06, .06, .5, k * (w / 2 - DOOR_THICK - .06), belt - .12, (front + back) / 2 - .05), "#1b1c1f"));
    parts.push(trim(box(.14, .1, .2, k * (w / 2 + .09), belt + .12, front - .3), "#17181a"));
    parts.forEach((p) => p.geometry.translate(-hinge[0], -hinge[1], -hinge[2]));
    return { parts, hinge };
  });
  const wheel = interior.wheel;
  wheel.translate(-spec.steering.at[0], -spec.steering.at[1], -spec.steering.at[2]);
  const baked: BakedVehicle = { bodies: body, wheels, doors, steering: { parts: [part(wheel, m.TRIM)], at: spec.steering.at } };
  const count = (parts: BakedPart[]) => parts.reduce((n, p) => n + (p.geometry.index ? p.geometry.index.count : p.geometry.attributes.position.count) / 3, 0);
  const triangles = Math.round(count(body) + wheels.reduce((n, q) => n + count(q.parts), 0) + doors.reduce((n, q) => n + count(q.parts), 0) + count(baked.steering!.parts));
  return { baked, spec: { ...spec, triangles }, triangles };
}

/**
 * Dashboard, seats, console, pedals and the steering wheel for a built shape. Right-hand drive: the driver's things are at -X.
 * Every piece has one colour (vertex colours), so the lot is one material. `wheel` is centred where the car puts it.
 */
export function buildInterior(spec: CarSpec, s: CarShape): { fixed: { geometry: BufferGeometry; color: string }[]; wheel: BufferGeometry } {
  const { back, front } = doorZone(s), pieces: { geometry: BufferGeometry; color: string }[] = [];
  const add = (geometry: BufferGeometry, color: string) => pieces.push({ geometry, color });
  const leather = spec.id === "roadster" ? "#7a4a2b" : spec.id === "saloon" ? "#c9b79a" : "#2a2522", carpet = "#1b1c1f", plastic = "#202226";
  const [hx, hy, hz] = spec.seatDriver;
  const floorY = SILL + .06;
  add(box(s.width - .34, .05, front - back + .1, 0, floorY, (front + back) / 2), carpet);
  for (const x of [spec.seatDriver[0], spec.seatPassenger?.[0] ?? -hx]) {
    add(box(.5, .14, .52, x, hy - .07, hz + .04), leather);                       // cushion
    add(box(.4, Math.max(.05, hy - .07 - floorY - .05), .4, x, (hy - .14 + floorY + .03) / 2, hz), plastic);  // base
    add(box(.5, .62, .11, x, hy + .27, hz - .28, -.2), leather);                  // back
    add(box(.22, .17, .09, x, hy + .68, hz - .35, -.2), leather);                 // head rest
  }
  // Dashboard under the windscreen, with the binnacle over the wheel, and the centre console between the seats.
  const dashZ = front - .22;
  add(box(s.width - .36, s.belt - floorY - .2, .42, 0, (s.belt + floorY - .2) / 2, dashZ), plastic);
  add(box(.62, .15, .3, hx, s.belt - .03, dashZ - .2), "#141518");
  add(box(.2, .22, 1.0, 0, floorY + .15, hz + .45), plastic);
  add(box(.2, .06, .5, 0, floorY + .29, hz + .3), "#2e3034");
  // Pedals and the column the wheel sits on.
  for (const dx of [-.11, 0, .11]) add(box(.07, .03, .12, hx + dx, floorY + .18, hz + .72, .5), "#9a9ea4");
  const [wx, wy, wz] = spec.steering.at;
  add(strut(new Vector3(wx, wy - .04, wz + .12), new Vector3(wx, wy - .18, wz + .52), .07), plastic);
  // Rear-view mirror on the windscreen, and a bench behind the seats for the closed cars.
  add(box(.26, .06, .05, 0, s.roof - .16, s.gFrontTop + .12), "#17181a");
  if (!s.open) { add(box(1.3, .14, .5, 0, hy - .07, back - .32), leather); add(box(1.3, .5, .1, 0, hy + .2, back - .62, -.2), leather); }
  // The steering wheel: a rim, three spokes and a hub, in its own plane, tilted back towards the driver.
  const rim = new TorusGeometry(.19, .017, 8, 28), hub = new CylinderGeometry(.05, .05, .04, 12).rotateX(Math.PI / 2);
  const spokes = [0, 2.094, 4.189].map((a) => box(.014, .17, .016, 0, .09, 0).rotateZ(a));
  const wheel = mergeGeometries([dark(rim, "#16171a"), dark(hub, "#2a2c30"), ...spokes.map((g) => dark(g, "#16171a"))], false)!;
  wheel.translate(wx, wy, wz);
  return { fixed: pieces, wheel };
}
