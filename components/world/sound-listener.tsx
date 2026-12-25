"use client";

// Where the ears are: the camera, copied here every frame for the sounds (sound-world.ts), which live outside the Canvas.
import { useFrame } from "@react-three/fiber";
import { Vector3 } from "three";
import { playerState } from "./player-state";

/** Position (m) and the horizontal direction the camera faces. Starts at the visitor, so there is a sensible value before the first frame. */
export const listenerPose = { x: playerState.x, y: playerState.y + 1.7, z: playerState.z, fx: 0, fz: -1, seen: false };
const look = new Vector3();

/** Mount once inside the Canvas. Renders nothing. */
export function SoundListener() {
  useFrame(({ camera }) => {
    camera.getWorldDirection(look);
    listenerPose.x = camera.position.x; listenerPose.y = camera.position.y; listenerPose.z = camera.position.z;
    const flat = Math.hypot(look.x, look.z);
    if (flat > .01) { listenerPose.fx = look.x / flat; listenerPose.fz = look.z / flat; }
    listenerPose.seen = true;
  });
  return null;
}
