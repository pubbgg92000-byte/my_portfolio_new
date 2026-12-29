// Puts a downloaded character (Mixamo bone names, one texture per garment) on the skeleton of the island's people, so the shared
// clips, the feet, the face and the light on the skin work for them as for everybody else.
//   node scripts/refit-person.mjs <download.glb> <donor.glb> <name> <out folder>
// <donor> is a finished person of the same sex, such as public/models/people/leo-v1.glb. Writes <name>-v1.glb and <name>-lod-v1.glb.
//
// Somebody in a long dress or a saree has no legs under it: --legs=<person.glb> borrows the feet and ankles of another finished person.
// With three more words, <clip name> <clips.glb> <new clips.glb>, the download's own movement joins the shared clips under that name.
//
// How: every bone of the download gets a movement that lays it on the matching bone of the donor (turned the shortest way, stretched
// along its length), and the skin follows those movements by its own weights. Then the weights are renamed to the donor's bones, what
// clothes hide is dropped, each part is simplified and the garments share one atlas in the layout people-shade.ts expects: clothes
// and body top left, head top right, hair bottom left, eyes, teeth and glasses bottom right.
import { join as path } from "node:path";
import sharp from "sharp";
import { DoubleSide, Matrix4, Mesh, BufferGeometry, BufferAttribute, Quaternion, Raycaster, Vector3, MeshBasicMaterial } from "three";
import { MeshBVH, acceleratedRaycast } from "three-mesh-bvh";
import { dedup, prune, textureCompress } from "@gltf-transform/functions";
import { atlas, intoTile, io, join, compact, readPart, slim } from "./pack-parts.mjs";

const legsFile = process.argv.find((a) => a.startsWith("--legs="))?.slice(7);
const [input, donorFile, name, out, clipName, clipsFile, clipsOut] = process.argv.slice(2).filter((a) => !a.startsWith("--"));
if (!out) { console.error("Usage: node scripts/refit-person.mjs download.glb donor.glb <name> <out folder>"); process.exit(1); }
const source = (await io.read(input)).getRoot(), extras = source.getAsset().extras;

// ---- The two skeletons, in the pose their skins were made in ----
function skeleton(root) {
  const skin = root.listSkins()[0], inverse = skin.getInverseBindMatrices(), list = skin.listJoints();
  return list.map((joint, i) => ({ name: joint.getName(), i, at: new Vector3().setFromMatrixPosition(new Matrix4().fromArray(inverse.getElement(i, [])).invert()) }));
}
const donor = await io.read(donorFile), donorRoot = donor.getRoot();
const goal = Object.fromEntries(skeleton(donorRoot).map((b) => [b.name.replace(/^Bip01 /, ""), b]));
const bones = skeleton(source).map((b) => ({ ...b, name: b.name.replace(/_\d+$/, "") })), from = Object.fromEntries(bones.map((b) => [b.name, b]));

const SIDES = [["Left", "L"], ["Right", "R"]];
/** Bone of the download → bone of the island's people. */
const TO = { Hips: "Pelvis", Spine: "Spine", Spine1: "Spine1", Spine2: "Spine2", Neck: "Neck", Neck1: "Neck", Neck2: "Neck", Head: "Head", LeftEye: "Head", RightEye: "Head", _rootJoint: "Pelvis", HeadTop_End: "Head" };
/** [bone, the bone it points at, parent] for everything that is turned. */
const CHAIN = [];
for (const [long, s] of SIDES) {
  Object.assign(TO, { [`${long}Shoulder`]: `${s} Clavicle`, [`${long}Arm`]: `${s} UpperArm`, [`${long}ForeArm`]: `${s} Forearm`, [`${long}ForeArm1`]: `${s} Forearm`, [`${long}ForeArm2`]: `${s} Forearm`, [`${long}Hand`]: `${s} Hand`,
    [`${long}UpLeg`]: `${s} Thigh`, [`${long}Leg`]: `${s} Calf`, [`${long}Foot`]: `${s} Foot`, [`${long}ToeBase`]: `${s} Toe0`, [`${long}Toe_End`]: `${s} Toe0` });
  CHAIN.push([`${long}Shoulder`, `${long}Arm`, null], [`${long}Arm`, `${long}ForeArm`, `${long}Shoulder`], [`${long}ForeArm`, `${long}Hand`, `${long}Arm`], [`${long}Hand`, `${long}HandMiddle1`, `${long}ForeArm`],
    [`${long}UpLeg`, `${long}Leg`, null], [`${long}Leg`, `${long}Foot`, `${long}UpLeg`]);
  ["Thumb", "Index", "Middle", "Ring", "Pinky"].forEach((finger, f) => {
    for (let k = 1; k <= 4; k++) TO[`${long}Hand${finger}${k}`] = `${s} Finger${f}${["", "", "1", "2", "2"][k]}`;
    CHAIN.push([`${long}Hand${finger}1`, `${long}Hand${finger}2`, `${long}Hand`], [`${long}Hand${finger}2`, `${long}Hand${finger}3`, `${long}Hand${finger}1`], [`${long}Hand${finger}3`, null, `${long}Hand${finger}2`]);
  });
}
const target = (bone) => goal[TO[bone]]?.at;

