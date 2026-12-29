// The transport helicopter of the aviation lawn: node scripts/helicopter.mjs <russian_transport_heli.glb> <out folder>
// Writes helicopter-v3.glb (close by) and helicopter-lite-v2.glb (phones, and the one in the air). Each is three meshes, "hull", "rotor"
// and "tail_rotor", on one material; the rotors have their hub at their own origin. The airline's name, its badge and the registration
// are painted over in the hull's texture. Metres, nose towards +z.
import { join as path } from "node:path";
import { Document } from "@gltf-transform/core";
import { meshopt, textureCompress } from "@gltf-transform/functions";
import sharp from "sharp";
import { atlas, intoTile, io, join, MeshoptEncoder, readPart, slim } from "./pack-parts.mjs";

const [input, out] = process.argv.slice(2);
if (!out) { console.error("Usage: node scripts/helicopter.mjs in.glb <out folder>"); process.exit(1); }
const source = await io.read(input), root = source.getRoot();
/** The real one's main rotor is 21.3 m across; ours is three quarters of that, which is what the helipad holds. */
const SPAN = 16;

// ---- Paint out what names an airline: boxes in a 1400 px picture of the hull's texture ----
const MARKS = [[34, 70, 68, 420], [356, 270, 394, 620], [888, 32, 966, 268], [706, 592, 788, 828]];
async function plainHull(image) {
  const size = 2048, k = size / 1400;
  const { data } = await sharp(image).resize(size, size).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const light = (i) => (data[i * 3] + data[i * 3 + 1] + data[i * 3 + 2]) / 3;
  for (const box of MARKS) {
    const [x0, y0, x1, y1] = box.map((v) => Math.round(v * k)), w = x1 - x0, h = y1 - y0, mark = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) {
      // Brighter half of the row's neighbourhood is the bare paint; letters are clearly darker than it.
      const near = []; for (let dy = -12; dy <= 12; dy += 3) for (let x = 0; x < w; x += 2) near.push(light((Math.min(size - 1, Math.max(0, y0 + y + dy))) * size + x0 + x));
      near.sort((a, b) => a - b); const paint = near[Math.floor(near.length * .75)];
      for (let x = 0; x < w; x++) if (light((y0 + y) * size + x0 + x) < paint - 14) for (let a = -4; a <= 4; a++) for (let b = -4; b <= 4; b++) { const X = x + a, Y = y + b; if (X >= 0 && Y >= 0 && X < w && Y < h) mark[Y * w + X] = 1; }
    }
    const before = Uint8Array.from(data);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      if (!mark[y * w + x]) continue;
      const sum = [0, 0, 0]; let n = 0;
      for (let reach = 14; n < 24 && reach < 90; reach += 16) for (let a = -reach; a <= reach; a += 2) for (let b = -reach; b <= reach; b += 2) {
        const X = x + a, Y = y + b; if (X < 0 || Y < 0 || X >= w || Y >= h || mark[Y * w + X]) continue;
        const i = ((y0 + Y) * size + x0 + X) * 3; for (let c = 0; c < 3; c++) sum[c] += before[i + c]; n++;
      }
      if (!n) continue;
      const i = ((y0 + y) * size + x0 + x) * 3, grain = (Math.sin(x * 12.9 + y * 78.2) * 43758.5 % 1) * 5; for (let c = 0; c < 3; c++) data[i + c] = Math.max(0, Math.min(255, sum[c] / n + grain));
    }
  }
  return sharp(data, { raw: { width: size, height: size, channels: 3 } }).png().toBuffer();
}

