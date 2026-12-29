// The cars that stand in the back streets: node scripts/old-cars.mjs <low-poly_cars.glb> <cyberpunk_car.glb> <out folder>
// Writes old-cars-v1.glb (four nodes "old_0" to "old_3" on one material) and neon-coupe-v1.glb with its light copy for phones.
// For public/models/vehicles/parked: the folder above holds cars that drive. Metres, wheels on y = 0, nose towards +z, each car about its own middle. The downloads are primer grey: every car gets a colour of its
// own in its quarter of the texture, and the number plates are blanked.
import { join as path } from "node:path";
import { Document } from "@gltf-transform/core";
import { KHRMaterialsEmissiveStrength } from "@gltf-transform/extensions";
import { meshopt, textureCompress } from "@gltf-transform/functions";
import sharp from "sharp";
import { io, MeshoptEncoder, readPart, slim } from "./pack-parts.mjs";

const [oldFile, neonFile, out] = process.argv.slice(2);
if (!out) { console.error("Usage: node scripts/old-cars.mjs low-poly_cars.glb cyberpunk_car.glb <out folder>"); process.exit(1); }

/** Middle to the origin, wheels to the ground, and turned about: both downloads look towards -z. */
function settle(part, scale) {
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity], { at, normal } = part;
  for (let i = 0; i < at.length; i++) { lo[i % 3] = Math.min(lo[i % 3], at[i]); hi[i % 3] = Math.max(hi[i % 3], at[i]); }
  for (let i = 0; i < at.length; i += 3) {
    at[i] = -(at[i] - (lo[0] + hi[0]) / 2) * scale; at[i + 1] = (at[i + 1] - lo[1]) * scale; at[i + 2] = -(at[i + 2] - (lo[2] + hi[2]) / 2) * scale;
    normal[i] *= -1; normal[i + 2] *= -1;
  }
  console.log("size", hi.map((v, k) => +((v - lo[k]) * scale).toFixed(2)).join(" x "), "triangles", part.index.length / 3);
  return part;
}
function add(doc, name, part, material) {
  const buffer = doc.getRoot().listBuffers()[0] ?? doc.createBuffer(), scene = doc.getRoot().listScenes()[0] ?? doc.createScene(), attribute = (type, array) => doc.createAccessor().setType(type).setArray(array).setBuffer(buffer);
  const primitive = doc.createPrimitive().setMaterial(material).setIndices(attribute("SCALAR", part.index)).setAttribute("POSITION", attribute("VEC3", part.at)).setAttribute("NORMAL", attribute("VEC3", part.normal)).setAttribute("TEXCOORD_0", attribute("VEC2", part.uv));
  scene.addChild(doc.createNode(name).addChild(doc.createNode(`${name}_shape`).setMesh(doc.createMesh(name).addPrimitive(primitive))));
}
const finish = async (doc, file) => { await doc.transform(textureCompress({ encoder: sharp, targetFormat: "webp", quality: 84 }), meshopt({ encoder: MeshoptEncoder, level: "medium" })); await io.write(path(out, file), doc); };

// ---- Four old cars ----
{
  const source = (await io.read(oldFile)).getRoot(), picture = source.listMaterials()[0].getBaseColorTexture().getImage(), W = 1024, H = 512;
  const { data } = await sharp(picture).resize(W, H).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  // Wood is browner than primer and glass bluer; both stay. Quarter of the texture → its primer greys and the new paint: pick-up, sports car, hatchback with wooden sides, saloon.
  const QUARTERS = [[[[85, 90, 84]], [122, 48, 40]], [[[108, 107, 109]], [196, 199, 198]], [[[58, 58, 58], [60, 66, 60]], [186, 168, 128]], [[[62, 66, 60]], [58, 88, 112]]];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const [greys, paint] = QUARTERS[(y < H / 2 ? 0 : 2) + (x < W / 2 ? 0 : 1)], i = (y * W + x) * 3, c = [data[i], data[i + 1], data[i + 2]];
    let share = 0, shade = 1;
    for (const g of greys) { const off = Math.max(...c.map((v, k) => Math.abs(v - g[k]))), s = Math.min(1, Math.max(0, (26 - off) / 12)); if (s > share && Math.max(...c) - Math.min(...c) < 14 && c[2] - c[0] < 7) { share = s; shade = (c[0] + c[1] + c[2]) / (g[0] + g[1] + g[2]); } }
    for (let k = 0; k < 3; k++) data[i + k] = Math.min(255, Math.round(c[k] * (1 - share) + paint[k] * shade * share));
  }
  // Number plates, and a sticker on the tailgate.
  for (const [x0, y0, x1, y1, colour] of [[98, 5, 154, 16, [205, 205, 200]], [975, 68, 1001, 84, [205, 205, 200]], [283, 11, 319, 17, [112, 110, 106]], [453, 487, 462, 500, [205, 205, 200]]]) for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) for (let k = 0; k < 3; k++) data[(y * W + x) * 3 + k] = colour[k];
  const doc = new Document(); doc.getRoot().getAsset().extras = source.getAsset().extras;
  const material = doc.createMaterial("old cars").setRoughnessFactor(.42).setMetallicFactor(.15).setBaseColorTexture(doc.createTexture("colour").setMimeType("image/png").setImage(await sharp(data, { raw: { width: W, height: H, channels: 3 } }).png().toBuffer()));
  source.listNodes().filter((n) => n.getMesh()).forEach((n, i) => add(doc, `old_${i}`, settle(readPart(n.getMesh().listPrimitives()[0], n.getWorldMatrix()), .118), material));
  await finish(doc, "old-cars-v1.glb");
}
// ---- The coupé with the glowing rims ----
{
  const source = (await io.read(neonFile)).getRoot(), from = source.listMaterials()[0], node = source.listNodes().find((n) => n.getMesh());
  for (const [file, triangles, size] of [["neon-coupe-v1.glb", 8000, 1024], ["neon-coupe-lite-v1.glb", 3200, 512]]) {
    const doc = new Document(); doc.getRoot().getAsset().extras = source.getAsset().extras;
    const texture = async (name, t, px) => doc.createTexture(name).setMimeType("image/png").setImage(await sharp(t.getImage()).resize(px, px).removeAlpha().png().toBuffer());
    const material = doc.createMaterial("neon coupe").setRoughnessFactor(1).setMetallicFactor(.8).setEmissiveFactor([1, 1, 1])
      .setBaseColorTexture(await texture("colour", from.getBaseColorTexture(), size)).setEmissiveTexture(await texture("glow", from.getEmissiveTexture(), size))
      .setNormalTexture(await texture("normal", from.getNormalTexture(), size / 2)).setMetallicRoughnessTexture(await texture("finish", from.getMetallicRoughnessTexture(), size / 2));
    material.setExtension("KHR_materials_emissive_strength", doc.createExtension(KHRMaterialsEmissiveStrength).createEmissiveStrength().setEmissiveStrength(2.2));
    add(doc, "neon", settle(slim(readPart(node.getMesh().listPrimitives()[0], node.getWorldMatrix()), triangles, .02, true), .00907), material);
    await finish(doc, file);
  }
}
