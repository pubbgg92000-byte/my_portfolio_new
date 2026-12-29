"use client";

// The visitor's own body in the car: the same character that walks (HERO_ID), put on the seat and carried through the door.
// traffic-drive.tsx writes `rig` every frame; the interior itself (seats, dashboard, steering wheel) is geometry built in code
// by `buildInterior` in traffic-vehicles.ts and drawn with the car.
import { useFrame } from "@react-three/fiber";
import { type RefObject, useEffect, useMemo, useRef } from "react";
import { type Bone, type Group, Matrix4, type Object3D, Quaternion, Vector3 } from "three";
import { carQuat } from "./aria-ride";
import { HERO_ID, type PersonId } from "./people-assets";
import { Human, type HumanControl, newControl } from "./people-human";
import { isPhone } from "./quality";
import { ride } from "./ride";

/** What the car tells the driver's body each frame. */
export type DriverRig = {
  /** Draw the body (false while the visitor walks about). */
  visible: boolean;
  /** Where the origin of the body (between the feet) stands in the world, turned as the car is. */
  matrix: Matrix4;
  control: HumanControl;
  /** The view from the driver's eyes: the head is not drawn, or the camera would sit inside it. */
  seatView: boolean;
  /** Where the head's bone is in the body's own frame, measured from the seated pose itself; null until the body has been drawn once. */
  eye: Vector3 | null;
  /** Where the two hands belong on the steering wheel's rim, in the world; `on` is false when the wheel is not held (walking, getting in). */
  grip: { on: boolean; left: Vector3; right: Vector3 };
  /** Height of the cabin floor in the body's own frame (m), where the feet go; null while the driver is not in the seat. */
  floor: number | null;
};
export const newDriverRig = (): DriverRig => ({ visible: false, matrix: new Matrix4(), control: { ...newControl(), hidden: true }, seatView: false, eye: null, grip: { on: false, left: new Vector3(), right: new Vector3() }, floor: null });
/** From the head's bone to the eyes, in the body's frame (m): up, and forward of the collar and the shoulders. */
export const EYES = new Vector3(0, .09, .11);
const at = new Vector3(), inverse = new Matrix4();
const s = new Vector3(), t = new Vector3(), e = new Vector3(), dir = new Vector3(), hint = new Vector3(), side = new Vector3(), q1 = new Quaternion(), q2 = new Quaternion(), q3 = new Quaternion();

/** Turn a bone so that its child lies in the world direction `direction` from it. */
export function aim(bone: Object3D, child: Object3D, direction: Vector3) {
  bone.getWorldPosition(s); child.getWorldPosition(t).sub(s).normalize();
  q2.setFromUnitVectors(t, direction.normalize());
  bone.getWorldQuaternion(q1).premultiply(q2);
  bone.parent!.getWorldQuaternion(q3).invert();
  bone.quaternion.copy(q3.multiply(q1));
  bone.updateMatrixWorld(true);
}
/**
 * Reach one arm or leg to a point in the world with two bones: the elbow (or knee) goes to where the two bone lengths allow, bent
 * towards `bend`, then the forearm points at the hand's place. If the point is out of reach the arm stretches towards it.
 */
function reach(upper: Object3D, fore: Object3D, hand: Object3D, target: Vector3, bend: Vector3) {
  upper.getWorldPosition(s); fore.getWorldPosition(e); hand.getWorldPosition(t);
  const l1 = e.distanceTo(s), l2 = t.distanceTo(e);
  dir.copy(target).sub(s);
  const far = dir.length();
  if (far < 1e-3) return;
  dir.divideScalar(far);
  const d = Math.min(far, l1 + l2 - .002), a = (l1 * l1 - l2 * l2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, l1 * l1 - a * a));
  // Which way the elbow bends, made perpendicular to the line from shoulder to hand.
  hint.copy(bend); hint.addScaledVector(dir, -hint.dot(dir)).normalize();
  side.copy(s).addScaledVector(dir, a).addScaledVector(hint, h);
  const elbow = side.clone(), hand0 = s.clone().addScaledVector(dir, d);
  aim(upper, fore, elbow.sub(s));
  aim(fore, hand, hand0.sub(elbow.copy(side)));
}

/** The ankle's bone above the sole, and how far the legs are stretched: a share of their full length (m). */
const ANKLE = .1, STRETCH = .8;
type Leg = { thigh: Object3D; calf: Object3D; foot: Object3D };
const hip = new Vector3(), knee = new Vector3(), ankle = new Vector3(), goal = new Vector3(), up = new Vector3(), level = new Quaternion();
/**
 * One foot on the cabin floor, out in front towards the pedals, the knee up. The foot stays as level as the clip has it. `body` is a
 * frame that is turned as the car is and `floor` the height in it; `share` (0 to 1) goes from where the clip has the foot to there.
 */
function plant({ thigh, calf, foot }: Leg, body: Matrix4, floor: number, share = 1) {
  foot.getWorldQuaternion(level);
  thigh.getWorldPosition(hip); calf.getWorldPosition(knee); foot.getWorldPosition(ankle);
  const long = (hip.distanceTo(knee) + knee.distanceTo(ankle)) * STRETCH;
  inverse.copy(body).invert(); hip.applyMatrix4(inverse); ankle.applyMatrix4(inverse);
  const drop = hip.y - (floor + ANKLE);
  ankle.lerp(goal.set(ankle.x, floor + ANKLE, hip.z + Math.sqrt(Math.max(.04, long * long - drop * drop))), share).applyMatrix4(body);
  reach(thigh, calf, foot, ankle, up.set(0, 1, 0).transformDirection(body));
  foot.quaternion.copy(calf.getWorldQuaternion(q3).invert().multiply(level));
  foot.updateMatrixWorld(true);
}

