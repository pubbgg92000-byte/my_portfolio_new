// How ARIA keeps a visitor company: beside them and out of the way, telling what is in front of them. Pure logic on top of Walker,
// simulated by tests/aria.spec.ts. guide.tsx draws her and takes over for the fixed tour.
import { outsideCar } from "./beauty-car-clearance";
import { aroundCar, type CarBox } from "./car-walk";
import { brief, type Topic, topicAt } from "./aria-talk";
import { groundHeight, PLACES, resolvePosition } from "./layout";
import { DOORS, FRAMES } from "./mansion-derive";
import { floorY } from "./mansion-rooms";
import { whereabouts } from "./mansion-guide";
import { lengthOf, type Nav, type Pt3 } from "./nav";
import type { HumanGesture } from "./people-assets";
import { Passenger } from "./aria-ride";
import { Walker } from "./walker";

export type Company = {
  x: number; y: number; z: number; /** 0 looks north, like the camera. */ yaw: number; speed: number;
  /** In the car or in the air: she keeps out of it and only talks. */ away: boolean;
  /** The camera, which she never stands in front of. */ cx: number; cz: number;
  /** An upright phone shows little to either side, so she walks a step ahead to stay in the picture. */ narrow?: boolean;
  /** Flying: x, z and the camera are one place, `y` is the land below it, `lift` the camera's height above that land and `ey` its height in the world. */
  fly?: boolean; lift?: number; ey?: number;
};
export type Say = Topic & { until: number; from: number };
/** Where she walks, seen from the visitor: metres to the right and ahead. The right-hand side first. */
const SIDES: [number, number][] = [[1.7, .1], [-1.7, .1], [1.6, -1], [-1.6, -1], [1.4, 1.5], [-1.4, 1.5], [0, 2.3]];
const AHEAD: [number, number][] = [[.95, 1.9], [-.95, 1.9], [1.05, 1], [-1.05, 1], [.9, 2.8], [0, 2.6]];
/** In flight she walks a little ahead and well to one side, on the ground: metres to the right and ahead of the place below. */
const FLY_SIDES: [number, number][] = [[3.6, 3], [-3.6, 3], [4.2, 0], [-4.2, 0], [3.2, -3], [-3.2, -3], [0, -4.5]];
/** Above this height (m) or faster than this speed (m/s) she does not chase. */
export const HIGH = 25, FAST = 9;
/** Nearest she may stand to the camera, and the height below which the camera could be near her (m). */
export const CAMERA_ROOM = 2.5, LOW = 6;
const talkTime = (t: Topic) => 2.6 + (t.title.length + t.text.length) * .058;

const doorAt = (x: number, y: number, z: number) => DOORS.some((d) => Math.abs(floorY(d.floor) - y) < 1 && (d.axis === "x" ? Math.abs(z - d.line) < .9 && Math.abs(x - d.c) < d.w / 2 + .2 : Math.abs(x - d.line) < .9 && Math.abs(z - d.c) < d.w / 2 + .2));
/** Metres from a point to the line of sight between camera and visitor. */
function offSight(x: number, z: number, v: Company) {
  if (v.fly) { // The ground track of the view: from the camera along its heading while it is low.
    const len = (v.lift ?? 99) < LOW ? 14 : 0, fx = -Math.sin(v.yaw) * len, fz = -Math.cos(v.yaw) * len, l2 = fx * fx + fz * fz;
    const t = l2 > 0 ? Math.min(1, Math.max(0, ((x - v.cx) * fx + (z - v.cz) * fz) / l2)) : 0;
    return Math.hypot(x - v.cx - fx * t, z - v.cz - fz * t);
  }
  const dx = v.x - v.cx, dz = v.z - v.cz, l2 = dx * dx + dz * dz;
  if (l2 < .3) { // First person: the view itself, a few metres ahead.
    const fx = -Math.sin(v.yaw), fz = -Math.cos(v.yaw), a = (x - v.x) * fx + (z - v.z) * fz;
    return a > 0 && a < 4 ? Math.abs((x - v.x) * fz - (z - v.z) * fx) : 9;
  }
  const t = Math.min(1, Math.max(0, ((x - v.cx) * dx + (z - v.cz) * dz) / l2));
  return Math.hypot(x - v.cx - dx * t, z - v.cz - dz * t);
}
const CLEAR = .75;

