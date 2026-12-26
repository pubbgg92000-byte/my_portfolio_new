import { onCoastRoad } from "./coast-road";
import { driveState } from "./drive-state";
import { groundHeight } from "./layout";
import type { Nav, Pt3 } from "./nav";
import { onRoad } from "./people-crowd";
import { playerState } from "./player-state";
import { type Standing, Walker } from "./walker";

// SnowDesk CatPalette.swift defaults. Share the Classic adult and kitten GLBs.
export const CITY_CATS = [
  { name: "Ginger", coat: "#ee9136", x: -10, z: 40 },
  { name: "Bean", coat: "#676476", x: -13, z: 41, small: true },
  { name: "Mochi", coat: "#353954", x: -61, z: 5 },
  { name: "Peach", coat: "#facbad", x: -64, z: 5, small: true },
  { name: "Biscuit", coat: "#e8b879", x: 9.6, z: 80 },
  { name: "Cloud", coat: "#f4f1e4", x: 4, z: -66, small: true },
  { name: "Fig", coat: "#976042", x: 86, z: 191, small: true },
  // More neighbourhoods use the same coats and rigs.
  { name: "Maple", coat: "#e8b879", x: 62, z: 125 },
  { name: "Poppy", coat: "#facbad", x: 65, z: 125, small: true },
  { name: "Smudge", coat: "#676476", x: 19, z: 193, small: true },
  { name: "Honey", coat: "#ee9136", x: -77, z: 71 },
  { name: "Pearl", coat: "#f4f1e4", x: 117, z: 140, small: true },
  { name: "Pepper", coat: "#222531", x: -25, z: 237, small: true },
];

type Mood = "watch" | "follow" | "play" | "sit" | "sleep" | "wander" | "home" | "greet";
const family = new Set<CatLife>();
const gap = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);

/** Decisions are staggered. Locomotion still uses the city's shared walker and navmesh. */
export class CatLife {
  readonly body: Walker;
  readonly home: Pt3;
  mood: Mood = "watch";
  private next = 0;
  private until = 0;
  private notice = 0;
  private partner: CatLife | null = null;
  private playAt = 0;
  private playEnd = 0;
  private lead = false;
  private phase = 0;
  private checkPlay = 0;
  private active = false;
  private readonly visitor = { x: 0, z: 0, floor: 0 };
  private readonly friend = { x: 0, z: 0, floor: 0 };
  private readonly nearby: Standing[] = [this.visitor, this.friend];

  // Keep a small personal space even when two friends follow the same visitor.
  avoid(people: Walker["others"]) {
    const v = playerState, peer = this.partner?.body.position;
    const p = this.body.position;
    this.visitor.x = v.x; this.visitor.z = v.z; this.visitor.floor = v.fly ? Infinity : v.y;
    this.friend.x = peer?.x ?? 0; this.friend.z = peer?.z ?? 0; this.friend.floor = peer?.y ?? Infinity;
    if (!peer && gap(v, p) > 2) { this.body.others = people; return; }
    this.nearby.length = 2;
    for (const o of people) if (gap(p, o) < 2) this.nearby.push(o);
    this.body.others = this.nearby;
  }

  pause() {
    if (!this.active) return;
    this.active = false;
    this.endPlay();
    this.near = false;
  }
  private following = false;
  private near = false;
  private interest = 0;
  private readonly origin: { x: number; z: number };

  constructor(x: number, z: number, readonly offset: number) {
    const y = groundHeight(x, z);
    this.origin = { x, z };
    this.home = [x, y, z];
    this.body = new Walker(x, y, z, 0, .16);
    this.body.pace = .42;
    this.playAt = 2 + offset % 3;
    this.until = 2 + offset % 5;
    this.next = offset % 7 * .04;
  }

  join() {
    family.add(this);
    return () => { this.endPlay(); family.delete(this); };
  }

  private endPlay() {
    if (this.partner) {
      this.partner.partner = null;
      this.partner.body.halt();
      this.partner = null;
      this.body.halt();
    }
  }

  private go(nav: Nav, x: number, z: number) {
    const to = nav.nearest([x, this.home[1], z], .7);
    if (!to || Math.abs(to[1] - this.home[1]) > .65 || Math.hypot(to[0] - this.home[0], to[2] - this.home[2]) > 9) return false;
    const b = this.body;
    if (b.target && !b.arrived && Math.hypot(to[0] - b.target[0], to[2] - b.target[2]) < .45) return true;
    if (!b.goTo(nav, to)) return false;
    let from = b.at;
    for (const corner of b.route) {
      const steps = Math.ceil(Math.hypot(corner[0] - from[0], corner[2] - from[2]) * 2);
      for (let i = 1; i <= steps; i++) {
        const px = from[0] + (corner[0] - from[0]) * i / steps;
        const pz = from[2] + (corner[2] - from[2]) * i / steps;
        if (Math.hypot(px - this.home[0], pz - this.home[2]) > 10 || onRoad(px, pz) || onCoastRoad(px, pz, .25)) {
          b.halt(); return false;
        }
      }
      from = corner;
    }
    return true;
  }

