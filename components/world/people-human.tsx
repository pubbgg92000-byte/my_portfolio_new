"use client";

import { useGLTF } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { type RefObject, useDeferredValue, useEffect, useState, useSyncExternalStore } from "react";
import { type AnimationAction, AnimationMixer, type Bone, BoxGeometry, Group, MathUtils, type Material, Mesh, MeshBasicMaterial, MeshStandardMaterial, type Object3D, Quaternion, type SkinnedMesh, Vector3 } from "three";
import { clone } from "three/examples/jsm/utils/SkeletonUtils.js";
import { ANIMATION_URL, CLIPS, type ClipName, CYCLE, GESTURE_CLIP, HERO_ANIMATION_URL, type HumanGesture, PEOPLE, type PersonId, gait } from "./people-assets";
import { createFace } from "./people-face";
import { createFeet, hipsOf } from "./people-feet";
import { addLagBone, Lag } from "./people-lag";
import { bend, RIGHT } from "./pet-life";
import { createCan } from "./watering-can";
import { dressHero } from "./hero-dress";
import { dressed } from "./people-outfit";
import { shaded, shadedLong } from "./people-shade";
import { type AttireId, ATTIRES, wardrobe } from "./wardrobe";
import { stepLanded, stepsHeard } from "./steps";

/** Written by the owner of a character each frame (guide, visitor, avatar); read by `Human`. */
export type HumanControl = {
  /** Ground speed in m/s. */
  speed: number;
  sit?: boolean;
  gesture?: HumanGesture;
  /** Whether the mouth moves. Left out, it follows the gesture. */
  speaking?: boolean;
  /** World point to look at (head and neck turn towards it). */
  look?: { x: number; y: number; z: number } | null;
  /** Lets far characters animate at a lower rate. Set by Human itself. */
  far?: boolean;
  /** Swap to the low-detail mesh (people beyond about 15 m). */
  lod?: boolean;
  /** Cast a shadow this frame (only when the Human was created with shadows). */
  shadow?: boolean;
  /** Both hands hold something open in front of the chest, such as a song book. */
  holding?: boolean;
  /** Stands on the ground of the world (`groundHeight`), so each foot finds its own step, kerb or slope. */
  grounded?: boolean;
  /** Holds a watering can: 0 level, 1 pouring. */
  pour?: number;
  /** Skip animation entirely (character is out of range). */
  hidden?: boolean;
  /** Mid-jump: the stride pose is held loosely. */
  air?: boolean;
  /** 0..1 fade (the hero when the camera is close). Needs `unique` materials. */
  opacity?: number;
};
export const newControl = (): HumanControl => ({ speed: 0, gesture: "none", look: null });

const GESTURES = new Set<ClipName>(["Wave", "Present", "Talk", "Look", "Clap", "Cheer", "Phone", "Box"]);
const v2 = new Vector3(), v3 = new Vector3(), v4 = new Vector3(), q4 = new Quaternion();
const v1 = new Vector3(), q1 = new Quaternion(), q2 = new Quaternion(), q3 = new Quaternion(), UP = new Vector3(0, 1, 0), FORWARD = new Vector3(0, 0, 1);

/** Turn a bone so that its child lies in a world direction from it. */
function aim(bone: Bone, child: Object3D, direction: Vector3) {
  bone.getWorldPosition(v3); child.getWorldPosition(v4).sub(v3).normalize();
  q2.setFromUnitVectors(v4, direction.normalize());
  bone.getWorldQuaternion(q1).premultiply(q2);
  bone.parent!.getWorldQuaternion(q3).invert();
  bone.quaternion.copy(q3.multiply(q1));
  bone.updateMatrixWorld(true);
}

