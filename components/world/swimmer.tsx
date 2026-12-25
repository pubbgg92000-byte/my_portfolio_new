"use client";

// Arms, legs and head of the visitor in the water: a breaststroke while they get along, sculling while they stay. Mounted after
// <Human>, so that its bones are set after the character's own clip. `swim` (afloat.ts) says how far they lie and count strokes.
import { useFrame } from "@react-three/fiber";
import { type RefObject, useRef } from "react";
import { type Group, type Object3D, Quaternion, Vector3 } from "three";
import { swim } from "./afloat";
import { aim } from "./car-cabin";

type V = [number, number, number];
/** Directions of the limbs in the body's own frame: x outwards, y towards the head, z to the front. [time in the stroke, direction]. */
const LYING: Record<"upper" | "fore" | "thigh" | "calf", [number, V][]> = {
  upper: [[0, [.14, 1, .16]], [.3, [.85, .6, .25]], [.5, [.7, -.15, .5]], [.66, [.3, .35, .7]], [.86, [.14, 1, .2]], [1, [.14, 1, .16]]],
  fore: [[0, [-.02, 1, .08]], [.3, [.6, .7, .45]], [.5, [-.45, .6, .65]], [.66, [-.25, 1, .3]], [.86, [-.03, 1, .1]], [1, [-.02, 1, .08]]],
  thigh: [[0, [.08, -1, 0]], [.4, [.1, -1, .05]], [.62, [.45, -.75, .45]], [.78, [.42, -.95, .08]], [.94, [.08, -1, 0]], [1, [.08, -1, 0]]],
  calf: [[0, [0, -1, -.04]], [.4, [.03, -.9, -.3]], [.62, [.2, -.3, -.9]], [.78, [.5, -.85, -.25]], [.94, [0, -1, -.04]], [1, [0, -1, -.04]]],
};
/** Turn a bone about the body's left-right axis, whatever its parent does. */
function nod(bone: Object3D | undefined, angle: number) {
  if (!bone) return;
  bone.parent!.getWorldQuaternion(above);
  bone.quaternion.premultiply(above).premultiply(tip.setFromAxisAngle(side.set(1, 0, 0).applyQuaternion(turn), angle)).premultiply(above.invert());
  bone.updateMatrixWorld(true);
}
const above = new Quaternion(), tip = new Quaternion(), side = new Vector3();
const from = new Vector3(), to = new Vector3(), upright = new Vector3(), turn = new Quaternion();
function key(track: [number, V][], t: number, out: Vector3) {
  let i = 0;
  while (i < track.length - 2 && t > track[i + 1][0]) i++;
  const [t0, a] = track[i], [t1, b] = track[i + 1], k = Math.min(1, Math.max(0, (t - t0) / (t1 - t0))), e = k * k * (3 - 2 * k);
  return out.set(...a).normalize().lerp(to.set(...b).normalize(), e);
}

export function Swimmer({ body }: { body: RefObject<Group | null> }) {
  const bones = useRef<{ out: number; upper: Object3D; fore: Object3D; hand: Object3D; thigh: Object3D; calf: Object3D; foot: Object3D }[] | null>(null);
  useFrame(({ clock }) => {
    const g = body.current;
    if (!swim.on || !g?.visible) return;
    if (!bones.current) {
      const get = (side: string, name: string) => g.getObjectByName(`Bip01_${side}_${name}`)!;
      const found = (["L", "R"] as const).map((s) => ({ out: s === "L" ? 1 : -1, upper: get(s, "UpperArm"), fore: get(s, "Forearm"), hand: get(s, "Hand"), thigh: get(s, "Thigh"), calf: get(s, "Calf"), foot: get(s, "Foot") }));
      if (!found.every((f) => Object.values(f).every(Boolean))) return;
      bones.current = found;
    }
    g.updateMatrixWorld(true);
    g.getWorldQuaternion(turn);
    const t = swim.stroke % 1, s = clock.elapsedTime, lie = swim.climb >= 0 ? 0 : swim.lie;
    // Lying flat they look ahead over the water, highest while the arms pull and they breathe in.
    const breath = Math.exp(-(((t - .5) / .16) ** 2));
    nod(g.getObjectByName("Bip01_Neck"), -lie * (.42 + breath * .1)); nod(g.getObjectByName("Bip01_Head"), -lie * (.5 + breath * .16));
    for (const b of bones.current) {
      const kick = Math.sin(s * 3.4 + (b.out > 0 ? 0 : Math.PI)), scull = Math.sin(s * 2.3);
      const set = (bone: Object3D, child: Object3D, track: [number, V][], x: number, y: number, z: number) => {
        key(track, t, from).lerp(upright.set(x, y, z).normalize(), 1 - lie);
        aim(bone, child, to.set(from.x * b.out, from.y, from.z).applyQuaternion(turn));
      };
      // Upright: the arms sweep out and in under the surface and the legs tread; on the ladder the hands go up rung by rung.
      if (swim.climb >= 0) { set(b.upper, b.fore, LYING.upper, .2, .5 + kick * .4, .8); set(b.fore, b.hand, LYING.fore, 0, .5, .9); }
      else { set(b.upper, b.fore, LYING.upper, .8 + scull * .15, -.55, .45); set(b.fore, b.hand, LYING.fore, .35 + scull * .6, -.1, .85); }
      set(b.thigh, b.calf, LYING.thigh, .12, -1, .35 + kick * .3);
      set(b.calf, b.foot, LYING.calf, .02, -1, -.3 + kick * .3);
    }
  });
  return null;
}