// ---- One atlas for the five materials ----
const TILES = { texture1: { x: 0, y: 0, w: .5, h: .5 }, texture2: { x: .5, y: 0, w: .5, h: .5 }, rotor: { x: 0, y: .5, w: .5, h: .5 }, Glass: { x: .5, y: .5, w: .25, h: .25 }, cockpit: { x: .75, y: .5, w: .25, h: .25 } };
const materials = Object.fromEntries(root.listMaterials().map((m) => [m.getName(), m]));
const hull = await plainHull(materials.texture1.getBaseColorTexture().getImage());
const tiles = (pick) => Object.entries(TILES).map(([name, t]) => ({ ...t, opaque: true, ...pick(materials[name], name) }));
const colour = tiles((m, name) => ({ image: name === "texture1" ? hull : m.getBaseColorTexture()?.getImage(), factor: name === "Glass" ? [.12, .15, .18, 1] : m.getBaseColorFactor() }));
const normal = tiles((m) => m.getNormalTexture() ? { image: m.getNormalTexture().getImage() } : { factor: [.5, .5, 1, 1] });
// Red is unused, green is roughness, blue is metalness. Bare metal without a mirror of the sky looks black, so it is held back.
const finish = tiles((m, name) => name === "Glass" ? { factor: [1, .12, .5, 1] } : { image: m.getMetallicRoughnessTexture()?.getImage(), factor: [1, m.getRoughnessFactor(), m.getMetallicFactor() * .55, 1] });

// ---- Shapes ----
const WANT = { "body_texture1_0": [2982, 1300], "Rotor_Hub_rotor_0": [4200, 2200], "rotor_q_rotor_0": [1000, 600], "landing gear.002_texture2_0": [1100, 260] };
const groups = { hull: [], rotor: [], tail_rotor: [] };
for (const node of root.listNodes()) for (const p of node.getMesh()?.listPrimitives() ?? []) {
  const name = node.getName(), kind = name.startsWith("Rotor_Hub") ? "rotor" : name.startsWith("rotor_q") ? "tail_rotor" : "hull";
  groups[kind].push({ name, part: readPart(p, node.getWorldMatrix()), tile: TILES[p.getMaterial().getName()], hub: node.getWorldTranslation() });
}
const rotor = groups.rotor[0], tail = groups.tail_rotor[0];
/** The hub: the middle of the circle that the blade tips are on, along the two axes the rotor turns in. */
function hubOf({ part: { at }, hub }, axis) {
  const [a, b] = [0, 1, 2].filter((k) => k !== axis); let [ca, cb] = [hub[a], hub[b]];
  for (let round = 0; round < 400; round++) { let far = 0, fa = 0, fb = 0; for (let i = 0; i < at.length; i += 3) { const d = Math.hypot(at[i + a] - ca, at[i + b] - cb); if (d > far) { far = d; fa = at[i + a]; fb = at[i + b]; } } ca += (fa - ca) * .02 / (1 + round * .05); cb += (fb - cb) * .02 / (1 + round * .05); }
  const c = [...hub]; c[a] = ca; c[b] = cb;
  let reach = 0; for (let i = 0; i < at.length; i += 3) reach = Math.max(reach, Math.hypot(at[i + a] - ca, at[i + b] - cb));
  return { c, reach };
}
const main = hubOf(rotor, 1), rear = hubOf(tail, 0), scale = SPAN / (main.reach * 2);
let floor = Infinity; for (const g of groups.hull) for (let i = 1; i < g.part.at.length; i += 3) floor = Math.min(floor, g.part.at[i]);
console.log("origins", rotor.hub, tail.hub, "hubs", main, rear, "scale", scale);
const place = (part, centre) => { for (let i = 0; i < part.at.length; i += 3) for (let k = 0; k < 3; k++) part.at[i + k] = (part.at[i + k] - centre[k]) * scale; return part; };
/** The light rotor loses the fine links between hub and blades: five plain arms stand in for them. Metres, about the hub. */
function addArms(mesh) {
  const at = Array.from(mesh.at), normal = Array.from(mesh.normal), uv = Array.from(mesh.uv), index = Array.from(mesh.index);
  let tip = 0, near = 0, close = Infinity;
  for (let i = 0; i < at.length; i += 3) { if (Math.hypot(at[i], at[i + 2]) > Math.hypot(at[tip], at[tip + 2])) tip = i; const d = Math.abs(Math.hypot(at[i], at[i + 2]) - .3); if (d < close) { close = d; near = i; } }
  const first = Math.atan2(at[tip + 2], at[tip]);
  for (let b = 0; b < 5; b++) {
    const a = first + b * Math.PI * 2 / 5, along = [Math.cos(a), Math.sin(a)], side = [-along[1], along[0]];
    for (const [nx, ny] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const base = at.length / 3;
      for (const [r, s] of [[.15, -1], [1.25, -1], [1.25, 1], [.15, 1]]) {
        const across = nx ? nx * .05 : s * .05, up = ny ? ny * .04 : s * .04;
        at.push(along[0] * r + side[0] * across, up, along[1] * r + side[1] * across); normal.push(side[0] * nx, ny, side[1] * nx); uv.push(mesh.uv[near / 3 * 2], mesh.uv[near / 3 * 2 + 1]);
      }
      index.push(...(nx + ny > 0 === Boolean(ny) ? [0, 2, 1, 0, 3, 2] : [0, 1, 2, 0, 2, 3]).map((i) => i + base));
    }
  }
  Object.assign(mesh, { at: Float32Array.from(at), normal: Float32Array.from(normal), uv: Float32Array.from(uv), index: Uint32Array.from(index) });
}
const origin = [0, floor, main.c[2]];

