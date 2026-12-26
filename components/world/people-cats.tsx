"use client";

import { useGLTF } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { type ReactNode, Suspense, useEffect, useMemo, useRef, useState } from "react";
import { type AnimationAction, AnimationClip, AnimationMixer, AnimationUtils, type BufferGeometry, ConeGeometry, type Group, Matrix4, Mesh, MeshStandardMaterial, Quaternion, type SkinnedMesh, SphereGeometry, TorusGeometry, Vector3 } from "three";
import { clone } from "three/examples/jsm/utils/SkeletonUtils.js";
import { merge, painted } from "./env-geom";
import { groundHeight, MARKET_HUTS, SKILLS } from "./layout";
import { PLACED, pets } from "./companions";
import { crowdNow } from "./hero-actions";
import { navNow } from "./nav";
import { canSee } from "./people-view";
import { CatLife, CITY_CATS } from "./beauty-cat-life";
import { catPose } from "./beauty-cat-pose";
import { playerState } from "./player-state";
import { openDraws, take } from "./draw-budget";
import { isPhone } from "./quality";
import { toast } from "./secrets";
import { useDispose } from "./use-dispose";

/** The owner's own cats (Pip and Saffron), rigged and animated in their Tabby Lab project. */
const CATS = [
  { name: "Pip", url: "/models/people/pip-v3.glb", pet: pets[0], clips: "ranges" as const },
  { name: "Saffron", url: "/models/people/saffron-v3.glb", pet: pets[1], clips: "ranges" as const },
];
const FPS = 24;
/** Frame ranges of the single exported clip, from the Tabby Lab notes (idle, steady walk, paw tap). */
const RANGES = { Idle: [1, 18], Walk: [31, 120], Paw: [133, 150] } as const;
const SCALE = 1.1;
/** Playback rate of the walk: the clip's feet cover .145 m/s at rate 1, so this is about .35 m/s. */
const WALK_RATE = 2.4;
const LOOP_PACE = .35;

/** A small Santa hat: one unit is the space between the ears. */
function santaHat() {
  const flat = (g: BufferGeometry) => { const out = g.index ? g.toNonIndexed() : g; out.deleteAttribute("uv"); return out; };
  const cone = new ConeGeometry(.52, 1.25, 14, 5, true).translate(0, .625, 0), p = cone.attributes.position;
  // The tip flops over to one side.
  for (let i = 0; i < p.count; i++) { const k = Math.max(0, p.getY(i) - .35); p.setX(i, p.getX(i) + k * k * .75); p.setY(i, p.getY(i) - k * k * .35); }
  cone.computeVertexNormals();
  return merge([painted(flat(cone), "#c4202c"), painted(flat(new TorusGeometry(.5, .13, 7, 16).rotateX(Math.PI / 2).translate(0, .06, 0)), "#f6f3ee"), painted(flat(new SphereGeometry(.17, 10, 8).translate(.62, .98, 0)), "#f6f3ee")]);
}

/** Cats drawn in the frame so far, so that a phone never draws more than two at once. */
const shown = { at: -1, n: 0 };
const MAX_SHOWN_PHONE = 2;

