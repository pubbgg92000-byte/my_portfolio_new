"use client";

import { useGLTF } from "@react-three/drei";
import { useFrame, useThree } from "@react-three/fiber";
import { Suspense, useEffect, useRef, useState } from "react";
import { type AnimationAction, AnimationClip, AnimationMixer, AnimationUtils, type Group, type SkinnedMesh } from "three";
import { clone } from "three/examples/jsm/utils/SkeletonUtils.js";
import { groundHeight } from "./layout";
import { pets } from "./companions";
import { isPhone } from "./quality";
import { toast } from "./secrets";

/** The owner's own cats (Pip and Saffron), rigged and animated in their Tabby Lab project. */
const CATS = [
  { name: "Pip", url: "/models/people/pip-v3.glb", pet: pets[0] },
  { name: "Saffron", url: "/models/people/saffron-v3.glb", pet: pets[1] },
];
const FPS = 24;
/** Frame ranges of the single exported clip, from the Tabby Lab notes (idle, steady walk, paw tap). */
const RANGES = { Idle: [1, 18], Walk: [31, 120], Paw: [133, 150] } as const;
const SCALE = 1.1;
/** Playback rate of the walk: the clip's feet cover .145 m/s at rate 1, so this is about .35 m/s. */
const WALK_RATE = 2.4;
/** Seconds of idle, then a walk, then idle again. */
const IDLE_TIME = 16, WALK_TIME = 7, LOOP_RADIUS = .45;

function Cat({ name, url, pet, offset }: { name: string; url: string; pet: typeof pets[number]; offset: number }) {
  const gltf = useGLTF(url);
  const root = useRef<Group>(null);
  const clock = useThree((state) => state.clock);
  const react = useRef(0);
  const phone = useRef(isPhone());
  const [rig, setRig] = useState<{ scene: Group; mixer: AnimationMixer; actions: Record<keyof typeof RANGES, AnimationAction> } | null>(null);
  const y = groundHeight(pet.x, pet.z);
  useEffect(() => {
    const scene = clone(gltf.scene) as Group;
    scene.traverse((o) => { o.frustumCulled = false; });
    const mixer = new AnimationMixer(scene);
    const source = gltf.animations[0];
    const actions = {} as Record<keyof typeof RANGES, AnimationAction>;
    for (const name of Object.keys(RANGES) as (keyof typeof RANGES)[]) {
      const [a, b] = RANGES[name];
      const clip: AnimationClip = AnimationUtils.subclip(source, name, a, b, FPS);
      actions[name] = mixer.clipAction(clip, scene);
      actions[name].play(); actions[name].setEffectiveWeight(0);
    }
    setRig({ scene, mixer, actions });
    return () => { mixer.stopAllAction(); mixer.uncacheRoot(scene); scene.traverse((o) => (o as SkinnedMesh).skeleton?.dispose()); setRig(null); };
  }, [gltf]);
  const weights = useRef({ Idle: 1, Walk: 0, Paw: 0 });
  useFrame(({ camera, clock }, delta) => {
    const g = root.current;
    if (!g || !rig) return;
    const dx = camera.position.x - pet.x, dz = camera.position.z - pet.z;
    g.visible = dx * dx + dz * dz < (phone.current ? 18 : 36) ** 2 && (!phone.current || Math.abs(camera.position.y - y) < 5);
    if (!g.visible) return;
    const k = (clock.elapsedTime + offset) % (IDLE_TIME + WALK_TIME);
    const walking = k > IDLE_TIME;
    let wantYaw = Math.atan2(dx, dz);
    if (walking) {
      // A short loop through its spot; the heading follows the circle's tangent.
      const a = (k - IDLE_TIME) / WALK_TIME * Math.PI * 2;
      g.position.set(pet.x + Math.sin(a) * LOOP_RADIUS, y, pet.z + (Math.cos(a) - 1) * LOOP_RADIUS);
      wantYaw = Math.atan2(Math.cos(a), -Math.sin(a));
    } else g.position.set(pet.x, y, pet.z);
    g.rotation.y += (((wantYaw - g.rotation.y + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI) * Math.min(1, delta * (walking ? 5 : 1.5));
    const pawing = clock.elapsedTime < react.current;
    const want = { Idle: !walking && !pawing ? 1 : 0, Walk: walking && !pawing ? 1 : 0, Paw: pawing ? 1 : 0 };
    const w = weights.current;
    const blend = 1 - Math.exp(-8 * delta);
    for (const name of ["Idle", "Walk", "Paw"] as const) { w[name] += (want[name] - w[name]) * blend; rig.actions[name].setEffectiveWeight(w[name]); }
    rig.actions.Walk.timeScale = WALK_RATE;
    rig.mixer.update(delta);
  });
  return (
    <group ref={root} position={[pet.x, y, pet.z]} scale={SCALE}
      onClick={(event) => { event.stopPropagation(); react.current = clock.elapsedTime + 2.2; toast({ title: name, text: "Purrs. One of Arvind’s own cats.", sound: "purr" }); }}
      onPointerOver={() => { document.body.style.cursor = "pointer"; }}
      onPointerOut={() => { document.body.style.cursor = ""; }}>
      {rig && <primitive object={rig.scene} />}
    </group>
  );
}

export function GlbCats() {
  return <Suspense fallback={null}>{CATS.map((c, i) => <Cat key={c.url} {...c} offset={i * 9} />)}</Suspense>;
}
