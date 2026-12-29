// People with a life of their own: a role, a home, a job, places they like, and a memory of whom they met. yuka gives them
// goals to weigh (Think), eyes (Vision) and a memory; the navmesh takes them anywhere on the island. No three.js, no React.
import { CellSpacePartitioning, CompositeGoal, EntityManager, GameEntity, Goal, GoalEvaluator, MemorySystem, Think, Vision } from "yuka";
import { exhibitNear, gist, GUIDED } from "./aria-talk";
import { CAFE_KIOSK, CROSSING, groundHeight, insideHall, MAKER_STREET, POND } from "./layout";
import { PAVILION } from "./gate-place";
import { floorY } from "./mansion-rooms";
import type { Nav, Pt3 } from "./nav";
import type { HumanGesture, PersonId } from "./people-assets";
import { CarSense, type Car, glanceUp, senseCars } from "./people-cars";
import { mulberry32, onRoad } from "./people-crowd";
import type { Body } from "./people-outside";
import { FINDS, QUARTER_BENCHES } from "./quarter";
import { type Round, type Standing, Walker, wrapPi } from "./walker";

type Doing = "tend" | "look" | "sit" | "photo" | "stroll" | "queue" | "lead" | "listen" | "home";
type Spot = { at: Pt3; doing: Doing; /** Heading once there. */ face?: number; look?: { x: number; y: number; z: number }; seconds?: number };
export type Resident = {
  id: string; name: string; role: string; person: PersonId; outfit: number; /** Body height, 1 is average. */ size: number;
  home: Pt3; /** Place, and hours from–to. */ work?: { spot: Spot; from: number; to: number };
  /** How much they like company, sights and sitting down, 0–1. */ social: number; curious: number; lazy: number;
  /** Shown on phones too. */ phone?: boolean; dog?: boolean; party?: number;
};
const g = (x: number, z: number, floor = 0): Pt3 => [x, groundHeight(x, z, floor), z];
/** At their own door, facing the street and whoever comes by. */
const tend = (x: number, z: number, lx: number, lz: number): Spot => ({ at: g(x, z), doing: "tend", face: Math.atan2(lx - x, lz - z), look: { x: lx, y: 1.4, z: lz }, seconds: 40 });

export const RESIDENTS: Resident[] = [
  { id: "ines", name: "Ines", role: "Museum guide", person: "elena", outfit: 5, size: 1, home: g(-13, 158), work: { spot: { at: g(-19.5, -26, floorY(0)), doing: "lead" }, from: 7, to: 23 }, social: .2, curious: .2, lazy: .1, phone: true, party: 0 },
  { id: "tariq", name: "Tariq", role: "Visitor on the tour", person: "victor", outfit: 5, size: 1.03, home: g(12, 112), work: { spot: { at: g(-17, -25, floorY(0)), doing: "listen" }, from: 7, to: 23 }, social: .4, curious: .5, lazy: .3, party: 1 },
  { id: "june", name: "June", role: "Visitor on the tour", person: "grace", outfit: 0, size: .97, home: g(13, 113), work: { spot: { at: g(-17, -27, floorY(0)), doing: "listen" }, from: 7, to: 23 }, social: .4, curious: .5, lazy: .3, party: 2 },
  { id: "bala", name: "Bala", role: "Kite maker", person: "victor", outfit: 6, size: .96, home: g(-39.6, 150), work: { spot: tend(-44, 174.8, -44, 168), from: 9, to: 19 }, social: .7, curious: .4, lazy: .4, phone: true },
  { id: "rukmini", name: "Rukmini", role: "Weaver", person: "maya", outfit: 5, size: .95, home: g(-55, 156), work: { spot: tend(-73.6, 169.4, -73.6, 176), from: 9, to: 18 }, social: .8, curious: .5, lazy: .4, phone: true },
  { id: "dev", name: "Dev", role: "Musician", person: "rohan", outfit: 0, size: 1.04, home: g(-82, 150), work: { spot: tend(-88, 169.3, -88, 176), from: 15, to: 23 }, social: .8, curious: .7, lazy: .5 },
  { id: "hana", name: "Hana", role: "Photographer", person: "nina", outfit: 0, size: 1, home: g(-79.6, 196), social: .5, curious: 1, lazy: .2, phone: true },
  { id: "marco", name: "Marco", role: "Gardener", person: "omar", outfit: 5, size: 1.02, home: g(12, 130), work: { spot: tend(-70, 9, POND.x, POND.z), from: 6, to: 14 }, social: .5, curious: .4, lazy: .4 },
  { id: "lena", name: "Lena", role: "Out with the dog", person: "elena", outfit: 6, size: .98, home: g(-10, 70), social: .5, curious: .8, lazy: .2, dog: true },
  { id: "otis", name: "Otis", role: "Retired sailor", person: "omar", outfit: 6, size: 1.01, home: g(13, 214), social: .9, curious: .5, lazy: .9 },
  { id: "amara", name: "Amara", role: "Student", person: "meera", outfit: 0, size: 1.02, home: g(60, 126), work: { spot: tend(-56, 183.4, -58, 182.7), from: 10, to: 15 }, social: .6, curious: .8, lazy: .5 },
  { id: "felix", name: "Felix", role: "Baker", person: "victor", outfit: 1, size: 1.06, home: g(-47, 156), work: { spot: tend(-49.6, 169.3, -49.6, 176), from: 5, to: 13 }, social: .7, curious: .3, lazy: .6 },
  { id: "lakshmi", name: "Lakshmi", role: "Lamp seller", person: "lakshmi", outfit: 0, size: .98, home: g(-65.6, 150), work: { spot: tend(-69, 174.8, -69, 168), from: 9, to: 22 }, social: .7, curious: .4, lazy: .4, phone: true },
];