const findLegs = (root: Object3D): Leg[] => {
  const found = ["L", "R"].map((k) => ({ thigh: root.getObjectByName(`Bip01_${k}_Thigh`), calf: root.getObjectByName(`Bip01_${k}_Calf`), foot: root.getObjectByName(`Bip01_${k}_Foot`) }));
  return found.every((l) => l.thigh && l.calf && l.foot) ? (found as Leg[]) : [];
};

/** Whoever sits beside the visitor: a person whose feet go to the cabin floor as they settle in the seat (`seated`, 0 at the door to 1). */
export function SeatedRider({ person, control, seated }: { person: PersonId; control: RefObject<HumanControl>; seated: () => number }) {
  const group = useRef<Group>(null), legs = useRef<Leg[] | null>(null), frame = useMemo(() => new Matrix4(), []);
  // After the character's own update, as below.
  useFrame(() => {
    const g = group.current, share = Math.min(1, Math.max(0, (seated() - .8) / .2));
    if (!g || !share || !control.current.sit || control.current.hidden) return;
    legs.current ??= findLegs(g);
    const at = ride.seat;
    frame.makeRotationFromQuaternion(q1.set(...carQuat(at.yaw, at.pitch, at.roll))).setPosition(at.x, at.y, at.z);
    g.updateWorldMatrix(true, true);
    for (const l of legs.current) plant(l, frame, -ride.legroom, share);
  });
  return <group ref={group}><Human person={person} control={control} shadows /></group>;
}

const HEAD = /(^|[:_])head$/i;
const findHead = (root: Object3D) => { let found: Bone | null = null; root.traverse((o) => { if (!found && (o as Bone).isBone && HEAD.test(o.name)) found = o as Bone; }); return found as Bone | null; };

export function SeatedDriver({ rig }: { rig: DriverRig }) {
  const group = useRef<Group>(null);
  const control = useRef<HumanControl>(rig.control);
  const head = useRef<Bone | null>(null);
  const arms = useRef<{ upper: Object3D; fore: Object3D; hand: Object3D; out: number }[] | null>(null);
  const legs = useRef<Leg[] | null>(null);
  const outwards = useMemo(() => new Vector3(), []), phone = useMemo(isPhone, []);
  useEffect(() => { head.current = null; arms.current = null; legs.current = null; }, []);
  // After the character's own update (its useFrame subscribed first, as a child), so that the scale below is the last word.
  useFrame(() => {
    const g = group.current;
    if (!g) return;
    g.visible = rig.visible;
    g.matrix.copy(rig.matrix); g.matrixWorldNeedsUpdate = true;
    if (!rig.visible) return;
    // A car casts no shadow on a phone, so whoever sits in it must not cast one through the floor.
    if (phone) rig.control.shadow = !rig.control.sit;
    head.current ??= findHead(g);
    // Both hands on the wheel, after the clip has played: the arm bones are put right here, as the head is below.
    if (rig.grip.on && rig.control.sit) {
      if (!arms.current) {
        const found = (["L", "R"] as const).map((k) => ({ upper: g.getObjectByName(`Bip01_${k}_UpperArm`), fore: g.getObjectByName(`Bip01_${k}_Forearm`), hand: g.getObjectByName(`Bip01_${k}_Hand`), out: k === "L" ? 1 : -1 }));
        arms.current = found.every((a) => a.upper && a.fore && a.hand) ? (found as { upper: Object3D; fore: Object3D; hand: Object3D; out: number }[]) : [];
      }
      if (arms.current.length) {
        g.updateMatrixWorld(true);
        // The car's own +X (to the driver's left) in the world, from the body's turn.
        for (const a of arms.current) reach(a.upper, a.fore, a.hand, a.out > 0 ? rig.grip.left : rig.grip.right, outwards.set(1, 0, 0).transformDirection(rig.matrix).multiplyScalar(.6 * a.out).setY(-1));
      }
    }
    // The feet on the floor, in the concept car too, which has no steering wheel to hold.
    if (rig.floor !== null && rig.control.sit) {
      legs.current ??= findLegs(g);
      g.updateMatrixWorld(true);
      for (const l of legs.current) plant(l, rig.matrix, rig.floor);
    }
    const bone = head.current;
    if (!bone) return;
    bone.scale.setScalar(rig.seatView ? .001 : 1);
    // Both matrices are the last frame's, so together they give the head's place in the body's own frame, which the car
    // then carries without a frame of lag. The idle sway is smoothed away: a camera that nods is tiring.
    at.setFromMatrixPosition(bone.matrixWorld).applyMatrix4(inverse.copy(g.matrixWorld).invert());
    if (at.y > .6 && at.y < 1.8) { if (rig.eye) rig.eye.lerp(at, .08); else rig.eye = at.clone(); }
  });
  return (
    <group ref={group} matrixAutoUpdate={false} visible={false}>
      <Human person={HERO_ID} control={control} unique shadows hero />
    </group>
  );
}
