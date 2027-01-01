import {
  BoxGeometry, BufferAttribute, BufferGeometry, Color, CylinderGeometry, Group, IcosahedronGeometry, InstancedBufferAttribute, InstancedMesh, LinearFilter,
  LinearMipmapLinearFilter, Matrix4, Mesh, Object3D, PlaneGeometry, Points, Quaternion, SRGBColorSpace, Texture, Vector3, Vector4, type Material,
} from "three";
import { mergeGeometries, mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { cables, facades, glows, signs, slats, solid, type Light } from "./light";
import { boardAt, BRIDGE_END, CITY_END, GANTRIES, HALF_ROAD, heading, LAMP_GAP, onRoad, PAVEMENT, ROAD_END, SHOP, smooth, STOPS } from "./route";

export type Picture = { src: string; width: number; height: number };
export const WATER = -9;
const BOARD_W = 14.4;

/** The same city on every visit. */
const random = (seed: number) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const dummy = new Object3D(), tone = new Color();

export type Box = { x: number; y: number; z: number; w: number; h: number; d: number; turn?: number; color: number; tilt?: number };
/** Many boxes in one draw call. `y` is the underside. */
function boxes(list: readonly Box[], material: Material) {
  const mesh = new InstancedMesh(new BoxGeometry(1, 1, 1).translate(0, .5, 0), material, list.length);
  list.forEach(({ x, y, z, w, h, d, turn = 0, color, tilt = 0 }, i) => {
    dummy.position.set(x, y, z); dummy.rotation.set(0, turn, tilt); dummy.scale.set(w, h, d); dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix); mesh.setColorAt(i, tone.setHex(color));
  });
  mesh.computeBoundingSphere();
  return mesh;
}
const tint = (geometry: BufferGeometry, color: number) => {
  const plain = geometry.index ? geometry.toNonIndexed() : geometry, { r, g, b } = tone.setHex(color), count = plain.attributes.position.count, values = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) values.set([r, g, b], i * 3);
  plain.setAttribute("tint", new BufferAttribute(values, 3)); plain.deleteAttribute("uv");
  return plain;
};
const block = (w: number, h: number, d: number, x: number, y: number, z: number, color: number) => tint(new BoxGeometry(w, h, d).translate(x, y, z), color);

/** A strip along the road between two offsets. `along` carries offset and distance for the markings. */
export function ribbon(from: number, to: number, a: number, b: number, y = 0, flat = false) {
  const rows = Math.ceil((to - from) / 4), columns = 1, position: number[] = [], along: number[] = [], normal: number[] = [], index: number[] = [];
  for (let i = 0; i <= rows; i++) for (let j = 0; j <= columns; j++) {
    const z = from + (to - from) * i / rows, d = a + (b - a) * j / columns, [x, at] = onRoad(z, d);
    if (flat) { position.push(x, -at, 0); normal.push(0, 0, 1); } else { position.push(x, y, at); normal.push(0, 1, 0); }
    along.push(d, z);
    if (i < rows && j < columns) { const k = i * (columns + 1) + j; index.push(k, k + columns + 1, k + 1, k + 1, k + columns + 1, k + columns + 2); }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(new Float32Array(position), 3));
  geometry.setAttribute("normal", new BufferAttribute(new Float32Array(normal), 3));
  geometry.setAttribute("along", new BufferAttribute(new Float32Array(along), 2));
  geometry.setIndex(flat ? index : index);
  return geometry;
}

/** An auto-rickshaw: yellow body, black hood, three wheels. Its nose points forward. */
export function autoRickshaw() {
  const yellow = 0xe9b10a, black = 0x0c0d0e, green = 0x1c6b3a, wheel = (x: number, z: number) => tint(new CylinderGeometry(.2, .2, .12, 14).rotateZ(Math.PI / 2).translate(x, .2, z), black);
  const nose = new CylinderGeometry(.16, .5, .95, 12, 1).scale(1, 1, .72).rotateX(-.22).translate(0, .78, 1.02);
  const hood = new CylinderGeometry(.66, .7, 1.75, 16, 1, false, Math.PI / 2, Math.PI).rotateX(Math.PI / 2).rotateY(Math.PI).scale(1, .5, 1).translate(0, 1.42, -.22);
  return mergeGeometries([
    tint(nose, yellow), tint(hood.toNonIndexed(), black), block(1.3, .5, 1.15, 0, .58, -.72, yellow), block(1.32, .09, 2.1, 0, .32, -.2, green), block(1.24, .62, .1, 0, 1.1, -1.24, black),
    block(.05, .85, .05, .6, 1.05, .55, black), block(.05, .85, .05, -.6, 1.05, .55, black), block(1.02, .5, .03, 0, 1.33, .74, 0x20303a), block(1.05, .32, .4, 0, .92, -.75, 0x4a1712), block(.5, .3, .34, 0, .82, .12, 0x15171a),
    block(.34, .1, .4, 0, .48, 1.28, yellow), wheel(0, 1.28), wheel(.55, -.8), wheel(-.55, -.8), block(.12, .1, .04, .52, .62, -1.31, 0xff2a16), block(.12, .1, .04, -.52, .62, -1.31, 0xff2a16),
  ]);
}

