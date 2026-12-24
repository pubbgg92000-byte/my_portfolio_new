// How the park deer decide to walk, graze and look up. Pure maths, tested in tests/deer.spec.ts.

export type DeerMode = "walk" | "graze" | "look";
export type DeerClip = "Graze" | "Look" | "Idle";
export type Deer = { s: number; v: number; mode: DeerMode; left: number; rest: DeerClip };
export type Herd = { deer: Deer[]; total: number; random: () => number };

/** Metres per second. */
export const DEER_SPEED = 0.8;
/** Closest two deer may stand on the path, nose to tail, in metres. */
export const DEER_GAP = 4.2;
/** A deer stops and watches a visitor who comes this close. */
export const DEER_SHY = 4.5;

function rng(seed: number) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), a | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

/** The first deer leads; the others start behind it on the same closed path of `total` metres. */
export function createHerd(count: number, total: number, seed = 7): Herd {
  const random = rng(seed);
  const deer = Array.from({ length: count }, (_, i): Deer => ({ s: (total - i * 7.5) % total, v: 0, mode: i % 2 ? "graze" : "walk", left: 6 + random() * 10, rest: i % 2 ? "Graze" : "Idle" }));
  return { deer, total, random };
}

/** Metres from deer `i` to the next one along the path. */
export function gapAhead({ deer, total }: Herd, i: number) {
  let gap = total;
  for (let k = 0; k < deer.length; k++) if (k !== i) gap = Math.min(gap, (deer[k].s - deer[i].s + total) % total);
  return gap;
}

/** `near(i)` is the distance from deer `i` to the visitor. */
export function stepHerd(herd: Herd, dt: number, near: (i: number) => number) {
  const { deer, total, random } = herd;
  deer.forEach((d, i) => {
    d.left -= dt;
    if (d.left <= 0) {
      d.mode = d.mode === "walk" ? "graze" : d.mode === "graze" ? (random() < .6 ? "look" : "walk") : (random() < .7 ? "walk" : "graze");
      d.left = d.mode === "walk" ? 12 + random() * 16 : d.mode === "graze" ? 9 + random() * 9 : 5.8;
    }
    const shy = near(i) < DEER_SHY, blocked = gapAhead(herd, i) < DEER_GAP;
    const want = d.mode === "walk" && !shy && !blocked ? DEER_SPEED : 0;
    d.v += Math.max(-1.6 * dt, Math.min(.7 * dt, want - d.v));
    d.s = (d.s + d.v * dt) % total;
    d.rest = shy ? "Look" : d.mode === "graze" ? "Graze" : d.mode === "look" ? "Look" : "Idle";
  });
}
