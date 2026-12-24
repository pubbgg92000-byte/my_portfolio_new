// Lengthen the strides of a captured walk: node scripts/stretch-walk.mjs <in.glb> <out.glb> <factor>
// Swings the legs (and, less, the arms) further about their average pose, then moves the pelvis so the lowest foot stays
// where the capture had it. Prints the new metres per cycle for STRIDE in components/world/people-assets.ts.
import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { dedup, meshopt, prune, resample } from "@gltf-transform/functions";
import { MeshoptDecoder, MeshoptEncoder } from "meshoptimizer";
import { Matrix4, Quaternion, Vector3 } from "three";

const [input, output, factor] = process.argv.slice(2);
await MeshoptEncoder.ready; await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ "meshopt.encoder": MeshoptEncoder, "meshopt.decoder": MeshoptDecoder });
const doc = await io.read(input), root = doc.getRoot(), walk = root.listAnimations().find((a) => a.getName() === "Walk");
const N = 48, k = Number(factor);
const channels = walk.listChannels().map((c) => {
  const s = c.getSampler(), t = [...s.getInput().getArray()], out = s.getOutput();
  return { c, node: c.getTargetNode(), path: c.getTargetPath(), t, key: (i) => out.getElement(i, []) };
});
const end = Math.max(...channels.map((c) => c.t.at(-1)));
const at = (ch, time) => {
  let i = ch.t.findIndex((v) => v >= time); if (i < 0) i = ch.t.length - 1;
  if (i === 0) return ch.key(0);
  const f = (time - ch.t[i - 1]) / (ch.t[i] - ch.t[i - 1]), a = ch.key(i - 1), b = ch.key(i);
  if (ch.path !== "rotation") return a.map((v, j) => v + (b[j] - v) * f);
  return new Quaternion(...a).slerp(new Quaternion(...b), f).toArray();
};
const frames = channels.map((ch) => Array.from({ length: N + 1 }, (_, i) => at(ch, i / N * end)));
const nodes = root.listNodes(), parents = new Map(nodes.flatMap((n) => n.listChildren().map((c) => [c, n])));
const find = (name) => nodes.find((n) => n.getName().replace(/[ .]/g, "_") === name || n.getName() === name);
function world(name, i) {
  const m = new Matrix4();
  for (let n = find(name); n; n = parents.get(n)) {
    const get = (path, base) => { const c = channels.findIndex((ch) => ch.node === n && ch.path === path); return c < 0 ? base : frames[c][i]; };
    m.premultiply(new Matrix4().compose(new Vector3(...get("translation", n.getTranslation())), new Quaternion(...get("rotation", n.getRotation())), new Vector3(...n.getScale())));
  }
  return m;
}
const place = (name, i) => new Vector3().setFromMatrixPosition(world(name, i));
const lowest = (i) => Math.min(...["L", "R"].flatMap((s) => [place(`Bip01_${s}_Toe0`, i).y, place(`Bip01_${s}_Foot`, i).y - .06]));
/** Metres per cycle, from how fast the planted foot passes under the body. */
function stride() {
  let sum = 0, n = 0;
  for (let i = 0; i < N; i++) for (const s of ["L", "R"]) {
    const a = place(`Bip01_${s}_Foot`, i), b = place(`Bip01_${s}_Foot`, i + 1), o = place(`Bip01_${s === "L" ? "R" : "L"}_Foot`, i);
    if (a.y < o.y - .02) { sum += a.z - b.z; n++; }
  }
  return sum / n * N;
}
const before = Array.from({ length: N + 1 }, (_, i) => lowest(i)), was = stride();
channels.forEach((ch, c) => {
  const name = ch.node.getName(), amount = /Thigh|Calf|Foot|Toe0/.test(name) ? k : /UpperArm|Forearm/.test(name) ? 1 + (k - 1) * .6 : 1;
  if (ch.path !== "rotation" || amount === 1) return;
  const first = new Quaternion(...frames[c][0]), mean = [0, 0, 0, 0];
  for (const f of frames[c].slice(0, N)) { const q = new Quaternion(...f), s = Math.sign(q.dot(first)) || 1; q.toArray().forEach((v, j) => { mean[j] += v * s; }); }
  const m = new Quaternion(...mean).normalize(), inv = m.clone().invert();
  frames[c] = frames[c].map((f) => {
    const d = inv.clone().multiply(new Quaternion(...f)); if (d.w < 0) d.set(-d.x, -d.y, -d.z, -d.w);
    const angle = 2 * Math.acos(Math.min(1, d.w)), axis = new Vector3(d.x, d.y, d.z); if (axis.length() < 1e-6) return f;
    return m.clone().multiply(new Quaternion().setFromAxisAngle(axis.normalize(), angle * amount)).normalize().toArray();
  });
});
const hips = channels.findIndex((ch) => /Pelvis$/.test(ch.node.getName()) && ch.path === "translation");
const up = new Matrix4(); { let n = parents.get(channels[hips].node); for (; n; n = parents.get(n)) up.premultiply(new Matrix4().compose(new Vector3(...n.getTranslation()), new Quaternion(...n.getRotation()), new Vector3(...n.getScale()))); }
const inverse = up.invert();
const lift = before.map((v, i) => v - lowest(i));
frames[hips] = frames[hips].map((p, i) => {
  const w = lift[i], o = new Vector3(0, 0, 0).applyMatrix4(inverse), d = new Vector3(0, w, 0).applyMatrix4(inverse).sub(o);
  return [p[0] + d.x, p[1] + d.y, p[2] + d.z];
});
const buffer = root.listBuffers()[0], times = doc.createAccessor().setType("SCALAR").setArray(new Float32Array(Array.from({ length: N + 1 }, (_, i) => i / N * end))).setBuffer(buffer);
channels.forEach((ch, c) => {
  const s = doc.createAnimationSampler().setInput(times).setOutput(doc.createAccessor().setType(ch.path === "rotation" ? "VEC4" : "VEC3").setArray(new Float32Array(frames[c].flat())).setBuffer(buffer)).setInterpolation("LINEAR");
  walk.addSampler(s); ch.c.setSampler(s);
});
for (const s of walk.listSamplers()) if (!walk.listChannels().some((c) => c.getSampler() === s)) { walk.removeSampler(s); s.dispose(); }
const now = stride();
console.log(`measured ${was.toFixed(3)} -> ${now.toFixed(3)} m per cycle (x${(now / was).toFixed(3)}); pelvis moved ${Math.min(...lift).toFixed(3)}..${Math.max(...lift).toFixed(3)} m`);
await doc.transform(resample({ tolerance: .0015 }), prune({ keepLeaves: true }), dedup(), meshopt({ encoder: MeshoptEncoder, level: "medium" }));
await io.write(output, doc);
