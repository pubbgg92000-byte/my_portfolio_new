// Writes copies of optimized models with smaller textures. A 2048 px map takes 21 MB of graphics memory however small
// the file is, so this is what keeps a tour of the island from filling a visitor's memory.
// Usage: node scripts/shrink-textures.mjs in.glb out.glb <colour px> [detail px]
//   colour px limits the visible picture, detail px the normal, roughness and occlusion maps.
import { statSync } from "node:fs";
import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { textureCompress } from "@gltf-transform/functions";
import { MeshoptDecoder, MeshoptEncoder } from "meshoptimizer";
import sharp from "sharp";

const [input, output, colour, detail = colour] = process.argv.slice(2);
if (!input || !output || !colour) { console.error("Usage: node scripts/shrink-textures.mjs in.glb out.glb <colour px> [detail px]"); process.exit(1); }
await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ "meshopt.decoder": MeshoptDecoder, "meshopt.encoder": MeshoptEncoder });
const doc = await io.read(input);
const memory = () => doc.getRoot().listTextures().reduce((sum, t) => { const [w, h] = t.getSize() ?? [0, 0]; return sum + w * h * 4 * 4 / 3 / 1048576; }, 0);
const before = memory();
const COLOUR = /^(baseColor|emissive|diffuse|specularGlossiness)/;
const shrink = (slots, size, quality) => textureCompress({ encoder: sharp, targetFormat: "webp", slots, resize: [Number(size), Number(size)], quality });
await doc.transform(shrink(COLOUR, colour, 86), shrink(/^(?!baseColor|emissive|diffuse|specularGlossiness)/, detail, 90));
await io.write(output, doc);
console.log(`${output}: textures ${before.toFixed(0)} -> ${memory().toFixed(0)} MB, file ${(statSync(input).size / 1024).toFixed(0)} -> ${(statSync(output).size / 1024).toFixed(0)} KB`);