type Clips = "ranges" | "named";
type CatProps = { name: string; url: string; pet: { x: number; z: number }; offset: number; festive: boolean; text?: string; coat?: string; clips?: Clips };
function Cat({ name, url, pet, offset, festive, coat, text = "Purrs. One of Arvind’s own cats.", clips = "ranges" }: CatProps) {
  const gltf = useGLTF(url);
  const root = useRef<Group>(null);
  const react = useRef(false);
  const phone = useRef(isPhone());
  const [rig, setRig] = useState<{ scene: Group; pose: ReturnType<typeof catPose>; mixer: AnimationMixer; actions: Partial<Record<keyof typeof RANGES, AnimationAction>> } | null>(null);
  const y = groundHeight(pet.x, pet.z);
  const life = useMemo(() => new CatLife(pet.x, pet.z, offset), [pet.x, pet.z, offset]);
  useEffect(() => life.join(), [life]);
  const hat = useMemo(() => new Mesh(santaHat(), new MeshStandardMaterial({ vertexColors: true, roughness: .85 })), []);
  useDispose(() => { hat.geometry.dispose(); (hat.material as MeshStandardMaterial).dispose(); }, [hat]);
  useEffect(() => {
    const scene = clone(gltf.scene) as Group;
    scene.traverse((o) => { o.frustumCulled = false; });
    const mixer = new AnimationMixer(scene);
    const actions: Partial<Record<keyof typeof RANGES, AnimationAction>> = {};
    if (clips === "named") {
      // The cats from SnowDesk's Classic set carry a clip called Walk; standing still is the model's own base shape.
      const walk = gltf.animations.find((c) => c.name === "Walk");
      if (walk) { actions.Walk = mixer.clipAction(walk, scene); actions.Walk.play(); actions.Walk.setEffectiveWeight(0); }
    } else {
      const source = gltf.animations[0];
      for (const name of Object.keys(RANGES) as (keyof typeof RANGES)[]) {
        const [a, b] = RANGES[name];
        const clip: AnimationClip = AnimationUtils.subclip(source, name, a, b, FPS);
        actions[name] = mixer.clipAction(clip, scene);
        actions[name]!.play(); actions[name]!.setEffectiveWeight(0);
      }
    }
    const pose = catPose(scene, hat, url.includes("kitten"), coat);
    setRig({ scene, mixer, actions, pose });
    return () => { pose.dispose(); mixer.stopAllAction(); mixer.uncacheRoot(scene); scene.traverse((o) => (o as SkinnedMesh).skeleton?.dispose()); setRig(null); };
  }, [gltf, clips, coat, hat, url]);
  useEffect(() => {
    if (!rig || !festive) return;
    const [head, left, right] = ["head", "ear1", "ear-1"].map((n) => rig.scene.getObjectByName(n));
    if (!head || !left || !right) return;
    // Measured on the cat at rest: between the ears, and as wide as the space there. From then on it moves with the head.
    rig.scene.updateMatrixWorld(true);
    const a = left.getWorldPosition(new Vector3()), b = right.getWorldPosition(new Vector3()), size = a.distanceTo(b);
    hat.matrixAutoUpdate = false;
    hat.matrix.copy(head.matrixWorld).invert().multiply(new Matrix4().compose(a.add(b).multiplyScalar(.5).add(new Vector3(0, size * .1, 0)), rig.scene.getWorldQuaternion(new Quaternion()), new Vector3().setScalar(size)));
    head.add(hat);
    return () => { hat.removeFromParent(); };
  }, [rig, festive, hat]);
  const weights = useRef({ Idle: 1, Walk: 0, Paw: 0 });
  useFrame(({ camera, clock, gl }, delta) => {
    const g = root.current;
    if (!g || !rig) return;
    const cat = life.body, p = cat.position, nav = navNow();
    const dx = camera.position.x - p.x, dz = camera.position.z - p.z;
    g.visible = dx * dx + dz * dz < (phone.current ? 18 : 36) ** 2 && (!phone.current || Math.abs(camera.position.y - y) < 5) && canSee(camera, p.x, p.y, p.z);
    if (g.visible) {
      if (shown.at !== clock.elapsedTime) { shown.at = clock.elapsedTime; shown.n = 0; }
      if (phone.current && shown.n >= MAX_SHOWN_PHONE) g.visible = false;
      if (g.visible && coat) {
        openDraws(gl.info.render, delta, phone.current);
        g.visible = take(festive ? 2 : 1, festive ? 6100 : 5200);
      }
      if (g.visible) shown.n++;
    }
    // Keep a follower moving just behind the visitor, without drawing it.
    if (!g.visible && (playerState.fly || Math.hypot(p.x - playerState.x, p.z - playerState.z) > 8)) { life.pause(); return; }
    const dt = Math.min(delta, .1);
    const tapped = react.current;
    react.current = false;
    life.tick(dt, nav, tapped);
    life.avoid(crowdNow.people);
    cat.before(); cat.update(dt); cat.after(dt, nav);
    if (!g.visible) return;
    // The Skills Garden pavers in places.tsx sit 5 cm above the lawn.
    const floor = Math.hypot(p.x - SKILLS.x, p.z - SKILLS.z) < SKILLS.radius + 5 ? Math.max(p.y, .05) : p.y;
    g.position.set(p.x, floor, p.z);
    // Tabby Lab faces +X, whereas Classic and Walker both face +Z.
    g.rotation.y = cat.heading - (clips === "ranges" ? Math.PI / 2 : 0);
    g.userData.mood = life.mood;
    rig.pose.update(life, g.position, clock.elapsedTime, dt, SCALE);
    const walking = cat.stride > .06;
    const pawing = !walking && (life.mood === "greet" || life.mood === "play");
    const want = { Idle: !walking && !pawing ? 1 : 0, Walk: walking ? 1 : 0, Paw: pawing ? 1 : 0 };
    const w = weights.current;
    const blend = 1 - Math.exp(-8 * dt);
    for (const name of ["Idle", "Walk", "Paw"] as const) { w[name] += (want[name] - w[name]) * blend; rig.actions[name]?.setEffectiveWeight(w[name]); }
    if (rig.actions.Walk) rig.actions.Walk.timeScale = Math.max(.6, cat.stride / LOOP_PACE) * (clips === "named" ? 1 : WALK_RATE);
    rig.mixer.update(dt);
  });
  return (
    <group ref={root} name={`cat ${name}`} position={[pet.x, y, pet.z]} scale={SCALE}
      onClick={(event) => { event.stopPropagation(); react.current = true; toast({ title: name, text, sound: "purr" }); }}
      onPointerOver={() => { document.body.style.cursor = "pointer"; }}
      onPointerOut={() => { document.body.style.cursor = ""; }}>
      {rig && <primitive object={rig.scene} />}
    </group>
  );
}

