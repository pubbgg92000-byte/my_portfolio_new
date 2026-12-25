// How ARIA keeps a visitor company: beside them and out of the way, telling what is in front of them. Pure logic on top of Walker,
// simulated by tests/aria.spec.ts. guide.tsx draws her and takes over for the fixed tour.
import { type Topic, topicAt } from "./aria-talk";
import { groundHeight, PLACES, resolvePosition } from "./layout";
import { DOORS, FRAMES } from "./mansion-derive";
import { floorY } from "./mansion-rooms";
import { whereabouts } from "./mansion-guide";
import { lengthOf, type Nav, type Pt3 } from "./nav";
import type { HumanGesture } from "./people-assets";
import { Walker } from "./walker";

export type Company = {
  x: number; y: number; z: number; /** 0 looks north, like the camera. */ yaw: number; speed: number;
  /** In the car or in the air: she keeps out of it and only talks. */ away: boolean;
  /** The camera, which she never stands in front of. */ cx: number; cz: number;
  /** An upright phone shows little to either side, so she walks a step ahead to stay in the picture. */ narrow?: boolean;
};
export type Say = Topic & { until: number; from: number };
/** Where she walks, seen from the visitor: metres to the right and ahead. The right-hand side first. */
const SIDES: [number, number][] = [[1.7, .1], [-1.7, .1], [1.6, -1], [-1.6, -1], [1.4, 1.5], [-1.4, 1.5], [0, 2.3]];
const AHEAD: [number, number][] = [[.95, 1.9], [-.95, 1.9], [1.05, 1], [-1.05, 1], [.9, 2.8], [0, 2.6]];
const talkTime = (t: Topic) => 2.6 + (t.title.length + t.text.length) * .058;

const doorAt = (x: number, y: number, z: number) => DOORS.some((d) => Math.abs(floorY(d.floor) - y) < 1 && (d.axis === "x" ? Math.abs(z - d.line) < .9 && Math.abs(x - d.c) < d.w / 2 + .2 : Math.abs(x - d.line) < .9 && Math.abs(z - d.c) < d.w / 2 + .2));
/** Metres from a point to the line of sight between camera and visitor. */
function offSight(x: number, z: number, v: Company) {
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
  /** A free spot beside the visitor, or null. */
  spot(nav: Nav | null, v: Company): Pt3 | null {
    const s = Math.sin(v.yaw), c = Math.cos(v.yaw);
    for (const [right, ahead] of v.narrow ? AHEAD : SIDES) {
      const x = v.x + c * right - s * ahead, z = v.z - s * right - c * ahead, y = groundHeight(x, z, v.y);
      if (Math.abs(y - v.y) > .8 || doorAt(x, y, z) || offSight(x, z, v) < CLEAR) continue;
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
    this.time += dt;
    const p = this.position, d = Math.hypot(v.x - p.x, v.z - p.z), other = Math.abs(v.y - p.y) > 2;
    if ((this.tick -= dt) <= 0) {
      this.tick = .25;
      const lost = d > 34 || other && d > 20 || other && !nav?.route(this.at, [v.x, v.y, v.z]);
      const crowding = d < 1 || offSight(p.x, p.z, v) < CLEAR - .15 && d < 6 || doorAt(p.x, p.y, p.z);
      if (v.away) this.halt();
      else if (d > 3 || other || v.speed > .4 && d > 1.9 || crowding && this.arrived) {
        const to = this.spot(nav, v);
        if (to && lost && !seen(p.x, p.y, p.z)) this.appear(nav, v, to, seen);
        else if (to && !(nav && this.goTo(nav, to)) && !seen(p.x, p.y, p.z)) this.place(...to);
      }
      // Walks as long as that is enough, runs when the visitor is well ahead.
      const want = Math.max(v.speed * 1.04, 1.25) + Math.max(0, d - 2.4) * .3;
      this.pace = Math.min(6.2, want > 1.85 && want < 2.6 ? d > 4 || v.speed > 2.1 ? 2.6 : 1.85 : want);
    }
    this.talk(v, d, other);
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
    if (topic?.id !== this.topic?.id) { this.topic = topic; this.since = t; }
    if (this.say && t > this.say.until) this.say = null;
    const ready = !this.say || t - this.say.from > 4 && this.topic?.at && this.topic.id !== this.say.id;
    // Once they have stopped for it, or strolled in it for a while. Each thing once a visit.
    if (this.topic && ready && !this.told.has(this.topic.id) && t - this.since > (v.speed > 1 ? 2.4 : 1.1) && (v.away || d < 9 && !other)) {
      this.told.add(this.topic.id);
      this.say = { ...this.topic, from: t, until: t + talkTime(this.topic) };
    }
    const p = this.position;
    this.gesture = "none"; this.look = d < 14 ? { x: v.x, y: v.y + 1.6, z: v.z } : null;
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
