// Makes a much lighter copy of an optimized model, for downloads whose split normals stop the normal simplifier
// (the helicopter went from 363k to 18k triangles this way). Normals are dropped, then rebuilt smooth.
// Usage: node scripts/simplify-model.mjs in.glb out.glb [ratio] [error] [most triangles per part]
//   node scripts/simplify-model.mjs in.glb public/models/world/helicopter-v2.glb 0.06 0.01 12000
import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { dequantize, meshopt, prune, simplify, weld } from "@gltf-transform/functions";
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from "meshoptimizer";

const [input, output, ratio = "0.1", error = "0.01", most = "Infinity"] = process.argv.slice(2);
if (!input || !output) { console.error("Usage: node scripts/simplify-model.mjs in.glb out.glb [ratio] [error] [most]"); process.exit(1); }
await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready, MeshoptSimplifier.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ "meshopt.decoder": MeshoptDecoder, "meshopt.encoder": MeshoptEncoder });
const doc = await io.read(input);
const primitives = () => doc.getRoot().listMeshes().flatMap((mesh) => mesh.listPrimitives());
const triangles = () => Math.round(primitives().reduce((n, p) => n + (p.getIndices() ?? p.getAttribute("POSITION")).getCount() / 3, 0));

/** Smooth normals, shared by every vertex at the same place so texture seams do not show. */
function rebuildNormals(primitive) {
  const at = primitive.getAttribute("POSITION").getArray(), index = primitive.getIndices().getArray();
  const key = (v) => [0, 1, 2].map((k) => at[v * 3 + k].toFixed(4)).join();
  const sums = new Map();
  for (let t = 0; t < index.length; t += 3) {
    const [a, b, c] = [index[t], index[t + 1], index[t + 2]];
    const u = [0, 1, 2].map((k) => at[b * 3 + k] - at[a * 3 + k]), w = [0, 1, 2].map((k) => at[c * 3 + k] - at[a * 3 + k]);
    const n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
    for (const v of [a, b, c]) { const sum = sums.get(key(v)) ?? [0, 0, 0]; n.forEach((x, k) => { sum[k] += x; }); sums.set(key(v), sum); }
  }
  const normals = new Float32Array(at.length);
  for (let v = 0; v < at.length / 3; v++) {
    const n = sums.get(key(v)) ?? [0, 1, 0], length = Math.hypot(...n) || 1;
    normals.set(n.map((x) => x / length), v * 3);
  }
  primitive.setAttribute("NORMAL", doc.createAccessor().setType("VEC3").setArray(normals).setBuffer(doc.getRoot().listBuffers()[0]));
}

const before = triangles();
await doc.transform(dequantize());
for (const p of primitives()) for (const name of ["NORMAL", "TANGENT"]) if (p.getAttribute(name)) p.setAttribute(name, null);
await doc.transform(weld(), simplify({ simplifier: MeshoptSimplifier, ratio: Number(ratio), error: Number(error) }));
for (const p of primitives()) {
  const index = p.getIndices();
  if (index.getCount() / 3 > Number(most)) {
    const [small] = MeshoptSimplifier.simplifySloppy(new Uint32Array(index.getArray()), new Float32Array(p.getAttribute("POSITION").getArray()), 3, null, Number(most) * 3, 1);
    index.setArray(small);
  }
  rebuildNormals(p);
}
await doc.transform(prune(), meshopt({ encoder: MeshoptEncoder, level: "medium" }));
await io.write(output, doc);
console.log(`${before} -> ${triangles()} triangles`);
