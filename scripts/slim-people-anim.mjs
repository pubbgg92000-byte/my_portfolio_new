// Shrink a baked people clip file: node scripts/slim-people-anim.mjs <in.glb> <out.glb>
// Keeps rotations everywhere and positions only where the capture moves them (the pelvis, and the thighs, which hang off the spine).
import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { dedup, meshopt, prune, resample } from "@gltf-transform/functions";
import { MeshoptEncoder } from "meshoptimizer";

const [input, output] = process.argv.slice(2);
await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ "meshopt.encoder": MeshoptEncoder });
const doc = await io.read(input);
const MOVES = /Pelvis|Thigh/;
for (const animation of doc.getRoot().listAnimations()) {
  for (const channel of animation.listChannels()) {
    const name = channel.getTargetNode()?.getName() ?? "";
    const path = channel.getTargetPath();
    if (name.includes("Nub") || path === "scale" || (path === "translation" && !MOVES.test(name))) {
      const sampler = channel.getSampler();
      animation.removeChannel(channel); animation.removeSampler(sampler); channel.dispose(); sampler.dispose();
    }
  }
}
await doc.transform(resample({ tolerance: .0015 }), prune({ keepLeaves: true }), dedup(), meshopt({ encoder: MeshoptEncoder, level: "medium" }));
await io.write(output, doc);
