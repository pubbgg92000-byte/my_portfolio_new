/**
 * Hair, hems and shoulders that come a moment after the body. The models have no bones for hair or cloth, so a spring writes how far
 * they trail into one spare bone of the skeleton, and the vertex shader moves the long hair and the hem by it. The numbers travel
 * in the bone texture, which every person has for themself, so people who share a material still move each in their own time.
 */
import { Bone, Matrix4, type Skeleton } from "three";
import { Spring } from "./pet-life";

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

export class Lag {
  /** How far hair and hem trail, -1 to 1: x to the left of the body, z to the front. */ x = 0; z = 0;
  /** Radians the back leans: into a bend (positive to the right), and forward when setting off. */ roll = 0; pitch = 0;
  private readonly side = new Spring(62, 5.4); private readonly front = new Spring(62, 5.4);
  private readonly tilt = new Spring(40, 8); private readonly push = new Spring(40, 8);
  private heading = Number.NaN; private speed = 0;
  /** `phase` is that of the stride, 0 to 1. */
  step(dt: number, heading: number, speed: number, phase: number) {
    if (dt <= 0) return;
    if (Number.isNaN(this.heading)) { this.heading = heading; this.speed = speed; }
    const turn = clamp(Math.atan2(Math.sin(heading - this.heading), Math.cos(heading - this.heading)) / dt, -5, 5), gain = clamp((speed - this.speed) / dt, -9, 9);
    this.heading = heading; this.speed = speed;
    const going = Math.min(1, speed / 1.5), run = clamp((speed - 1.8) / 4, 0, 1);
    this.x = clamp(this.side.step(clamp(-turn * .2, -.9, .9) + Math.sin(phase * Math.PI * 2) * .14 * going, dt), -1.2, 1.2);
    this.z = clamp(this.front.step(clamp(-gain * .07 - run * .35, -.9, .9) + Math.sin(phase * Math.PI * 4) * (.1 + .14 * run) * going, dt), -1.2, 1.2);
    this.roll = this.tilt.step(clamp(-turn * speed * .012, -.09, .09), dt);
    this.pitch = this.push.step(clamp(gain * .012, -.07, .07), dt);
  }
}

/** The bone the shader reads: one past the 80 of the people. */
export const LAG_BONE = 80;
/** Adds the spare bone. The skeleton of a clone shares its list of inverses with the others, so it gets its own. */
export function addLagBone(skeleton: Skeleton, height: number) {
  const bone = new Bone();
  bone.matrixAutoUpdate = bone.matrixWorldAutoUpdate = false;
  while (skeleton.bones.length < LAG_BONE) { skeleton.bones.push(skeleton.bones[0]); skeleton.boneInverses = [...skeleton.boneInverses, skeleton.boneInverses[0]]; }
  skeleton.bones.push(bone); skeleton.boneInverses = [...skeleton.boneInverses, new Matrix4()];
  skeleton.init();
  bone.matrixWorld.elements[0] = height;
  return (x: number, z: number) => { bone.matrixWorld.elements[12] = x; bone.matrixWorld.elements[14] = z; };
}
/**
 * In the pose the model was made in: loose hair is the strips below the body's quarter of the atlas and what lies
 * below the head in its own (the head ends at .36, so the nape stays put), behind the neck and lower than any short haircut comes; the hem is a band of the body's quarter between the hands. `long` is for a shirt that hangs to the knees.
 */
export function trailing(shader: { vertexShader: string }, long = false) {
  shader.vertexShader = shader.vertexShader.replace("#include <begin_vertex>", `#include <begin_vertex>
#if defined(USE_SKINNING) && defined(USE_MAP)
{
  mat4 pLag = getBoneMatrix(${LAG_BONE}.);
  float pTall = max(pLag[0].x, .5), pUp = position.y / pTall;
  float pHair = step(uv.x < .5 ? .5 : .36, uv.y) * smoothstep(-.05, -.13, position.z) * smoothstep(.885, .8, pUp);
  transformed += pHair * vec3(pLag[3].x * .055, abs(pLag[3].x) * .008, min(pLag[3].z, .1) * .05);
  float pHem = step(uv.x, .5) * step(uv.y, .5) * smoothstep(.3, .24, abs(position.x)) * ${long ? "smoothstep(.62, .36, pUp) * smoothstep(.27, .31, pUp) * .075" : "smoothstep(.6, .52, pUp) * smoothstep(.45, .49, pUp) * .02"};
  transformed += pHem * vec3(pLag[3].x, 0., pLag[3].z);
}
#endif`);
}
