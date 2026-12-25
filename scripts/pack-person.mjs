// Finish a character from scripts/blender/people-body.py: node scripts/pack-person.mjs <in.glb> <out.glb> <colour px> <normal px>
// Children use other bone names (Bip02) than the shared clips (Bip01), so the bones are renamed here.
import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { dedup, prune, textureCompress, weld } from "@gltf-transform/functions";
import sharp from "sharp";

const [input, output, colour = "1024", normal = "512"] = process.argv.slice(2);
if (!output) throw new Error("usage: pack-person.mjs <in.glb> <out.glb> <colour px> <normal px>");
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const doc = await io.read(input), root = doc.getRoot();
for (const node of root.listNodes()) {
  if (/Footsteps/.test(node.getName())) { node.dispose(); continue; }
  node.setName(node.getName().replace(/^Bip02/, "Bip01"));
}
for (const m of root.listMaterials()) m.setAlphaMode("MASK").setAlphaCutoff(.5).setDoubleSided(true);
await doc.transform(
  weld(), dedup(), prune(),
  textureCompress({ encoder: sharp, targetFormat: "webp", slots: /baseColor/, resize: [+colour, +colour], quality: 84 }),
  textureCompress({ encoder: sharp, targetFormat: "webp", slots: /normal/, resize: [+normal, +normal], quality: 80 }),
);
await io.write(output, doc);
const p = root.listMeshes()[0].listPrimitives()[0];
console.log(output, `${p.getIndices().getCount() / 3} triangles`, `${root.listSkins()[0].listJoints().length} joints`);
