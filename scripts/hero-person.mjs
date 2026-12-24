// Puts motion clips onto a character that shares their bone names, so Blender imports them as one animated person.
//   node scripts/hero-person.mjs <person.glb> <clips.glb> <out.glb>
// Both files must be free of meshopt compression. Next step: scripts/blender/hero-sequence.py.
import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";

const [person, clips, out] = process.argv.slice(2);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const doc = await io.read(person), motion = await io.read(clips);
const buffer = doc.getRoot().listBuffers()[0];
const bones = new Map(doc.getRoot().listNodes().map((n) => [n.getName(), n]));
const copy = (a) => doc.createAccessor().setType(a.getType()).setArray(a.getArray().slice()).setNormalized(a.getNormalized()).setBuffer(buffer);
for (const clip of motion.getRoot().listAnimations()) {
  if (!["Idle", "Talk"].includes(clip.getName())) continue;
  const made = doc.createAnimation(clip.getName());
  for (const channel of clip.listChannels()) {
    const bone = bones.get(channel.getTargetNode()?.getName()), from = channel.getSampler();
    if (!bone) continue;
    const sampler = doc.createAnimationSampler().setInput(copy(from.getInput())).setOutput(copy(from.getOutput())).setInterpolation(from.getInterpolation());
    made.addSampler(sampler).addChannel(doc.createAnimationChannel().setTargetNode(bone).setTargetPath(channel.getTargetPath()).setSampler(sampler));
  }
}
await io.write(out, doc);