for (const [file, lite, size] of [["helicopter-v3.glb", false, 2048], ["helicopter-lite-v2.glb", true, 1024]]) {
  const doc = new Document(), buffer = doc.createBuffer(), scene = doc.createScene();
  Object.assign(doc.getRoot().getAsset(), { extras: root.getAsset().extras });
  const texture = async (name, image) => doc.createTexture(name).setImage(image).setMimeType("image/png");
  const material = doc.createMaterial("helicopter").setRoughnessFactor(1).setMetallicFactor(1)
    .setBaseColorTexture(await texture("colour", await atlas(size, colour, "#888", true)))
    .setNormalTexture(await texture("normal", await atlas(size / 2, normal, { r: 128, g: 128, b: 255, alpha: 1 })))
    .setMetallicRoughnessTexture(await texture("finish", await atlas(size / 2, finish, "#0f0")));
  let count = 0;
  for (const [kind, list] of Object.entries(groups)) {
    const centre = kind === "rotor" ? main.c : kind === "tail_rotor" ? rear.c : origin;
    const mesh = join(list.map(({ name, part, tile }) => {
      // Panes of a few triangles stay whole, or the round windows show the sky behind.
      const all = part.index.length / 3, want = WANT[name]?.[lite ? 1 : 0] ?? (all < 40 ? all : Math.ceil(all * (lite ? .3 : .85)));
      const s = slim({ ...part, at: Float32Array.from(part.at) }, want, lite && kind === "hull" ? .06 : .02, true);
      return place({ ...s, uv: intoTile(s.uv, tile) }, centre);
    }));
    if (lite && kind === "rotor") addArms(mesh);
    count += mesh.index.length / 3;
    const attribute = (type, array) => doc.createAccessor().setType(type).setArray(array).setBuffer(buffer);
    const primitive = doc.createPrimitive().setMaterial(material).setIndices(attribute("SCALAR", mesh.index))
      .setAttribute("POSITION", attribute("VEC3", mesh.at)).setAttribute("NORMAL", attribute("VEC3", mesh.normal)).setAttribute("TEXCOORD_0", attribute("VEC2", mesh.uv));
    // Compression moves the node that holds a mesh, so the hub is a node of its own above it.
    const shape = doc.createNode(`${kind}_shape`).setMesh(doc.createMesh(kind).addPrimitive(primitive));
    scene.addChild(doc.createNode(kind).addChild(shape).setTranslation(kind === "hull" ? [0, 0, 0] : centre.map((v, k) => (v - origin[k]) * scale)));
  }
  await doc.transform(textureCompress({ encoder: sharp, targetFormat: "webp", quality: 82 }), meshopt({ encoder: MeshoptEncoder, level: "medium" }));
  await io.write(path(out, file), doc);
  console.log(file, count, "triangles");
}
