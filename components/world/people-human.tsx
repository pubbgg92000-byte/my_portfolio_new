"use client";

import { useGLTF } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { type RefObject, useEffect, useState } from "react";
import { type AnimationAction, AnimationMixer, type Bone, type Group, MathUtils, type Material, type Object3D, Quaternion, type SkinnedMesh, Vector3 } from "three";
import { clone } from "three/examples/jsm/utils/SkeletonUtils.js";
import { ANIMATION_URL, CLIPS, type ClipName, GESTURE_CLIP, type HumanGesture, PEOPLE, type PersonId, gait, SIT_DROP, STRIDE } from "./people-assets";

/** Written by the owner of a character each frame (guide, visitor, avatar); read by `Human`. */
export type HumanControl = {
  /** Ground speed in m/s. */
  speed: number;
  sit?: boolean;
  gesture?: HumanGesture;
  /** World point to look at (head and neck turn towards it). */
  look?: { x: number; y: number; z: number } | null;
  /** Lets far characters animate at a lower rate. Set by Human itself. */
  far?: boolean;
  /** Swap to the low-detail mesh (people beyond about 15 m). */
  lod?: boolean;
  /** Cast a shadow this frame (only when the Human was created with shadows). */
  shadow?: boolean;
  /** Skip animation entirely (character is out of range). */
  hidden?: boolean;
  /** Mid-jump: the stride pose is held loosely. */
  air?: boolean;
  /** 0..1 fade (the hero when the camera is close). Needs `unique` materials. */
  opacity?: number;
};
export const newControl = (): HumanControl => ({ speed: 0, gesture: "none", look: null });

const v1 = new Vector3(), q1 = new Quaternion(), q2 = new Quaternion(), q3 = new Quaternion(), UP = new Vector3(0, 1, 0);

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

