/**
 * Feet that stand on what is drawn. The captured clips walk on a flat floor; on stairs, kerbs and slopes one foot would hang in the
 * air and the other sink in. After the clip has set its pose, this finds the ground under each sole, lets the hips down as far as
 * the lower foot needs, bends the knees to reach (a two-bone solve) and tips the sole to the slope.
 */
import { type Bone, type Object3D, Quaternion, Vector3 } from "three";
import { soleHeight } from "./layout";

/** Ground more than this above or below the body belongs to something else: a wall, a drop. */
const REACH = .42;
/** From the ankle: back to the heel, forward to the ball of the foot and to the toe (m, for a grown-up). */
const HEEL = .06, BALL = .11, TOE = .27;
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

const hip = new Vector3(), knee = new Vector3(), ankle = new Vector3(), goal = new Vector3(), ahead = new Vector3(), right = new Vector3(), line = new Vector3(), pole = new Vector3();
const here = new Vector3(), there = new Vector3(), at = new Vector3();
const q = new Quaternion(), turn = new Quaternion(), up = new Quaternion(), sole = new Quaternion();

/** Turns `bone` so that `child` lies in this world direction from it. */
function point(bone: Object3D, child: Object3D, to: Vector3) {
  bone.getWorldPosition(here); child.getWorldPosition(there).sub(here).normalize();
  turn.setFromUnitVectors(there, to.normalize());
  bone.getWorldQuaternion(q).premultiply(turn);
  bone.quaternion.copy(bone.parent!.getWorldQuaternion(up).invert().multiply(q));
  bone.updateMatrixWorld(true);
}

/** Puts the ankle at `target` (world) by turning thigh and shin; the knee keeps to the side it was on, or goes forward. */
export function reach(thigh: Object3D, calf: Object3D, foot: Object3D, target: Vector3, forward: Vector3) {
  thigh.getWorldPosition(hip); calf.getWorldPosition(knee); foot.getWorldPosition(ankle);
  const a = hip.distanceTo(knee), b = knee.distanceTo(ankle);
  line.copy(target).sub(hip);
  const d = clamp(line.length(), Math.abs(a - b) + .01, (a + b) * .9995);
  line.normalize();
  // Which way the knee points now, and a little forward for a leg that is all but straight.
  at.copy(ankle).sub(hip).normalize();
  pole.copy(knee).sub(hip); pole.addScaledVector(at, -pole.dot(at)).addScaledVector(forward, .03);
  pole.addScaledVector(line, -pole.dot(line)).normalize();
  const along = (a * a - b * b + d * d) / (2 * d), out = Math.sqrt(Math.max(0, a * a - along * along));
  point(thigh, calf, at.copy(line).multiplyScalar(along).addScaledVector(pole, out));
  calf.getWorldPosition(knee);
  point(calf, foot, at.copy(hip).addScaledVector(line, d).sub(knee));
}

/** What carries the whole body. Found from the pelvis: the visitor's own bodies have another name for it than everybody else's. */
export const hipsOf = (root: Object3D) => root.getObjectByName("Bip01_Pelvis")?.parent ?? null;

type Leg = { thigh: Bone; calf: Bone; foot: Bone; off: number; pitch: number };
export function createFeet(root: Object3D, size: number, ground: typeof soleHeight = soleHeight) {
  const get = (name: string) => root.getObjectByName(`Bip01_${name}`) as Bone | undefined, hips = hipsOf(root);
  const legs = (["L", "R"] as const).map((s) => ({ thigh: get(`${s}_Thigh`)!, calf: get(`${s}_Calf`)!, foot: get(`${s}_Foot`)!, off: 0, pitch: 0 }));
  // No clip moves this one, so it has to be put back here, or a body on stairs would sink a little more every frame.
  const home = hips?.position.clone();
  let low = 0, on = 0;
  const ready = !!hips?.parent && legs.every((l) => l.thigh && l.calf && l.foot);
  return {
    legs: legs as readonly Leg[],
    /** After the mixer. `stand` is false in the air, on a seat, in the water: the pose of the clip comes back. */
    update(dt: number, stand: boolean) {
      if (!ready) return;
      hips!.position.copy(home!);
      on += (Number(stand) - on) * (1 - Math.exp(-dt * 14));
      if (on < .02) { low = 0; for (const l of legs) l.off = l.pitch = 0; return; }
      root.updateWorldMatrix(true, true);
      const e = root.matrixWorld.elements, base = e[13], scale = Math.hypot(e[8], e[9], e[10]), s = size * scale;
      ahead.set(e[8], 0, e[10]).normalize(); right.set(ahead.z, 0, -ahead.x);
      const quick = 1 - Math.exp(-dt * 20);
      let busy = Math.abs(low) > .003;
      for (const l of legs) {
        l.foot.getWorldPosition(ankle);
        const under = (d: number) => { const h = ground(ankle.x + ahead.x * d * s, ankle.z + ahead.z * d * s, base) - base; return Math.abs(h) > REACH ? 0 : h; };
        const heel = under(-HEEL), ball = under(BALL), toe = under(TOE), lifted = ankle.y - base > .15 * s;
        const back = (ball - heel) / (BALL + HEEL) / s, front = (toe - ball) / (TOE - BALL) / s;
        // An edge under the foot is a step, not a slope: the sole stays level and rests on the highest thing below it, as a stiff
        // shoe does. A foot in the air looks further ahead, so that the toe clears the next step instead of passing through it.
        const edge = Math.abs(front - back) > .3, want = edge || lifted ? Math.max(heel, ball, toe, lifted ? under(TOE + .16) : -REACH) : ball;
        l.off += (want - l.off) * (want > l.off ? 1 - Math.exp(-dt * 45) : quick);
        l.pitch += ((edge ? 0 : Math.atan(clamp(back, -.6, .6))) - l.pitch) * quick;
        if (Math.abs(l.off) > .003 || Math.abs(l.pitch) > .01) busy = true;
      }
      if (!busy) return;
      low += (Math.min(legs[0].off, legs[1].off) - low) * (1 - Math.exp(-dt * 12));
      const goals = legs.map((l) => { l.foot.getWorldPosition(goal); return [goal.x, goal.y + l.off * on, goal.z] as const; });
      const soles = legs.map((l) => l.foot.getWorldQuaternion(new Quaternion()));
      // The hips are moved in the world, whatever way their parent lies.
      hips!.getWorldPosition(at); at.y += low * on;
      hips!.position.copy(hips!.parent!.worldToLocal(at)); hips!.updateMatrixWorld(true);
      legs.forEach((l, i) => {
        reach(l.thigh, l.calf, l.foot, goal.set(...goals[i]), ahead);
        sole.setFromAxisAngle(right, -l.pitch * on).multiply(soles[i]);
        l.foot.quaternion.copy(l.foot.parent!.getWorldQuaternion(up).invert().multiply(sole));
        l.foot.updateMatrixWorld(true);
      });
    },
  };
}