const LOOKS: Spot[] = [
  ...FINDS.map((f): Spot => ({ at: g(...f.at), doing: "look", seconds: 14 })),
  ...GUIDED.map((f): Spot => ({ at: [f.view[0], floorY(f.floor), f.view[1]], doing: "look", face: Math.atan2(f.x - f.view[0], f.z - f.view[1]), look: { x: f.x, y: f.y, z: f.z }, seconds: 18 })),
  ...[[-20, 246], [24, 250], [0, 285]].map(([x, z]): Spot => ({ at: g(x, z), doing: "photo", face: x * .02, look: { x: x * 1.4, y: .5, z: 340 }, seconds: 9 })),
  ...[[7, 24, 0, 5, -6], [-14, 32, 0, 3, 40], [-30, 172, -42, 5, 172], [-60, 8, -72, .4, -14]].map(([x, z, lx, ly, lz]): Spot => ({ at: g(x, z), doing: "photo", face: Math.atan2(lx - x, lz - z), look: { x: lx, y: ly, z: lz }, seconds: 9 })),
];
/** Benches in the old town nobody was given. The posed sitters have numbers 1 and 5. */
const SEATS: Spot[] = QUARTER_BENCHES.filter((_, i) => i !== 1 && i !== 5).map((b): Spot => ({ at: g(b.x, b.z), doing: "sit", face: b.facing, seconds: 35 }));
/** The queue at the café kiosk, first place first. */
export const QUEUE: Spot[] = [0, 1, 2, 3].map((i) => ({ at: g(CAFE_KIOSK.x - CAFE_KIOSK.depth / 2 - 1.1 - i * 1, MAKER_STREET.z), doing: "queue", face: Math.PI / 2, look: { x: CAFE_KIOSK.x, y: 1.6, z: CAFE_KIOSK.z }, seconds: 7 }));

/** The queue at the ticket pavilion on the plaza, in front of its window (entry is free, but people like a ticket). */
export const TICKET_QUEUE: Spot[] = [0, 1, 2].map((i) => {
  const [x, , z] = PAVILION.at, s = Math.sin(PAVILION.turn), c = Math.cos(PAVILION.turn), out = 2.9 + i;
  return { at: g(x + s * out, z + c * out), doing: "queue", face: PAVILION.turn + Math.PI, look: { x, y: 1.6, z }, seconds: 7 };
});
type Waiting = { spots: Spot[]; people: Person[] };

/* ------------------------------------------------------------------ talking */

export type Line = { text: string; until: number };
/** [who, words, gesture]. 0 starts the conversation, 2 is somebody who joined in. Only things that are true of this island. */
type Beat = [0 | 1 | 2, string, HumanGesture?, "nod"?];
export const CHATS: Beat[][] = [
  [[0, "Have you been up to the roof?", "talk"], [1, "Not yet. Is the view good?", "talk"], [0, "You can see the whole island.", "present"], [1, "Then I know where I am going next.", "none", "nod"]],
  [[0, "The film in the open-air cinema is on.", "talk"], [1, "The one behind the lamp shop?", "talk"], [0, "Yes, through the little gate.", "present"], [1, "Save me a seat!", "wave"]],
  [[0, "Do you know the clockmaker’s?", "talk"], [1, "Where every clock is on time?", "surprised"], [0, "On your time. Go and look.", "present"], [1, "I will.", "none", "nod"]],
  [[0, "I walked all the way from the pier.", "talk"], [1, "You could have taken the car.", "talk"], [0, "And missed the sea? Never.", "talk"], [1, "Ha! Fair enough.", "laugh"]],
  [[0, "Which room did you like best?", "talk"], [1, "The theatre. I stayed for the whole reel.", "talk"], [0, "All of it?", "surprised"], [1, "Twice!", "laugh"], [0, "The library is lovely too.", "present"], [1, "I missed that one.", "none", "nod"]],
  [[0, "Good to see you out and about.", "wave"], [1, "You too. Lovely walk today.", "talk"], [0, "Tea later, at the chai shop?", "talk"], [1, "Always.", "none", "nod"]],
];
/** What three people say once a third has come over. The one who joined begins. */
export const TRIOS: Beat[][] = [
  [[2, "May I join you two?", "wave"], [0, "Of course! We were talking about the walk.", "talk"], [1, "Which way did you come?", "talk"], [2, "Along the pier. The sea is lovely.", "present"], [0, "Then we should all go.", "talk"], [1, "After the tea.", "laugh"]],
  [[2, "Have you two seen the observatory?", "present"], [1, "The one on the hill?", "talk"], [2, "Yes. The road goes all the way up.", "talk"], [0, "I would rather take the car.", "laugh"], [1, "So would I.", "none", "nod"]],
  [[2, "Are you going to the market?", "talk"], [0, "In a while. Come with us.", "talk"], [1, "They have hot chocolate.", "present"], [2, "You had me at chocolate.", "laugh"]],
  [[2, "What did I miss?", "talk"], [1, "Only the best of it.", "laugh"], [0, "We will tell you on the way.", "talk"], [2, "I am holding you to that.", "none", "nod"]],
];
/** Things people say when they notice the visitor. */
export const hello = (hour: number, met: number) => met > 1 ? "We keep meeting!" : met === 1 ? "Hello again!" : hour < 4 || hour >= 17 ? "Good evening!" : hour < 12 ? "Good morning!" : "Good afternoon!";

/* ------------------------------------------------------------------ one person */

