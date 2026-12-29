// Human characters: Microsoft Rocketbox adults (MIT) converted to GLB, plus shared motion-captured clips.
// Pure data and blend maths, no three.js, so it is covered by tests/people.spec.ts.
export type PersonId = "aria" | "maya" | "elena" | "daniel" | "omar" | "victor" | "nina" | "leo" | "grace" | "mia" | "sam" | "kabir" | "rohan" | "vikram" | "meera" | "lakshmi";
export type Gender = "f" | "m";
export type PersonSpec = { id: PersonId; name: string; gender: Gender; url: string; lodUrl: string };

const base = "/models/people/";
export const PEOPLE: Record<PersonId, PersonSpec> = {
  aria: { id: "aria", name: "ARIA", gender: "f", url: base + "aria-v4.glb", lodUrl: base + "aria-lod-v4.glb" },
  maya: { id: "maya", name: "Maya", gender: "f", url: base + "maya-v3.glb", lodUrl: base + "maya-lod-v3.glb" },
  elena: { id: "elena", name: "Elena", gender: "f", url: base + "elena-v3.glb", lodUrl: base + "elena-lod-v3.glb" },
  daniel: { id: "daniel", name: "Daniel", gender: "m", url: base + "daniel-v3.glb", lodUrl: base + "daniel-lod-v3.glb" },
  omar: { id: "omar", name: "Omar", gender: "m", url: base + "omar-v3.glb", lodUrl: base + "omar-lod-v3.glb" },
  victor: { id: "victor", name: "Victor", gender: "m", url: base + "victor-v3.glb", lodUrl: base + "victor-lod-v3.glb" },
  // Made with scripts/blender/people-body.py and scripts/pack-person.mjs. Mia and Sam are children.
  nina: { id: "nina", name: "Nina", gender: "f", url: base + "nina-v1.glb", lodUrl: base + "nina-lod-v1.glb" },
  leo: { id: "leo", name: "Leo", gender: "m", url: base + "leo-v1.glb", lodUrl: base + "leo-lod-v1.glb" },
  grace: { id: "grace", name: "Grace", gender: "f", url: base + "grace-v1.glb", lodUrl: base + "grace-lod-v1.glb" },
  mia: { id: "mia", name: "Mia", gender: "f", url: base + "mia-v1.glb", lodUrl: base + "mia-lod-v1.glb" },
  sam: { id: "sam", name: "Sam", gender: "m", url: base + "sam-v1.glb", lodUrl: base + "sam-lod-v1.glb" },
  // Downloads put on the same skeleton with scripts/refit-person.mjs.
  kabir: { id: "kabir", name: "Kabir", gender: "m", url: base + "kabir-v1.glb", lodUrl: base + "kabir-lod-v1.glb" },
  rohan: { id: "rohan", name: "Rohan", gender: "m", url: base + "rohan-v1.glb", lodUrl: base + "rohan-lod-v1.glb" },
  vikram: { id: "vikram", name: "Vikram", gender: "m", url: base + "vikram-v1.glb", lodUrl: base + "vikram-lod-v1.glb" },
  meera: { id: "meera", name: "Meera", gender: "f", url: base + "meera-v1.glb", lodUrl: base + "meera-lod-v1.glb" },
  lakshmi: { id: "lakshmi", name: "Lakshmi", gender: "f", url: base + "lakshmi-v1.glb", lodUrl: base + "lakshmi-lod-v1.glb" },
};
export const VISITOR_IDS: PersonId[] = ["maya", "omar", "elena", "victor"];
/**
 * Other clothes for the people about (the last two of each are worn by the residents, townsfolk.ts), painted in the shader so they cost no download. `tint` is the new colour;
 * "neutral" recolours grey, brown and black cloth (shirts stay as they are), "warm" recolours a red or pink top.
 */