// ---- The movement of every bone: p' = to + turn(stretch(p - from)) ----
const moves = {};
const direction = (a, b) => new Vector3().subVectors(b, a);
/** The trunk only slides: heights between hips and neck are spread evenly, whatever the two spines look like. */
const trunk = (p) => {
  const a = from.Hips.at, b = from.Neck.at, A = goal.Pelvis.at, B = goal.Neck.at, k = Math.min(1, Math.max(0, (p.y - a.y) / (b.y - a.y)));
  return new Vector3(p.x, 0, p.z).add(new Vector3(0, A.y + k * (B.y - A.y), (A.z - a.z) * (1 - k) + (B.z - b.z) * k));
};
for (const n of ["_rootJoint", "Hips", "Spine", "Spine1", "Spine2", "Neck"]) if (from[n]) moves[n] = { from: from[n].at.clone(), to: n === "_rootJoint" ? from[n].at.clone() : trunk(from[n].at), turn: new Quaternion(), stretch: null };
// The head is set by the eyes, which the face bones of the clips stand around.
const eyes = direction(from.LeftEye.at, goal.LEye.at).add(direction(from.RightEye.at, goal.REye.at)).multiplyScalar(.5); eyes.x = 0;
for (const n of ["Neck1", "Neck2", "Head", "LeftEye", "RightEye", "HeadTop_End"]) {
  if (!from[n]) continue;
  const k = n === "Neck1" ? .4 : n === "Neck2" ? .75 : 1, neck = direction(moves.Neck.from, moves.Neck.to);
  moves[n] = { from: from[n].at.clone(), to: from[n].at.clone().add(neck.lerp(eyes, k)), turn: new Quaternion(), stretch: null };
}
for (const [bone, child, parent] of CHAIN) {
  const P = from[bone].at, Q = target(bone), base = parent ? moves[parent].turn.clone() : new Quaternion();
  let turn = base, stretch = null;
  if (child) {
    const d = direction(P, from[child].at), e = direction(Q, target(child));
    turn = new Quaternion().setFromUnitVectors(d.clone().applyQuaternion(base).normalize(), e.clone().normalize()).multiply(base);
    if (bone.endsWith("Hand")) {
      // The palm: the line across the knuckles decides how far the hand is rolled.
      const across = (skeletonOf, a, b) => direction(skeletonOf(a), skeletonOf(b)), side = bone.slice(0, -4);
      const have = across((n) => from[n].at, `${side}HandPinky1`, `${side}HandIndex1`).applyQuaternion(turn).projectOnPlane(e.clone().normalize()).normalize();
      const want = across(target, `${side}HandPinky1`, `${side}HandIndex1`).projectOnPlane(e.clone().normalize()).normalize();
      turn.premultiply(new Quaternion().setFromUnitVectors(have, want));
    }
    stretch = { axis: d.clone().normalize(), by: e.length() / d.length() };
  }
  // A clavicle that points another way would twist the chest, so it slides like the trunk and only carries the arm.
  moves[bone] = bone.endsWith("Shoulder") ? { from: P.clone(), to: trunk(P), turn: new Quaternion(), stretch: null } : { from: P.clone(), to: Q.clone(), turn, stretch };
}
// The forearm's roll is spread along it, as skin does, instead of all at the wrist.
for (const [long] of SIDES) {
  const fore = moves[`${long}ForeArm`], hand = moves[`${long}Hand`];
  [[`${long}ForeArm1`, .45], [`${long}ForeArm2`, .8]].forEach(([n, k]) => {
    if (!from[n]) return;
    const axis = fore.stretch.axis.clone().applyQuaternion(fore.turn), roll = hand.turn.clone().multiply(fore.turn.clone().invert());
    const angle = 2 * Math.atan2(new Vector3(roll.x, roll.y, roll.z).dot(axis), roll.w), wrapped = Math.atan2(Math.sin(angle), Math.cos(angle));
    const to = direction(fore.from, from[n].at); to.addScaledVector(fore.stretch.axis, to.dot(fore.stretch.axis) * (fore.stretch.by - 1)).applyQuaternion(fore.turn).add(fore.to);
    moves[n] = { from: from[n].at.clone(), to, turn: new Quaternion().setFromAxisAngle(axis, wrapped * k).multiply(fore.turn), stretch: fore.stretch };
  });
  // Feet stay flat on the ground they were made on.
  const ankle = `${long}Foot`, toes = `${long}ToeBase`, slide = direction(from[ankle].at, target(ankle)); slide.y = 0;
  moves[ankle] = { from: from[ankle].at.clone(), to: from[ankle].at.clone().add(slide), turn: new Quaternion(), stretch: null };
  moves[toes] = { from: from[toes].at.clone(), to: from[toes].at.clone().add(slide), turn: new Quaternion(), stretch: null };
  if (from[`${long}Toe_End`]) moves[`${long}Toe_End`] = moves[toes];
}
for (const b of bones) moves[b.name] ??= moves[Object.keys(TO).find((n) => TO[n] === TO[b.name] && moves[n]) ?? "Hips"];

