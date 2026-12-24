// Human characters: Microsoft Rocketbox adults (MIT) converted to GLB, plus shared motion-captured clips.
// Pure data and blend maths, no three.js, so it is covered by tests/people.spec.ts.
export type PersonId = "aria" | "maya" | "elena" | "daniel" | "omar" | "victor";
export type Gender = "f" | "m";
export type PersonSpec = { id: PersonId; name: string; gender: Gender; url: string; lodUrl: string };

const base = "/models/people/";
export const PEOPLE: Record<PersonId, PersonSpec> = {
  aria: { id: "aria", name: "ARIA", gender: "f", url: base + "aria-v2.glb", lodUrl: base + "aria-lod-v2.glb" },
  maya: { id: "maya", name: "Maya", gender: "f", url: base + "maya-v2.glb", lodUrl: base + "maya-lod-v2.glb" },
  elena: { id: "elena", name: "Elena", gender: "f", url: base + "elena-v2.glb", lodUrl: base + "elena-lod-v2.glb" },
  daniel: { id: "daniel", name: "Daniel", gender: "m", url: base + "daniel-v2.glb", lodUrl: base + "daniel-lod-v2.glb" },
  omar: { id: "omar", name: "Omar", gender: "m", url: base + "omar-v2.glb", lodUrl: base + "omar-lod-v2.glb" },
  victor: { id: "victor", name: "Victor", gender: "m", url: base + "victor-v2.glb", lodUrl: base + "victor-lod-v2.glb" },
};
export const VISITOR_IDS: PersonId[] = ["maya", "omar", "elena", "victor"];
export const ANIMATION_URL: Record<Gender, string> = { f: base + "anim-female-v2.glb", m: base + "anim-male-v2.glb" };

/** The visitor's own avatar. */
export const HERO_ID: PersonId = "daniel";

export const CLIPS = ["Idle", "Look", "Walk", "Run", "Talk", "Wave", "Sit", "Present"] as const;
export type ClipName = typeof CLIPS[number];
export type HumanGesture = "none" | "wave" | "talk" | "present" | "look";
export const GESTURE_CLIP: Record<HumanGesture, ClipName | null> = { none: null, wave: "Wave", talk: "Talk", present: "Present", look: "Look" };

const smooth = (a: number, b: number, v: number) => { const x = Math.min(1, Math.max(0, (v - a) / (b - a))); return x * x * (3 - 2 * x); };

/** Stride per cycle (m) and cycle length (s) of the captured walk and run, from the pelvis travel. `runPhase` is where the run cycle matches the walk's feet (the male run starts on the other foot). */
export const STRIDE: Record<Gender, { walk: number; run: number; walkDur: number; runDur: number; runPhase: number }> = {
  f: { walk: 1.214 * 1.233, run: 3.157 * .867, walkDur: 1.233, runDur: .867, runPhase: 0 },
  m: { walk: 1.012 * 1.233, run: 3.075 * .8, walkDur: 1.233, runDur: .8, runPhase: .5 },
};
/** How far the hips drop (m) in the Sit clip: the capture stored the hip height on the armature object, which the export drops. */
export const SIT_DROP: Record<Gender, number> = { f: .308, m: .303 };
/** Natural cadence in cycles per second (2.4 steps/s) held while the stride lengthens into a run. */
const CADENCE = 1.2;
/** Stride per cycle when the run pose is mixed in at weight `w` (the two cycles are phase-matched). */
const strideAt = (s: { walk: number; run: number }, w: number) => s.walk + w * (s.run - s.walk);

/**
 * Gait for a ground speed. Instead of racing the walk clip, the stride lengthens by blending in the run pose at a
 * natural cadence, so the feet keep pace with the ground. Walk and run share one phase advancing `rate` cycles per second.
 * The weights sum to 1.
 */
export function gait(speed: number, gender: Gender = "f") {
  const s = STRIDE[gender];
  const moving = smooth(.04, .55, speed);
  const want = speed / CADENCE;
  let lo = 0, hi = 1;
  if (want <= s.walk) hi = 0; else if (want >= s.run) lo = 1;
  else for (let i = 0; i < 14; i++) { const mid = (lo + hi) / 2; if (strideAt(s, mid) < want) lo = mid; else hi = mid; }
  const toRun = hi === 0 ? 0 : lo;
  return { idle: Math.max(0, 1 - moving), walk: moving * (1 - toRun), run: moving * toRun, rate: Math.max(.3, speed / strideAt(s, toRun)) };
}
/** Blend weights only (idle / walk / run). */
export const locomotionWeights = (speed: number, gender: Gender = "f") => { const g = gait(speed, gender); return { idle: g.idle, walk: g.walk, run: g.run }; };
