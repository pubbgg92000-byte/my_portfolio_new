import {
  BufferGeometry, CanvasTexture, Color, ExtrudeGeometry, Group, Matrix4, Mesh, MeshPhysicalMaterial, MeshStandardMaterial, Path, RepeatWrapping, Shape,
  type Material,
} from "three";
import { mergeGeometries, toCreasedNormals } from "three/examples/jsm/utils/BufferGeometryUtils.js";

/**
 * The interface as machined parts, drawn from rounded rectangles. The measurements are those of
 * `scripts/blender/assembly/build.py`, which renders the still pictures, so both show the same object.
 * x right, y up, z towards the visitor.
 */
export const PARTS = ["chassis", "plate", "blocks", "glass", "key", "bezel"] as const;
export type PartName = (typeof PARTS)[number];

export const W = 3.3, H = 2.3;
/** The opening of the bezel, where screens are shown. */
export const OPENING = { w: W - .43, h: H - .43, r: .09 };

type Box = readonly [x: number, y: number, w: number, h: number, r: number];
const R = .2;
const HEADER = [0, .83, 2.62, .22] as const, SIDE = [-1.06, -.2, .5, 1.56] as const, WIDE = [.33, .2, 1.96, .76] as const;
const CARD = [-.24, -.7, .82, .56] as const, KEY = [.8, -.7, 1.02, .56] as const;
const round = ([x, y, w, h]: readonly [number, number, number, number], r: number, grow = 0): Box => [x, y, w + grow, h + grow, r];
const CORNERS = [-1, 1].flatMap((x) => [-1, 1].map((y) => [x * (W / 2 - .15), y * (H / 2 - .15)] as const));
const BORES = CORNERS.map(([x, y]): Box => [x, y, .1, .1, .0499]);

export function trace<T extends Path>(path: T, [x, y, w, h, radius]: Box): T {
  const a = w / 2, b = h / 2, r = Math.min(radius, a, b);
  path.moveTo(x - a + r, y - b);
  path.lineTo(x + a - r, y - b); path.absarc(x + a - r, y - b + r, r, -Math.PI / 2, 0, false);
  path.lineTo(x + a, y + b - r); path.absarc(x + a - r, y + b - r, r, 0, Math.PI / 2, false);
  path.lineTo(x - a + r, y + b); path.absarc(x - a + r, y + b - r, r, Math.PI / 2, Math.PI, false);
  path.lineTo(x - a, y - b + r); path.absarc(x - a + r, y - b + r, r, Math.PI, Math.PI * 1.5, false);
  return path;
}

/** A plate with holes and a small chamfer; z is its middle. The chamfer grows outwards, so the outline starts smaller. */
function slab([x, y, w, h, r]: Box, z: number, depth: number, edge = .014, holes: readonly Box[] = [], turn?: Matrix4) {
  const shape = trace(new Shape(), [x, y, w - 2 * edge, h - 2 * edge, Math.max(.001, r - edge)]);
  for (const [hx, hy, hw, hh, hr] of holes) shape.holes.push(trace(new Path(), [hx, hy, hw + 2 * edge, hh + 2 * edge, hr + edge]));
  const small = Math.max(w, h) < .7;
  const raw = new ExtrudeGeometry(shape, { depth: depth - 2 * edge, bevelSize: edge, bevelThickness: edge, bevelSegments: small ? 1 : 3, curveSegments: small && r < .04 ? 3 : 12 });
  raw.translate(0, 0, z - depth / 2 + edge);
  if (turn) raw.applyMatrix4(turn);
  // Corners stay round and faces stay flat: only neighbours within 14 degrees share a normal.
  const smooth = toCreasedNormals(raw, .25);
  raw.dispose();
  return smooth;
}
const disc = (x: number, y: number, r: number, z: number, depth: number, edge = .01) => slab([x, y, 2 * r, 2 * r, r * .999], z, depth, edge);