export class Person extends Walker {
  readonly body: Body & { size: number };
  readonly brain: Think<Person>; readonly eyes: Vision; readonly mind: MemorySystem;
  town!: Town;
  line: Line | null = null;
  /** Wants, 0–1. They grow with time and go down when met. */
  tired: number; lonely: number;
  gesture: HumanGesture = "none"; look: Body["look"] = null; sitting = false; nodUntil = 0;
  /** Out of sight, at home. */ indoors = false;
  /** Stepping onto a bench or off it. */ slide: { x0: number; z0: number; x1: number; z1: number; k: number } | null = null;
  partner: Person | null = null;
  /** Times they greeted the visitor, whom they talked to last, and what they have seen today. */
  greeted = 0; lastTalk = ""; readonly seen = new Set<string>();
  /** What they do about cars and a visitor overhead (people-cars.ts). */
  readonly sense = new CarSense();
  helloAt = -1e9; startledAt = -1e9; reflexUntil = 0; duty = 0; seat: Spot | null = null;
  constructor(readonly who: Resident, readonly index: number, readonly rng: () => number) {
    super(who.home[0], who.home[1], who.home[2], rng() * 6.28 - 3.14);
    this.name = who.name; this.tired = rng() * .5; this.lonely = rng() * .8;
    this.pace = 1.12 + rng() * .3;
    this.body = { id: 1000 + index, person: who.person, outfit: who.outfit, size: who.size, x: 0, z: 0, heading: 0, stride: 0, gesture: "none", sit: false, look: null, floor: 0 };
    this.eyes = new Vision(this); this.eyes.fieldOfView = 2.6; this.eyes.range = 9;
    this.mind = new MemorySystem(this); this.mind.memorySpan = 600;
    this.brain = new Think<Person>(this);
    for (const e of [new Duty(), new Sights(), new Company(), new Rest(), new HomeTime(), new Queueing()]) this.brain.addEvaluator(e);
  }
  get free() { return !this.partner && !this.sitting && !this.indoors && !this.settled && this.who.party === undefined && this.reflexUntil < this.town.time; }
  say(text: string, seconds = 3.4) { this.line = { text, until: this.town.time + seconds }; }
  facing(x: number, z: number) { this.faceTo = Math.atan2(x - this.position.x, z - this.position.z); }
  slideTo(x: number, z: number) { this.slide = { x0: this.position.x, z0: this.position.z, x1: x, z1: z, k: 0 }; }
  /** The seat has its own collision, so this short move goes past the walker. It waits while somebody passes in front of the bench. */
  slideOn(dt: number) {
    const s = this.slide;
    if (!s) return;
    const k = Math.min(1, s.k + dt / .8), e = k * k * (3 - 2 * k), x = s.x0 + (s.x1 - s.x0) * e, z = s.z0 + (s.z1 - s.z0) * e, p = this.position;
    const passing = this.town.people.some((o) => {
      if (o === this || o.indoors || Math.abs(o.position.y - p.y) > 1) return false;
      const then = Math.hypot(o.position.x - x, o.position.z - z);
      return then < .6 && then < Math.hypot(o.position.x - p.x, o.position.z - p.z);
    });
    if (passing) return;
    s.k = k; p.x = x; p.z = z;
    if (this.sitting && this.faceTo !== null) this.heading = wrapPi(this.heading + wrapPi(this.faceTo - this.heading) * Math.min(1, dt * 6));
    if (s.k === 1) { this.slide = null; this.velocity.set(0, 0, 0); if (!this.sitting) this.settled = false; }
  }
  /** Copies what the renderer needs. */
  show() {
    const b = this.body, p = this.position, t = this.town.time;
    b.x = p.x; b.z = p.z; b.floor = p.y; b.heading = this.heading; b.stride = this.stride; b.sit = this.sitting;
    b.gesture = this.gesture;
    // A nod is the head going down and up with the eyes.
    b.look = t < this.nodUntil ? { x: p.x + Math.sin(this.heading) * 1.4, y: p.y + 1.6 - .55 * Math.max(0, Math.sin((this.nodUntil - t) * 9)), z: p.z + Math.cos(this.heading) * 1.4 } : this.look;
  }
}

/* ------------------------------------------------------------------ goals */