// ---- The parts, moved ----
const KIND = (m) => /Eyelash/.test(m) ? null : /Cornea/.test(m) ? null : /Head/.test(m) ? "head" : /Eyeball/.test(m) ? (/Left/.test(m) ? "eyeL" : "eyeR") : /Teeth/.test(m) ? (/Lower/.test(m) ? "teethL" : "teethU") : /hair/i.test(m) ? "hair" : /glass/i.test(m) ? "glasses" : /top/.test(m) ? "top" : /bottom/.test(m) ? "bottom" : /shoes/.test(m) ? "shoes" : /outfit/.test(m) ? "dress" : "body";
const parts = {}, pictures = {}, index80 = Object.fromEntries(Object.entries(goal).map(([n, b]) => [n, b.i]));
const lowest = { y: Infinity };
for (const mesh of source.listMeshes()) for (const p of mesh.listPrimitives()) {
  const m = p.getMaterial(), kind = KIND(m.getName());
  if (!kind) continue;
  const part = readPart(p), n = part.at.length / 3, J = p.getAttribute("JOINTS_0"), W = p.getAttribute("WEIGHTS_0"), j = [], w = [];
  part.joints = new Uint16Array(n * 4); part.weights = new Float32Array(n * 4);
  const at = new Vector3(), normal = new Vector3(), v = new Vector3(), sum = new Vector3(), up = new Vector3();
  for (let i = 0; i < n; i++) {
    J.getElement(i, j); W.getElement(i, w);
    at.fromArray(part.at, i * 3); normal.fromArray(part.normal, i * 3); sum.set(0, 0, 0); up.set(0, 0, 0);
    const mine = new Map();
    for (let k = 0; k < 4; k++) {
      if (!w[k]) continue;
      const bone = bones[j[k]], move = moves[bone.name];
      v.subVectors(at, move.from);
      if (move.stretch) v.addScaledVector(move.stretch.axis, v.dot(move.stretch.axis) * (move.stretch.by - 1));
      sum.addScaledVector(v.applyQuaternion(move.turn).add(move.to), w[k]);
      up.addScaledVector(v.copy(normal).applyQuaternion(move.turn), w[k]);
      const to = index80[TO[bone.name] ?? "Pelvis"]; mine.set(to, (mine.get(to) ?? 0) + w[k]);
    }
    const total = [...mine.values()].reduce((a, b) => a + b, 0) || 1;
    sum.multiplyScalar(1 / total).toArray(part.at, i * 3); up.normalize().toArray(part.normal, i * 3);
    [...mine].slice(0, 4).forEach(([b, x], k) => { part.joints[i * 4 + k] = b; part.weights[i * 4 + k] = x / total; });
    lowest.y = Math.min(lowest.y, sum.y);
  }
  parts[kind] = parts[kind] ? join([parts[kind], part]) : part;
  pictures[kind] = { colour: m.getBaseColorTexture()?.getImage(), normal: m.getNormalTexture()?.getImage(), factor: m.getBaseColorFactor(), blend: m.getAlphaMode() !== "OPAQUE" };
}
for (const p of Object.values(parts)) for (let i = 1; i < p.at.length; i += 3) p.at[i] -= lowest.y;