/** Turn a bone about the world up axis (and pitch) towards a target, blended by `amount`. */
function turnBone(bone: Bone, yaw: number, pitch: number, amount: number) {
  bone.getWorldQuaternion(q1);
  q2.setFromAxisAngle(UP, yaw * amount);
  q3.setFromAxisAngle(v1.set(1, 0, 0), pitch * amount);
  q1.premultiply(q2).multiply(q3);
  const parent = bone.parent;
  if (parent) { parent.getWorldQuaternion(q2).invert(); q1.premultiply(q2); }
  bone.quaternion.copy(q1);
}

export function createHuman(scene: Object3D, clips: import("three").AnimationClip[], gender: "f" | "m", shadows: boolean, unique = false, lodScene?: Object3D, dress: (m: Material) => Material = (m) => m, /** What the visitor's own body wears; left out for everybody else. */ own?: AttireId) {
  const root = clone(scene) as Group;
  const owned: Material[] = [];
  root.traverse((o) => {
    const m = o as SkinnedMesh;
    if (m.isSkinnedMesh) {
      m.frustumCulled = false; m.castShadow = shadows; m.receiveShadow = false;
      if (unique) { m.material = Array.isArray(m.material) ? m.material.map((x) => x.clone()) : m.material.clone(); owned.push(...(Array.isArray(m.material) ? m.material : [m.material])); }
      if (unique) (Array.isArray(m.material) ? m.material : [m.material]).forEach(own === "suit" ? dressHero : own === "kurta" ? shadedLong : shaded);
    }
  });
  let body = null as SkinnedMesh | null;
  root.traverse((o) => { if (!body && (o as SkinnedMesh).isSkinnedMesh) body = o as SkinnedMesh; });
  // The low-detail mesh shares the skeleton (same joint order), so it can be swapped in with no rebuild.
  let lodMesh = null as SkinnedMesh | null;
  lodScene?.traverse((o) => { if (!lodMesh && (o as SkinnedMesh).isSkinnedMesh) lodMesh = o as SkinnedMesh; });
  if (body && !unique) body.material = dress(body.material as Material);
  const hiGeometry = body?.geometry, hiMaterial = body?.material, lowMaterial = lodMesh && dress(lodMesh.material as Material);
  let lowNow = false;
  function setLod(low: boolean) {
    if (!body || !lodMesh || unique || low === lowNow) return;
    lowNow = low;
    body.geometry = low ? lodMesh.geometry : hiGeometry!;
    body.material = low ? lowMaterial! : hiMaterial!;
  }
  // Drawn once before the first update, so everybody starts light. A whole group in full with shadows is 46,000 triangles.
  if (body && !unique) { setLod(true); body.castShadow = false; }
  let shown = 1;
  function fade(opacity: number) {
    if (Math.abs(opacity - shown) < .01) return;
    shown = opacity;
    // A dithered dissolve keeps depth right, so the inside of the head never shows through.
    const hashed = opacity < .99;
    for (const m of owned) {
      m.opacity = opacity;
      if (m.alphaHash === hashed) continue;
      m.userData.cut ??= m.alphaTest;
      m.alphaHash = hashed; m.alphaTest = hashed ? 0 : m.userData.cut; m.needsUpdate = true;
    }
    root.visible = opacity > .04;
  }
  const mixer = new AnimationMixer(root);
  const actions = {} as Record<ClipName, AnimationAction>;
  const weights = {} as Record<ClipName, number>;
  for (const name of CLIPS) {
    const clip = clips.find((c) => c.name === name);
    if (!clip) continue;
    const a = mixer.clipAction(clip);
    a.play(); a.setEffectiveWeight(0);
    actions[name] = a; weights[name] = 0;
  }
  if (actions.Idle) { actions.Idle.setEffectiveWeight(1); weights.Idle = 1; }
  const head = root.getObjectByName("Bip01_Head") as Bone | undefined;
  const neck = root.getObjectByName("Bip01_Neck") as Bone | undefined;
  const phone = actions.Phone ? holdPhone(root) : null;
  let can: ReturnType<typeof createCan> | null = null;
  // Children have the same bones on shorter legs, so they take more steps for the same speed.
  const hips = hipsOf(root), legs = hips ? hips.position.y / (gender === "f" ? .923 : .895) : 1, size = legs < .9 ? legs : 1;
  const face = createFace(root, Math.random());
  const feet = createFeet(root, legs < .9 ? legs : 1), lag = new Lag(), spine = root.getObjectByName("Bip01_Spine1");
  let trail = null as ReturnType<typeof addLagBone> | null;
  if (body) { const g = hiGeometry!; if (!g.boundingBox) g.computeBoundingBox(); trail = addLagBone(body.skeleton, g.boundingBox!.max.y); }
  const arms = (["L", "R"] as const).map((side) => ({ out: side === "L" ? 1 : -1, upper: root.getObjectByName(`Bip01_${side}_UpperArm`) as Bone | undefined, fore: root.getObjectByName(`Bip01_${side}_Forearm`) as Bone | undefined, hand: root.getObjectByName(`Bip01_${side}_Hand`) as Bone | undefined }));
  const fingers = [1, 2, 3, 4].map((n) => [n, `${n}1`, `${n}2`].map((k) => root.getObjectByName(`Bip01_R_Finger${k}`) as Bone | undefined));
  /** Point both arms at a book: elbows by the ribs, hands together in front of the chest. Works for any height. */
  function hold() {
    root.updateMatrixWorld(true);
    root.getWorldQuaternion(q4);
    for (const { out, upper, fore, hand } of arms) {
      if (!upper || !fore || !hand) continue;
      aim(upper, fore, v2.set(.1 * out, -.95, .28).applyQuaternion(q4));
      aim(fore, hand, v2.set(-.42 * out, .3, .85).applyQuaternion(q4));
    }
  }
  /** The right arm hangs a little forward with the can by its top handle and swings it slowly over the bed. */
  function water(step: number, pour: number, far: boolean) {
    const { upper, fore, hand } = arms[1];
    if (!upper || !fore || !hand) return;
    can ??= createCan(root);
    root.updateWorldMatrix(true, true);
    root.getWorldQuaternion(q4);
    const sweep = Math.sin(age * .7) * .32 * pour;
    aim(upper, fore, v2.set(-.3 + sweep * .2, -.92, .22 + pour * .1).applyQuaternion(q4));
    aim(fore, hand, v2.set(.02 + sweep * .5, -.74 + pour * .1, .66).applyQuaternion(q4));
    // The palm looks at the body: the fingers go under the handle, which runs forward, and come up on its other side.
    for (const [bone, next, tip] of fingers) {
      if (!bone || !next || !tip) continue;
      aim(bone, next, v2.set(.55, -.83, .1).applyQuaternion(q4));
      aim(next, tip, v2.set(.9, .4, .1).applyQuaternion(q4));
    }
    (fingers[1][0] ?? hand).getWorldPosition(v2); root.worldToLocal(v2); v2.x += .024 * legs; v2.y -= .012 * legs;
    can.update(step, age, v2, sweep, pour, far);
  }
  // Light until the first update says otherwise: a group that has just appeared is drawn once before that.
  if (body) { setLod(true); body.castShadow = false; }
  let age = 0;
  let lookYaw = 0, lookPitch = 0, pending = 0, phase = 0;
  const target: Partial<Record<ClipName, number>> = {};
  /** `dt` seconds; `world` is the character's world matrix owner for the look direction. */
  function update(dt: number, c: HumanControl) {
    pending += dt;
    // Before the check for hidden people, so that they come back into the picture as light as they should be.
    if (body) { setLod(!!c.lod); body.castShadow = shadows && !c.hidden && (c.shadow ?? true); }
    if (c.hidden) { pending = Math.min(pending, .2); return; }
    if (c.far && pending < .1) return;
    const step = pending; pending = 0;
    if (unique) fade(c.opacity ?? 1);
    const gt = gait(c.speed / size, gender, !!actions.Sprint);
    const loco = c.air ? { idle: 0, walk: 0, run: 1, sprint: 0 } : gt;
    const gestureClip = c.sit ? "Sit" : GESTURE_CLIP[c.gesture ?? "none"];
    const still = c.speed < .35;
    const g = gestureClip && (still || c.sit) ? 1 : 0;
    for (const name of CLIPS) target[name] = 0;
    target.Idle = (1 - g) * loco.idle; target.Walk = (1 - g) * loco.walk; target.Run = (1 - g) * loco.run; target.Sprint = (1 - g) * loco.sprint;
    if (gestureClip && g) target[gestureClip] = 1;
    const k = 1 - Math.exp(-9 * step);
    for (const name of CLIPS) {
      const a = actions[name];
      if (!a) continue;
      const want = target[name] ?? 0;
      if (want > 0 && weights[name] < .01 && GESTURES.has(name)) a.time = 0;
      weights[name] += (want - weights[name]) * k;
      if (weights[name] < .002 && want === 0) weights[name] = 0;
      a.setEffectiveWeight(weights[name]);
    }
    // The gaits share one phase that starts at the left heel strike, so blending never mixes a left step with a right one.
    const before = phase;
    phase = (phase + (c.air ? .4 : gt.rate) * step) % 1;
    // Heel strikes, for the sounds: the left foot lands as the phase comes round, the right one halfway.
    if (stepsHeard() && !c.air && !c.sit && c.speed > .35 && (own || !c.lod) && (phase < before || (before < .5 && phase >= .5))) {
      root.getWorldPosition(v1);
      stepLanded({ x: v1.x, y: v1.y, z: v1.z, left: phase < .5, speed: c.speed, own: !!own });
    }
    const cycle = CYCLE[gender];
    if (actions.Walk) { actions.Walk.timeScale = 0; actions.Walk.time = phase * cycle.walk; }
    if (actions.Run) { actions.Run.timeScale = 0; actions.Run.time = phase * cycle.run; }
    if (actions.Sprint) { actions.Sprint.timeScale = 0; actions.Sprint.time = phase * cycle.sprint; }
    age += step;
    const near = !c.far && !c.lod;
    if (near) face.before();
    mixer.update(step);
    if (near) face.after(step, age, c.speaking ?? (still && (c.gesture === "talk" || c.gesture === "present" || c.gesture === "surprised")), !!c.look || c.gesture === "wave", c.gesture === "laugh" || c.gesture === "surprised" ? c.gesture : null);
    if (near && trail) {
      const e = root.matrixWorld.elements;
      lag.step(step, Math.atan2(e[8], e[10]), c.sit ? 0 : c.speed, phase);
      trail(lag.x, lag.z);
      if (!c.sit) { bend(spine, root, FORWARD, lag.roll); bend(spine, root, RIGHT, lag.pitch); }
    }
    if (c.holding) hold();
    if (c.pour !== undefined) water(step, c.pour, !!c.far);
    if (near) feet.update(step, !!c.grounded && !c.sit && !c.air);
    if (phone) phone.visible = weights.Phone > .5;
    if (head && neck) {
      let wantYaw = 0, wantPitch = 0;
      if (c.look) {
        root.getWorldPosition(v1);
        const dx = c.look.x - v1.x, dz = c.look.z - v1.z;
        root.getWorldQuaternion(q1);
        const heading = Math.atan2(2 * (q1.w * q1.y + q1.x * q1.z), 1 - 2 * (q1.y * q1.y + q1.x * q1.x));
        wantYaw = MathUtils.clamp(MathUtils.euclideanModulo(Math.atan2(dx, dz) - heading + Math.PI, Math.PI * 2) - Math.PI, -1.1, 1.1);
        wantPitch = MathUtils.clamp(Math.atan2(v1.y + 1.6 - c.look.y, Math.hypot(dx, dz) || 1), -.4, .4);
      }
      const kk = 1 - Math.exp(-6 * step);
      lookYaw += (wantYaw - lookYaw) * kk; lookPitch += (wantPitch - lookPitch) * kk;
      if (Math.abs(lookYaw) + Math.abs(lookPitch) > .004) {
        root.updateMatrixWorld(true);
        turnBone(neck, lookYaw, lookPitch, .35);
        root.updateMatrixWorld(true);
        turnBone(head, lookYaw, lookPitch, .65);
      }
    }
  }
  function dispose() {
    mixer.stopAllAction(); mixer.uncacheRoot(root); can?.dispose();
    for (const m of owned) m.dispose();
    // Each copy has its own bone texture on the graphics card.
    root.traverse((o) => (o as SkinnedMesh).skeleton?.dispose());
  }
  return { root, update, dispose, gender };
}