  private time = 0;
  tick(dt: number, nav: Nav | null, tapped: boolean) {
    this.active = true;
    this.time += dt;
    const now = this.time, b = this.body, p = b.position;
    if (tapped) {
      this.endPlay(); b.halt(); this.mood = "greet"; this.notice = now + 1.5; this.next = now;
    }
    if (!nav || now < this.next) return;
    this.next = now + .36;
    const v = playerState, d = gap(p, v);
    const close = !v.fly && !driveState.active && Math.abs(v.y - p.y) < .85 &&
      d < (this.following ? 7 : 4.2) && gap(this.origin, v) < 9 && nav.clear(b.at, [v.x, v.y, v.z]);
    if (close && !this.near) {
      this.interest = now + 8;
      this.notice = Math.max(this.notice, now + .72);
      this.endPlay(); b.halt();
    }
    this.near = close;
    if (close && (v.speed > .15 || tapped)) this.interest = now + 6;
    if (close) b.faceTo = Math.atan2(v.x - p.x, v.z - p.z);
    if (now < this.notice) { this.mood = "greet"; return; }
    if (close && now < this.interest) {
      this.following = true;
      b.pace = 1.15;
      if (d > 1.45) {
        const side = this.offset % 2 ? .48 : -.48;
        const dx = (p.x - v.x) / d, dz = (p.z - v.z) / d;
        this.mood = "follow";
        if (!this.go(nav, v.x + dx - side * dz, v.z + dz + side * dx)) b.halt();
      } else { b.halt(); this.mood = "sit"; }
      return;
    }
    if (this.following) {
      this.following = false; b.halt(); this.until = now + 1;
      this.mood = "sit";
    }
    if (this.partner && (now > this.playEnd || gap(p, this.partner.body.position) > 6)) this.endPlay();
    if (!this.partner && this.mood !== "sleep" && now >= this.playAt && now >= this.checkPlay && !close) {
      this.checkPlay = now + 1;
      for (const other of family) {
        if (other === this || !other.active || other.partner || other.mood === "sleep" || other.near || other.following || other.time < other.playAt ||
            Math.abs(other.body.position.y - p.y) > .5 || gap(p, other.body.position) > 5.2 ||
            !nav.clear(b.at, other.body.at)) continue;
        this.partner = other; other.partner = this;
        this.lead = true; other.lead = false;
        for (const c of [this, other]) {
          c.playEnd = c.time + 8;
          c.playAt = c.time + 42;
          c.body.halt(); c.next = c.time;
        }
        break;
      }
    }
    if (this.partner) {
      const friend = this.partner.body.position, distance = gap(p, friend);
      const chase = (this.playEnd - now > 4) === this.lead;
      this.mood = "play"; b.pace = chase ? 1.05 : .68;
      b.faceTo = Math.atan2(friend.x - p.x, friend.z - p.z);
      if (chase && distance > .98) {
        this.go(nav, friend.x + (p.x - friend.x) * .78 / distance, friend.z + (p.z - friend.z) * .78 / distance);
      } else if (!chase && distance < 1.45 && b.arrived) {
        const a = b.faceTo + 2.1;
        this.go(nav, p.x + Math.sin(a) * 1.65, p.z + Math.cos(a) * 1.65);
      } else if (chase) b.halt();
      return;
    }
    if (this.mood === "play" || this.mood === "greet") { b.halt(); this.mood = "watch"; this.until = now + 1; }
    if (close && this.mood === "sleep") { this.mood = "sit"; this.until = now + 3; }
    if (!b.arrived || now < this.until) return;
    b.pace = .42;
    if (gap(this.origin, p) > 3.6 && this.go(nav, this.home[0], this.home[2])) { this.mood = "home"; return; }
    this.phase = (this.phase + 1) % 4;
    if (this.phase === 1 || this.phase === 3) {
      this.mood = "sit"; this.until = now + 4 + this.offset % 3;
    } else if (this.phase === 2 && !close) {
      this.mood = "sleep"; this.until = now + 9 + this.offset % 4;
    } else {
      this.mood = "wander"; this.until = now + 3;
      const to = nav.random(this.home, 3, Math.random);
      if (to) this.go(nav, to[0], to[2]);
    }
  }
}