export class Aria extends Walker {
  maxSpeed = 6.5;
  time = 0;
  gesture: HumanGesture = "none"; look: { x: number; y: number; z: number } | null = null;
  say: Say | null = null;
  readonly told = new Set<string>();
  private topic: Topic | null = null; private since = 0; private tick = 0; private waveUntil = 0;
  /** Riding in the visitor's car (aria-ride.ts). */
  readonly passenger = new Passenger(this);
  private cam: Company | null = null; private wasFly = false;
  /** The visitor's car, which the navmesh does not know. */
  car: CarBox | null = null;
  protected detour(path: Pt3[]) {
    return aroundCar(this.at, path, this.car, (x, z) => { const [rx, rz] = resolvePosition(x, z, this.girth, this.position.y); return Math.hypot(rx - x, rz - z) < .05; });
  }
  /** Out of the bodywork, unless she is getting into the car. */
  private clearCar() {
    if (!this.car || this.settled) return;
    const p = this.position, [x, z] = outsideCar([p.x, p.z], .3, p.y, { height: 1.7, y: 0, ...this.car });
    p.x = x; p.z = z;
  }
  /** A free spot beside the visitor, or null. */
  spot(nav: Nav | null, v: Company): Pt3 | null {
    const s = Math.sin(v.yaw), c = Math.cos(v.yaw);
    for (const [right, ahead] of v.fly ? FLY_SIDES : v.narrow ? AHEAD : SIDES) {
      const x = v.x + c * right - s * ahead, z = v.z - s * right - c * ahead, y = groundHeight(x, z, v.y);
      if (Math.abs(y - v.y) > .8 || doorAt(x, y, z) || offSight(x, z, v) < (v.fly ? 1.6 : CLEAR)) continue;
      if (v.fly && (v.lift ?? 99) < LOW && Math.hypot(x - v.cx, z - v.cz) < CAMERA_ROOM + .3) continue;
      const [rx, rz] = resolvePosition(x, z, this.girth, v.y);
      if (Math.hypot(rx - x, rz - z) > .05 || nav && !nav.nearest([x, y, z], .25) && nav.nearest([v.x, v.y, v.z])) continue;
      // On the same side of any wall as the visitor.
      let open = true;
      for (let k = .25; k < 1; k += .25) { const px = v.x + (x - v.x) * k, pz = v.z + (z - v.z) * k, [qx, qz] = resolvePosition(px, pz, .2, v.y); if (Math.hypot(qx - px, qz - pz) > .05) open = false; }
      if (open) return [x, y, z];
    }
    return null;
  }
  /** `seen` tells whether the visitor's picture shows a point. */
  keepUp(dt: number, nav: Nav | null, v: Company, seen: (x: number, y: number, z: number) => boolean) {
    this.time += dt; this.cam = v;
    const p = this.position, d = Math.hypot(v.x - p.x, v.z - p.z), other = Math.abs(v.y - p.y) > 2;
    const fly = !!v.fly, still = fly && ((v.lift ?? 0) > HIGH || v.speed > FAST);
    this.flightLines(v);
    if ((this.tick -= dt) <= 0) {
      this.tick = .25;
      const lost = d > 34 || other && d > 20 || other && !nav?.route(this.at, [v.x, v.y, v.z]);
      const crowding = fly ? offSight(p.x, p.z, v) < 1.3 && d < 8 || (v.lift ?? 99) < LOW && Math.hypot(v.cx - p.x, v.cz - p.z) < CAMERA_ROOM + .2
        : d < 1 || offSight(p.x, p.z, v) < CLEAR - .15 && d < 6 || doorAt(p.x, p.y, p.z);
      // Too high or too fast to follow: she waits where she is, and is back beside them when they come down.
      if (v.away || still) this.halt();
      else if (fly ? d > 5.5 || v.speed > 2 && d > 5.2 || crowding && this.arrived : d > 3 || other || v.speed > .4 && d > 1.9 || crowding) {
        const to = this.spot(nav, v);
        if (to && lost && !seen(p.x, p.y, p.z)) this.appear(nav, v, to, seen);
        else if (to && !(nav && this.goTo(nav, to)) && !seen(p.x, p.y, p.z)) this.place(...to);
      }
      // Walks as long as that is enough, runs when the visitor is well ahead.
      const want = Math.max(v.speed * 1.04, 1.25) + Math.max(0, d - 2.4) * .3;
      this.pace = Math.min(6.2, want > 1.85 && want < 2.6 ? d > 4 || v.speed > 2.1 ? 2.6 : 1.85 : want);
      // In the line between the camera and the visitor she hurries out of it.
      if (!fly && offSight(p.x, p.z, v) < CLEAR && d < 6) this.pace = Math.min(6.2, Math.max(this.pace, v.speed * 1.3 + 1.6));
    }
    this.talk(v, d, other);
  }
  /** The first words on taking off, and on landing beside something that opens. */
  private flightLines(v: Company) {
    if (!!v.fly === this.wasFly) return;
    this.wasFly = !!v.fly;
    if (v.fly) { if (!this.told.has("fly:up")) { this.told.add("fly:up"); this.hail({ id: "fly:up", title: "Up you go", text: "I’ll follow you from the ground." }, 4); } return; }
    const topic = topicAt(v.x, v.y, v.z);
    if (topic?.panel && !this.told.has(`fly:${topic.id}`)) { this.told.add(`fly:${topic.id}`); this.hail({ id: `fly:${topic.id}`, title: topic.title, text: `${brief(topic.text)} It opens for the full story.`, panel: topic.panel }); }
  }
  /** After the walkers have moved: out of the way of a low camera, which at speed would otherwise fly through her. */
  after(dt: number, nav: Nav | null) {
    super.after(dt, nav);
    this.clearCar();
    const v = this.cam;
    if (!v?.fly || (v.lift ?? 99) >= LOW || dt <= 0) return;
    const p = this.position, need = CAMERA_ROOM + .3, fx = -Math.sin(v.yaw) * v.speed * .5, fz = -Math.cos(v.yaw) * v.speed * .5, l2 = fx * fx + fz * fz;
    const t = l2 > 0 ? Math.min(1, Math.max(0, ((p.x - v.cx) * fx + (p.z - v.cz) * fz) / l2)) : 0, qx = v.cx + fx * t, qz = v.cz + fz * t;
    let dx = p.x - qx, dz = p.z - qz, d = Math.hypot(dx, dz);
    if (d >= need) return;
    if (d < 1e-3) { dx = Math.cos(v.yaw); dz = -Math.sin(v.yaw); d = 1; }
    const now = Math.hypot(p.x - v.cx, p.z - v.cz), step = now < CAMERA_ROOM + .15 ? need - d : Math.min(need - d, 7 * dt);
    const [x, z] = resolvePosition(p.x + dx / d * step, p.z + dz / d * step, this.girth, p.y);
    p.x = x; p.z = z; p.y = groundHeight(x, z, p.y);
  }
  /** Out of the picture, a few steps away, so that she walks into it. */
  private appear(nav: Nav | null, v: Company, to: Pt3, seen: (x: number, y: number, z: number) => boolean) {
    const s = Math.sin(v.yaw), c = Math.cos(v.yaw);
    for (const [right, back] of [[2, 6], [-2, 6], [4, 4], [-4, 4], [0, 8]]) {
      const x = v.x + c * right + s * back, z = v.z - s * right + c * back, at = nav?.nearest([x, groundHeight(x, z, v.y), z], .8);
      if (at && Math.abs(at[1] - v.y) < 1 && !seen(...at)) { this.place(...at); this.heading = Math.atan2(v.x - at[0], v.z - at[2]); const way = nav!.route(at, to); if (way && lengthOf(at, way) < 14) return; }
    }
    if (!seen(...to)) this.place(...to);
  }
  hail(text: Topic, seconds?: number) { this.say = { ...text, from: this.time, until: this.time + (seconds ?? talkTime(text)) }; this.waveUntil = this.time + 2.6; }
  hush() { this.say = null; }
  private talk(v: Company, d: number, other: boolean) {
    const t = this.time, topic = topicAt(v.x, v.y, v.z);
    if (topic?.id !== this.topic?.id) {
      // What she said about a room is out of place in the next one.
      if (this.say?.id.startsWith("room:") && this.say.id === this.topic?.id) this.say = null;
      // And about a place, once a flight has reached another one.
      if (topic?.id.startsWith("place:") && this.say?.id.startsWith("place:") && this.say.id !== topic.id) this.say = null;
      this.topic = topic; this.since = t;
    }
    if (this.say && t > this.say.until) this.say = null;
    const ready = !this.say || t - this.say.from > 4 && this.topic?.at && this.topic.id !== this.say.id;
    // Once they have stopped for it, or strolled in it for a while. Each thing once a visit.
    if (this.topic && ready && !this.told.has(this.topic.id) && t - this.since > (v.speed > 1 ? 2.4 : 1.1) && (v.away || v.fly || d < 9 && !other)) {
      this.told.add(this.topic.id);
      this.say = { ...this.topic, from: t, until: t + talkTime(this.topic) };
    }
    const p = this.position;
    this.gesture = "none"; this.look = d < (v.fly ? 40 : 14) ? { x: v.x, y: v.ey ?? v.y + 1.6, z: v.z } : null;
    if (!this.arrived) return;
    this.facing(v.x, v.z);
    if (t < this.waveUntil) { this.gesture = "wave"; return; }
    if (!this.say) return;
    const k = Math.floor((t - this.say.from) / 3.4) % 2, at = this.say.at;
    // First to the work with an open hand, then back to the visitor.
    if (at && !k && Math.hypot(at.x - p.x, at.z - p.z) > .6) { this.facing((at.x * 2 + v.x) / 3, (at.z * 2 + v.z) / 3); this.look = at; this.gesture = "present"; }
    else this.gesture = k ? "talk" : "present";
  }
  private facing(x: number, z: number) { this.faceTo = Math.atan2(x - this.position.x, z - this.position.z); }
}

/** The quick-travel place that belongs to something seen on an earlier visit. */
export function placeFor(id: string) {
  const [kind, key] = [id.slice(0, id.indexOf(":")), id.slice(id.indexOf(":") + 1)];
  if (kind === "place") return PLACES.find((p) => p.id === key) ?? null;
  const room = kind === "room" ? key : FRAMES.find((f) => (f.exhibit.kind === kind) && "slug" in f.exhibit && f.exhibit.slug === key)?.room;
  return room ? PLACES.find((p) => p.floor !== undefined && whereabouts(p.position[0], p.floor, p.position[1])?.id === room) ?? null : null;
}
/** What she says first, depending on whether this browser has been here before. */
export function greeting(count: number, last?: { title: string; go: string }): Topic & { go?: string } {
  if (count < 2) return { id: "hello", title: "Hello, I’m ARIA", text: "I’ll walk with you and tell you what you are looking at." };
  return last ? { id: "hello", title: "Welcome back!", text: `Last time you stopped at ${last.title}. Shall we carry on from there?`, go: last.go } : { id: "hello", title: "Welcome back!", text: "Good to see you again. I’ll walk with you." };
}