export type Outfit = { tint: string; cloth: "neutral" | "warm" };
const neutral = (...tints: string[]): Outfit[] => tints.map((tint) => ({ tint, cloth: "neutral" }));
const warm = (...tints: string[]): Outfit[] => tints.map((tint) => ({ tint, cloth: "warm" }));
export const OUTFITS: Record<PersonId, Outfit[]> = {
  aria: [], daniel: [], nina: [], leo: [], grace: [], mia: [], sam: [], kabir: [], rohan: [], vikram: [], meera: [], lakshmi: [],
  maya: warm("#4c7a7e", "#ddd6c8", "#b5894a", "#5f5678", "#7c4a63", "#3f6652"),
  elena: neutral("#33404f", "#6b3640", "#3d5a50", "#a8967c", "#6d5f86", "#8a5a3c"),
  omar: neutral("#2f3b4d", "#5e4836", "#4d5440", "#6f7276", "#6a3f3a", "#3c5f66"),
  victor: neutral("#2c3a50", "#75685a", "#565a60", "#3f5147", "#5a4a6c", "#8a7448"),
};
/** One of the people about: who, and which of their outfits (0 is the original). */
export type Look = { person: PersonId; outfit: number };
export const ANIMATION_URL: Record<Gender, string> = { f: base + "anim-female-v3.glb", m: base + "anim-male-v5.glb" };
/** Extra clips only the visitor's avatar needs: a full sprint and the action menu. */
export const HERO_ANIMATION_URL = base + "anim-hero-v3.glb";

/** The visitor's own avatar. */
export const HERO_ID: PersonId = "daniel";

export const CLIPS = ["Idle", "Look", "Walk", "Run", "Talk", "Wave", "Sit", "Present", "Sprint", "Clap", "Cheer", "Phone", "Box"] as const;
export type ClipName = typeof CLIPS[number];
export type HumanGesture = "none" | "wave" | "talk" | "present" | "look" | "clap" | "cheer" | "phone" | "box" | "laugh" | "surprised";
/** A laugh borrows the hands of talking; surprise is all in the face (people-face.ts). */
export const GESTURE_CLIP: Record<HumanGesture, ClipName | null> = { none: null, wave: "Wave", talk: "Talk", present: "Present", look: "Look", clap: "Clap", cheer: "Cheer", phone: "Phone", /** Shadow boxing; men only. */ box: "Box", laugh: "Talk", surprised: null };

const smooth = (a: number, b: number, v: number) => { const x = Math.min(1, Math.max(0, (v - a) / (b - a))); return x * x * (3 - 2 * x); };

/** Metres covered by one cycle of each captured gait, from the pelvis travel. Every cycle starts at the left heel strike, so they share one phase. */
export const STRIDE: Record<Gender, { walk: number; run: number; sprint: number }> = {
  f: { walk: 1.457, run: 2.631, sprint: 2.631 },
  m: { walk: 1.469, run: 2.357, sprint: 3.504 },
};
/** Cycle lengths in seconds. */
export const CYCLE: Record<Gender, { walk: number; run: number; sprint: number }> = {
  f: { walk: 1.2, run: .8333, sprint: .8333 },
  m: { walk: 1.2, run: .7667, sprint: .6 },
};

/** Ground speeds (m/s) where one gait hands over to the next. The bands are short because people do not hold a pose between a walk and a run. */
export const GAIT_BANDS = { walkToRun: [1.8, 2.5], runToSprint: [4.1, 5.4] } as const;

/**
 * Gait for a ground speed: blend weights that sum to 1, and the shared phase rate in cycles per second. The rate comes
 * from the blended stride, so the planted foot keeps pace with the ground.
 */
export function gait(speed: number, gender: Gender = "f", canSprint = false) {
  const s = STRIDE[gender];
  const moving = smooth(.04, .45, speed);
  const toRun = smooth(...GAIT_BANDS.walkToRun, speed);
  const toSprint = canSprint ? smooth(...GAIT_BANDS.runToSprint, speed) : 0;
  const walk = 1 - toRun, sprint = toRun * toSprint, run = toRun - sprint;
  const stride = walk * s.walk + run * s.run + sprint * s.sprint;
  return { idle: 1 - moving, walk: moving * walk, run: moving * run, sprint: moving * sprint, rate: Math.max(.25, speed / stride) };
}
/** Blend weights only (idle / walk / run / sprint). */
export const locomotionWeights = (speed: number, gender: Gender = "f", canSprint = false) => {
  const { idle, walk, run, sprint } = gait(speed, gender, canSprint);
  return { idle, walk, run, sprint };
};
