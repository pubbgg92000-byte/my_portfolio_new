"use client";

import { useGLTF } from "@react-three/drei";
import { useFrame, useThree } from "@react-three/fiber";
import { type ReactNode, Suspense, useEffect, useMemo, useRef, useState } from "react";
import { type AnimationAction, AnimationClip, AnimationMixer, AnimationUtils, type BufferGeometry, ConeGeometry, type Group, Matrix4, Mesh, MeshStandardMaterial, Quaternion, type SkinnedMesh, SphereGeometry, TorusGeometry, Vector3 } from "three";
import { clone } from "three/examples/jsm/utils/SkeletonUtils.js";
import { merge, painted } from "./env-geom";
import { groundHeight, MARKET_HUTS } from "./layout";
import { PLACED, pets } from "./companions";
import { crowdNow } from "./hero-actions";
import { navNow, type Pt3 } from "./nav";
import { canSee } from "./people-view";
import { Walker } from "./walker";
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
/** Seconds of rest between strolls, and the walking speed (m/s) that fits the clip. */
const IDLE_TIME = 13, LOOP_PACE = .35;
/** How far a cat strolls from its own spot (m). */
const TERRITORY = 3.6;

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
type CatProps = { name: string; url: string; pet: { x: number; z: number }; offset: number; festive: boolean; text?: string; clips?: Clips };
function Cat({ name, url, pet, offset, festive, text = "Purrs. One of Arvind’s own cats.", clips = "ranges" }: CatProps) {
  const gltf = useGLTF(url);
  const root = useRef<Group>(null);
  const clock = useThree((state) => state.clock);
  const react = useRef(0);
  const phone = useRef(isPhone());
  const [rig, setRig] = useState<{ scene: Group; mixer: AnimationMixer; actions: Partial<Record<keyof typeof RANGES, AnimationAction>> } | null>(null);
  const y = groundHeight(pet.x, pet.z);
  const walker = useRef<Walker>(null!), rest = useRef(3 + offset);
  if (!walker.current || walker.current.name !== `${pet.x},${pet.z}`) { walker.current = new Walker(pet.x, y, pet.z, 0, .16); walker.current.pace = LOOP_PACE; walker.current.name = `${pet.x},${pet.z}`; }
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
    setRig({ scene, mixer, actions });
    return () => { mixer.stopAllAction(); mixer.uncacheRoot(scene); scene.traverse((o) => (o as SkinnedMesh).skeleton?.dispose()); setRig(null); };
  }, [gltf, clips]);
  const hat = useMemo(() => new Mesh(santaHat(), new MeshStandardMaterial({ vertexColors: true, roughness: .85 })), []);
  useDispose(() => { hat.geometry.dispose(); (hat.material as MeshStandardMaterial).dispose(); }, [hat]);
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
  useFrame(({ camera, clock }, delta) => {
    const g = root.current;
    if (!g || !rig) return;
    const cat = walker.current, p = cat.position, nav = navNow();
    const dx = camera.position.x - p.x, dz = camera.position.z - p.z;
    g.visible = dx * dx + dz * dz < (phone.current ? 18 : 36) ** 2 && (!phone.current || Math.abs(camera.position.y - y) < 5) && canSee(camera, p.x, p.y, p.z);
    if (g.visible && phone.current) {
      // The frame's counter is told apart by time, which is the same for every cat within a frame.
      if (shown.at !== clock.elapsedTime) { shown.at = clock.elapsedTime; shown.n = 0; }
      if (shown.n >= MAX_SHOWN_PHONE) g.visible = false; else shown.n++;
    }
    if (!g.visible) return;
    // A stroll to somewhere nearby on the navmesh, a rest, and home again every other time.
    const pawing = clock.elapsedTime < react.current;
    if (cat.arrived && !pawing && nav && clock.elapsedTime > rest.current) {
      rest.current = clock.elapsedTime + IDLE_TIME * (.6 + Math.random() * .8);
      const home: Pt3 = [pet.x, y, pet.z], to = Math.hypot(p.x - pet.x, p.z - pet.z) > .8 ? home : nav.random(home, TERRITORY, Math.random);
      if (to && Math.hypot(to[0] - pet.x, to[2] - pet.z) < TERRITORY + 1) cat.goTo(nav, to);
    }
    cat.paused = pawing; cat.others = crowdNow.people; cat.faceTo = Math.atan2(dx, dz);
    cat.before(); cat.update(Math.min(delta, .1)); cat.after(Math.min(delta, .1), nav);
    const walking = cat.stride > .06;
    g.position.set(p.x, p.y, p.z); g.rotation.y = cat.heading;
    const want = { Idle: !walking && !pawing ? 1 : 0, Walk: walking && !pawing ? 1 : 0, Paw: pawing ? 1 : 0 };
    const w = weights.current;
    const blend = 1 - Math.exp(-8 * delta);
    for (const name of ["Idle", "Walk", "Paw"] as const) { w[name] += (want[name] - w[name]) * blend; rig.actions[name]?.setEffectiveWeight(w[name]); }
    if (rig.actions.Walk) rig.actions.Walk.timeScale = Math.max(.6, cat.stride / LOOP_PACE) * (clips === "named" ? 1 : WALK_RATE);
    rig.mixer.update(delta);
  });
  return (
    <group ref={root} name={`cat ${name}`} position={[pet.x, y, pet.z]} scale={SCALE}
      onClick={(event) => { event.stopPropagation(); react.current = clock.elapsedTime + 2.2; toast({ title: name, text, sound: "purr" }); }}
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
  useFrame(({ camera }) => { if (!near && Math.hypot(camera.position.x - at.x, camera.position.z - at.z) < reach) setNear(true); });
  return near ? <>{children}</> : null;
}

/** Both cats wait in the entrance hall. At Christmas they wear hats, and Saffron is out at the market instead. The cats from SnowDesk live outside. */
export function GlbCats({ festive = false }: { festive?: boolean }) {
  return (
    <Suspense fallback={null}>
      {CATS.map((c, i) => <Cat key={c.url} {...c} pet={festive && i === 1 ? MARKET_SPOT : c.pet} festive={festive} offset={i * 9} />)}
      {PLACED.filter((c) => c.clips === "named").map((c, i) => (
        <Near key={c.id} at={c.home} reach={90}><Cat name={c.name} url={c.url} pet={c.home} festive={festive} offset={4 + i * 7} text={c.text} clips={c.clips} /></Near>
      ))}
    </Suspense>
  );
}