// ---- What the clothes hide goes: skin that has cloth just outside it ----
const solid = (part) => { const g = new BufferGeometry(); g.setAttribute("position", new BufferAttribute(part.at, 3)); g.setIndex(new BufferAttribute(part.index.slice(), 1)); g.boundsTree = new MeshBVH(g); const m = new Mesh(g, new MeshBasicMaterial({ side: DoubleSide })); m.raycast = acceleratedRaycast; return m; };
{
  const cloth = ["top", "bottom", "shoes", "dress"].filter((k) => parts[k]).map((k) => solid(parts[k])), ray = new Raycaster(); ray.firstHitOnly = true;
  const body = parts.body, o = new Vector3(), d = new Vector3();
  const under = (part, reach) => Uint8Array.from({ length: part.at.length / 3 }, (_, i) => { o.fromArray(part.at, i * 3); d.fromArray(part.normal, i * 3); ray.set(o.addScaledVector(d, -.004), d); ray.far = reach; return ray.intersectObjects(cloth).length ? 1 : 0; });
  const hidden = under(body, .06);
  // Skin that stays at the edge of a collar or a cuff sinks a little, so that fewer triangles do not let it through the cloth.
  for (const part of [body, parts.head]) under(part, .02).forEach((is, i) => { if (is) for (let k = 0; k < 3; k++) part.at[i * 3 + k] -= part.normal[i * 3 + k] * .009; });
  const keep = []; for (let t = 0; t < body.index.length; t += 3) if (!(hidden[body.index[t]] && hidden[body.index[t + 1]] && hidden[body.index[t + 2]])) keep.push(body.index[t], body.index[t + 1], body.index[t + 2]);
  console.log("body", body.index.length / 3, "->", keep.length / 3, "seen"); parts.body = compact({ ...body, index: Uint32Array.from(keep) });
}

