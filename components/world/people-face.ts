/** Blinking, talking and smiling, layered over whatever the body is doing. The rig has a small bone for every part of the face. */
import { type Bone, type Object3D, Quaternion, Vector3 } from "three";

/** What the face shows besides talking and smiling. */
export type Mood = "laugh" | "surprised" | null;
export type FaceState = { lids: number; jaw: number; smile: number; brow: number };

/** The face at time `t` (seconds). `seed` keeps people from blinking together. No three.js state, covered by tests. */
export function faceAt(t: number, seed: number, speaking: boolean, friendly: boolean, mood: Mood = null): FaceState {
  // A blink takes about 0.2 s and comes every 3 to 5 seconds.
  const gap = 3.1 + (seed % 1) * 1.9, since = (t + seed * 7) % gap;
  const lids = since < .2 ? Math.sin(since / .2 * Math.PI) : 0;
  // Syllables of uneven size in phrases, with a breath between them.
  const phrase = Math.min(1, Math.max(0, Math.sin(t * 1.15 + seed) * 2.2 + 1.5));
  const syllable = Math.max(0, .45 + .4 * Math.sin(t * 12.4 + seed) + .3 * Math.sin(t * 19.1 + seed * 3));
  // Laughing: the mouth open wide and shaking four times a second, eyes narrowed. Surprise: brows up, mouth a little open, no blinking.
  if (mood === "laugh") return { lids: Math.max(lids, .4), jaw: .55 + .35 * Math.sin(t * 26 + seed), smile: 1.4, brow: .3 };
  if (mood === "surprised") return { lids: 0, jaw: Math.max(.4, speaking ? syllable * phrase : 0), smile: 0, brow: 1.6 };
  return {
    lids, jaw: speaking ? Math.min(1, syllable * phrase) : 0,
    smile: friendly ? (speaking ? .55 : 1) : 0,
    brow: speaking ? Math.max(0, Math.sin(t * .9 + seed * 2)) ** 3 : 0,
  };
}

const AXIS = new Vector3(0, 0, 1), turn = new Quaternion();
/** Bones of the head are in centimetres: x is up, y is forward and z is to the person's left. */
export function createFace(root: Object3D, seed: number) {
  const bone = (name: string) => root.getObjectByName(`Bip01_${name}`) as Bone | undefined;
  const part = (name: string) => { const b = bone(name); return b ? { b, rest: b.position.clone() } : null; };
  const jaw = bone("MJaw"), jawRest = jaw?.quaternion.clone();
  const sides = (["L", "R"] as const).map((s) => ({
    out: s === "L" ? 1 : -1, top: part(`${s}EyeBlinkTop`), bottom: part(`${s}EyeBlinkBottom`), corner: part(`${s}MouthCorner`), cheek: part(`${s}Cheek`),
    inner: part(`${s}InnerEyebrow`), outer: part(`${s}OuterEyebrow`),
  }));
  let smile = 0, brow = 0, open = 0;
  type Part = ReturnType<typeof part>;
  const move = (p: Part, up: number, forward: number, left: number) => { p?.b.position.set(p.rest.x + up, p.rest.y + forward, p.rest.z + left); };
  return {
    /** Call before the clips are applied, so the jaw never turns twice. */
    before() { if (jaw && jawRest) jaw.quaternion.copy(jawRest); },
    after(dt: number, t: number, speaking: boolean, friendly: boolean, mood: Mood = null) {
      const want = faceAt(t, seed, speaking, friendly, mood), ease = 1 - Math.exp(-7 * dt), quick = 1 - Math.exp(-28 * dt);
      smile += (want.smile - smile) * ease; brow += (want.brow - brow) * ease; open += (want.jaw - open) * quick;
      if (jaw && jawRest) { jawRest.copy(jaw.quaternion); jaw.quaternion.premultiply(turn.setFromAxisAngle(AXIS, open * .15)); }
      for (const s of sides) {
        move(s.top, -1.05 * want.lids + brow * .05, 0, 0); move(s.bottom, .28 * want.lids + smile * .06, 0, 0);
        move(s.corner, smile * .38, -smile * .18, s.out * (smile * .3 - open * .12));
        move(s.cheek, smile * .16, smile * .1, 0);
        move(s.inner, brow * .34, 0, 0); move(s.outer, brow * .22, 0, 0);
      }
    },
  };
}