const { STATUS } = Goal;
class WalkTo extends Goal<Person> {
  private limit = 0;
  constructor(owner: Person, readonly to: Pt3, readonly pace?: number) { super(owner); }
  activate() {
    const o = this.owner; o.gesture = "none"; o.look = null; o.faceTo = null;
    if (this.pace) o.pace = this.pace;
    const near = Math.hypot(o.position.x - this.to[0], o.position.z - this.to[2]) < .3;
    this.status = near || o.goTo(o.town.nav, this.to) ? STATUS.ACTIVE : STATUS.FAILED;
    this.limit = o.town.time + 420;
  }
  execute() {
    if (this.status !== STATUS.ACTIVE || !this.owner.arrived) { if (this.owner.town.time > this.limit) this.status = STATUS.FAILED; return; }
    this.status = Math.hypot(this.owner.position.x - this.to[0], this.owner.position.z - this.to[2]) < 1.7 ? STATUS.COMPLETED : STATUS.FAILED;
  }
  terminate() { this.owner.halt(); }
}
/** Doing something at a spot for a while. */
class Stay extends Goal<Person> {
  private until = 0;
  constructor(owner: Person, readonly spot: Spot) { super(owner); }
  activate() {
    const o = this.owner, s = this.spot;
    this.status = STATUS.ACTIVE; this.until = o.town.time + (s.seconds ?? 8) * (.7 + o.rng() * .6);
    o.faceTo = s.face ?? o.heading; o.look = s.look ?? null;
    if (s.doing === "home") o.indoors = true;
    if (s.doing === "sit") { o.settled = o.sitting = true; o.seat = s; o.halt(); o.slideTo(s.at[0], s.at[2]); }
  }
  execute() {
    const o = this.owner, t = o.town.time, k = Math.floor((t + o.index * 1.9) / 4.2) % 3;
    if (t > this.until) { this.status = STATUS.COMPLETED; return; }
    if (t < o.reflexUntil) return;
    const { doing, look, face } = this.spot;
    o.faceTo = face ?? o.faceTo; o.look = look ?? null;
    if (doing === "tend") o.gesture = k === 0 ? "present" : k === 1 ? "look" : "none";
    else if (doing === "photo") o.gesture = "phone";
    else if (doing === "look") o.gesture = k === 0 ? "look" : "none";
    else o.gesture = "none";
    if (o.sitting) o.tired = Math.max(0, o.tired - .0006);
  }
  terminate() {
    const o = this.owner;
    o.gesture = "none"; o.indoors = false; o.look = null;
    if (o.sitting) {
      // Up, and one step to the front of the bench.
      const x = o.position.x + Math.sin(o.heading) * .95, z = o.position.z + Math.cos(o.heading) * .95, at = o.town.nav.nearest([x, o.position.y, z], 1);
      o.sitting = false; o.seat = null; o.tired = .05;
      if (at) o.slideTo(at[0], at[2]); else o.settled = false;
    }
  }
}
class Outing extends CompositeGoal<Person> {
  constructor(owner: Person, readonly to: Spot, readonly pace?: number) { super(owner); }
  activate() {
    const s = this.to, at: Pt3 = s.doing === "sit" ? [s.at[0] + Math.sin(s.face!) * 1.1, s.at[1], s.at[2] + Math.cos(s.face!) * 1.1] : s.at;
    this.clearSubgoals(); this.status = STATUS.ACTIVE;
    this.addSubgoal(new WalkTo(this.owner, at, this.pace)).addSubgoal(new Stay(this.owner, s));
  }
  execute() { this.activateIfInactive(); this.status = this.executeSubgoals(); }
  terminate() { this.clearSubgoals(); }
}
/** Up to somebody, then taking turns. The other one stops for it (see Wait). */
class Chat extends CompositeGoal<Person> {
  private beat = -1; private next = 0; private script: Beat[] = []; private limit = 0; private walking = true;
  /** Somebody who comes over to the two of them: on the way until `joined`. */
  private third: Person | null = null; private joined = false; private patience = 0;
  constructor(owner: Person, readonly other: Person) { super(owner); }
  activate() {
    const o = this.owner, p = this.other;
    if (!p.free || p === o) { this.status = STATUS.FAILED; return; }
    o.partner = p; p.partner = o; p.brain.clearSubgoals(); p.brain.addSubgoal(new Wait(p, o)); p.brain.status = STATUS.ACTIVE;
    this.script = CHATS[Math.floor(o.rng() * CHATS.length)]; this.limit = o.town.time + 40; this.status = STATUS.ACTIVE;
    const d = Math.hypot(o.position.x - p.position.x, o.position.z - p.position.z) || 1, to = o.town.nav.nearest([p.position.x + (o.position.x - p.position.x) / d * 1.15, p.position.y, p.position.z + (o.position.z - p.position.z) / d * 1.15]);
    if (!to) { this.status = STATUS.FAILED; return; }
    this.addSubgoal(new WalkTo(o, to));
  }
  execute() {
    this.activateIfInactive();
    if (this.status !== STATUS.ACTIVE) return;
    const o = this.owner, p = this.other, t = o.town.time, d = Math.hypot(o.position.x - p.position.x, o.position.z - p.position.z);
    if (this.walking) {
      const now = this.executeSubgoals();
      if (now === STATUS.FAILED || t > this.limit) { this.status = STATUS.FAILED; return; }
      if (d > 1.7 && now === STATUS.ACTIVE) return;
      if (d > 2.4) { this.status = STATUS.FAILED; return; }
      this.walking = false; this.clearSubgoals(); o.halt(); this.next = t + .5;
      this.invite(t);
    }
    if (d > 3) { this.status = STATUS.FAILED; return; }
    const q = this.third;
    // Called away, or gone too far off: the two of them carry on.
    if (q && (q.partner !== o || this.joined && Math.hypot(q.position.x - o.position.x, q.position.z - o.position.z) > 3)) { if (q.partner === o) this.release(q); this.third = null; if (this.joined) { this.status = STATUS.COMPLETED; return; } }
    const group = this.joined && this.third ? [o, p, this.third] : [o, p];
    for (const a of group) {
      // Two face each other; three turn to the middle and look at whoever is talking.
      const others = group.filter((b) => b !== a), speaking = others.find((b) => b.line) ?? others[0];
      a.facing(others.reduce((s, b) => s + b.position.x, 0) / others.length, others.reduce((s, b) => s + b.position.z, 0) / others.length);
      if (t >= a.nodUntil) a.look = { x: speaking.position.x, y: speaking.position.y + 1.6, z: speaking.position.z };
    }
    if (t < this.next) return;
    this.beat++;
    const now = this.script[this.beat];
    if (!now) {
      if (!this.third || this.joined) { this.status = STATUS.COMPLETED; return; }
      // They have said their piece: a pause for the one who is walking over.
      this.beat = this.script.length;
      for (const a of [o, p]) { a.gesture = "none"; a.line = null; }
      if (this.third.brain.subgoals[0] instanceof Joining && (this.third.brain.subgoals[0] as Joining).there) { this.joined = true; this.beat = -1; this.script = TRIOS[Math.floor(o.rng() * TRIOS.length)]; this.next = t + .4; }
      else if (t > this.patience) this.status = STATUS.COMPLETED;
      return;
    }
    const [who, words, gesture, nod] = now, all = [o, p, this.third ?? p], speaker = all[who], seconds = 1.6 + words.length * .055;
    speaker.say(words, seconds); speaker.gesture = gesture ?? "talk";
    for (const listener of group) if (listener !== speaker) { listener.gesture = "none"; listener.line = null; if (!nod) listener.nodUntil = t + .7; }
    if (nod) speaker.nodUntil = t + 1.4;
    this.next = t + seconds + .35;
  }
  /** Somebody free nearby comes over and stands so that the three make a triangle. */
  private invite(t: number) {
    const o = this.owner, p = this.other, q = o.town.companion(o, 14, p);
    if (!q || o.rng() < .3) return;
    const mx = (o.position.x + p.position.x) / 2, mz = (o.position.z + p.position.z) / 2, dx = p.position.x - o.position.x, dz = p.position.z - o.position.z, d = Math.hypot(dx, dz) || 1, h = Math.sqrt(Math.max(.6, 1.7 - d * d / 4));
    const spots = [1, -1].map((k) => [mx - dz / d * h * k, o.position.y, mz + dx / d * h * k] as Pt3).sort((a, b) => Math.hypot(a[0] - q.position.x, a[2] - q.position.z) - Math.hypot(b[0] - q.position.x, b[2] - q.position.z));
    for (const want of spots) {
      const at = o.town.nav.nearest(want);
      if (!at || Math.hypot(at[0] - want[0], at[2] - want[2]) > .25) continue;
      q.partner = o; q.brain.clearSubgoals(); q.brain.addSubgoal(new Joining(q, o, at)); q.brain.status = STATUS.ACTIVE;
      this.third = q; this.patience = t + 26;
      return;
    }
  }
  private release(q: Person) { q.partner = null; q.gesture = "none"; q.look = null; q.line = null; q.lonely = this.joined ? 0 : .5; if (this.joined) q.lastTalk = this.owner.who.id; }
  terminate() {
    this.clearSubgoals();
    if (this.third?.partner === this.owner) this.release(this.third);
    this.third = null;
    for (const [a, b] of [[this.owner, this.other], [this.other, this.owner]]) if (a.partner === b) { a.partner = null; a.gesture = "none"; a.look = null; a.line = null; a.lonely = this.beat > 0 ? 0 : .5; if (this.beat > 0) a.lastTalk = b.who.id; }
  }
}
/** Over to two people who are talking, and there until they part. */
class Joining extends CompositeGoal<Person> {
  there = false;
  constructor(owner: Person, readonly on: Person, readonly at: Pt3) { super(owner); }
  activate() { this.clearSubgoals(); this.there = false; this.status = STATUS.ACTIVE; this.addSubgoal(new WalkTo(this.owner, this.at)); }
  execute() {
    this.activateIfInactive();
    if (this.owner.partner !== this.on) { this.status = STATUS.COMPLETED; return; }
    if (this.there) return;
    const now = this.executeSubgoals();
    if (now === STATUS.FAILED) this.status = STATUS.FAILED;
    else if (now === STATUS.COMPLETED) { this.there = true; this.clearSubgoals(); this.owner.halt(); this.owner.gesture = "none"; }
  }
  terminate() { this.clearSubgoals(); if (this.owner.partner === this.on) { this.owner.partner = null; this.owner.look = null; this.owner.line = null; } this.owner.gesture = "none"; }
}
class Wait extends Goal<Person> {
  constructor(owner: Person, readonly on: Person) { super(owner); }
  activate() { this.status = STATUS.ACTIVE; this.owner.halt(); this.owner.gesture = "none"; }
  execute() { if (this.owner.partner !== this.on) { this.status = STATUS.COMPLETED; return; } this.owner.facing(this.on.position.x, this.on.position.z); }
  terminate() { this.owner.gesture = "none"; }
}
/** The museum guide goes from work to work and tells about it; the party follows and listens. */
class Lead extends CompositeGoal<Person> {
  private until = 0; private told = 0;
  activate() {
    const o = this.owner, f = GUIDED[o.duty % GUIDED.length], ax = f.view[0] - f.x, az = f.view[1] - f.z, d = Math.hypot(ax, az) || 1;
    this.status = STATUS.ACTIVE; this.clearSubgoals();
    // Beside the frame, so the party sees it.
    const side = f.w / 2 + .5, at = o.town.nav.nearest([f.x + ax / d * 1.3 - az / d * side, floorY(f.floor), f.z + az / d * 1.3 + ax / d * side], 1.6);
    if (!at) { this.status = STATUS.FAILED; return; }
    o.town.party = { x: f.x, z: f.z, ax: ax / d, az: az / d, y: floorY(f.floor), h: f.y };
    this.addSubgoal(new WalkTo(o, at, 1.05)); this.until = 0; this.told = 0;
  }
  execute() {
    this.activateIfInactive();
    if (this.status !== STATUS.ACTIVE) return;
    const o = this.owner, t = o.town.time, p = o.town.party;
    if (this.hasSubgoals() && this.executeSubgoals() !== STATUS.COMPLETED) return;
    if (!p) { this.status = STATUS.FAILED; return; }
    if (!this.until) { this.clearSubgoals(); this.until = t + 26; }
    o.facing(p.x + p.ax * 3, p.z + p.az * 3);
    if (t < o.reflexUntil) return;
    const topic = exhibitNear(p.x + p.ax * 1.5, p.y, p.z + p.az * 1.5, 3), left = this.until - t, step = left > 21 ? 1 : left > 10 ? 2 : 3;
    if (topic && step > this.told) { this.told = step; o.say(step === 1 ? `This is ${topic.title}.` : step === 2 ? gist(topic.text) : "Shall we look at the next one?", step === 2 ? 10 : 4); }
    o.gesture = step === 1 ? "present" : step === 2 ? Math.floor(t / 5) % 2 ? "present" : "talk" : "none";
    if (left < 0) { o.duty++; this.status = STATUS.COMPLETED; }
  }
  terminate() { this.clearSubgoals(); this.owner.gesture = "none"; }
}
class Listen extends CompositeGoal<Person> {
  private key = "";
  activate() { this.status = STATUS.ACTIVE; }
  execute() {
    this.activateIfInactive();
    const o = this.owner, p = o.town.party;
    if (!p) { this.status = STATUS.FAILED; return; }
    const key = `${p.x},${p.z}`, t = o.town.time;
    if (key !== this.key) {
      this.key = key; this.clearSubgoals();
      const s = (o.who.party! - 1.5) * 1.5, at = o.town.nav.nearest([p.x + p.ax * 2.9 - p.az * s, p.y, p.z + p.az * 2.9 + p.ax * s], 2);
      if (at) this.addSubgoal(new WalkTo(o, at, 1.1 + o.index * .04));
    }
    if (this.hasSubgoals()) { if (this.executeSubgoals() === STATUS.ACTIVE) return; this.clearSubgoals(); }
    o.facing(p.x, p.z);
    if (t < o.reflexUntil) return;
    o.look = Math.floor((t + o.index * 3) / 6) % 2 ? { x: p.x, y: p.h, z: p.z } : { x: o.town.guide!.position.x, y: o.town.guide!.position.y + 1.6, z: o.town.guide!.position.z };
    if (t > o.nodUntil + 9 + o.index) o.nodUntil = t + 1.1;
    if (!working(o)) this.status = STATUS.COMPLETED;
  }
  terminate() { this.clearSubgoals(); }
}