// ---- A garment in layers: what lies under another fold goes, and the skirt moves as one piece of cloth ----
if (parts.dress) {
  const { dress } = parts, cloth = [solid(dress)], ray = new Raycaster(), o = new Vector3(), d = new Vector3(), n = dress.at.length / 3, count = dress.index.length / 3; ray.firstHitOnly = true;
  // Looked at from every side but from below, where the ground is.
  const views = Array.from({ length: 90 }, (_, i) => { const y = 1 - (i + .5) / 90 * 1.3, a = i * 2.39996, w = Math.sqrt(1 - y * y); return new Vector3(Math.cos(a) * w, y, Math.sin(a) * w); });
  const a = new Vector3(), b = new Vector3(), c = new Vector3(), face = new Vector3(), corner = new Uint8Array(n); let seen = new Uint8Array(count);
  for (let t = 0; t < count; t++) {
    const [i, j, k] = dress.index.subarray(t * 3, t * 3 + 3); a.fromArray(dress.at, i * 3); b.fromArray(dress.at, j * 3); c.fromArray(dress.at, k * 3);
    face.subVectors(b, a).cross(new Vector3().subVectors(c, a)).normalize(); const middle = a.clone().add(b).add(c).divideScalar(3); let free = 0; ray.far = 2;
    for (const v of views) { const side = v.dot(face); if (Math.abs(side) < .05) continue; o.copy(middle).addScaledVector(face, Math.sign(side) * .0008); ray.set(o, d.copy(v)); if (!ray.intersectObjects(cloth).length && ++free > 1) break; }
    seen[t] = free > 1 ? 1 : 0;
  }
  // A few rows more, for what a step uncovers at the edge of a fold.
  const spot = new Map(), at = Int32Array.from({ length: n }, (_, i) => { const key = [0, 1, 2].map((k) => dress.at[i * 3 + k].toFixed(4)).join(); if (!spot.has(key)) spot.set(key, i); return spot.get(key); });
  for (let ring = 0; ring < 3; ring++) { corner.fill(0); dress.index.forEach((i, k) => { if (seen[Math.floor(k / 3)]) corner[at[i]] = 1; }); seen = seen.map((is, t) => is || [0, 1, 2].some((k) => corner[at[dress.index[t * 3 + k]]]) ? 1 : 0); }
  const under = Uint8Array.from({ length: n }, (_, i) => { d.fromArray(dress.normal, i * 3); o.fromArray(dress.at, i * 3).addScaledVector(d, .0008); ray.set(o, d); ray.far = .025; return ray.intersectObjects(cloth).length ? 1 : 0; });
  under.forEach((is, i) => { if (is) for (let k = 0; k < 3; k++) dress.at[i * 3 + k] -= dress.normal[i * 3 + k] * .007; });
  // Cloth round both legs: each half follows the other leg a little too, more so towards the hem.
  const SHARE = .07, name80 = Object.fromEntries(Object.entries(index80).map(([k, i]) => [i, k])), top = goal.Pelvis.at.y;
  for (let i = 0; i < n; i++) {
    const share = SHARE * Math.min(1, Math.max(0, (top - dress.at[i * 3 + 1]) / .45)); if (!share) continue;
    const mix = new Map(), add = (b, w) => mix.set(b, (mix.get(b) ?? 0) + w);
    for (let k = 0; k < 4; k++) {
      const w = dress.weights[i * 4 + k], bone = dress.joints[i * 4 + k], leg = /^([LR]) (Thigh|Calf|Foot|Toe0)$/.exec(name80[bone]); if (!w) continue;
      if (!leg) { add(bone, w); continue; }
      // The hem hangs from the shin; it does not roll with the foot.
      const own = leg[2] === "Foot" || leg[2] === "Toe0" ? "Calf" : leg[2]; add(index80[`${leg[1]} ${own}`], w * (1 - share)); add(index80[`${leg[1] === "L" ? "R" : "L"} ${own}`], w * share);
    }
    const four = [...mix].sort((p, q) => q[1] - p[1]).slice(0, 4), total = four.reduce((s, [, w]) => s + w, 0);
    for (let k = 0; k < 4; k++) { dress.joints[i * 4 + k] = four[k]?.[0] ?? 0; dress.weights[i * 4 + k] = (four[k]?.[1] ?? 0) / total; }
  }
  const keep = []; seen.forEach((is, t) => { if (is) keep.push(...dress.index.subarray(t * 3, t * 3 + 3)); });
  console.log("dress", count, "->", keep.length / 3, "seen"); parts.dress = compact({ ...dress, index: Uint32Array.from(keep) });
}
// ---- Feet under it, up to the ankle: a shin would come through the cloth at every step ----
if (legsFile) {
  const root = (await io.read(legsFile)).getRoot(), p = root.listMeshes()[0].listPrimitives()[0], part = readPart(p), theirs = Object.fromEntries(skeleton(root).map((b) => [b.name.replace(/^Bip01 /, ""), b])), nameOf = Object.fromEntries(Object.entries(theirs).map(([k, b]) => [b.i, k])), n = part.at.length / 3, J = p.getAttribute("JOINTS_0"), W = p.getAttribute("WEIGHTS_0"), ok = new Uint8Array(n);
  part.joints = new Uint16Array(n * 4); part.weights = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) {
    const j = J.getElement(i, []), w = W.getElement(i, []), names = j.map((b) => nameOf[b]), low = part.at[i * 3 + 1] < .17;
    ok[i] = low && names.every((b, k) => w[k] < .02 || /^[LR] (Calf|Foot|Toe0)$/.test(b)) ? 1 : 0; if (!ok[i]) continue;
    // Their shin and foot stand where hers do.
    const side = part.at[i * 3] * theirs["L Foot"].at.x > 0 ? "L" : "R", by = direction(theirs[`${side} Foot`].at, goal[`${side} Foot`].at);
    part.at[i * 3] += by.x; part.at[i * 3 + 2] += by.z; names.forEach((b, k) => { part.joints[i * 4 + k] = w[k] < .02 ? 0 : goal[b].i; part.weights[i * 4 + k] = w[k] < .02 ? 0 : w[k]; });
    const total = part.weights.subarray(i * 4, i * 4 + 4).reduce((s, x) => s + x, 0); for (let k = 0; k < 4; k++) part.weights[i * 4 + k] /= total;
  }
  const keep = []; for (let t = 0; t < part.index.length; t += 3) if ([0, 1, 2].every((k) => ok[part.index[t + k]])) keep.push(part.index[t], part.index[t + 1], part.index[t + 2]);
  const legs = compact({ ...part, index: Uint32Array.from(keep) }), box = [1, 1, 0, 0];
  for (let i = 0; i < legs.uv.length; i += 2) { box[0] = Math.min(box[0], legs.uv[i]); box[1] = Math.min(box[1], legs.uv[i + 1]); box[2] = Math.max(box[2], legs.uv[i]); box[3] = Math.max(box[3], legs.uv[i + 1]); }
  for (let i = 0; i < legs.uv.length; i += 2) { legs.uv[i] = (legs.uv[i] - box[0]) / (box[2] - box[0]); legs.uv[i + 1] = (legs.uv[i + 1] - box[1]) / (box[3] - box[1]); }
  const material = p.getMaterial(), cut = async (texture) => { const image = sharp(texture.getImage()), { width: w, height: h } = await image.metadata(), left = Math.floor(box[0] * w), top = Math.floor(box[1] * h); return image.extract({ left, top, width: Math.ceil(box[2] * w) - left, height: Math.ceil(box[3] * h) - top }).png().toBuffer(); };
  console.log("legs", legs.index.length / 3, "triangles");
  parts.legs = legs; pictures.legs = { colour: await cut(material.getBaseColorTexture()), normal: await cut(material.getNormalTexture()), factor: [1, 1, 1, 1], blend: false };
}

