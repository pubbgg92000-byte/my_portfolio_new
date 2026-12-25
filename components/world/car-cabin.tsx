"use client";

// The visitor's own body in the car: the same character that walks (HERO_ID), put on the seat and carried through the door.
// traffic-drive.tsx writes `rig` every frame; the interior itself (seats, dashboard, steering wheel) is geometry built in code
// by `buildInterior` in traffic-vehicles.ts and drawn with the car.
import { useFrame } from "@react-three/fiber";
import { useEffect, useRef } from "react";
import { type Bone, type Group, Matrix4, type Object3D, Vector3 } from "three";
import { HERO_ID } from "./people-assets";
import { Human, type HumanControl, newControl } from "./people-human";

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
};
export const newDriverRig = (): DriverRig => ({ visible: false, matrix: new Matrix4(), control: { ...newControl(), hidden: true }, seatView: false, eye: null });
/** From the head's bone to the eyes, in the body's frame (m): up, and forward of the collar and the shoulders. */
export const EYES = new Vector3(0, .09, .11);
const at = new Vector3(), inverse = new Matrix4();

const HEAD = /(^|[:_])head$/i;
const findHead = (root: Object3D) => { let found: Bone | null = null; root.traverse((o) => { if (!found && (o as Bone).isBone && HEAD.test(o.name)) found = o as Bone; }); return found as Bone | null; };

export function SeatedDriver({ rig }: { rig: DriverRig }) {
  const group = useRef<Group>(null);
  const control = useRef<HumanControl>(rig.control);
  const head = useRef<Bone | null>(null);
  useEffect(() => { head.current = null; }, []);
  // After the character's own update (its useFrame subscribed first, as a child), so that the scale below is the last word.
  useFrame(() => {
    const g = group.current;
    if (!g) return;
    g.visible = rig.visible;
    g.matrix.copy(rig.matrix); g.matrixWorldNeedsUpdate = true;
    if (!rig.visible) return;
    head.current ??= findHead(g);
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