/* ------------------------------------------------------------------ what to do next */

const working = (o: Person) => { const w = o.who.work, h = o.town.hour; return !!w && h >= w.from && h < w.to; };
class Duty extends GoalEvaluator<Person> {
  calculateDesirability(o: Person) { return !working(o) ? 0 : o.who.party !== undefined ? 2 : .75 - Math.min(.55, o.duty * .28) + o.rng() * .15; }
  setGoal(o: Person) {
    const { spot } = o.who.work!;
    o.brain.clearSubgoals();
    if (spot.doing === "lead") { o.brain.addSubgoal(new Lead(o)); return; }
    if (spot.doing === "listen") { o.brain.addSubgoal(new Listen(o)); return; }
    o.duty++; o.brain.addSubgoal(new Outing(o, spot));
  }
}
/** Somewhere worth seeing: what they have not seen yet, and rather near than far. */
class Sights extends GoalEvaluator<Person> {
  calculateDesirability(o: Person) { return .25 + o.who.curious * .4 + o.rng() * .15; }
  setGoal(o: Person) {
    const near = LOOKS.map((s, i) => ({ s, k: Math.hypot(s.at[0] - o.position.x, s.at[2] - o.position.z) * (.5 + o.rng()) + (o.seen.has(String(i)) ? 400 : 0), i })).filter(({ s }) => !o.town.taken(s, o)).sort((a, b) => a.k - b.k)[0];
    o.brain.clearSubgoals(); o.duty = Math.max(0, o.duty - 1);
    if (!near) { o.brain.addSubgoal(new Stay(o, { at: o.at, doing: "stroll", seconds: 4 })); return; }
    o.seen.add(String(near.i)); if (o.seen.size > LOOKS.length * .7) o.seen.clear();
    const jitter = near.s.doing === "photo" ? o.town.nav.nearest([near.s.at[0] + (o.rng() - .5) * 2, near.s.at[1], near.s.at[2] + (o.rng() - .5) * 2]) : null;
    o.brain.addSubgoal(new Outing(o, jitter ? { ...near.s, at: jitter } : near.s, 1.12 + o.rng() * .3));
  }
}
class Company extends GoalEvaluator<Person> {
  calculateDesirability(o: Person) { return o.town.companion(o) ? o.lonely * o.who.social * 1.1 : 0; }
  setGoal(o: Person) { const p = o.town.companion(o); o.brain.clearSubgoals(); if (p) o.brain.addSubgoal(new Chat(o, p)); }
}
class Rest extends GoalEvaluator<Person> {
  calculateDesirability(o: Person) { return o.town.bench(o) ? o.tired * (.6 + o.who.lazy * .5) : 0; }
  setGoal(o: Person) { const s = o.town.bench(o); o.brain.clearSubgoals(); if (s) { o.seat = s; o.brain.addSubgoal(new Outing(o, s)); } }
}
class HomeTime extends GoalEvaluator<Person> {
  // Some stay up: the streets are never quite empty.
  calculateDesirability(o: Person) { const h = o.town.hour; return !working(o) && (h >= 23 || h < 5) && o.index % 3 === 1 ? .9 : 0; }
  setGoal(o: Person) { o.brain.clearSubgoals(); o.brain.addSubgoal(new Outing(o, { at: o.who.home, doing: "home", seconds: 300 })); }
}
class Queueing extends GoalEvaluator<Person> {
  /** The café's line for those east of the avenue, the ticket pavilion's for those on the plaza. */
  private open(o: Person) {
    const t = o.town, line = o.position.x > 0 ? t.lines[0] : o.position.y < 2.5 && !insideHall(o.position.x, o.position.z) && Math.hypot(o.position.x - PAVILION.at[0], o.position.z - PAVILION.at[2]) < 60 ? t.lines[1] : null;
    return line && line.people.length < line.spots.length && !t.lines.some((l) => l.people.includes(o)) ? line : null;
  }
  calculateDesirability(o: Person) { return o.town.hour > 7 && o.town.hour < 21 && this.open(o) && o.town.time - o.town.servedAt.get(o)! > 600 ? .3 + o.rng() * .5 : 0; }
  setGoal(o: Person) { const line = this.open(o); o.brain.clearSubgoals(); if (line) { line.people.push(o); o.brain.addSubgoal(new InLine(o, line)); } }
}
/** Waiting at a window: move up as people are served. */
class InLine extends CompositeGoal<Person> {
  private place = -1; private front = 0;
  constructor(owner: Person, readonly line: Waiting) { super(owner); }
  activate() { this.status = STATUS.ACTIVE; }
  execute() {
    this.activateIfInactive();
    const o = this.owner, { spots, people } = this.line, i = people.indexOf(o), t = o.town.time;
    if (i < 0) { this.status = STATUS.COMPLETED; return; }
    if (i !== this.place) { this.place = i; this.front = 0; this.clearSubgoals(); this.addSubgoal(new WalkTo(o, spots[i].at)); }
    if (this.hasSubgoals()) { const s = this.executeSubgoals(); if (s === STATUS.ACTIVE) return; this.clearSubgoals(); if (s === STATUS.FAILED) { this.status = STATUS.FAILED; return; } }
    o.faceTo = spots[0].face!; o.look = spots[0].look!;
    if (i === 0) { this.front ||= t; o.gesture = t - this.front > 2 && t - this.front < 6 ? "talk" : "none"; if (t - this.front > 8) { o.say("Thank you!", 2.4); this.status = STATUS.COMPLETED; } }
  }
  terminate() { const l = this.line.people, i = l.indexOf(this.owner); if (i >= 0) l.splice(i, 1); this.owner.town.servedAt.set(this.owner, this.owner.town.time); this.clearSubgoals(); this.owner.gesture = "none"; }
}