// ---- The face bones: borrowed from the nearest skin of the donor, whose eyes are in the same place ----
{
  const p = donorRoot.listMeshes()[0].listPrimitives()[0], at = p.getAttribute("POSITION"), J = p.getAttribute("JOINTS_0"), W = p.getAttribute("WEIGHTS_0"), names = donorRoot.listSkins()[0].listJoints().map((x) => x.getName().replace(/^Bip01 /, ""));
  const isFace = names.map((n) => /^(L|R|M)[A-Z]/.test(n) && !/^(LEye|REye)$/.test(n) && !/ /.test(n)), skin = [];
  for (let i = 0; i < at.getCount(); i++) { const v = at.getElement(i, []); if (v[1] < goal.Neck.at.y || p.getAttribute("TEXCOORD_0").getElement(i, [])[0] < .5) continue; skin.push({ v, j: J.getElement(i, []), w: W.getElement(i, []) }); }
  const head = parts.head;
  for (let i = 0; i < head.at.length / 3; i++) {
    const [x, y, z] = head.at.subarray(i * 3, i * 3 + 3);
    if (z < goal.Head.at.z + .02) continue;
    const near = skin.map((s) => ({ s, d: (s.v[0] - x) ** 2 + (s.v[1] - y) ** 2 + (s.v[2] - z) ** 2 })).sort((a, b) => a.d - b.d).slice(0, 4), mix = new Map(); let all = 0;
    for (const { s, d } of near) { const k = 1 / (d + 1e-6); all += k; s.j.forEach((b, n) => { if (isFace[b] && s.w[n]) mix.set(b, (mix.get(b) ?? 0) + s.w[n] * k); }); }
    const face = [...mix].map(([b, k]) => [b, k / all]).sort((a, b) => b[1] - a[1]).slice(0, 2), share = Math.min(1, face.reduce((s, [, k]) => s + k, 0)); if (share < .02) continue;
    const own = [0, 1, 2, 3].map((k) => [head.joints[i * 4 + k], head.weights[i * 4 + k] * (1 - share)]).sort((a, b) => b[1] - a[1]).slice(0, 4 - face.length), list = [...own, ...face], total = list.reduce((s, [, k]) => s + k, 0);
    for (let k = 0; k < 4; k++) { head.joints[i * 4 + k] = list[k]?.[0] ?? 0; head.weights[i * 4 + k] = (list[k]?.[1] ?? 0) / total; }
  }
  if (parts.teethL) for (let i = 0; i < parts.teethL.joints.length; i += 4) { parts.teethL.joints.set([index80.MJaw, 0, 0, 0], i); parts.teethL.weights.set([1, 0, 0, 0], i); }
}

// ---- The scalp takes the colour of the hair over it, so a thinned parting shows no bald skin ----
if (parts.hair) {
  const hair = [solid(parts.hair)], ray = new Raycaster(), o = new Vector3(), d = new Vector3(), { head } = parts, over = new Uint8Array(head.at.length / 3), line = goal.LEye.at.y + .055; ray.firstHitOnly = true;
  for (let i = 0; i < over.length; i++) { o.fromArray(head.at, i * 3); if (o.y < line) continue; d.fromArray(head.normal, i * 3); ray.set(o.addScaledVector(d, -.003), d); ray.far = .05; over[i] = ray.intersectObjects(hair).length ? 1 : 0; }
  const skin = [], scalp = [];
  for (let t = 0; t < head.index.length; t += 3) { const three = [head.index[t], head.index[t + 1], head.index[t + 2]]; (three.every((i) => over[i]) ? scalp : skin).push(...three); }
  const cap = compact({ ...head, index: Uint32Array.from(scalp) }), middle = Math.floor(parts.hair.uv.length / 4) * 2;
  for (let i = 0; i < cap.uv.length; i += 2) cap.uv.set(parts.hair.uv.subarray(middle, middle + 2), i);
  parts.head = compact({ ...head, index: Uint32Array.from(skin) }); parts.scalp = cap; pictures.scalp = pictures.hair;
}

