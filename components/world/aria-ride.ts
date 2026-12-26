// ARIA as the visitor's passenger: walking to the car, getting in, sitting still in the seat whatever the car does, getting out.
// Pure logic (no three.js, no React) so tests/aria-ride.spec.ts can drive it. aria-mind.ts owns the Walker she is, guide.tsx draws her.
import { type Topic, brief, topicAt } from "./aria-talk";
import { hillRoadAt } from "./hill-road";
import { groundHeight, PLACES } from "./layout";
import type { Nav, Pt3 } from "./nav";

/** The slice of `ride` (ride.ts) she reads. */
export type RideLike = {
  on: boolean; seat: { x: number; y: number; z: number; yaw: number; pitch: number; roll: number };
  headroom: number; out: { x: number; z: number }; door: number; to: string | null;
  /** She gets in on the visitor's side, behind them (ride.ts). */ behind?: boolean; /** The visitor is in their seat. */ ready?: boolean;
};

// Measures of her body. The Sit clip could not be measured without a browser: tune these two against the picture.
/** Hip joint above the character's origin (m) while standing, and in the Sit clip. */
export const STAND_HIP = .92, SIT_HIP = .5;
/** Crown above the hip joint when sitting upright (m). */
export const SEATED_HEIGHT = .8;
/** Clear space kept between her crown and the roof lining (m). */
export const HEAD_GAP = .04;
/** Seconds to move between standing at the door and sitting. */
export const BOARD_TIME = 1;
/** The most the car lets a remark come, and how long she waits for a door before she goes anyway (s). */
export const REMARK_GAP = 12, DOOR_WAIT_IN = 2.5, DOOR_WAIT_OUT = 2, ARRIVE_BY = 4;
/** The longest she waits for the visitor to sit down where she has to follow them in (s). */
export const READY_WAIT = 6;
/** Brisk pace towards the door (m/s); further than ARRIVE_BY of it she is just in her seat when the door shuts. */
export const BRISK = 5.2;

