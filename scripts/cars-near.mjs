// Cuts the level of detail for the cars that pass close by from the full models: node scripts/cars-near.mjs
// public/models/vehicles/<id>-v1.glb -> <id>-near-v1.glb. The inside loses most, since it is seen through tinted glass.
import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { dedup, meshopt, prune, simplifyPrimitive, weldPrimitive } from "@gltf-transform/functions";
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from "meshoptimizer";

/** Share of the triangles to keep, and how far a surface may move (as a share of the part's own size). Wheels turn: they lose more than the body. */
const WHEEL = { TRIM: [.28, .03], METAL: [.35, .03] };
const KEEP = { PAINT: [.55, .002], TRIM: [.6, .002], METAL: [.6, .003], INTERIOR: [.22, .03], GLASS: [.8, .002], LAMP_HEAD: [1, 0], LAMP_TAIL: [1, 0] };
await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready, MeshoptSimplifier.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ "meshopt.decoder": MeshoptDecoder, "meshopt.encoder": MeshoptEncoder });
for (const id of ["ev-coupe-suv", "grand-tourer", "saloon", "roadster"]) {
  const doc = await io.read(`public/models/vehicles/${id}-v1.glb`), count = {};
  const wheels = new Set();
  for (const node of doc.getRoot().listNodes()) if (/^wheel_/.test(node.getName())) node.traverse((n) => { if (n.getMesh()) wheels.add(n.getMesh()); });
  for (const mesh of doc.getRoot().listMeshes()) for (const p of mesh.listPrimitives()) {
    const name = p.getMaterial()?.getName(), [ratio, error] = (wheels.has(mesh) && WHEEL[name]) || KEEP[name] || [1, 0], before = p.getIndices().getCount() / 3;
    if (ratio < 1) { weldPrimitive(p); simplifyPrimitive(p, { simplifier: MeshoptSimplifier, ratio, error, lockBorder: false }); }
    const now = count[name] ??= [0, 0]; now[0] += before; now[1] += p.getIndices().getCount() / 3;
  }
  await doc.transform(prune(), dedup(), meshopt({ encoder: MeshoptEncoder, level: "high" }));
  const out = `public/models/vehicles/${id}-near-v1.glb`; await io.write(out, doc);
  console.log(id, Object.values(count).reduce((n, [, b]) => n + b, 0), JSON.stringify(count));
}