// ---- One mesh, one atlas ----
const TILE = { body: [0, 0, .25, .25], top: [.25, 0, .25, .25], bottom: [0, .25, .25, .25], shoes: [.25, .25, .25, .25], /** One garment from shoulder to foot, such as a saree. */ dress: [.25, 0, .25, .5], legs: [0, .25, .25, .25], head: [.5, 0, .5, .5], hair: [0, .5, .5, .5], scalp: [0, .5, .5, .5], eyeL: [.5, .5, .125, .125], eyeR: [.625, .5, .125, .125], teethU: [.5, .625, .125, .125], teethL: [.625, .625, .125, .125], glasses: [.75, .5, .25, .25] };
for (const k of Object.keys(TILE)) { const [x, y, w, h] = TILE[k]; TILE[k] = { x, y, w, h }; }
const FULL = { head: 2600, body: parts.dress ? 900 : 1300, top: 1500, bottom: 900, shoes: 560, dress: 3300, legs: 300, hair: 2300, scalp: 160, eyeL: 60, eyeR: 60, teethU: 60, teethL: 60, glasses: 260 };
const FAR = { head: 720, body: parts.dress ? 260 : 330, top: 560, bottom: 420, shoes: 150, dress: 1100, legs: 120, hair: 600, scalp: 50, eyeL: 40, eyeR: 40, teethU: 0, teethL: 0, glasses: 60 };
const kinds = Object.keys(TILE).filter((k) => parts[k]);
const colourTiles = kinds.map((k) => ({ ...TILE[k], image: pictures[k].colour, factor: [...pictures[k].factor.slice(0, 3), 1], opaque: !/hair|scalp/.test(k) || !pictures[k].blend }));
const normalTiles = kinds.filter((k) => pictures[k].normal).map((k) => ({ ...TILE[k], image: pictures[k].normal, opaque: true }));
for (const [suffix, budget, size] of [["", FULL, 1536], ["-lod", FAR, 512]]) {
  const doc = await io.read(donorFile), root = doc.getRoot(), buffer = root.listBuffers()[0], mesh = root.listMeshes()[0], primitive = mesh.listPrimitives()[0], material = primitive.getMaterial();
  root.getAsset().extras = extras;
  const whole = join(kinds.filter((k) => budget[k]).map((k) => { const s = slim(parts[k], budget[k], suffix ? .08 : .03, /teeth|glasses/.test(k), /hair|scalp/.test(k)); return { ...s, uv: intoTile(s.uv, TILE[k]) }; }));
  const attribute = (type, array) => doc.createAccessor().setType(type).setArray(array).setBuffer(buffer);
  for (const s of primitive.listSemantics()) primitive.setAttribute(s, null);
  primitive.setIndices(attribute("SCALAR", whole.at.length / 3 < 65536 ? Uint16Array.from(whole.index) : whole.index))
    .setAttribute("POSITION", attribute("VEC3", whole.at)).setAttribute("NORMAL", attribute("VEC3", whole.normal)).setAttribute("TEXCOORD_0", attribute("VEC2", whole.uv))
    .setAttribute("JOINTS_0", attribute("VEC4", whole.joints)).setAttribute("WEIGHTS_0", attribute("VEC4", whole.weights));
  mesh.setName(name); material.setName(`${name}_atlas`); for (const n of root.listNodes()) if (n.getMesh() === mesh) n.setName(name);
  material.getBaseColorTexture().setName(`${name}_color`).setMimeType("image/png").setImage(await atlas(size, colourTiles, { r: 40, g: 34, b: 30, alpha: 1 }, true));
  material.getNormalTexture().setName(`${name}_normal`).setMimeType("image/png").setImage(await atlas(size / 2, normalTiles, { r: 128, g: 128, b: 255, alpha: 1 }));
  await doc.transform(dedup(), prune(), textureCompress({ encoder: sharp, targetFormat: "webp", quality: 84 }));
  await io.write(path(out, `${name}${suffix}-v1.glb`), doc);
  console.log(`${name}${suffix}`, kinds.map((k) => `${k} ${budget[k]}/${parts[k].index.length / 3}→${budget[k] ? slim(parts[k], budget[k], suffix ? .08 : .03, /teeth|glasses/.test(k), /hair|scalp/.test(k)).index.length / 3 : 0}`).join(", "), whole.index.length / 3, "triangles", whole.at.length / 3, "corners");
}

