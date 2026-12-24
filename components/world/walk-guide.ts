import * as T from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { ANIMATION_URL, CYCLE, PEOPLE, gait } from "./people-assets";

const CLIP_NAMES = ["Idle", "Walk", "Run", "Wave", "Talk"] as const;
type Clip = typeof CLIP_NAMES[number];

/**
 * ARIA for the lightweight walk: the same person and motion-captured clips as in the mansion, without React.
 * The group is empty until her files arrive; the walk works without her.
 */
export function createGuide(simple: boolean) {
  const group = new T.Group();
  const actions = new Map<Clip, T.AnimationAction>();
  const weights = new Map<Clip, number>();
  let mixer: T.AnimationMixer | null = null, phase = 0, gone = false;
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  Promise.all([loader.loadAsync(simple ? PEOPLE.aria.lodUrl : PEOPLE.aria.url), loader.loadAsync(ANIMATION_URL.f)]).then(([person, motion]) => {
    if (gone) { disposeTree(person.scene); return; }
    person.scene.traverse((o) => { o.userData.actor = 0; if (o instanceof T.SkinnedMesh) o.frustumCulled = false; });
    mixer = new T.AnimationMixer(person.scene);
    for (const name of CLIP_NAMES) {
      const clip = motion.animations.find((c) => c.name === name);
      if (!clip) continue;
      const action = mixer.clipAction(clip).play();
      weights.set(name, name === "Idle" ? 1 : 0);
      action.setEffectiveWeight(weights.get(name)!);
      actions.set(name, action);
    }
    mixer.update(0);
    group.add(person.scene);
  }).catch((error) => console.warn("The guide could not be loaded.", error));

  /** `speed` is her ground speed in metres per second. */
  function update(dt: number, speed: number, gesture: "Wave" | "Talk" | null) {
    if (!mixer) return;
    const g = gait(speed, "f");
    const still = gesture && speed < .35 ? g.idle : 0;
    const want: Record<Clip, number> = { Idle: g.idle - still, Walk: g.walk, Run: g.run, Wave: gesture === "Wave" ? still : 0, Talk: gesture === "Talk" ? still : 0 };
    phase = (phase + g.rate * dt) % 1;
    const ease = 1 - Math.exp(-9 * dt);
    for (const [name, action] of actions) {
      const now = weights.get(name)!;
      if (name === "Wave" && want.Wave && now < .01) action.time = 0;
      weights.set(name, now + (want[name] - now) * ease);
      action.setEffectiveWeight(weights.get(name)!);
    }
    // Both gaits share one phase, so a blend never mixes a left step with a right one.
    for (const [name, cycle] of [["Walk", CYCLE.f.walk], ["Run", CYCLE.f.run]] as const) {
      const action = actions.get(name);
      if (action) { action.timeScale = 0; action.time = phase * cycle; }
    }
    mixer.update(dt);
  }
  function dispose() {
    gone = true;
    mixer?.stopAllAction();
    disposeTree(group);
  }
  return { group, update, dispose };
}

function disposeTree(root: T.Object3D) {
  root.traverse((o) => {
    if (!(o instanceof T.Mesh)) return;
    o.geometry.dispose();
    if (o instanceof T.SkinnedMesh) o.skeleton.dispose();
    for (const material of Array.isArray(o.material) ? o.material : [o.material]) {
      for (const value of Object.values(material)) if (value instanceof T.Texture) value.dispose();
      material.dispose();
    }
  });
}