// Rotations as [x, y, z, w]: what a car does to her, without three.js.
export type Quat = [number, number, number, number];
const axis = (x: number, y: number, z: number, a: number): Quat => { const s = Math.sin(a / 2); return [x * s, y * s, z * s, Math.cos(a / 2)]; };
export const qMul = (a: Quat, b: Quat): Quat => [
  a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
  a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
export const qRot = (q: Quat, v: Pt3): Pt3 => {
  const [x, y, z, w] = q, [vx, vy, vz] = v;
  const tx = 2 * (y * vz - z * vy), ty = 2 * (z * vx - x * vz), tz = 2 * (x * vy - y * vx);
  return [vx + w * tx + y * tz - z * ty, vy + w * ty + z * tx - x * tz, vz + w * tz + x * ty - y * tx];
};
export const qInv = (q: Quat): Quat => [-q[0], -q[1], -q[2], q[3]];
/** Yaw about up, nose-up pitch and roll to the right, in the order a car turns, climbs and leans. */
export const carQuat = (yaw: number, pitch: number, roll: number): Quat => qMul(qMul(axis(0, 1, 0, yaw), axis(1, 0, 0, -pitch)), axis(0, 0, 1, roll));
/** Her body tipped about her hips: `fwd` leans forward, `side` to the right (radians). */
const leanQuat = (fwd: number, side: number): Quat => qMul(axis(1, 0, 0, fwd), axis(0, 0, 1, side));

/** The lean back that keeps a crown of `height` under `headroom - HEAD_GAP`, with room to spare for the sway; 0 if she fits upright. */
export function backLean(height: number, headroom: number) {
  const room = headroom - HEAD_GAP;
  return height <= room ? 0 : Math.acos(Math.min(1, room / height)) + SWAY;
}
const SWAY = .06;
/** Where her crown is relative to the seat, in the car's own frame. */
export function crown(height: number, fwd: number, side: number): Pt3 { return qRot(leanQuat(fwd, side), [0, height, 0]); }

export type Pose = {
  /** Where her origin (the feet when standing) goes, in the world. */
  x: number; y: number; z: number; q: Quat;
  /** The Sit clip. */ sit: boolean;
};
/** Her origin and turn for hips at `hip`, in a car turned `carQ`, leaning `fwd`/`side`, `sitting` 0 (standing) to 1. */
export function poseAt(hip: Pt3, bodyQ: Quat, sitting: number): Pose {
  const up = qRot(bodyQ, [0, STAND_HIP + (SIT_HIP - STAND_HIP) * sitting, 0]);
  return { x: hip[0] - up[0], y: hip[1] - up[1], z: hip[2] - up[2], q: bodyQ, sit: sitting > .5 };
}
/** Where the hips are for a pose (the inverse of `poseAt`, for tests). */
export function hipsOf(p: Pose): Pt3 { const up = qRot(p.q, [0, p.sit ? SIT_HIP : STAND_HIP, 0]); return [p.x + up[0], p.y + up[1], p.z + up[2]]; }

const smooth = (t: number) => { const k = Math.min(1, Math.max(0, t)); return k * k * (3 - 2 * k); };
const wrap = (a: number) => ((a + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;

/** What the road up to the observatory has to say, by metres along it: set by whoever builds the road. */
export let hillNotes: { s: number; text: string }[] = [];
export function setHillNotes(notes: { s: number; text: string }[]) { hillNotes = [...notes].sort((a, b) => a.s - b.s); }

/** Her body as the Passenger sees it (Aria in aria-mind.ts). */
export type Host = {
  position: { x: number; y: number; z: number }; arrived: boolean; pace: number; faceTo: number | null; heading: number; settled: boolean; time: number;
  say: (Topic & { until: number }) | null; others: readonly { x: number; z: number; floor?: number }[];
  goTo(nav: Nav, to: Pt3): boolean; halt(): void; place(x: number, y: number, z: number): void; hail(text: Topic, seconds?: number): void;
};
export type RideIo = {
  ride: RideLike; nav: Nav | null; reduced: boolean; /** The car's speed (m/s). */ speed: number; visitor: { x: number; y: number; z: number };
  /** She has been sent away: she keeps her seat until the visitor gets out, and says nothing. */ quiet?: boolean;
};
type Phase = "foot" | "approach" | "wait" | "late" | "moving" | "seated" | "leaving";

export class Passenger {
  phase: Phase = "foot";
  /** 0 standing beside the door, 1 seated. */
  b = 0;
  pose: Pose | null = null;
  /** Where her head and eyes go, in the world, and whether she is mid-sentence. */
  look: { x: number; y: number; z: number } | null = null;
  gesture: "none" | "talk" = "none";
  /** She is in the car or on her way into it, so the walker logic leaves her alone. */
  held = false;
  /** In the car's doorway-less moment of a late arrival: not drawn. */
  hidden = false;
  /** Height of her seated crown above the hips: from the model if it is known. */
  height = SEATED_HEIGHT;
  private was = false; private since = 0; private walked = 0; private doorOpened = false;
  private start: Pt3 = [0, 0, 0]; private startYaw = 0; private end: { x: number; y: number; z: number } | null = null;
  private lean = { fwd: 0, side: 0 }; private last = { yaw: 0, speed: 0, ready: false };
  private waited = 0;
  private clock = 0; private lastRemark = -99; private told = new Set<string>(); private hill = 0;
  constructor(readonly host: Host) {}
  /** Waiting for the visitor to sit, with the door she shares with them still theirs. */
  private shut = false;
  get active() { return this.phase !== "foot"; }
  /** What the car has to know: "coming" on the way to her door, "door" while she needs it open, null otherwise. */
  get boarding(): "coming" | "door" | null {
    return this.phase === "approach" ? "coming" : this.phase === "wait" && this.shut ? "coming" : this.phase === "wait" || this.phase === "moving" || this.phase === "leaving" ? "door" : null;
  }

  /** A new trip forgets what was said on the last one. */
  private begin() { this.told.clear(); this.hill = 0; this.lastRemark = -99; this.doorOpened = false; this.since = 0; this.walked = 0; this.waited = 0; }
  private localOf(p: Pt3, io: RideIo): Pt3 { const s = io.ride.seat; return qRot(qInv(carQuat(s.yaw, s.pitch, s.roll)), [p[0] - s.x, p[1] - s.y, p[2] - s.z]); }

  update(dt: number, io: RideIo): boolean {
    const r = io.ride, h = this.host;
    this.clock += dt; this.since += dt; h.time += dt;
    if (h.say && h.time > h.say.until) h.say = null;
    if (r.on && !this.was) {
      this.was = true; this.since = 0;
      if (this.phase === "foot") {
        this.begin();
        const from = h.position, to: Pt3 = [r.out.x, groundHeight(r.out.x, r.out.z, from.y), r.out.z];
        const route = io.nav?.route([from.x, from.y, from.z], to) ?? null;
        const way = route ? route.reduce((n, p, i) => n + Math.hypot(p[0] - (i ? route[i - 1][0] : from.x), p[2] - (i ? route[i - 1][2] : from.z)), 0) : Math.hypot(to[0] - from.x, to[2] - from.z);
        if (io.reduced) this.sit(io);
        else if (way > ARRIVE_BY * BRISK * .9 || io.nav && !route) { this.phase = "late"; h.halt(); this.hidden = false; }
        else { this.phase = "approach"; h.pace = BRISK; if (io.nav) h.goTo(io.nav, to); }
      } else if (this.phase === "leaving") { this.end = null; this.phase = this.b >= 1 ? "seated" : "moving"; }
    } else if (!r.on && this.was) {
      this.was = false; this.since = 0;
      if (this.phase === "approach" || this.phase === "wait" || this.phase === "late") { h.halt(); h.pace = 1.25; this.phase = "foot"; this.hidden = false; }
      else if (this.phase === "seated" || this.phase === "moving") this.phase = "leaving";
    }
    if (r.door > .5) this.doorOpened = true;
    this.shut = !!r.behind && r.ready === false && this.waited < READY_WAIT;

    switch (this.phase) {
      case "foot": this.held = false; return false;
      case "approach": {
        this.walked += dt; this.held = false;
        const dx = r.out.x - h.position.x, dz = r.out.z - h.position.z;
        if (Math.hypot(dx, dz) < .4 || h.arrived) { h.halt(); this.phase = "wait"; this.since = 0; }
        else if (this.walked > ARRIVE_BY + 2) { h.halt(); this.phase = "late"; }
        h.faceTo = Math.atan2(r.seat.x - h.position.x, r.seat.z - h.position.z);
        this.look = { x: r.seat.x, y: r.seat.y + 1, z: r.seat.z };
        return false;
      }
      case "wait":
        h.faceTo = Math.atan2(r.seat.x - h.position.x, r.seat.z - h.position.z); this.held = false;
        // Behind the visitor: they sit down first, and the door she waits for is theirs.
        if (r.behind && r.ready === false) { this.since = Math.max(0, this.since - dt); this.held = false; this.waited += dt; if (this.waited < READY_WAIT) return false; }
        if (r.door > .5 || this.since > DOOR_WAIT_IN) this.sit(io, true);
        return false;
      case "late":
        this.hidden = true; this.held = false;
        // In her seat as the door shuts, or after the wait if no door ever says.
        if (this.doorOpened && r.door < .3 || this.since > DOOR_WAIT_IN + 1.5 || !this.doorOpened && this.since > DOOR_WAIT_IN) { this.hidden = false; this.sit(io); }
        return false;
      case "moving": case "leaving": {
        const out = this.phase === "leaving";
        // Out: she waits for the door (or 2 s), and only then starts to move.
        if (out && this.b >= 1 && !(r.door > .5 || this.since > DOOR_WAIT_OUT)) { this.hold(io, dt); return true; }
        if (out && !this.end) this.pickEnd(io);
        this.b = Math.min(1, Math.max(0, this.b + (out ? -1 : 1) * dt / BOARD_TIME));
        if (!out && this.b >= 1) this.phase = "seated";
        if (out && this.b <= 0) { this.finishOut(io); return false; }
        this.hold(io, dt); return true;
      }
      case "seated": this.hold(io, dt); return true;
    }
  }

  /**
   * Out of the car at once and on her own feet: a tour begins, or she is sent away on her way to the door. From the seat she
   * stands beside her door; on the way there she stops where she is. The next ride starts afresh.
   */
  drop(io: RideIo) {
    const h = this.host;
    if (this.phase === "foot") { this.was = false; return; }
    if (this.held) { if (!this.end) this.pickEnd(io); this.finishOut(io); }
    else { h.halt(); h.pace = 1.25; h.settled = false; this.phase = "foot"; this.b = 0; this.pose = null; this.hidden = false; this.end = null; }
    this.held = false; this.was = false; this.look = null; this.gesture = "none";
  }

  /** From standing beside the door into the seat: now, or over BOARD_TIME. */
  private sit(io: RideIo, move = false) {
    const h = this.host, p = h.position;
    this.start = this.localOf([p.x, p.y + STAND_HIP, p.z], io); this.startYaw = h.heading;
    this.b = move ? .001 : 1; this.phase = move ? "moving" : "seated"; this.end = null; this.last.ready = false;
    h.halt(); h.settled = true;
  }
  /** A clear spot to get out to: beside the door, or the nearest the navigation mesh has if somebody stands there. */
  private pickEnd(io: RideIo) {
    const r = io.ride, h = this.host, y = groundHeight(r.out.x, r.out.z, r.seat.y - .5);
    const free = (x: number, z: number) => !h.others.some((o) => Math.hypot(o.x - x, o.z - z) < .7) && Math.hypot(io.visitor.x - x, io.visitor.z - z) > .7;
    let spot: Pt3 = [r.out.x, y, r.out.z];
    if (!free(spot[0], spot[2])) {
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1.4], [0, -1.4], [1.6, 1.2], [-1.6, 1.2], [1.6, -1.2], [-1.6, -1.2]]) {
        const near = io.nav?.nearest([r.out.x + dx, y, r.out.z + dz], 1.2);
        if (near && free(near[0], near[2])) { spot = near; break; }
      }
    }
    this.end = { x: spot[0], y: spot[1], z: spot[2] };
    this.start = this.localOf([spot[0], spot[1] + STAND_HIP, spot[2]], io);
    this.startYaw = Math.atan2(io.visitor.x - spot[0], io.visitor.z - spot[2]);
  }
  private finishOut(io: RideIo) {
    const h = this.host, e = this.end ?? { x: io.ride.out.x, y: groundHeight(io.ride.out.x, io.ride.out.z, io.ride.seat.y - .5), z: io.ride.out.z };
    h.settled = false; h.place(e.x, e.y, e.z); h.heading = this.startYaw; h.faceTo = this.startYaw; h.pace = 1.25;
    this.phase = "foot"; this.b = 0; this.pose = null; this.held = false; this.hidden = false; this.end = null;
  }

  /** Her body this frame, straight from the car: no steering and no lag, which at speed would put her through the door. The car calls back once it has moved (ride.moved), so the seat is this frame's. */
  private hold(io: RideIo, dt: number) {
    const r = io.ride, s = r.seat, h = this.host, b = this.b;
    this.held = true; this.hidden = false; h.settled = true;
    // Leaning into bends and under braking, from how the car turns and how its speed changes; slow and small.
    if (this.last.ready && dt > 0) {
      const yawRate = wrap(s.yaw - this.last.yaw) / dt, accel = (io.speed - this.last.speed) / dt, k = 1 - Math.exp(-4 * dt);
      const side = Math.max(-SWAY, Math.min(SWAY, yawRate * io.speed * .006)), fwd = Math.max(-.05, Math.min(.05, -accel * .008));
      this.lean.side += (side - this.lean.side) * k; this.lean.fwd += (fwd - this.lean.fwd) * k;
    }
    // A second call within the frame (dt 0: the car has just moved, see ride.moved) places her again and measures nothing.
    if (dt > 0 || !this.last.ready) this.last = { yaw: s.yaw, speed: io.speed, ready: true };
    const seated = smooth((b - .8) / .2), back = backLean(this.height, r.headroom);
    const fwd = -back * smooth(b) + this.lean.fwd * seated, side = this.lean.side * seated;
    // Door to seat: the hips drop first (the roof is low), then slide across.
    const u1 = smooth(b / .5), u2 = smooth((b - .3) / .7), st = this.start;
    const local: Pt3 = [st[0] * (1 - u2), st[1] * (1 - u1), st[2] * (1 - u2)];
    const carQ = carQuat(s.yaw, s.pitch, s.roll), hipOffset = qRot(carQ, local);
    const yawNow = b >= 1 ? s.yaw : this.startYaw + wrap(s.yaw - this.startYaw) * u2;
    const bodyQ = qMul(carQuat(yawNow, s.pitch * u2, s.roll * u2), leanQuat(fwd, side));
    this.pose = poseAt([s.x + hipOffset[0], s.y + hipOffset[1], s.z + hipOffset[2]], bodyQ, smooth((b - .1) / .2));
    h.place(this.pose.x, this.pose.y, this.pose.z);
    if (!io.quiet) this.remarks(io);
    // Eyes: the road ahead, now and then the visitor beside her, and what she is talking about.
    const ahead = qRot(carQ, [0, .5, 14]), driver = qRot(carQ, [-.8, .45, .1]), t = this.clock % 9;
    const at = h.say?.at, target = t < 1.4 ? driver : at && t > 3.5 && t < 5.5 ? null : ahead;
    this.look = target ? { x: s.x + target[0], y: s.y + target[1], z: s.z + target[2] } : at ? { x: at!.x, y: at!.y, z: at!.z } : null;
    this.gesture = h.say ? "talk" : "none";
  }

  /** At most one remark in REMARK_GAP seconds, never over another, in order. */
  private remarks(io: RideIo) {
    const h = this.host, r = io.ride;
    if (h.say) return;
    const say = (t: Topic) => { this.told.add(t.id); this.lastRemark = this.clock; h.hail(t); };
    const to = r.to ? PLACES.find((p) => p.id === r.to) : null;
    // The first line goes at once, as she gets in.
    if (!this.told.has("in")) return say({ id: "in", title: "Along for the ride", text: to ? `Off to ${to.label.replace(/ · .*/, "")}.` : "Drive wherever you like. I’ll come along." });
    if (this.clock - this.lastRemark < REMARK_GAP) return;
    const road = hillRoadAt(io.visitor.x, io.visitor.z);
    if (road.d < 5 && this.hill < hillNotes.length && road.s >= hillNotes[this.hill].s) {
      const n = hillNotes[this.hill++];
      return say({ id: `hill:${n.s}`, title: "On the hill road", text: n.text });
    }
    if (to && !this.told.has("to")) {
      const topic = describe(to);
      this.told.add("to");
      if (topic) return say({ ...topic, id: `ride:${to.id}`, at: undefined });
    }
    // At the top, she says what the place is.
    const top = PLACES.find((p) => p.id === "observatory");
    if (top && !this.told.has("top") && io.speed < 3 && Math.hypot(top.position[0] - io.visitor.x, top.position[1] - io.visitor.z) < 30) {
      this.told.add("top");
      const topic = describe(top);
      if (topic) return say({ ...topic, id: "ride:top", at: undefined });
    }
  }
}
/** What she says about a place: the topic that stands there, or the place's own description. */
function describe(place: (typeof PLACES)[number]): Topic | null {
  const [x, z] = place.position, topic = place.floor === undefined ? topicAt(x, groundHeight(x, z, 0), z) : null;
  const title = place.label.replace(/ · .*/, "");
  if (topic && topic.id === `place:${place.id}`) return topic;
  return place.description ? { id: place.id, title, text: brief(`${place.description.replace(/[.]$/, "")}.`) } : topic;
}