export function createHuman(scene: Object3D, clips: import("three").AnimationClip[], gender: "f" | "m", shadows: boolean, unique = false, lodScene?: Object3D) {
  const root = clone(scene) as Group;
  const owned: Material[] = [];
  root.traverse((o) => {
    const m = o as SkinnedMesh;
    if (m.isSkinnedMesh) {
      m.frustumCulled = false; m.castShadow = shadows; m.receiveShadow = false;
      if (unique) { m.material = Array.isArray(m.material) ? m.material.map((x) => x.clone()) : m.material.clone(); owned.push(...(Array.isArray(m.material) ? m.material : [m.material])); }
    }
  });
  let body = null as SkinnedMesh | null;
  root.traverse((o) => { if (!body && (o as SkinnedMesh).isSkinnedMesh) body = o as SkinnedMesh; });
  // The low-detail mesh shares the skeleton (same joint order), so it can be swapped in with no rebuild.
  let lodMesh = null as SkinnedMesh | null;
  lodScene?.traverse((o) => { if (!lodMesh && (o as SkinnedMesh).isSkinnedMesh) lodMesh = o as SkinnedMesh; });
  const hiGeometry = body?.geometry, hiMaterial = body?.material;
  let lowNow = false;
  function setLod(low: boolean) {
    if (!body || !lodMesh || unique || low === lowNow) return;
    lowNow = low;
    body.geometry = low ? lodMesh.geometry : hiGeometry!;
    body.material = low ? lodMesh.material : hiMaterial!;
  }
  let shown = 1;
  function fade(opacity: number) {
    if (Math.abs(opacity - shown) < .01) return;
    shown = opacity;
    for (const m of owned) {
      const keyed = m.alphaTest > 0;
      m.transparent = opacity < .99 && !keyed; m.opacity = keyed ? 1 : opacity; m.depthWrite = opacity > .5; m.needsUpdate = true;
    }
    root.visible = opacity > .04;
  }
  const mixer = new AnimationMixer(root);
  const actions = {} as Record<ClipName, AnimationAction>;
  const weights = {} as Record<ClipName, number>;
  for (const name of CLIPS) {
    const clip = clips.find((c) => c.name === name);
    if (!clip) continue;
    // "Nub" bones only mark where a bone chain ends; the optimised models leave them out.
    clip.tracks = clip.tracks.filter((track) => !track.name.includes("Nub."));
    const a = mixer.clipAction(clip);
    a.play(); a.setEffectiveWeight(0);
    actions[name] = a; weights[name] = 0;
  }
  if (actions.Idle) { actions.Idle.setEffectiveWeight(1); weights.Idle = 1; }
  const head = root.getObjectByName("Bip01_Head") as Bone | undefined;
  const neck = root.getObjectByName("Bip01_Neck") as Bone | undefined;
  let lookYaw = 0, lookPitch = 0, pending = 0, phase = 0;
  const target: Partial<Record<ClipName, number>> = {};
  /** `dt` seconds; `world` is the character's world matrix owner for the look direction. */
  function update(dt: number, c: HumanControl) {
    pending += dt;
    if (c.hidden) { pending = Math.min(pending, .2); return; }
    if (body) { setLod(!!c.lod); body.castShadow = shadows && (c.shadow ?? true); }
    if (c.far && pending < .1) return;
    const step = pending; pending = 0;
    if (unique) fade(c.opacity ?? 1);
    const gt = gait(c.speed, gender);
    const loco = c.air ? { idle: 0, walk: 0, run: 1 } : gt;
    const gestureClip = c.sit ? "Sit" : GESTURE_CLIP[c.gesture ?? "none"];
    const still = c.speed < .35;
    const g = gestureClip && (still || c.sit) ? 1 : 0;
    for (const name of CLIPS) target[name] = 0;
    target.Idle = (1 - g) * loco.idle; target.Walk = (1 - g) * loco.walk; target.Run = (1 - g) * loco.run;
    if (gestureClip && g) target[gestureClip] = 1;
    const k = 1 - Math.exp(-9 * step);
    for (const name of CLIPS) {
      const a = actions[name];
      if (!a) continue;
      const want = target[name] ?? 0;
      if (want > 0 && weights[name] < .01 && (name === "Wave" || name === "Present" || name === "Talk" || name === "Look")) a.time = 0;
      weights[name] += (want - weights[name]) * k;
      if (weights[name] < .002 && want === 0) weights[name] = 0;
      a.setEffectiveWeight(weights[name]);
    }
    // Walk and run share one phase (cycles per second), so the stride lengthens with speed instead of the feet racing.
    const st = STRIDE[gender];
    phase = (phase + (c.air ? .35 / st.runDur : gt.rate) * step) % 1;
    if (actions.Walk) { actions.Walk.timeScale = 0; actions.Walk.time = phase * st.walkDur; }
    if (actions.Run) { actions.Run.timeScale = 0; actions.Run.time = ((phase + st.runPhase) % 1) * st.runDur; }
    mixer.update(step);
    root.position.y = -SIT_DROP[gender] * (weights.Sit ?? 0);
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
  function dispose() { mixer.stopAllAction(); mixer.uncacheRoot(root); for (const m of owned) m.dispose(); }
  return { root, update, dispose, gender };
}

/** A rigged human with captured locomotion, gestures and a look-at. Add it inside a positioned group. */
export function Human({ person, control, shadows = false, unique = false }: { person: PersonId; control: RefObject<HumanControl>; shadows?: boolean; unique?: boolean }) {
  const spec = PEOPLE[person];
  const model = useGLTF(spec.url);
  const lodModel = useGLTF(spec.lodUrl);
  const anims = useGLTF(ANIMATION_URL[spec.gender]);
  // Built in an effect (not useMemo) so React's development double-mount cannot dispose a mixer that is still in use.
  const [human, setHuman] = useState<ReturnType<typeof createHuman> | null>(null);
  useEffect(() => {
    const h = createHuman(model.scene, anims.animations, spec.gender, shadows, unique, lodModel.scene);
    setHuman(h);
    return () => { h.dispose(); setHuman(null); };
  }, [model, lodModel, anims, spec.gender, shadows, unique]);
  useFrame((_, delta) => human?.update(Math.min(delta, .1), control.current ?? newControl()));
  return human ? <primitive object={human.root} /> : null;
}
