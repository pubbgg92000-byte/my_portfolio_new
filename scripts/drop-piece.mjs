/**
 * Leaves a loose piece out of a model: every triangle that lies wholly inside a box (metres, before posing). Textures and skin stay as they are.
 *   node scripts/drop-piece.mjs <in.glb> <out.glb> x0,y0,z0 x1,y1,z1 u0,v0 u1,v1
 * The second pair is the part of the texture the piece uses, so that nothing else in the box goes with it.
 */
import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { MeshoptDecoder, MeshoptEncoder } from "meshoptimizer";

const [input, output, ...corners] = process.argv.slice(2), [lo, hi, ulo, uhi] = corners.map((c) => c.split(",").map(Number));
await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ "meshopt.decoder": MeshoptDecoder, "meshopt.encoder": MeshoptEncoder });
const doc = await io.read(input), within = (v, a, b) => a.every((min, i) => v[i] >= min && v[i] <= b[i]);
for (const mesh of doc.getRoot().listMeshes()) for (const part of mesh.listPrimitives()) {
  const at = part.getAttribute("POSITION"), uv = part.getAttribute("TEXCOORD_0"), index = part.getIndices(), old = index.getArray(), kept = [];
  const inside = (i) => within(at.getElement(i, []), lo, hi) && within(uv.getElement(i, []), ulo, uhi);
  for (let i = 0; i < old.length; i += 3) if (![0, 1, 2].every((k) => inside(old[i + k]))) kept.push(old[i], old[i + 1], old[i + 2]);
  index.setArray(new old.constructor(kept));
  console.log(`${output}: ${old.length / 3} -> ${kept.length / 3} triangles`);
}
await io.write(output, doc);