/** A ball whose faces share their corners, so it can be pushed into shape and still look smooth. */
const round = (radius: number, detail: number) => { const ball: BufferGeometry = new IcosahedronGeometry(radius, detail); ball.deleteAttribute("uv"); ball.deleteAttribute("normal"); const whole = mergeVertices(ball); whole.computeVertexNormals(); return whole; };

const loadTexture = async (src: string) => {
  const blob = await (await fetch(src)).blob(), bitmap = await createImageBitmap(blob, { imageOrientation: "flipY", colorSpaceConversion: "none" });
  const map = new Texture(bitmap as unknown as HTMLImageElement);
  map.flipY = false; map.colorSpace = SRGBColorSpace; map.minFilter = LinearMipmapLinearFilter; map.magFilter = LinearFilter; map.generateMipmaps = true; map.anisotropy = 8; map.needsUpdate = true;
  return map;
};

export type Board = { show(i: number, now?: boolean): void; step(seconds: number): boolean; load(): Promise<void>; at: Vector3; facing: Vector3; width: number; height: number; count: number };

function makeBoard(stop: (typeof STOPS)[number], pictures: readonly Picture[], light: Light, steel: Material, lampSpots: number[][]): { group: Group; board: Board } {
  const { z, d } = boardAt(stop), [x, zz] = onRoad(z, d), h = Math.min(9, Math.max(7.1, BOARD_W * pictures[0].height / pictures[0].width)), base = 4.6;
  const group = new Group();
  group.position.set(x, 0, zz); group.rotation.y = heading(z) + Math.PI + stop.side * .72;
  const parts: Box[] = [
    { x: 0, y: base - .28, z: -.32, w: BOARD_W + .56, h: h + .56, d: .5, color: 0x1b1e21 },
    ...[-4.6, 4.6].map((at) => ({ x: at, y: 0, z: -.62, w: .55, h: base + h * .8, d: .55, color: 0x3b4044 })),
    ...[-4.6, 4.6].map((at) => ({ x: at, y: 0, z: -.62, w: 1.5, h: .5, d: 1.5, color: 0x77726a })),
    { x: 0, y: base - .75, z: .5, w: BOARD_W + .4, h: .1, d: 1.1, color: 0x33383c },
    ...[-5.2, -1.75, 1.75, 5.2].map((at) => ({ x: at, y: base - .5, z: 1.3, w: .5, h: .22, d: .3, color: 0x15171a })),
  ];
  group.add(boxes(parts, steel));
  const uniforms = { uOld: { value: null as Texture | null }, uNew: { value: null as Texture | null }, uFitOld: { value: new Vector4(1, 1, 0, 0) }, uFitNew: { value: new Vector4(1, 1, 0, 0) }, uTurnTo: { value: 0 }, uOn: { value: 0 } };
  const face = new Mesh(new PlaneGeometry(BOARD_W, h), slats(light, uniforms));
  face.position.set(0, base + h / 2, 0); face.visible = false;
  group.add(face); group.updateMatrixWorld();
  for (const at of [-5.2, -1.75, 1.75, 5.2]) { const p = group.localToWorld(new Vector3(at, base - .2, 1.3)); lampSpots.push([p.x, p.y, p.z, 1.6, 1, .8, .55]); }
  const maps: (Texture | null)[] = pictures.map(() => null);
  /** Fills the board: wide pictures lose their sides, tall ones their lower part. */
  const fit = (i: number, into: Vector4) => { const have = pictures[i].width / pictures[i].height, want = BOARD_W / h; if (have > want) { const w = want / have; into.set(w, 1, (1 - w) / 2, 0); } else { const v = have / want; into.set(1, v, 0, 1 - v); } };
  let shown = 0, turning = false, loading: Promise<void> | null = null;
  const board: Board = {
    at: new Vector3(x, base + h / 2, zz), facing: new Vector3(Math.sin(group.rotation.y), 0, Math.cos(group.rotation.y)), width: BOARD_W, height: h, count: pictures.length,
    load: () => loading ??= Promise.all(pictures.map(async ({ src }, i) => { maps[i] = await loadTexture(src).catch(() => null); })).then(() => undefined),
    show(i, now = false) {
      if (!maps[i] || (i === shown && face.visible)) return;
      // The first picture to arrive is simply there; later ones turn in.
      if (!face.visible) { uniforms.uOld.value = uniforms.uNew.value = maps[i]; fit(i, uniforms.uFitOld.value); fit(i, uniforms.uFitNew.value); face.visible = true; shown = i; return; }
      if (turning) { uniforms.uOld.value = uniforms.uNew.value; uniforms.uFitOld.value.copy(uniforms.uFitNew.value); }
      uniforms.uNew.value = maps[i]; fit(i, uniforms.uFitNew.value); uniforms.uTurnTo.value = now ? 1 : 0; turning = true; shown = i;
    },
    step(seconds) {
      const on = uniforms.uOn;
      if (face.visible && on.value < .86) on.value = Math.min(.86, on.value + seconds * 1.6);
      if (!turning) return on.value < .86;
      uniforms.uTurnTo.value = Math.min(1, uniforms.uTurnTo.value + seconds / 1.15);
      if (uniforms.uTurnTo.value >= 1) { turning = false; uniforms.uOld.value = uniforms.uNew.value; uniforms.uFitOld.value.copy(uniforms.uFitNew.value); uniforms.uTurnTo.value = 0; }
      return true;
    },
  };
  return { group, board };
}