/** In the hand bone, x runs along the fingers and y points out of the palm (metres). */
const PHONE_GRIP = { at: [.085, .034, -.004], turn: [0, 0, .1] } as const;
/** A handset in the right palm, shown while the phone clip plays. */
function holdPhone(root: Object3D) {
  const hand = root.getObjectByName("Bip01_R_Hand");
  if (!hand) return null;
  root.updateMatrixWorld(true);
  const scale = 1 / hand.getWorldScale(v1).x;
  const body = new Mesh(new BoxGeometry(.152, .009, .074), new MeshStandardMaterial({ color: "#14181c", roughness: .35, metalness: .4 }));
  const screen = new Mesh(new BoxGeometry(.142, .001, .066), new MeshBasicMaterial({ color: "#bfe3ff" }));
  screen.position.y = .005;
  const phone = new Group();
  phone.add(body, screen);
  phone.scale.setScalar(scale);
  phone.position.set(...PHONE_GRIP.at).multiplyScalar(scale);
  phone.rotation.set(...PHONE_GRIP.turn);
  phone.visible = false;
  hand.add(phone);
  return phone;
}

const wornNow = () => wardrobe.wearing().attire;
/** A rigged human with captured locomotion, gestures and a look-at. Add it inside a positioned group. */
export function Human({ person, control, shadows = false, unique = false, hero = false, outfit = 0 }: { person: PersonId; /** Other clothes, see OUTFITS. Not for `unique` characters. */ outfit?: number; control: RefObject<HumanControl>; shadows?: boolean; unique?: boolean; /** Load the sprint and action clips as well. */ hero?: boolean }) {
  const spec = PEOPLE[person];
  // Deferred: while other clothes load he keeps the ones he has on.
  const attire = useDeferredValue(useSyncExternalStore(wardrobe.subscribe, wornNow, wornNow)), url = hero ? ATTIRES.find((a) => a.id === attire)!.url : spec.url;
  const model = useGLTF(url);
  // The visitor's own body is never drawn in its low version, so that is not fetched.
  const lodModel = useGLTF(hero ? url : spec.lodUrl);
  const anims = useGLTF(hero ? [ANIMATION_URL[spec.gender], HERO_ANIMATION_URL] : [ANIMATION_URL[spec.gender]]);
  // Built in an effect (not useMemo) so React's development double-mount cannot dispose a mixer that is still in use.
  const [human, setHuman] = useState<ReturnType<typeof createHuman> | null>(null);
  useEffect(() => {
    const h = createHuman(model.scene, anims.flatMap((a) => a.animations), spec.gender, shadows, unique, lodModel.scene, (m) => dressed(m, person, outfit), hero ? attire : undefined);
    setHuman(h);
    return () => { h.dispose(); setHuman(null); };
  }, [model, lodModel, anims, spec.gender, shadows, unique, person, outfit, hero, attire]);
  useFrame((_, delta) => human?.update(Math.min(delta, .1), control.current ?? newControl()));
  return human ? <primitive object={human.root} /> : null;
}