/** A cat that lives in the courtyard of the Lantern Quarter. */
export const YardCat = ({ at }: { at: { x: number; z: number } }) => <Cat {...CATS[1]} name="Courtyard cat" text="Purrs, and goes back to watching the well." pet={at} festive={false} offset={5} />;

/** Beside the middle market hut, where the visitor passes. */
const HUT = MARKET_HUTS[1], MARKET_SPOT = { x: HUT.x + Math.sin(HUT.facing) * 2 + Math.cos(HUT.facing) * 2.3, z: HUT.z + Math.cos(HUT.facing) * 2 - Math.sin(HUT.facing) * 2.3 };

/** Loads a far-away cat's model only once the visitor has come within `reach` metres, so that the start-up does not wait for it. */
function Near({ at, reach, children }: { at: { x: number; z: number }; reach: number; children: ReactNode }) {
  const [near, setNear] = useState(false);
  useFrame(({ camera }) => {
    const d = Math.hypot(camera.position.x - at.x, camera.position.z - at.z);
    if (!near && d < reach) setNear(true);
    else if (near && d > reach + 25) setNear(false);
  });
  return near ? <Suspense fallback={null}>{children}</Suspense> : null;
}

/** Both cats wait in the entrance hall. At Christmas they wear hats, and Saffron is out at the market instead. The cats from SnowDesk live outside. */
export function GlbCats({ festive = false }: { festive?: boolean }) {
  return (
    <Suspense fallback={null}>
      {CATS.map((c, i) => <Cat key={c.url} {...c} pet={festive && i === 1 ? MARKET_SPOT : c.pet} festive={festive} offset={i * 9} />)}
      {PLACED.filter((c) => c.clips === "named").map((c, i) => (
        <Near key={c.id} at={c.home} reach={90}><Cat name={c.name} url={c.url} pet={c.home} festive={festive} offset={4 + i * 7} text={c.text} clips={c.clips} /></Near>
      ))}
      {CITY_CATS.map((c, i) => (
        <Near key={c.name} at={c} reach={42}>
          <Cat name={c.name} pet={c} coat={c.coat} clips="named" festive={festive} offset={i + 12}
            url={"small" in c ? "/models/animals/kitten-v1.glb" : "/models/animals/midnight-v1.glb"}
            text={`${c.name} purrs. Try walking a little way together.`} />
        </Near>
      ))}
    </Suspense>
  );
}