export async function buildCity(light: Light, sets: readonly (readonly Picture[])[], breathe: () => Promise<void>) {
  const world = new Group(), r = random(20270101), steel = solid(light), stone = solid(light, { rough: .8 }), paint = solid(light, { vertexColors: true });
  const lampSpots: number[][] = [], props: Box[] = [], near = (z: number, d: number) => { const [x, at] = onRoad(z, d); return { x, z: at, turn: heading(z) }; };
  const stops = STOPS.filter(({ kind }) => kind === "board");
  /** Keeps the view between car and hoarding free. */
  const shopFree = (z: number, side: number, room: number) => side < 0 || Math.abs(z - SHOP.z) > SHOP.width / 2 + room;
  const clear = (z: number, side: number, room = 0) => shopFree(z, side, room) && !stops.some((stop) => stop.side === side && z > stop.z - 8 - room && z < stop.z + 30 + room);
  const seen = (z: number, side: number) => (side < 0 ? z < 250 || z > 282 : z < 258 || z > 302) && !stops.some((stop) => (stop.side === side && z > stop.z - 26 && z < stop.z + 34) || (stop.side !== side && z > stop.z - 22 && z < stop.z + 5));

  // Ground, pavements, kerbs
  const ground = boxes([{ x: 0, y: -2.06, z: 1240, w: 2600, h: 2, d: 2008, color: 0x6b5a48 }, { x: 0, y: -2.03, z: 1720, w: 2600, h: 2, d: 1240, color: 0x5d6b35 }, { x: 0, y: WATER - 1, z: 238, w: 2600, h: -WATER + .94, d: 3, color: 0x6b6256 }], solid(light, { rough: .5 }));
  world.add(ground);
  for (const side of [1, -1]) {
    const walk = new Mesh(ribbon(BRIDGE_END, CITY_END, side > 0 ? HALF_ROAD : -HALF_ROAD - PAVEMENT, side > 0 ? HALF_ROAD + PAVEMENT : -HALF_ROAD, .17), solid(light, { rough: .4 }));
    walk.material.fragmentShader = walk.material.fragmentShader.replace("vec3 n = normalize(vN), c = vC;", "vec3 n = vec3(0., 1., 0.), c = vec3(.2, .19, .18) * (.8 + .2 * step(.06, fract(vP.z * .8)) * step(.06, fract((vP.x - centre(vP.z)) * .8)));");
    world.add(walk);
    for (let z = BRIDGE_END, i = 0; z < CITY_END; z += 1.5, i++) { const at = near(z + .75, side * (HALF_ROAD + .12)); props.push({ ...at, y: 0, w: .26, h: .2, d: 1.52, color: i % 2 ? 0xd8d2c0 : 0x17191b }); }
  }
  await breathe();

  // The bridge
  const rail: Box[] = [], cableSpots: [Vector3, Vector3][] = [];
  for (const side of [1, -1]) {
    for (let z = -110; z < BRIDGE_END; z += 6) rail.push({ x: side * 7.7, y: 0, z: z + 3, w: .45, h: .62, d: 6, color: 0x8b8a84 }, { x: side * 7.7, y: .95, z: z + 3, w: .1, h: .1, d: 6, color: 0xb9bdbf }, { x: side * 7.7, y: .6, z, w: .1, h: .4, d: .1, color: 0xb9bdbf });
    rail.push({ x: side * 8.8, y: -2.1, z: 62, w: 1.8, h: 2, d: 348, color: 0x6f7478 });
  }
  rail.push({ x: 0, y: -1.7, z: 62, w: 16, h: 1.5, d: 348, color: 0x4d5256 });
  const pylon: Box[] = [];
  for (const z of [78, 190]) {
    const top = 52;
    for (const side of [1, -1]) {
      pylon.push({ x: side * 11.6, y: WATER, z, w: 2.6, h: top - WATER + .5, d: 4, color: 0xb8b3a8, tilt: side * .125 });
      for (let k = 0; k < 13; k++) for (const way of [1, -1]) {
        const foot = z + way * (9 + k * 3.7), head = 24 + k * 2.05;
        cableSpots.push([new Vector3(side * 8.8, 0, foot), new Vector3(side * (11.6 - (head - WATER) * .125), head, z)]);
      }
    }
    pylon.push({ x: 0, y: 17, z, w: 17.6, h: 1.9, d: 2.8, color: 0xb8b3a8 }, { x: 0, y: 47, z, w: 9.6, h: 5.4, d: 3.4, color: 0xb8b3a8 });
    for (const side of [1, -1]) lampSpots.push([side * 4, 52.8, z, 5, 1, .12, .06]);
  }
  const lit = solid(light, { rough: .25 });
  lit.fragmentShader = lit.fragmentShader.replace("gl_FragColor", "lit += c * mix(vec3(1., .5, .16), vec3(.1, .62, .66), smoothstep(2., 46., vP.y)) * (.5 + .9 * exp(-max(vP.y, 0.) * .06)) * uNight * (.35 + .65 * max(-n.z, abs(n.x) * .7)); gl_FragColor");
  world.add(boxes(rail, steel), boxes(pylon, lit));
  const rope = new InstancedMesh(new CylinderGeometry(.075, .075, 1, 6, 6, true).translate(0, .5, 0), cables(light), cableSpots.length), up = new Vector3(0, 1, 0), turn = new Quaternion(), matrix = new Matrix4();
  cableSpots.forEach(([a, b], i) => { const way = b.clone().sub(a), length = way.length(); turn.setFromUnitVectors(up, way.normalize()); rope.setMatrixAt(i, matrix.compose(a, turn, new Vector3(1, length, 1))); });
  rope.computeBoundingSphere(); world.add(rope);
  await breathe();

  /** Just before an overhead sign: nothing tall or bright may stand in front of its words. */
  const beforeSign = (z: number, from: number) => GANTRIES.some((sign) => sign.z - z > 0 && sign.z - z < from);

  // Lamps
  for (let z = -98; z < CITY_END; z += LAMP_GAP) for (const side of [1, -1]) {
    const foot = near(z, side * (z < BRIDGE_END ? 8.3 : 8)), head = near(z, side * 6.6);
    // One lamp less where the headline stands, and none in front of a hoarding or an overhead sign
    if (beforeSign(z, 24) || (z === 42 && side > 0) || (z > BRIDGE_END && !seen(z, side))) continue;
    lampSpots.push([head.x, 7.35, head.z, 3.4, 1, .6, .26]);
    props.push({ ...foot, y: 0, w: .16, h: 7.6, d: .16, color: 0x3a4045 }, { ...near(z, side * 7.4), y: 7.5, w: 1.9, h: .09, d: .09, color: 0x3a4045 }, { ...head, y: 7.35, w: .8, h: .12, d: .3, color: 0x202427 }, { ...foot, y: 0, w: .4, h: .7, d: .4, color: 0x2a2e31 });
  }

  // Houses along the street, and glass towers behind them
  type House = Box & { seed: number; street: number };
  const houses: House[] = [], ledges: Box[] = [], plates: { x: number; y: number; z: number; turn: number; w: number; h: number; cell: number }[] = [], tanks: Vector3[] = [];
  const walls = [0xb98f63, 0x9c6b57, 0x7d8f86, 0xc2b28f, 0x8a7a94, 0xb7a9a0, 0x5f7f8c, 0xad7a4e, 0x93998f];
  let plate = 0;
  for (const side of [1, -1]) for (let z = 262; z < CITY_END - 30;) {
    const w = 11 + r() * 9, middle = z + w / 2;
    z += w + (r() < .16 ? 4 : .5);
    if (!clear(middle, side, w / 2)) continue;
    const h = 3.7 + 3.5 * Math.floor(2 + r() * 4.6), depth = 13 + r() * 5, at = near(middle, side * (HALF_ROAD + PAVEMENT + .3 + depth / 2)), color = walls[Math.floor(r() * walls.length)];
    houses.push({ ...at, y: 0, w: depth, h, d: w, color, seed: r(), street: 1 });
    for (let y = 3.7; y < h + 1; y += 3.5) ledges.push({ ...near(middle, side * (HALF_ROAD + PAVEMENT + .3 + (y > h - 1 ? depth / 2 : .1))), y: y - .18, w: y > h - 1 ? depth + .7 : 1.5, h: y > h - 1 ? .8 : .16, d: w + .2, color: 0xa79c8b });
    if (r() < .75) for (let y = 3.7; y < h - 3; y += 3.5) ledges.push({ ...near(middle, side * (HALF_ROAD + PAVEMENT - .42)), y, w: .05, h: .85, d: w * .92, color: 0x4a4a48 });
    if (r() < .8) tanks.push(new Vector3(at.x + (r() - .5) * 5, h + .6, at.z + (r() - .5) * w * .5));
    for (let k = 0, many = w > 15 ? 2 : 1; k < many; k++) { const p = near(middle + (many > 1 ? (k - .5) * w / 2 : 0), side * (HALF_ROAD + PAVEMENT - .55)); plates.push({ x: p.x, y: 3.95, z: p.z, turn: p.turn - side * Math.PI / 2, w: Math.min(7.4, w / many * .8), h: Math.min(1.85, w / many * .2), cell: plate++ % 16 }); }
    // A small sign that sticks out over the pavement, readable from the road
    if (r() < .6) { const p = near(z - w * .1, side * (HALF_ROAD + PAVEMENT - 1.3)); plates.push({ x: p.x, y: 6.2 + r() * 2, z: p.z, turn: p.turn + Math.PI, w: 2.9, h: .72, cell: plate++ % 16 }); }
  }
  // The grocery: a lit front, a wide sign, an awning and crates on the pavement
  const front = HALF_ROAD + PAVEMENT + .3, shopAt = near(SHOP.z, front + 7);
  houses.push({ ...shopAt, y: 0, w: 14, h: 10.7, d: SHOP.width, color: 0xd9b46a, seed: .137, street: 1 });
  ledges.push({ ...near(SHOP.z, front + 7), y: 10.5, w: 14.8, h: .9, d: SHOP.width + .5, color: 0xb0a48f }, { ...near(SHOP.z, front + .1), y: 7, w: 1.6, h: .18, d: SHOP.width + .2, color: 0xb0a48f });
  const shopSign = near(SHOP.z, front - .5);
  plates.push({ x: shopSign.x, y: 3.98, z: shopSign.z, turn: shopSign.turn - Math.PI / 2, w: 11.4, h: 2.85, cell: 1 });
  for (let k = 0; k < 14; k++) ledges.push({ ...near(SHOP.z - 9.1 + k * 1.4, front - 1.15), y: 3.35, w: 2.5, h: .07, d: 1.4, tilt: -.24, color: k % 2 ? 0xf2e7cf : 0xc23f1b });
  const fruit: { x: number; y: number; z: number; s: number; color: number }[] = [], colors = [0xd8371f, 0xf0a020, 0x5f9a2e, 0xe9d24a, 0x8a3f6b, 0xe8792a, 0x3f7f38];
  for (let k = 0; k < 11; k++) for (const [row, y] of [[0, .17], [1, .72]] as const) {
    const z = SHOP.z - 7.6 + k * 1.52, d = front - 1.75 + row * .8, color = colors[(k * 3 + row * 2) % colors.length];
    if (k === 5) continue;
    ledges.push({ ...near(z, d), y: y + .12, w: .78, h: .36, d: 1.34, color: 0x9a6b3c });
    for (let i = 0; i < 15; i++) { const p = near(z - .5 + (i % 5) * .25, d - .24 + Math.floor(i / 5) * .24); fruit.push({ x: p.x, y: y + .5 + r() * .05, z: p.z, s: .13 + r() * .025, color }); }
  }
  const glassy = [0x24323d, 0x2b3540, 0x1d2b30, 0x33383e, 0x27303c];
  for (let i = 0; i < 230; i++) {
    const z = 330 + r() * 980, side = r() < .5 ? 1 : -1, d = side * (46 + r() ** 1.4 * 420), w = 18 + r() * 22, depth = 18 + r() * 18, [x, at] = onRoad(Math.min(z, CITY_END - 10), d);
    if (z > CITY_END - 130 && Math.abs(d) < 60 + (z - CITY_END + 130) * .75) continue;
    const tall = (38 + r() ** 2 * 118) * (1 - .5 * smooth(180, 460, Math.abs(d))) * (z > CITY_END - 110 ? .6 : 1);
    houses.push({ x, y: 0, z: at + Math.max(0, z - CITY_END + 10), w, h: tall, d: depth, turn: (r() - .5) * .8, color: glassy[Math.floor(r() * glassy.length)], seed: r(), street: 0 });
    if (tall > 95) lampSpots.push([x, tall + 2, at + Math.max(0, z - CITY_END + 10), 5, 1, .1, .06]);
  }
  const city = boxes(houses, facades(light)), sizes = new Float32Array(houses.length * 3), looks = new Float32Array(houses.length * 2);
  houses.forEach(({ w, h, d, seed, street }, i) => { sizes.set([w, h, d], i * 3); looks.set([seed, street], i * 2); });
  city.geometry.setAttribute("aSize", new InstancedBufferAttribute(sizes, 3)); city.geometry.setAttribute("aLook", new InstancedBufferAttribute(looks, 2));
  world.add(city, boxes(ledges, steel));
  await breathe();

  const tankMesh = new InstancedMesh(mergeGeometries([new CylinderGeometry(.85, .9, 1.5, 14).translate(0, 1.1, 0), new CylinderGeometry(.3, .85, .32, 14).translate(0, 2, 0)]), steel, tanks.length);
  tanks.forEach((p, i) => { tankMesh.setMatrixAt(i, matrix.makeTranslation(p.x, p.y, p.z)); tankMesh.setColorAt(i, tone.setHex(0x14161a)); });
  world.add(tankMesh);

  // Signs
  const [shops, roads] = await Promise.all([loadTexture("/images/site/drive-shops-v1.webp"), loadTexture("/images/site/drive-boards-v2.webp")]);
  const shopSigns = new InstancedMesh(new PlaneGeometry(1, 1), signs(light, { uMap: { value: shops }, uOn: { value: .9 } }), plates.length), cells = new Float32Array(plates.length * 4);
  plates.forEach(({ x, y, z, turn: at, w, h, cell }, i) => {
    dummy.position.set(x, y + h / 2, z); dummy.rotation.set(0, at, 0); dummy.scale.set(w, h, 1); dummy.updateMatrix(); shopSigns.setMatrixAt(i, dummy.matrix);
    cells.set([(cell % 2) / 2 + .002, 1 - (Math.floor(cell / 2) + 1) / 8 + .002, .496, .121], i * 4);
  });
  shopSigns.geometry.setAttribute("cell", new InstancedBufferAttribute(cells, 4)); world.add(shopSigns);
  for (const { row, z } of GANTRIES) {
    const at = near(z, 0), w = 16.8, h = 2.65, panel = new PlaneGeometry(w, h), cell = new Float32Array(16);
    for (let i = 0; i < 4; i++) cell.set([0, 1 - (row * 352 + 320) / 1024, 1, 320 / 1024], i * 4);
    panel.setAttribute("cell", new BufferAttribute(cell, 4));
    const mesh = new Mesh(panel, signs(light, { uMap: { value: roads }, uOn: { value: 1.25 } }));
    mesh.position.set(at.x, 7.6, at.z - .3); mesh.rotation.y = at.turn + Math.PI; world.add(mesh);
    for (const side of [1, -1]) props.push({ ...near(z, side * 9), y: 0, w: .42, h: 9.6, d: .42, color: 0x747b80 });
    props.push({ ...near(z + .2, 0), y: 8.9, w: 18.4, h: .24, d: .24, color: 0x747b80 }, { ...near(z + .2, 0), y: 6.7, w: 18.4, h: .24, d: .24, color: 0x747b80 }, { ...near(z, 0), y: 6.22, w: w + .16, h: h + .14, d: .1, color: 0x23282b });
    for (let k = -2; k <= 2; k++) { const p = near(z - 1.1, k * 3.3); lampSpots.push([p.x, 9.3, p.z, 1, 1, .85, .6]); }
  }

  // Hoardings
  const boards = stops.map((stop, i) => { const { group, board } = makeBoard(stop, sets[i], light, steel, lampSpots); world.add(group); return board; });
  await breathe();

  // Trees
  const leaves = mergeGeometries([[0, 0, 0, 1], [.85, -.2, .3, .72], [-.75, -.1, .45, .76], [.1, .5, -.5, .7], [-.3, -.25, -.8, .7], [.35, .75, .3, .6]].map(([x, y, z, s]) => {
    const ball = round(s, 2), p = ball.attributes.position;
    for (let i = 0; i < p.count; i++) { const k = 1 + .2 * Math.sin(p.getX(i) * 9 + x * 5) * Math.sin(p.getY(i) * 8) * Math.sin(p.getZ(i) * 9 + 2); p.setXYZ(i, p.getX(i) * k, p.getY(i) * k * .82, p.getZ(i) * k); }
    ball.computeVertexNormals(); return ball.translate(x, y, z);
  }));
  const trees: { x: number; z: number; s: number; y: number }[] = [];
  for (const side of [1, -1]) for (let z = 272; z < CITY_END + 20; z += 14) { if (!seen(z, side) || r() < .3) continue; const at = near(z + 7 + r() * 3, side * (9.4 + r())); const young = beforeSign(at.z, 36) ? .5 : 1; trees.push({ x: at.x, z: at.z, s: (1.7 + r() * 1) * young, y: (4.3 + r() * 1.2) * young }); }
  for (let i = 0; i < 90; i++) { const z = CITY_END - 10 + r() * 450, side = r() < .5 ? 1 : -1, [x, at] = onRoad(z, side * (17 + r() ** 1.5 * 170)); trees.push({ x, z: at, s: 2 + r() * 2.4, y: 3.6 + r() * 1.6 }); }
  const crown = new InstancedMesh(leaves, solid(light, { rough: 1 }), trees.length);
  trees.forEach(({ x, y, z, s }, i) => { dummy.position.set(x, y + s * .4, z); dummy.rotation.set(0, r() * 6.3, 0); dummy.scale.set(s, s, s); dummy.updateMatrix(); crown.setMatrixAt(i, dummy.matrix); crown.setColorAt(i, tone.setHSL(.24 + r() * .07, .3, .13 + r() * .06)); props.push({ x, y: 0, z, w: .24, h: y, d: .24, color: 0x4a3a2c }); });
  world.add(crown);

  // Granite: stacked boulders on the lake shore and along the open road
  const rock = round(1, 5), rp = rock.attributes.position;
  for (let i = 0; i < rp.count; i++) { const x = rp.getX(i), y = rp.getY(i), z = rp.getZ(i), k = 1 + .13 * Math.sin(x * 2.7 + 1) * Math.cos(z * 2.3) + .06 * Math.sin(y * 6 + x * 4) - .05 * Math.abs(Math.sin(z * 5 + y * 3)); rp.setXYZ(i, x * k, y * k, z * k); }
  rock.computeVertexNormals();
  const rocks: number[][] = [];
  const pile = (x: number, y: number, z: number, s: number) => { const many = 3 + Math.floor(r() * 4); for (let i = 0; i < many; i++) { const a = r() * 6.3, k = s * (.5 + r() * .6); rocks.push([x + Math.cos(a) * s * 1.1, y + k * .45, z + Math.sin(a) * s * 1.1, k]); } rocks.push([x, y + s * 1.25, z, s * .78]); if (r() < .6) rocks.push([x + s * .2, y + s * 2.25, z, s * .5]); };
  for (let i = 0; i < 26; i++) { const side = i % 2 ? 1 : -1; pile(side * (20 + r() * 230), WATER, 226 + r() * 8, 2.6 + r() * 4.4); }
  for (let i = 0; i < 40; i++) { const z = CITY_END + 25 + r() * 410, side = i % 2 ? 1 : -1, [x, at] = onRoad(z, side * (15 + r() ** 1.3 * 110)); pile(x, 0, at, 1.7 + r() * 5.6); }
  const boulders = new InstancedMesh(rock, stone, rocks.length);
  rocks.forEach(([x, y, z, s], i) => { dummy.position.set(x, y, z); dummy.rotation.set((r() - .5) * .5, r() * 6.3, (r() - .5) * .5); dummy.scale.set(s * (1 + r() * .35), s * (.72 + r() * .2), s); dummy.updateMatrix(); boulders.setMatrixAt(i, dummy.matrix); boulders.setColorAt(i, tone.setHSL(.07 + r() * .03, .16 + r() * .08, .4 + r() * .1)); });
  world.add(boulders);
  const produce = new InstancedMesh(round(1, 1), steel, fruit.length);
  fruit.forEach(({ x, y, z, s, color }, i) => { produce.setMatrixAt(i, matrix.makeScale(s, s, s).setPosition(x, y, z)); produce.setColorAt(i, tone.setHex(color)); });
  produce.instanceMatrix.needsUpdate = true; world.add(produce);
  // Far hills
  const hills = new InstancedMesh(rock, solid(light, { rough: .3 }), 26);
  for (let i = 0; i < 26; i++) { const a = -1.25 + 2.5 * i / 25; dummy.position.set(Math.sin(a) * 1350, -20, 1000 + Math.cos(a) * 1050); dummy.rotation.set(0, r() * 6, 0); dummy.scale.set(170 + r() * 120, 50 + r() * 62, 120); dummy.updateMatrix(); hills.setMatrixAt(i, dummy.matrix); hills.setColorAt(i, tone.setHex(0x54564d)); }
  world.add(hills);

  // Parked autos
  const autos: Matrix4[] = [];
  for (const [z, side] of [[372, 1], [402, -1], [406.4, -1], [486, -1], [490.5, -1], [580, 1], [584.5, 1], [672, -1], [760, 1], [764.5, 1], [790, -1], [874, -1], [878.4, -1], [962, 1], [1050, -1]]) { if (!seen(z, side)) continue; const at = near(z, side * 5.9); dummy.position.set(at.x, .02, at.z); dummy.rotation.set(0, at.turn + (side < 0 ? Math.PI : 0), 0); dummy.scale.setScalar(1.12); dummy.updateMatrix(); autos.push(dummy.matrix.clone()); }
  const rick = new InstancedMesh(autoRickshaw(), paint, autos.length); autos.forEach((m, i) => rick.setMatrixAt(i, m)); world.add(rick);

  world.add(boxes(props, steel));
  // Lights of the far shore, small and many
  for (let i = 0; i < 260; i++) { const side = r() < .5 ? 1 : -1; lampSpots.push([side * (18 + r() * 520), -4 + r() * 9, 242 + r() * 60, 1.1 + r() * 1.3, 1, .5 + r() * .4, .2 + r() * .5]); }
  const dots = new BufferGeometry();
  dots.setAttribute("position", new BufferAttribute(new Float32Array(lampSpots.flatMap(([x, y, z]) => [x, y, z])), 3));
  dots.setAttribute("color", new BufferAttribute(new Float32Array(lampSpots.flatMap(([, , , , a, b, c]) => [a, b, c])), 3));
  dots.setAttribute("glow", new BufferAttribute(new Float32Array(lampSpots.flatMap(([, , , size]) => [size, 0, 0, 0])), 4));
  const glow = new Points(dots, glows(light)); glow.frustumCulled = false; world.add(glow);
  return { world, boards, glow, paint, roadEnd: ROAD_END };
}