// ---- The download's own movement, on the shared skeleton ----
if (clipsOut) {
  const { meshopt, resample } = await import("@gltf-transform/functions"), { MeshoptEncoder } = await import("./pack-parts.mjs");
  const doc = await io.read(clipsFile), root = doc.getRoot(), nodes = Object.fromEntries(root.listNodes().map((n) => [n.getName(), n])), buffer = root.listBuffers()[0];
  const skin = source.listSkins()[0], joints = skin.listJoints(), inverse = joints.map((_, i) => new Matrix4().fromArray(skin.getInverseBindMatrices().getElement(i, []))), old = source.listAnimations()[0];
  const rest = Object.fromEntries(donorRoot.listSkins()[0].listJoints().map((j, i) => { const q = new Quaternion(); new Matrix4().fromArray(donorRoot.listSkins()[0].getInverseBindMatrices().getElement(i, [])).invert().decompose(new Vector3(), q, new Vector3()); return [j.getName(), q]; }));
  const channels = old.listChannels().map((c) => ({ node: c.getTargetNode(), path: c.getTargetPath(), t: c.getSampler().getInput().getArray(), v: c.getSampler().getOutput() })), FPS = 30;
  const length = Math.max(...channels.map((c) => c.t[c.t.length - 1])), frames = Math.round(length * FPS) + 1, times = Float32Array.from({ length: frames }, (_, f) => Math.min(length, f / FPS));
  /** One bone of the download drives each bone of ours. */
  const lead = Object.fromEntries(Object.entries(TO).filter(([n]) => from[n] && !/ForeArm\d|Neck\d|Eye|_root|End|[a-z]4$/.test(n)).map(([n, to]) => [`Bip01 ${to}`, n]));
  const order = []; (function walk(n) { if (lead[n.getName()]) order.push(n); n.listChildren().forEach(walk); })(nodes.Bip01);
  const turns = Object.fromEntries(order.map((n) => [n.getName(), new Float32Array(frames * 4)])), hips = new Float32Array(frames * 3), base = new Quaternion(...nodes.Bip01.getWorldRotation()), size = nodes.Bip01.getWorldScale()[0], high = new Vector3(...nodes.Bip01.getWorldTranslation());
  const local = new Map(), sample = (c, time) => { let i = 0; while (i < c.t.length - 2 && c.t[i + 1] <= time) i++; const a = c.v.getElement(i, []), b = c.v.getElement(Math.min(i + 1, c.t.length - 1), []), k = Math.min(1, Math.max(0, (time - c.t[i]) / (c.t[i + 1] - c.t[i] || 1))); return c.path === "rotation" ? new Quaternion(...a).slerp(new Quaternion(...b), k).toArray() : a.map((x, n) => x + (b[n] - x) * k); };
  let middle = null, unit = 1;
  for (let f = 0; f < frames; f++) {
    local.clear(); for (const c of channels) { if (!local.has(c.node)) local.set(c.node, {}); local.get(c.node)[c.path] = sample(c, times[f]); }
    const world = new Map(), pose = (n) => {
      if (world.has(n)) return world.get(n);
      const l = local.get(n) ?? {}, m = new Matrix4().compose(new Vector3(...(l.translation ?? n.getTranslation())), new Quaternion(...(l.rotation ?? n.getRotation())), new Vector3(...(l.scale ?? n.getScale())));
      const up = n.getParentNode(); if (up) m.premultiply(pose(up)); world.set(n, m); return m;
    };
    const turned = new Map([["Bip01", base]]);
    for (const n of order) {
      const me = n.getName(), src = lead[me], i = from[src].i, moved = pose(joints[i]).clone().multiply(inverse[i]), q = new Quaternion(), s = new Vector3(), p = new Vector3(); moved.decompose(p, q, s);
      if (me === "Bip01 Pelvis") {
        unit = s.x; const at = from.Hips.at.clone().applyMatrix4(moved).divideScalar(unit); middle ??= at.clone();
        // Sways about where they stand; the height is the hips' own.
        new Vector3(at.x - middle.x, goal.Pelvis.at.y + (at.y - from.Hips.at.y), at.z - middle.z).sub(high).applyQuaternion(base.clone().invert()).divideScalar(size).toArray(hips, f * 3);
      }
      const want = q.multiply(moves[src].turn.clone().invert()).multiply(rest[me]); turned.set(me, want);
      const own = turned.get(n.getParentNode().getName()).clone().invert().multiply(want), out = turns[me];
      if (f && own.x * out[f * 4 - 4] + own.y * out[f * 4 - 3] + own.z * out[f * 4 - 2] + own.w * out[f * 4 - 1] < 0) own.set(-own.x, -own.y, -own.z, -own.w);
      own.normalize().toArray(out, f * 4);
    }
  }
  root.listAnimations().filter((a) => a.getName() === clipName).forEach((a) => a.dispose());
  const clip = doc.createAnimation(clipName), input = doc.createAccessor().setType("SCALAR").setArray(times).setBuffer(buffer);
  const add = (node, path, type, array) => { const sampler = doc.createAnimationSampler().setInput(input).setOutput(doc.createAccessor().setType(type).setArray(array).setBuffer(buffer)); clip.addSampler(sampler).addChannel(doc.createAnimationChannel().setTargetNode(node).setTargetPath(path).setSampler(sampler)); };
  for (const n of order) add(n, "rotation", "VEC4", turns[n.getName()]);
  add(nodes["Bip01 Pelvis"], "translation", "VEC3", hips);
  await doc.transform(resample({ tolerance: .0015 }), prune({ keepLeaves: true }), dedup(), meshopt({ encoder: MeshoptEncoder, level: "medium" }));
  await io.write(clipsOut, doc);
  console.log("clip", clipName, frames, "frames", length.toFixed(2), "s", order.length, "bones");
}
