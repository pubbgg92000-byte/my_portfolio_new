/**
 * What the dog and the deer do on top of their baked clips: wag, sniff, look at somebody, twitch an ear. The clips move the legs;
 * these numbers bend a few bones afterwards. The first half is pure maths for the tests, `bend` is the only part that touches a rig.
 */
import { type Object3D, Quaternion, Vector3 } from "three";
import { mulberry32 } from "./people-crowd";

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/** A damped spring. Below `2 * sqrt(stiffness)` of damping it swings past its target before it settles. */
export class Spring {
  x = 0; v = 0;
  constructor(readonly stiffness: number, readonly damping: number) {}
  step(target: number, dt: number) {
    // Short steps keep it steady when a frame takes long.
    for (let left = Math.min(dt, .1); left > 1e-6; left -= .016) {
      const h = Math.min(left, .016);
      this.v += ((target - this.x) * this.stiffness - this.v * this.damping) * h; this.x += this.v * h;
    }
    return this.x;
  }
}

/** Somebody to look at, as seen by the animal: the angle from straight ahead and the distance in metres. */
export type Sight = { angle: number; distance: number } | null;
export function sightOf(x: number, z: number, heading: number, px: number, pz: number): { angle: number; distance: number } {
  return { angle: wrap(Math.atan2(px - x, pz - z) - heading), distance: Math.hypot(px - x, pz - z) };
}

/** A dog on a lead: nose down to sniff now and then, eyes on whoever comes close, and a tail that says how it feels. */
export class DogLife {
  /** Radians. `tail` is the bend to the side for each of its bones from the root. */
  readonly tail = [0, 0, 0, 0];
  /** Head down, and head to the side (left is positive). */ nose = 0; look = 0;
  /** Sniffing just now. */ sniffing = false;
  private readonly rng: () => number;
  private readonly down = new Spring(38, 11); private readonly side = new Spring(30, 9.5); private readonly drag = new Spring(70, 6);
  private left = 3; private phase = 0; private joy = 0; private glance = 0; private last = Number.NaN; private clock = 0;
  constructor(seed = 5) { this.rng = mulberry32(seed); }

  step(dt: number, speed: number, heading: number, sight: Sight) {
    this.clock += dt; this.left -= dt;
    const greets = !!sight && sight.distance < 5, still = speed < .15;
    if (this.left <= 0) {
      this.sniffing = !this.sniffing && !greets;
      this.left = this.sniffing ? 1.8 + this.rng() * 2.4 : 5 + this.rng() * 8;
      this.glance = (this.rng() - .5) * 1.1;
    }
    if (greets) this.sniffing = false;
    // Deeper when it stands, and the quick little nods of a dog on a scent.
    const deep = this.sniffing ? (still ? 1.25 : 1) + .05 * Math.sin(this.clock * 17) : 0;
    this.nose = this.down.step(deep, dt);
    this.look = this.side.step(greets ? clamp(sight.angle, -1.15, 1.15) : this.sniffing ? this.glance * .5 : this.glance, dt);
    // Happy: wide and fast. On the way: a small swing with the trot. The whole tail trails behind a turn.
    this.joy += ((greets ? 1 : this.sniffing ? .45 : .28) - this.joy) * Math.min(1, dt * 3);
    this.phase += dt * Math.PI * 2 * (1.5 + 1.7 * this.joy);
    const turned = Number.isNaN(this.last) ? 0 : wrap(heading - this.last);
    this.last = heading;
    const drag = this.drag.step(clamp(-turned / Math.max(dt, .001) * .3, -.6, .6), dt);
    for (let i = 0; i < 4; i++) this.tail[i] = drag * .4 + this.joy * .42 * Math.sin(this.phase - i * .55);
  }
}

/** A deer's ears turn to a sound and flick a fly away, and its head follows somebody who comes close. */
export class DeerLife {
  /** Radians forward (positive) or back, left ear and right ear. */ readonly ears = [0, 0];
  /** Head to the side, left is positive. */ look = 0;
  /** Flicks so far. */ flicks = 0;
  private readonly rng: () => number;
  private readonly springs = [new Spring(420, 15), new Spring(420, 15)]; private readonly side = new Spring(16, 7);
  private readonly wait: number[];
  constructor(seed: number) { this.rng = mulberry32(seed); this.wait = [1 + this.rng() * 3, 2 + this.rng() * 4]; }

  step(dt: number, grazing: boolean, sight: Sight, shy: number) {
    const watches = !!sight && sight.distance < shy * 1.6;
    this.springs.forEach((spring, i) => {
      if ((this.wait[i] -= dt) <= 0) {
        spring.v += (this.rng() < .5 ? -1 : 1) * (9 + this.rng() * 5); this.flicks++;
        // Often twice in a row, and more with the head down among the flies.
        this.wait[i] = this.rng() < .4 ? .16 : (grazing ? 1.2 : 2.4) + this.rng() * 4.5;
      }
      this.ears[i] = clamp(spring.step(watches ? .35 : 0, dt), -.8, .8);
    });
    this.look = this.side.step(watches ? clamp(sight.angle, -.8, .8) : 0, dt);
  }
}

const parent = new Quaternion(), base = new Quaternion(), turn = new Quaternion();
export const UP = new Vector3(0, 1, 0), RIGHT = new Vector3(1, 0, 0);
/** A tail held up and back swings from side to side round this line, at right angles to it. */
export const WAG = new Vector3(0, .5, .866);
/**
 * Bends a bone by `angle` round an axis of the whole animal (its up, or the line through its shoulders), whatever way the bone's own
 * axes point. Call it after the mixer, which writes the clip's pose over it on the next frame.
 */
export function bend(bone: Object3D | undefined, animal: Object3D, axis: Vector3, angle: number) {
  if (!bone?.parent || Math.abs(angle) < 1e-4) return;
  animal.getWorldQuaternion(base).invert();
  bone.parent.getWorldQuaternion(parent).premultiply(base);
  turn.setFromAxisAngle(axis, angle).multiply(parent);
  bone.quaternion.premultiply(turn).premultiply(parent.invert());
}
