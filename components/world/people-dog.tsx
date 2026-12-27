"use client";

import { useGLTF } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { type RefObject, useEffect, useMemo, useRef } from "react";
import { AnimationMixer, CylinderGeometry, type Group, Mesh, MeshStandardMaterial, type SkinnedMesh, Vector3 } from "three";
import { clone } from "three/examples/jsm/utils/SkeletonUtils.js";
import { Patch } from "./contact-shadow";
import { MODEL_URLS } from "./model";
import type { Walk } from "./people-outside";
import { inPicture } from "./people-view";
import { bend, DogLife, RIGHT, sightOf, UP, WAG } from "./pet-life";
import { playerState } from "./player-state";
import { useDispose } from "./use-dispose";

/** The trot in dog-v1.glb covers this many metres a second at normal speed, so the paws do not slide. */
const TROT = 1.04;
const hand = new Vector3(), collar = new Vector3(), along = new Vector3();

/** A dog that trots beside its owner on a lead. */
export function Dog({ walk, shown }: { walk: Pick<Walk, "bodies" | "dog">; /** Whether the frame has room for it (draw-budget.ts). */ shown?: RefObject<boolean> }) {
  const gltf = useGLTF(MODEL_URLS.dog);
  const root = useRef<Group>(null), lead = useRef<Mesh>(null), patch = useRef<Group>(null);
  const scene = useMemo(() => {
    const copy = clone(gltf.scene) as Group;
    copy.traverse((o) => { if ((o as Mesh).isMesh) { o.castShadow = true; o.frustumCulled = false; } });
    return copy;
  }, [gltf]);
  // Names as three.js spells them: no spaces, no dots.
  const bones = useMemo(() => { const at = (name: string) => scene.getObjectByName(name); return { tail: ["sacrum001", "sacrum002", "sacrum003", "sacrum004"].map(at), neck: at("neck_base"), top: at("neck_Top"), head: at("Head") }; }, [scene]);
  const life = useMemo(() => new DogLife(), []);
  const rope = useMemo(() => ({ geometry: new CylinderGeometry(.006, .006, 1, 5), material: new MeshStandardMaterial({ color: "#a03325", roughness: .7 }) }), []);
  useDispose(() => { rope.geometry.dispose(); rope.material.dispose(); }, [rope]);
  const rig = useRef<{ mixer: AnimationMixer; step: (dt: number, speed: number) => void } | null>(null);
  useEffect(() => {
    const mixer = new AnimationMixer(scene), find = (name: string) => mixer.clipAction(gltf.animations.find((a) => a.name === name)!);
    const trot = find("Trot").play(), idle = find("Idle").play();
    let k = 0;
    rig.current = { mixer, step(dt, speed) {
      k += (Math.min(1, speed / .5) - k) * (1 - Math.exp(-8 * dt));
      trot.setEffectiveWeight(k); idle.setEffectiveWeight(1 - k);
      trot.timeScale = Math.max(.35, speed / TROT);
      mixer.update(dt);
    } };
    return () => { rig.current = null; mixer.stopAllAction(); mixer.uncacheRoot(scene); scene.traverse((o) => (o as SkinnedMesh).skeleton?.dispose()); };
  }, [scene, gltf]);
  useFrame(({ camera }, delta) => {
    const g = root.current, l = lead.current, d = walk.dog, owner = walk.bodies[0];
    if (!g || !l || !d || !patch.current) return;
    const seen = shown?.current !== false && Math.hypot(camera.position.x - d.x, camera.position.z - d.z) < 60 && inPicture(camera, d.x, d.y, d.z);
    g.visible = l.visible = patch.current.visible = seen;
    if (!seen) return;
    g.position.set(d.x, d.y, d.z); g.rotation.y = d.heading;
    patch.current.position.set(d.x, d.y + .035, d.z);
    const dt = Math.min(delta, .1);
    rig.current?.step(dt, d.stride);
    life.step(dt, d.stride, d.heading, playerState.fly ? null : sightOf(d.x, d.z, d.heading, playerState.x, playerState.z));
    bones.tail.forEach((b, i) => bend(b, g, WAG, life.tail[i]));
    bend(bones.neck, g, RIGHT, life.nose * .7); bend(bones.top, g, RIGHT, life.nose * .55); bend(bones.head, g, RIGHT, -life.nose * .25);
    bend(bones.neck, g, UP, life.look * .3); bend(bones.top, g, UP, life.look * .4); bend(bones.head, g, UP, life.look * .3);
    // From the owner's left hand down to the collar.
    const s = Math.sin(owner.heading), c = Math.cos(owner.heading);
    hand.set(owner.x + c * .27 + s * .08, owner.floor + .82, owner.z - s * .27 + c * .08);
    if (bones.top) bones.top.getWorldPosition(collar);
    along.copy(collar).sub(hand);
    l.scale.set(1, along.length(), 1);
    l.quaternion.setFromUnitVectors(UP, along.normalize());
    l.position.copy(hand).add(collar).multiplyScalar(.5);
  });
  return <>
    <group ref={root}><primitive object={scene} dispose={null} /></group>
    <mesh ref={lead} geometry={rope.geometry} material={rope.material} />
    <Patch ref={patch} scale={[.6, 1, .8]} />
  </>;
}