/* ------------------------------------------------------------------ the town */

export type Visitor = { x: number; y: number; z: number; /** Flying, or in the car: nobody to say hello to, and nobody to make room for. */ away?: boolean; /** Flying: metres above the ground below, and `y` is the camera. */ height?: number };
export type { Car };
/** People this far from the visitor think and move in larger steps (m). */
const FAR = 60;

export class Town {
  readonly manager = new EntityManager(); readonly people: Person[]; readonly player = new GameEntity();
  time = 0; hour = 12;
  party: { x: number; z: number; ax: number; az: number; y: number; h: number } | null = null;
  readonly lines: Waiting[] = [{ spots: QUEUE, people: [] }, { spots: TICKET_QUEUE, people: [] }]; readonly servedAt = new Map<Person, number>();
  /** Everyone else on the island, and the seats they use. */
  others: readonly Standing[] = [];
  dog: { x: number; y: number; z: number; heading: number; stride: number } | null = null;
  private readonly rest: number[];
  /** The cars of the last step, and when somebody next glances at one. */
  private cars: readonly Car[] = [];
  private glanceNext = 8; private readonly gaze = mulberry32(4711);
  constructor(readonly nav: Nav, residents: readonly Resident[], seed = 7) {
    this.manager.spatialIndex = new CellSpacePartitioning(620, 60, 680, 31, 6, 34);
    this.people = residents.map((r, i) => new Person(r, i, mulberry32(seed * 977 + i * 131)));
    this.rest = residents.map(() => 0);
    this.player.updateNeighborhood = false;
    for (const p of this.people) {
      p.town = this; this.servedAt.set(p, -1e9);
      const at = nav.nearest(p.who.home, 3); if (at) p.place(...at);
      this.manager.add(p);
    }
    const walker = this.people.find((p) => p.who.dog);
    if (walker) this.dog = { x: walker.position.x + .6, y: walker.position.y, z: walker.position.z, heading: 0, stride: 0 };
  }
  get guide() { return this.people.find((p) => p.who.party === 0); }
  taken(s: Spot, by: Person) { return this.people.some((p) => p !== by && (Math.hypot(p.position.x - s.at[0], p.position.z - s.at[2]) < 1.6 && Math.abs(p.position.y - s.at[1]) < 2 || p.seat === s)) || this.others.some((o) => Math.hypot(o.x - s.at[0], o.z - s.at[2]) < 1 && Math.abs((o.floor ?? 0) - s.at[1]) < 2); }
  bench(o: Person) { return SEATS.filter((s) => !this.taken(s, o)).sort((a, b) => Math.hypot(a.at[0] - o.position.x, a.at[2] - o.position.z) - Math.hypot(b.at[0] - o.position.x, b.at[2] - o.position.z))[0]; }
  /** Somebody free to talk to, whom they did not just talk to. */
  /** The nearest free person to talk to; `beside`: one who can join the two of them. */
  companion(o: Person, reach = 30, beside: Person | null = null) { return this.people.filter((p) => p !== o && p !== beside && p.who.person !== beside?.who.person && p.free && p.who.id !== o.lastTalk && p.who.person !== o.who.person && Math.abs(p.position.y - o.position.y) < 1.5).map((p) => ({ p, d: Math.hypot(p.position.x - o.position.x, p.position.z - o.position.z) })).filter(({ d }) => d < reach).sort((a, b) => a.d - b.d)[0]?.p ?? null; }
  /** Somewhere sensible in the middle of the day, so nobody starts at their front door. */
  settle(hour: number) {
    this.hour = hour;
    for (const p of this.people) {
      const spot = working(p) ? p.who.work!.spot : LOOKS[(p.index * 5 + 2) % LOOKS.length], at = this.nav.nearest(spot.at, 2);
      if (at && !this.taken({ ...spot, at }, p)) { p.place(...at); if (spot.face !== undefined) p.heading = spot.face; }
      p.show();
    }
    if (this.dog) { const w = this.people.find((p) => p.who.dog)!; this.dog.x = w.position.x + .6; this.dog.z = w.position.z; }
  }
  step(rawDt: number, hour: number, visitor: Visitor | null, cars: readonly Car[] = []) {
    const dt = Math.min(rawDt, .1);
    this.time += dt; this.hour = hour;
    if (visitor) this.player.position.set(visitor.x, visitor.y, visitor.z);
    this.cars = cars;
    const rounds: Round[] = cars.map((c) => ({ x: c.x, z: c.z, radius: c.radius, reach: c.radius + (c.speed > 1.5 ? 5 : 1.6), still: c.still }));
    if (visitor && !visitor.away) rounds.push({ x: visitor.x, z: visitor.z, radius: .4, reach: 2.2 });
    for (const p of this.people) {
      const d = visitor ? Math.hypot(visitor.x - p.position.x, visitor.z - p.position.z) : 0, i = p.index;
      p.tired = Math.min(1, p.tired + dt / (p.sitting ? -60 : 420)); p.lonely = Math.min(1, p.lonely + dt / 90);
      if (p.line && p.line.until < this.time) p.line = null;
      const up = visitor?.height !== undefined ? glanceUp(i, this.time, d, visitor.height) : 0;
      p.others = this.others; p.rounds = p.position.y < 2.5 || !cars.length ? rounds : rounds.slice(cars.length);
      // Minds tick a few times a second, one after another; far away once a second.
      this.rest[i] -= dt;
      if (this.rest[i] <= 0) {
        this.rest[i] = d > FAR ? 1 : .2 + i * .007;
        if (visitor) this.notice(p, visitor, cars, d);
        if (!p.slide && (p.reflexUntil < this.time || p.settled || p.partner) && (p.sense.mode === "none" || p.sense.mode === "kerb")) p.brain.execute();
      }
      p.active = !p.settled && !p.indoors;
      // Cars: look before the kerb, and step out of the way of one that is coming.
      const s = p.sense;
      if (p.active && !p.sitting && !p.slide && p.position.y < 2.5) {
        if (senseCars(p, s, this.time, dt, cars, this.nav) && this.time - p.startledAt > 45) { p.startledAt = this.time; p.say(p.index % 2 ? "Whoa, careful!" : "Mind the people!", 2.6); p.gesture = "none"; }
      } else s.reset();
      if (up) this.skyward(p, visitor!, up, d);
      else if (s.waving) { s.waving = false; p.gesture = "none"; }
      if (this.time < s.glanceUntil && s.mode !== "look" && !p.partner) { p.look = s.glanceAt; if (p.stride < .2 && !p.sitting && s.mode === "none") p.facing(s.glanceAt.x, s.glanceAt.z); }
      // A reflex holds them where they are for a moment, and the way is kept. A step aside is no reflex to stand still for.
      p.paused = p.reflexUntil > this.time && s.mode !== "dodge" || s.mode === "kerb" || s.mode === "look";
      p.before();
    }
    this.passers(cars, visitor);
    this.manager.update(dt);
    for (const p of this.people) {
      if (p.active) p.after(dt, this.nav); else { p.stride = 0; p.slideOn(dt); }
      p.show();
    }
    this.walkDog(dt);
  }
  /** The visitor tapped them. */
  greet(p: Person) {
    if (p.partner || p.indoors) return;
    p.reflexUntil = this.time + 2.6; p.helloAt = this.time; p.say(hello(this.hour, p.greeted++), 2.6);
    if (!p.sitting) { p.gesture = "wave"; p.facing(this.player.position.x, this.player.position.z); }
  }
  /** What they see: the visitor (hello), and cars coming close (step back). */
  private notice(p: Person, v: Visitor, cars: readonly Car[], d: number) {
    const t = this.time;
    const car = cars.find((c) => c.vx === undefined && c.speed > 2.5 && Math.hypot(c.x - p.position.x, c.z - p.position.z) < c.radius + 5.5);
    if (car && p.position.y < 2.5 && !p.sitting) {
      p.reflexUntil = t + 1.2; p.gesture = "none"; p.facing(car.x, car.z); p.look = { x: car.x, y: 1, z: car.z };
      if (t - p.startledAt > 45) { p.startledAt = t; p.say(p.index % 2 ? "Whoa, careful!" : "Mind the people!", 2.6); }
      return;
    }
    if (v.away || v.height !== undefined || d > 9 || p.indoors || Math.abs(v.y - p.position.y) > 1.6) return;
    // In front of them or right beside them, and not through a wall.
    if (!p.eyes.visible(this.player.position) && d > 1.8 || !this.nav.clear(p.at, [v.x, v.y, v.z])) return;
    if (!p.mind.hasRecord(this.player)) p.mind.createRecord(this.player);
    const record = p.mind.getRecord(this.player);
    if (!record.visible) { record.visible = true; record.timeBecameVisible = t; }
    record.timeLastSensed = t; record.lastSensedPosition.copy(this.player.position);
    if (p.partner || p.who.party !== undefined && d > 2.6) return;
    if (d < 5.5 && t - p.helloAt > 75) {
      p.helloAt = t; p.say(hello(this.hour, p.greeted++), 2.8); p.reflexUntil = t + 2.8; if (!p.sitting) p.gesture = "wave";
    }
    if (d < 5.5 && t < p.helloAt + 5 || d < 2.2) { p.look = { x: v.x, y: v.y + 1.6, z: v.z }; if (!p.sitting && p.stride < .2) p.facing(v.x, v.z); }
  }
  /** A visitor low overhead: now and then somebody looks up, and one in a while waves. Never anybody who moves for them. */
  private skyward(p: Person, v: Visitor, what: 1 | 2, d: number) {
    const s = p.sense;
    if (p.indoors || Math.abs(p.position.y - (v.y - v.height!)) > 2 || d >= 18) return;
    s.glanceAt.x = v.x; s.glanceAt.y = v.y; s.glanceAt.z = v.z; s.glanceUntil = this.time + .3;
    if (what === 2 && !p.sitting && p.stride < .2 && !p.partner && (p.gesture === "none" || p.gesture === "wave")) { p.gesture = "wave"; s.waving = true; }
    else if (s.waving) { s.waving = false; p.gesture = "none"; }
  }
  /** Slow cars drawing a glance: now and then one or two people near by turn their heads. */
  private passers(cars: readonly Car[], v: Visitor | null) {
    if (this.time < this.glanceNext) return;
    this.glanceNext = this.time + 6 + this.gaze() * 9;
    for (const c of cars) {
      if (c.speed < 1.5 || c.speed > 7) continue;
      let n = 0;
      for (const p of this.people) {
        if (n >= 1 + Math.floor(this.gaze() * 1.99) || p.indoors || p.position.y > 2.5 || p.sense.mode !== "none" || this.time < p.sense.glanceUntil) continue;
        if (Math.hypot(p.position.x - c.x, p.position.z - c.z) > 11 || v && Math.hypot(v.x - p.position.x, v.z - p.position.z) > 70) continue;
        const s = p.sense; s.glanceAt.x = c.x; s.glanceAt.y = 1.2; s.glanceAt.z = c.z; s.glanceUntil = this.time + 1.6 + this.gaze(); n++;
      }
      if (n) return;
    }
  }
  /** A horn at (x, z) from a car heading `heading` (rad), or null when that is not known: everybody within 25 m looks; those in front of it within 8 m hurry off the road. */
  horn(x: number, z: number, heading: number | null = null) {
    const at = this.cars.find((c) => Math.hypot(c.x - x, c.z - z) < 4 && c.vx !== undefined && c.speed > .5);
    const h = heading ?? (at ? Math.atan2(at.vx!, at.vz!) : null), fx = h === null ? 0 : Math.sin(h), fz = h === null ? 0 : Math.cos(h);
    for (const p of this.people) {
      const dx = p.position.x - x, dz = p.position.z - z, d = Math.hypot(dx, dz), s = p.sense;
      if (d > 25 || p.indoors || p.position.y > 2.5) continue;
      s.glanceAt.x = x; s.glanceAt.y = 1.3; s.glanceAt.z = z; s.glanceUntil = this.time + 1.4 + this.gaze();
      const front = h !== null && dx * fx + dz * fz > 0 && Math.abs(dx * fz - dz * fx) < 4;
      if (front && d < 8 && s.mode === "none" && !p.sitting && !p.indoors && (onRoad(p.position.x, p.position.z) || Math.abs(p.position.z - CROSSING.z) < 2) && !s.force) {
        s.force = { x: x - fx * 2, z: z - fz * 2, radius: 1.3, speed: 6, vx: fx * 6, vz: fz * 6 };
      }
    }
  }
  /** On the lead at the owner's left, trotting to keep up. */
  private walkDog(dt: number) {
    const d = this.dog, o = this.people.find((p) => p.who.dog);
    if (!d || !o) return;
    const s = Math.sin(o.heading), c = Math.cos(o.heading), tx = o.position.x + c * .62 + s * .35, tz = o.position.z - s * .62 + c * .35, dx = tx - d.x, dz = tz - d.z, off = Math.hypot(dx, dz);
    if (off > 8) { d.x = tx; d.z = tz; }
    const v = off < .12 && o.stride < .1 ? 0 : Math.min(2.6, off * 3.2), k = off > 1e-4 ? Math.min(1, v * dt / off) : 0;
    d.x += dx * k; d.z += dz * k; d.y = groundHeight(d.x, d.z, o.position.y);
    const moved = Math.hypot(dx, dz) * k / Math.max(dt, 1e-4);
    d.stride += (moved - d.stride) * Math.min(1, dt * 8);
    const to = moved > .1 ? Math.atan2(dx, dz) : o.heading;
    d.heading = wrapPi(d.heading + wrapPi(to - d.heading) * Math.min(1, dt * 6));
  }
}