/** Fine lines for the brushed plate. Seeded, so every visit looks the same. */
function brushed() {
  const canvas = document.createElement("canvas");
  canvas.width = 64; canvas.height = 1024;
  const pen = canvas.getContext("2d")!;
  let seed = 7;
  const next = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let y = 0; y < 1024; y++) {
    const v = 150 + next() * 34 | 0;
    pen.fillStyle = `rgb(${v} ${v} ${v})`;
    pen.fillRect(0, y, 64, 1);
  }
  const map = new CanvasTexture(canvas);
  map.wrapS = map.wrapT = RepeatWrapping;
  map.repeat.set(.4, .55);
  map.anisotropy = 8;
  return map;
}

/** Clear in the middle, bright where it is seen at an angle or catches a light. */
function clearGlass() {
  const glass = new MeshPhysicalMaterial({ color: "#f3f6f4", roughness: .04, metalness: 0, envMapIntensity: 1.5, transparent: true, depthWrite: false });
  glass.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace("void main() {", "varying float edge;\nvoid main() {\n  edge = 1. - abs(normal.z);");
    shader.fragmentShader = shader.fragmentShader.replace("void main() {", "varying float edge;\nvoid main() {").replace("#include <opaque_fragment>", `
      float glint = smoothstep(.5, 1.5, dot(reflectedLight.directSpecular + reflectedLight.indirectSpecular, vec3(.333)));
      diffuseColor.a = clamp(.12 + edge * .74 + glint * .45, 0., .94);
      outgoingLight = mix(outgoingLight, pow(outgoingLight, vec3(1.9)) * vec3(.62, .7, .67), edge);
      #include <opaque_fragment>`);
  };
  return glass;
}

/** Lets the page answer a click or a scroll before the next piece of work. */
export const breathe = () => new Promise<void>((next) => { const { port1, port2 } = new MessageChannel(); port1.onmessage = () => { port1.close(); next(); }; port2.postMessage(0); });

export async function buildModel() {
  const lines = brushed();
  const paint = (color: string, metalness: number, roughness: number, extra: object = {}) => new MeshStandardMaterial({ color, metalness, roughness, ...extra });
  const m = {
    graphite: paint("#42443f", .5, .4),
    deep: paint("#232422", .45, .5),
    alu: paint("#f0efeb", 1, .4, { roughnessMap: lines, bumpMap: lines, bumpScale: .05 }),
    steel: paint("#dcdbd6", 1, .18),
    ceramic: new MeshPhysicalMaterial({ color: "#f1f0ee", roughness: .4, clearcoat: .25, clearcoatRoughness: .12 }),
    oxide: new MeshPhysicalMaterial({ color: "#e64a1e", metalness: .05, roughness: .34, clearcoat: .5, clearcoatRoughness: .12 }),
    etch: paint("#f7f5ef", 0, .7),
    groove: paint("#8d8b83", 0, .7),
    glass: clearGlass(),
  };
  type Mat = keyof typeof m;
  const pile = new Map<string, BufferGeometry[]>();
  const put = (part: PartName, mat: Mat, ...pieces: BufferGeometry[]) => { const id = `${part}/${mat}`; pile.set(id, [...(pile.get(id) ?? []), ...pieces]); };

  // Chassis: a deep tray with ribs.
  put("chassis", "graphite", slab([0, 0, W, H, R], -.06, .24, .02, [[-.98, 0, 1, 1.86, .1], [.52, .5, 1.78, .86, .1], [.52, -.5, 1.78, .86, .1]]));
  put("chassis", "deep", slab([0, 0, W - .06, H - .06, R], -.15, .05));
  for (let i = 0; i < 6; i++) put("chassis", "graphite", slab([-.98, -.72 + i * .29, .92, .045, .02], -.08, .14, .008));
  for (const y of [.5, -.5]) {
    put("chassis", "graphite", slab([.52, y, 1.7, .05, .02], -.08, .14, .008));
    put("chassis", "alu", disc(.52, y, .2, -.06, .18));
    put("chassis", "deep", disc(.52, y, .11, .02, .06));
  }
  for (const [x, y] of CORNERS) put("chassis", "steel", disc(x, y, .06, .09, .08));

  await breathe();
  // Layout plate: the page layout milled out of one sheet.
  put("plate", "alu", slab([0, 0, W, H, R], 0, .13, .012, [round(HEADER, .09, .07), ...[SIDE, WIDE, CARD, KEY].map((box) => round(box, .1, .07)), ...BORES]));

  await breathe();
  // Content blocks.
  put("blocks", "ceramic", slab(round(HEADER, .075), 0, .16, .02), slab(round(SIDE, .085), 0, .16, .02), slab(round(CARD, .085), 0, .16, .02));
  put("blocks", "graphite", slab(round(WIDE, .085), 0, .2, .02), disc(-1.2, .83, .045, .083, .012, .003));
  for (let i = 0; i < 3; i++) put("blocks", "groove", slab([.62 + i * .28, .83, .2, .022, .01], .081, .004, .001));
  for (let i = 0; i < 6; i++) { const w = i % 2 ? .3 : .22; put("blocks", i ? "groove" : "oxide", slab([-1.13 + w / 2, .4 - i * .2, w, .024, .011], .081, .004, .001)); }
  [.18, .3, .24, .42, .34, .5].forEach((h, i) => put("blocks", "alu", slab([-.3 + i * .25, -.08 + h / 2, .11, h, .025], .115, .03, .006)));
  [.5, .56, .34].forEach((w, i) => put("blocks", "groove", slab([-.52 + w / 2, -.58 - i * .12, w, .024, .011], .081, .004, .001)));

  await breathe();
  // Glass: one clear sheet, etched, with an opening for the key.
  put("glass", "glass", slab([0, 0, W - .04, H - .04, R - .02], 0, .075, .012, [round(KEY, .12, .1), ...BORES]));
  for (const box of [HEADER, SIDE, WIDE, CARD]) put("glass", "etch", slab(round(box, .1, .05), .039, .003, .0008, [round(box, .093, .034)]));

  await breathe();
  // Key: the one coloured part, the action on the page.
  put("key", "oxide", slab(round(KEY, .1), 0, .24, .034));
  put("key", "etch", slab([KEY[0] - .06, KEY[1], .34, .03, .014], .121, .004, .001));
  for (const a of [-1, 1]) put("key", "etch", slab([0, 0, .15, .03, .014], .121, .004, .001, [], new Matrix4().makeRotationZ(a * Math.PI / 4).setPosition(KEY[0] + .068, KEY[1] - a * .044, 0)));

  await breathe();
  // Bezel: a thin ring held by four screws.
  put("bezel", "graphite", slab([0, 0, W, H, R], 0, .12, .02, [[0, 0, W - .42, H - .42, .1]]));
  put("bezel", "steel", slab([0, 0, W - .4, H - .4, .1], .046, .03, .003, [[0, 0, OPENING.w, OPENING.h, OPENING.r]]));
  for (const [x, y] of CORNERS) { put("bezel", "steel", disc(x, y, .052, .066, .03)); put("bezel", "deep", slab([x, y, .06, .012, .004], .0815, .004, .001)); }

  await breathe();
  const parts = Object.fromEntries(PARTS.map((name) => [name, new Group()])) as Record<PartName, Group>;
  const geometries: BufferGeometry[] = [];
  for (const [id, pieces] of pile) {
    const [part, mat] = id.split("/") as [PartName, Mat];
    const geometry = mergeGeometries(pieces)!;
    pieces.forEach((piece) => piece.dispose());
    geometries.push(geometry);
    const mesh = new Mesh(geometry, m[mat]);
    mesh.castShadow = mat !== "glass" && mat !== "etch" && mat !== "groove";
    mesh.receiveShadow = mat !== "glass";
    if (part === "glass") mesh.renderOrder = 2;
    parts[part].add(mesh);
    await breathe();
  }
  const dispose = () => { geometries.forEach((g) => g.dispose()); (Object.values(m) as Material[]).forEach((x) => x.dispose()); lines.dispose(); };
  return { parts, dispose };
}

export const colour = (hex: string, times = 1) => new Color(hex).multiplyScalar(times);
