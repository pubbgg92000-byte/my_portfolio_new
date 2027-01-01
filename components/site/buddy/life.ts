import { Body, calm, clamp, mix, rest, smooth, STAND, TALL, type P, type Prop } from "./body";
import { ABOUT, fill, memory, remember, type Line } from "./story";
import { edgeOf, routes, survey, type Box, type Spot, type Surface } from "./world";

/** Feelings fade on their own. Together they drive the face, the posture, the pace and what he does next. */
const FADE = { joy: 6, surprise: .9, curious: 5, bored: 30, tired: 40, nervous: 4, focus: 3, confused: 3 };
type Feeling = keyof typeof FADE;
/** One piece of behaviour: runs a little every frame and can be stopped at any point. Receives the seconds since the last frame. */
type Act<T = void> = Generator<void, T, number>;
const any = (a: number, b: number) => a + Math.random() * (b - a), pick = <T,>(list: readonly T[]) => list[Math.floor(Math.random() * list.length)];
const GRAVITY = 1500, SLEEPY = 45;
/** Entries since the page was loaded. Kept over page changes, so the door is the first greeting and not one on every page. */
let visits = 0;

export function start(layer: HTMLElement) { const life = new Life(layer); return () => life.stop(); }

/** What they do for themselves, and can leave at any moment. */
const EVERYDAY = new Set(["stroll", "hop", "sit", "around", "stretch", "yawn", "scratch", "read", "bag", "watch", "peek", "lean", "follow", "chai", "laptop", "inspect", "measure", "paint", "hammer", "sweep", "photo", "lantern", "bow", "cowboy", "trip"]);

/** What is done to them: no greeting in between. */
const ROUGH = new Set(["knock", "shove", "surf", "rocket", "fall"]);

/** The project a row of the list stands for, or the one this page is about. */
const slugOf = (row: Element | null) => row ? row.querySelector("h4")?.id.replace("project-", "") ?? "" : location.pathname.match(/^\/projects\/([\w-]+)/)?.[1] ?? "";

const TOUCH = () => matchMedia("(hover: none)").matches;

class Life {
  private readonly canvas = document.createElement("canvas");
  private readonly c = this.canvas.getContext("2d")!;
  private size = 0;
  private readonly body = new Body();
  private readonly mood = Object.fromEntries(Object.keys(FADE).map((key) => [key, 0])) as Record<Feeling, number>;
  private readonly off = new AbortController();
  private readonly watch: MutationObserver;
  private readonly cursor = { x: 0, y: 0, speed: 0, /** Sideways, with direction. */ vx: 0, at: -1e9, near: false };
  private readonly last = new Map<string, number>();
  private all: Surface[] = [];
  private words: Box[] = [];
  /** Something the visitor just did, waiting for an answer. */
  private news: { at: number; run: () => Act } | null = null;
  private talk: { box: HTMLElement; words: HTMLElement[]; from: number; until: number; w: number; h: number; checked: number; x: number; y: number } | null = null;
  private spoke = -1e9; private dutyAt = 0; private glanceAt = 0; private stray: P = { x: 0, y: 0 }; private hiddenAt = 0; private asked = new Map<string, number>(); private counted = ""; private chatter = 0; private still = false; private wide = innerWidth;
  private spot: Spot | null = null;
  private pos: P = { x: 0, y: 0 };
  private feet: [P, P] = [{ x: 0, y: 0 }, { x: 0, y: 0 }];
  private act: Act | null = null;
  private away = true; private busy = false; private moving = false; private air = false; private asleep = false;
  private sink = 0; private clip: "" | "edge" | "door" = "";
  private gaze: P | null = null; private sign = ""; private signAt = 0;
  private dust: (P & { vx: number; vy: number; age: number; /** Something that drifts instead of dust: a flake or a sign. */ text?: string; lives?: number })[] = [];
  private now = performance.now(); private seen = performance.now(); private scrolled = 0; private surveyed = -1e9; private looked = -1e9; private lost = 0; private clicks = 0; private project = 0; private subject = ""; private staged = false; /** Where the header ends. */ private top = 66;
  /** Speed of scrolling in pixels a second, downwards positive, and the last position it was measured at. */
  private roll = 0; private rolledTo = scrollY; private flying = false;
  private raf = 0; private timer = 0;

  constructor(private readonly layer: HTMLElement) {
    this.fit(); this.canvas.hidden = true; layer.append(this.canvas);
    const on = (target: EventTarget, name: string, run: (event: never) => void) => target.addEventListener(name, run as EventListener, { passive: true, signal: this.off.signal });
    on(window, "pointermove", (e: PointerEvent) => this.point(e)); on(window, "pointerdown", (e: PointerEvent) => this.press(e));
    on(window, "keydown", () => this.wake()); on(window, "scroll", () => this.rolled()); on(window, "resize", () => { this.surveyed = -1e9; this.fit(); });
    // Lets the tests ask for one behaviour by name.
    on(layer, "act", (e: CustomEvent<string>) => { if (!this.away && !this.busy) this.begin(e.detail); });
    // Chosen before they came: everything but the first row, which is open from the start.
    if (document.querySelector(".project-row[data-on]") && !document.querySelector(".project-row")?.matches("[data-on]")) this.project = performance.now();
    this.watch = new MutationObserver((list) => { this.surveyed = -1e9; if (list.some(({ attributeName }) => attributeName === "data-on")) this.project = performance.now(); this.notice(list); });
    this.listen(on);
    this.watch.observe(document.querySelector("#content") ?? document.body, { subtree: true, childList: true, attributeFilter: ["data-on", "data-state", "aria-invalid", "hidden", "open"] });
    const slug = location.pathname.match(/^\/projects\/([\w-]+)/)?.[1], title = slug && document.querySelector("h1")?.textContent;
    if (title) { memory.last = title; if (!memory.read.includes(title)) memory.read.push(title); remember(); }
    this.loop();
  }

  stop() { this.asked.forEach((timer) => clearTimeout(timer)); this.off.abort(); this.watch.disconnect(); cancelAnimationFrame(this.raf); clearTimeout(this.timer); this.act?.return(); this.layer.replaceChildren(); delete this.layer.dataset.act; }

  /** Smaller on phones. Whole pixels in the canvas, so drawing and page agree exactly. */
  private fit() {
    const size = innerWidth < 700 ? .72 : innerWidth >= 2200 && innerHeight >= 1100 ? 1.16 : .95, dpr = Math.min(2, devicePixelRatio || 1), width = Math.round(240 * size * dpr), height = Math.round(300 * size * dpr);
    this.size = size; this.top = (document.querySelector(".site-header")?.getBoundingClientRect().height || 64) + 2; if (this.canvas.width === width && this.canvas.height === height) return;
    Object.assign(this.canvas, { width, height }); Object.assign(this.canvas.style, { width: `${240 * size}px`, height: `${300 * size}px` });
  }

  // Time ------------------------------------------------------------------------------------------------

  private loop = () => {
    const now = performance.now(), dt = clamp((now - this.now) / 1000, .001, .05); this.now = now;
    if (this.away) { this.arrive(); if (this.away) { this.timer = window.setTimeout(this.loop, 120); return; } }
    // Decoration must never leave a broken figure on the page.
    try { this.frame(dt); } catch (error) { this.stop(); throw error; }
    this.raf = requestAnimationFrame(this.loop);
  };

  private frame(dt: number) {
    for (const key in FADE) this.mood[key as Feeling] *= Math.exp(-dt / FADE[key as Feeling]);
    const idle = (this.now - this.seen) / 1000; if (idle > 12) { this.feel("bored", dt * .05); this.feel("tired", dt * .04); }
    if (!this.air) this.hold();
    if (this.away) return;
    if (this.now - this.scrolled > 90) this.roll *= Math.exp(-dt * 9);
    if (!this.busy && !this.air && !this.asleep && this.roll) this.ride();
    const above = this.pos.y - scrollY;
    // With the head under the header there is nothing left to see but legs.
    this.lost = this.flying ? 0 : above < (!this.air && this.now - this.scrolled > 400 ? this.top + TALL * this.size * .6 : 40) || above > innerHeight + 110 ? this.lost + dt : 0;
    if (this.lost > .3) { this.vanish(); return; }
    if (!this.busy) this.react();
    // An everyday move gives way to the guide's work once the page stands still.
    if (this.now > this.dutyAt) { this.dutyAt = this.now + 500; const name = this.layer.dataset.act ?? ""; const other = !!this.project && (name === "present" || name === "tell" || name === "news"); if ((other || EVERYDAY.has(name) && !this.talk) && this.spot && !this.busy && !this.moving && !this.asleep && !this.news && (this.project || this.ago(name) > 2) && this.now - this.scrolled > 500) this.duty(); }
    if (this.news && !this.busy && !this.asleep && !this.moving) { const { news } = this; this.news = null; if (this.now - news.at < 13000) this.begin("news", this.report(news)); }
    if (!this.act || this.act.next(dt).done) { this.act = null; this.busy = this.moving = false; this.choose(); }
    if (this.away) return;
    this.express();
    const { want } = this.body, breath = Math.sin(this.now / (this.asleep ? 900 : 520)) * (this.still ? 0 : this.asleep ? 1.2 : .6);
    if (this.body.planted) this.feet.forEach((foot, i) => { want.feet[i].x = (foot.x - this.pos.x) / this.size; want.feet[i].y = foot.y / this.size; });
    // Nobody stands still: the weight moves from one leg to the other.
    const sway = this.body.planted && !this.moving && !this.busy && !this.asleep && !this.still ? Math.tanh(Math.sin(this.now / 1500) * 2.5) * 3 : 0, { tilt, nod } = want, says = this.talk && this.now < this.talk.from + this.talk.words.length * 80 ? Math.sin(this.now / 150) : 0;
    const { lean } = want; if (!this.busy && !this.moving) want.lean += clamp(this.roll / 11000, -.2, .2);
    want.hip.x += sway; want.hip.y += breath + Math.abs(sway) * .5; want.tilt -= sway * .018; want.nod += says * .09;
    this.body.step(dt, { x: this.pos.x / this.size, y: this.pos.y / this.size + this.sink });
    want.hip.x -= sway; want.hip.y -= breath + Math.abs(sway) * .5; want.tilt = tilt; want.nod = nod; want.lean = lean;
    this.draw(dt);
  }

  // The page under him -----------------------------------------------------------------------------------

  private look() { if (this.now - this.surveyed > 900) { ({ surfaces: this.all, words: this.words } = survey(this.size, this.top, this.staged)); this.surveyed = this.looked = this.now; this.refind(); } }
  private shown(s: Surface) { const y = s.y - scrollY; return y - TALL * this.size > this.top && y < innerHeight - 6; }
  /** After a new reading of the page, points to the same edge in it. */
  private refind() {
    const { spot } = this; if (!spot || this.air) return;
    const surface = this.all.find(({ el, kind }) => el === spot.surface.el && kind === spot.surface.kind) ?? this.all.find((s) => Math.abs(s.y - this.pos.y) < 8 && s.x0 <= this.pos.x && s.x1 >= this.pos.x);
    if (surface) { const span = surface.free.reduce((a, b) => this.gap(b) < this.gap(a) ? b : a); this.spot = { surface, x: this.pos.x, span }; }
  }
  private gap([a, b]: [number, number]) { return Math.max(a - this.pos.x, this.pos.x - b, 0); }
  /** Keeps him on his edge while the page moves, and lets him fall when the edge is gone. */
  private hold() {
    const { spot } = this; if (!spot) return;
    const edge = edgeOf(spot.surface.el, spot.surface.kind), there = edge && (spot.surface.el as HTMLElement).checkVisibility?.({ visibilityProperty: true, opacityProperty: true }) !== false;
    if (!edge || !there) {
      // Coming out from behind an edge or through the door ends by itself; anything else loses its hold now.
      if (this.sink || this.clip) return;
      this.surveyed = -1e9; this.look();
      if (this.spot === spot) this.begin("fall");
      return;
    }
    const s = spot.surface, dx = edge.x0 - s.x0;
    if (dx) { this.pos.x += dx; for (const foot of this.feet) foot.x += dx; for (const span of s.free) { span[0] += dx; span[1] += dx; } }
    Object.assign(s, edge); this.pos.y = edge.y;
    if (this.busy || this.moving) return;
    this.pos.x = clamp(this.pos.x, Math.min(edge.x0 + 7, edge.x1), Math.max(edge.x0, edge.x1 - 7));
    // The page changed under him: make sure he does not stay in front of words that moved here.
    if (this.surveyed < 0 && this.now - this.looked > 300) { this.look(); if (this.spot && this.gap(this.spot.span) > 6) this.begin("stroll"); }
  }

  // Deciding -------------------------------------------------------------------------------------------

  private feel(name: Feeling, amount: number) { this.mood[name] = clamp(this.mood[name] + amount); }
  private say(sign: string) { this.sign = sign; this.signAt = this.now; }
  private wake() { this.seen = this.now; if (this.asleep && !this.busy) { this.asleep = false; this.begin("wake"); } else if (!this.busy && this.layer.dataset.act === "sleep") this.begin("around"); }

  private begin(name: string, run?: Act) {
    // A new thing to do ends the old sentence, after a moment to read its last words.
    if (this.talk) this.talk.until = Math.min(this.talk.until, this.now + 500);
    const acts: Record<string, () => Act> = {
      fall: () => this.fall(), wake: () => this.waking(), wave: () => this.wave(), startle: () => this.startle(), grab: () => this.grab(), knock: () => this.knock(Math.random() < .5 ? 1 : -1), shove: () => this.shove(), surf: () => this.surf(), trip: () => this.trip(), rocket: () => this.rocket(), bow: () => this.bow(), cowboy: () => this.cowboy(), sulk: () => this.peek(2.5), sleep: () => this.sleep(),
      stroll: () => this.stroll(), sit: () => this.sit(), around: () => this.around(), stretch: () => this.stretch(), yawn: () => this.yawn(), scratch: () => this.scratch(), read: () => this.read(), bag: () => this.bag(), watch: () => this.watchVisitor(), hop: () => this.explore(), peek: () => this.peek(any(1.5, 3)), hang: () => this.hang(), lean: () => this.leanOn(), follow: () => this.follow(), haul: () => this.haul(), repair: () => this.repair(),
      chai: () => this.chai(), laptop: () => this.laptop(), inspect: () => this.inspect(), measure: () => this.measure(), paint: () => this.paint(), hammer: () => this.hammer(), sweep: () => this.sweep(), photo: () => this.photo(), lantern: () => this.lantern(),
      present: () => this.present(), guide: () => this.guide(), letter: () => this.letter(),
    };
    const next = run ?? (Object.hasOwn(acts, name) ? acts[name]() : this.scene(name)); if (!next) return;
    this.act?.return(); this.busy = this.moving = this.asleep = this.staged = false; this.body.prop = ""; this.body.hat = this.body.nocked = false; this.body.jets = this.body.pull = 0; this.gaze = null;
    this.act = next; this.layer.dataset.act = name; this.last.set(name, this.now);
  }
  private ago(name: string) { return (this.now - (this.last.get(name) ?? -1e9)) / 1000; }

  /** Quick answers to the visitor. They come before everything else. */
  private react() {
    const { cursor, spot } = this; if (!spot || this.asleep || ROUGH.has(this.layer.dataset.act ?? "")) return;
    const dx = cursor.x - this.pos.x, dy = cursor.y + scrollY - (this.pos.y - 48 * this.size), far = Math.hypot(dx, dy * .8), fresh = this.now - cursor.at < 250, busy = ["present", "tell", "letter"].includes(this.layer.dataset.act ?? "");
    if (fresh && !busy && this.touched() && Math.abs(cursor.vx) > 240 && this.ago("shove") > 1.5 && this.ago("knock") > 1.5) this.begin("shove");
    else if (fresh && far < 90 * this.size && cursor.speed > 1500 && this.ago("startle") > 4) this.begin("startle");
    else if (far < 46 * this.size && this.now - cursor.at < 2500 && this.layer.dataset.act !== "present") { if (!cursor.near) { cursor.near = true; this.begin(this.ago("wave") > 12 ? "wave" : this.ago("grab") > 6 ? "grab" : "around"); } }
    else if (far > 90 * this.size) cursor.near = false;
    cursor.speed *= .9;
  }

  private visible = (selector: string) => [...document.querySelectorAll(selector)].some((el) => { const box = el.getBoundingClientRect(); return box.height > 0 && box.top < innerHeight * .6 && box.bottom > innerHeight * .35; });
  private met(a: Surface) { return this.last.has(`met:${slugOf(a.el.closest(".project-row"))}`); }
  /** The guide's work, before anything they do for themselves: the letter at Contact, the chosen project, then a word about this part of the page. */
  private duty() {
    const quiet = (this.now - this.spoke) / 1000, end = this.visible("#contact, .contact-form, .site-footer");
    if (end && !memory.told.includes("letter") && this.ago("letter") > 20 || end && this.ago("letter") > 90) { this.begin("letter"); return true; }
    // A moment on one name, so that passing over the list does not count as a choice.
    if (this.project && this.now - this.project > 450) { const chosen = document.querySelector(".project-row[data-on]"); if (!memory.told.includes("choose")) { memory.told.push("choose"); remember(); } if (chosen && slugOf(chosen) !== this.subject) { this.begin("present"); return true; } this.project = 0; }
    // Touch has no hovering: there they introduce the projects whose pictures are on screen, with a rest in between.
    if (TOUCH() && this.ago("present") > 14 && this.all.some((a) => a.el.matches(".row-picture") && this.shown(a) && !this.met(a))) { this.begin("present"); return true; }
    const topic = quiet > 3.5 ? this.topic(this.visible) : null; if (topic) this.begin("tell", topic);
    return !!topic;
  }
  private choose() {
    this.look(); const { spot, mood } = this; if (!spot) { this.vanish(); return; }
    // The row they stood on is no longer the chosen one, or a better edge has come on screen.
    if (!this.all.includes(spot.surface) && this.ago("move") > 3) { const near = this.all.filter((a) => this.shown(a)).sort((a, b) => Math.abs(a.y - this.pos.y) - Math.abs(b.y - this.pos.y))[0]; if (near) { this.begin("move", this.go(near)); return; } }
    if (this.gap(spot.span) > 6) { this.begin("stroll"); return; }
    const { visible } = this;
    if (this.duty()) return;
    if (visible("#skills, .resume-skills") && this.ago("guide") > 60) { this.begin("guide"); return; }
    if (visible(".study-cover") && this.ago("present") > 45) { this.begin("present"); return; }
    if ((this.now - this.seen) / 1000 > SLEEPY) { this.begin("sleep"); return; }
    const { kind, el } = spot.surface, wide = spot.span[1] - spot.span[0], tall = el.getBoundingClientRect().height, beside = spot.span[0] > spot.surface.x0 + 20 || spot.span[1] < spot.surface.x1 - 20;
    const near = this.now - this.cursor.at < 3000 && Math.abs(this.cursor.x - this.pos.x) < 320 && Math.abs(this.cursor.y + scrollY - this.pos.y) < 200;
    const options: [string, number][] = [
      ["stroll", wide > 60 ? 3 + mood.bored * 3 : 0], ["hop", 3 + mood.bored * 4 + mood.joy * 2], ["sit", kind === "button" || kind === "sign" ? 0 : 2.4 + mood.tired * 4], ["around", 1.6 + mood.curious * 2], ["stretch", .9 + mood.tired], ["yawn", .3 + mood.tired * 3 + mood.bored], ["scratch", .8 + mood.confused * 3],
      ["read", 1.4], ["bag", kind === "button" ? 0 : 1.3 + mood.curious], ["watch", 1.5], ["peek", kind === "picture" || kind === "heading" ? 1.6 + mood.nervous * 5 : 0], ["hang", kind === "picture" && tall > 130 * this.size ? 1.3 + mood.joy * 2 : 0], ["lean", beside && kind === "floor" ? 1.8 : 0], ["follow", near && wide > 60 ? 4 : 0], ["haul", kind === "picture" && this.now - this.seen > 4000 ? 1.3 + mood.joy : 0], ["repair", kind === "picture" && wide > 80 ? 1.2 : 0],
      ["chai", 1.5 + mood.tired * 2], ["laptop", kind === "floor" || kind === "picture" ? 1.3 : 0], ["inspect", wide > 60 && kind !== "button" ? 1.6 + mood.curious : 0], ["measure", wide > 120 && kind === "picture" ? 1.5 : 0], ["paint", wide > 90 && kind !== "button" ? 1.2 : 0], ["hammer", kind !== "button" ? 1.1 : 0], ["sweep", wide > 90 ? 1.2 : 0], ["photo", 1], ["lantern", wide > 60 && this.dark() ? 3 : 0],
      ["bow", wide > 190 * this.size && kind !== "button" ? 2 : 0], ["cowboy", wide > 130 * this.size && kind !== "button" ? 1.9 : 0], ["rocket", 1.5 + mood.joy * 2], ["trip", wide > 120 * this.size && kind !== "button" ? 1 : 0],
    ];
    const weights = options.map(([name, w]) => w * clamp(this.ago(name) / 30, .03, 1)); let roll = Math.random() * weights.reduce((a, b) => a + b, 0);
    this.begin(options[Math.max(0, weights.findIndex((w) => (roll -= w) <= 0))][0]);
  }

  // Coming and going ------------------------------------------------------------------------------------

  private vanish() { this.hush(); this.dust = []; this.act?.return(); this.act = null; this.spot = null; this.away = true; this.busy = this.air = this.asleep = false; this.lost = 0; this.sink = 0; this.clip = ""; this.canvas.hidden = true; this.surveyed = -1e9; this.layer.dataset.act = "away"; }

  private arrive() {
    if (document.hidden || this.now - this.scrolled < 250) return;
    const first = document.querySelector("#index"); if (first && first.getBoundingClientRect().top > innerHeight * .7) return;
    // Nothing fitted here a moment ago: look again only after the page changed, or now and then.
    if (this.surveyed > this.scrolled && this.now - this.surveyed < 5000) return;
    this.look(); const seen = this.all.filter((s) => this.shown(s)), room = (s: Surface) => s.free.filter(([a, b]) => b - a > 100 * this.size);
    const solid = seen.filter((s) => s.kind !== "button" && s.kind !== "sign" && room(s).length), floors = solid.filter(({ kind }) => kind === "floor"), doors = floors.length ? floors : visits ? [] : solid, others = solid.length ? solid : seen, behind = seen.filter(({ kind }) => kind === "picture" || kind === "heading" || kind === "stage");
    const useDoor = doors.length && (!visits || Math.random() < .08), surface = useDoor ? doors[0] : pick(behind.length ? behind : others);
    if (!surface) return;
    const span = useDoor ? room(surface).reduce((a, b) => b[1] - b[0] > a[1] - a[0] ? b : a) : pick(surface.free), x = useDoor ? mix(span[0], span[1], .5) : any(span[0], span[1]);
    this.place({ surface, x, span }); this.away = false; visits++; this.mood.joy = .5;
    const rope = !useDoor && surface.y - scrollY < 420 && Math.random() < .5;
    this.begin(useDoor ? "door" : rope ? "rope" : "rise", useDoor ? this.door() : rope ? this.slide() : this.rise()); this.busy = true;
  }

  private place(spot: Spot) {
    this.spot = spot; this.pos = { x: spot.x, y: spot.surface.y }; this.feet = [{ x: spot.x - 6 * this.size, y: 0 }, { x: spot.x + 6 * this.size, y: 0 }]; this.body.planted = true; this.air = false; this.pose();
  }

  /** A door drops in from outside the page. He opens it, looks round the edge, steps in and sends it away again. */
  private *door(): Act {
    this.busy = true; const k = this.size, doors = ["buddy-door", "buddy-door buddy-leaf"].map((name) => this.thing(name, this.pos.x, this.pos.y)), leaf = document.createElement("i"), side = this.spot!.span[1] - this.pos.x > 50 * k ? 1 : -1;
    for (const door of doors) Object.assign(door.style, { width: `${64 * k}px`, height: `${106 * k}px` }); doors[0].append(document.createElement("b")); doors[1].append(leaf); leaf.style.transformOrigin = side > 0 ? "left" : "right";
    const open = (deg: number, ms: number) => leaf.animate({ transform: `perspective(420px) rotateY(${-side * deg}deg)` }, { duration: ms, easing: "cubic-bezier(.3,.7,.3,1)", fill: "forwards" });
    try {
      this.sink = 400; this.clip = "door";
      for (const door of doors) door.animate([{ transform: `translate(-50%, calc(-100% - ${Math.min(700, this.pos.y - scrollY + 140)}px)) rotate(${side * 5}deg)`, easing: "cubic-bezier(.5,0,.9,.6)" }, { transform: "translate(-50%,-100%) scale(1.08,.9)", offset: .62 }, { transform: "translate(-50%,-103%) scale(.97,1.04) rotate(-1deg)", offset: .8 }, { transform: "translate(-50%,-100%)" }], { duration: 900 });
      yield* this.wait(.55); this.puff(10); yield* this.wait(.4);
      this.sink = 0; this.canvas.hidden = false; this.pose({ turn: side * .7 });
      leaf.animate({ translate: ["0", "1.5px", "-1.5px", "1px", "0"] }, { duration: 280 }); yield* this.wait(.3);
      open(38, 500); this.feel("curious", .9); this.pose({ turn: side * .8, lean: side * .2, hip: { x: side * 7, y: -STAND + 4 }, tilt: side * .15 });
      yield* this.wait(.35); this.gaze = { x: this.pos.x + side * 300, y: this.pos.y - 40 }; yield* this.wait(.4); if (!this.project) { this.gaze = { x: this.pos.x - side * 300, y: this.pos.y + 60 }; yield* this.wait(.4); } this.gaze = null;
      open(112, 420); this.pose({ turn: side * .6, hands: [{ x: side * 16, y: 6 }, { x: side * 22, y: 4 }] }); this.feel("joy", .8);
      yield* this.wait(.3); doors[1].classList.add("open"); this.clip = ""; yield* this.walk(this.pos.x + side * 58 * k);
      this.pose({ turn: -side * .9, lean: -side * .1, hands: [{ x: -side * 20, y: 6 }, { x: -side * 24, y: 8 }] }); yield* this.wait(.25); open(0, 260); yield* this.wait(.3); this.puff(4);
      for (const door of doors) door.animate({ transform: ["translate(-50%,-100%)", "translate(-50%,-94%) scale(1.05,.94)", `translate(-50%, calc(-100% - 760px))`], opacity: [1, 1, 0] }, { duration: 620, easing: "ease-in", fill: "forwards" });
      this.pose(); this.gaze = { x: this.pos.x - side * 60, y: this.pos.y - 300 }; yield* this.wait(.4); this.gaze = null;
      this.busy = false; if (!this.project) yield* this.wave();
    } finally { for (const door of doors) door.remove(); this.sink = 0; this.clip = ""; this.canvas.hidden = false; }
    yield* this.greet();
  }

  /** Climbs up from behind the edge he will stand on. */
  private *rise(): Act { this.busy = true; this.sink = 100; this.clip = "edge"; this.canvas.hidden = false; try { yield* this.behind(68, .5); this.feel("curious", .7); yield* this.glance(this.project ? .3 : any(.8, 1.6)); yield* this.behind(0, .55); } finally { this.sink = 0; this.clip = ""; } this.body.drop(60); this.busy = false; if (!this.project) yield* this.wave(); yield* this.greet(); }
  /** Slides down a rope from the navigation bar. */
  private *slide(): Act {
    this.busy = this.air = true; const top = scrollY + this.top - 2, end = this.pos.y, rope = this.rope(top, end); this.canvas.hidden = false; this.body.planted = false;
    try {
      yield* this.tween(Math.max(.7, (end - top) / 260), (t) => { const swing = Math.sin(t * 9) * (1 - t); this.pos.y = mix(top + 20, end, t * t * .4 + t * .6); this.pose({ turn: .3, lean: swing * .12, hands: [{ x: 1, y: -22 }, { x: -1, y: -13 }], feet: [{ x: 2, y: -7 }, { x: -2, y: -2 }] }); });
    } finally { rope.remove(); this.air = false; this.pos.y = this.spot?.surface.y ?? end; this.ground(); }
    this.body.drop(140); this.puff(5); this.feel("joy", .4); this.pose(); yield* this.wait(.4); this.busy = false; if (!this.project) yield* this.wave(); yield* this.greet();
  }

  // Moving ----------------------------------------------------------------------------------------------

  private *wait(s: number): Act { for (let t = 0; t < s; t += yield); }
  private *tween(s: number, run: (t: number) => void): Act { for (let t = 0; t < s; t += yield) run(t / s); run(1); }
  private pose(part: Partial<ReturnType<typeof rest>> = {}) { Object.assign(this.body.want, rest(), part); }
  private ground() { this.body.planted = true; this.feet.forEach((foot, i) => { foot.x = this.pos.x + (i ? 6 : -6) * this.size; foot.y = 0; }); }

  /** Steps along the edge. A foot that carries weight keeps its place on the page; only the other one moves. */
  private *walk(to: number, run = false): Act {
    const { spot, pos, feet } = this; if (!spot) return; const k = this.size; to = clamp(to, spot.span[0], spot.span[1]);
    if (Math.abs(to - pos.x) < 4) { yield* this.settle(); return; }
    const narrow = !run && (spot.surface.kind === "button" || spot.surface.kind === "heading"), dir = Math.sign(to - pos.x), stride = (run ? 74 : narrow ? 28 : 42) * k, stance = run ? .4 : .6;
    const top = (run ? 235 : narrow ? 46 : 84) * k * (1 + this.mood.joy * .25 - this.mood.tired * .4), from = [feet[0].x, feet[1].x], swing = [false, false];
    // First the eyes, then a small move the other way, then the step.
    if (!run && !this.busy && Math.abs(to - pos.x) > 40) { this.gaze ??= { x: to, y: pos.y - 30 }; this.pose({ hip: { x: -dir * 2, y: -STAND + 4 }, lean: -dir * .09, turn: dir * .6 }); yield* this.wait(.17); this.gaze = null; }
    let phase = dir > 0 === feet[0].x < feet[1].x ? stance : stance + .5, v = 0; this.moving = true;
    try {
      while (dir * (to - pos.x) > .6) {
        const dt = yield, span = this.spot?.span ?? [to, to]; to = clamp(to, span[0], span[1]); const left = dir * (to - pos.x); if (left <= 0) break; v = Math.min(v + 620 * k * dt, top, Math.sqrt(left * 900 * k) + 6); pos.x += dir * Math.min(left, v * dt); phase += v * dt / stride;
        feet.forEach((foot, i) => {
          const p = (phase + i * .5) % 1;
          if (p < stance) { swing[i] = false; foot.y = 0; return; }
          if (!swing[i]) { swing[i] = true; from[i] = foot.x; }
          const t = (p - stance) / (1 - stance), land = pos.x + dir * Math.min(dir * (to - pos.x) + 6 * k, (1 - t) * (1 - stance) * stride + stance * stride / 2);
          foot.x = mix(from[i], land, smooth(t)); foot.y = -Math.sin(t * Math.PI) * (run ? 13 : 6) * k;
        });
        const beat = phase * Math.PI * 2, arm = Math.sin(beat) * (run ? 15 : 9) * dir, sway = Math.sin(beat) * .1;
        this.pose(narrow ? { hip: { x: 0, y: -STAND + 2 }, lean: sway, turn: dir * .5, hands: [{ x: -25, y: -2 + sway * 60 }, { x: 25, y: -2 - sway * 60 }] }
          : { hip: { x: 0, y: -STAND + (run ? 4 : 2) - Math.abs(Math.cos(beat)) * (run ? 5 : 1.6) }, lean: dir * (run ? .24 : .07) + this.mood.tired * dir * .1, turn: dir * .9, hands: [{ x: arm + dir * (run ? 4 : 0), y: run ? 14 : 23 }, { x: -arm + dir * (run ? 4 : 0), y: run ? 14 : 23 }] });
        // A tool in the hand stays in front while the other arm swings.
        if (this.body.prop && !narrow) this.body.want.hands[dir > 0 ? 1 : 0] = { x: dir * 14, y: 18 };
      }
    } finally { this.moving = false; }
    yield* this.settle();
  }
  /** Small steps until both feet are under him again. */
  private *settle(): Act {
    this.pose(); this.body.planted = true;
    for (const i of [0, 1]) { const foot = this.feet[i], home = () => this.pos.x + (i ? 6 : -6) * this.size, a = foot.x, y = foot.y; if (Math.abs(a - home()) < 1.5 && !y) continue; yield* this.tween(.15, (t) => { foot.x = mix(a, home(), smooth(t)); foot.y = mix(y, 0, t) - Math.sin(t * Math.PI) * 3; }); foot.y = 0; }
  }

  private *jump(to: Spot): Act {
    const k = this.size, { pos } = this, dir = Math.sign(to.x - pos.x) || 1, far = Math.abs(to.x - pos.x) > 14; this.busy = true;
    this.gaze = { x: to.x, y: to.surface.y }; this.pose({ hip: { x: -dir * 2, y: -STAND + 14 }, lean: dir * .3, turn: far ? dir * .8 : 0, hands: [{ x: -dir * 16, y: 14 }, { x: -dir * 12, y: 17 }] }); yield* this.wait(.26);
    const a = { ...pos }, b = to.surface, aim = b.y, peak = Math.min(a.y, aim) - 26 * k, g = GRAVITY * k, up = Math.sqrt(2 * (a.y - peak) / g), time = up + Math.sqrt(2 * (aim - peak) / g);
    this.air = true; this.body.planted = false; if (a.y - aim < 200) this.nudge(this.spot!.surface, -1);
    for (let t = 0; t < time; t += yield) {
      const f = t / time, now = edgeOf(b.el, b.kind); pos.x = mix(a.x, to.x, f); pos.y = a.y - g * up * t + g * t * t / 2 + ((now?.y ?? aim) - aim) * f;
      const fall = clamp((t - up) / (time - up)); this.pose({ hip: { x: 0, y: -STAND - 2 }, lean: dir * mix(.2, -.05, f), turn: far ? dir * .8 : 0, hands: [{ x: -19, y: mix(-16, -4, fall) }, { x: 19, y: mix(-20, -6, fall) }], feet: [{ x: mix(-dir * 10, -5, fall), y: mix(-9, 0, fall) }, { x: mix(dir * 5, 6, fall), y: mix(-15, 0, fall) }] });
    }
    this.land(to, g * (time - up)); this.gaze = null; yield* this.wait(.3); this.pose(); yield* this.wait(.15); this.busy = false;
  }
  private land(to: Spot, speed: number) {
    this.spot = to; this.pos.x = to.x; this.pos.y = edgeOf(to.surface.el, to.surface.kind)?.y ?? to.surface.y; this.air = false; this.ground();
    this.body.drop(clamp(speed * .32, 40, 300)); this.pose({ hip: { x: 0, y: -STAND + clamp(speed / 55, 5, 16) }, lean: .12, hands: [{ x: -18, y: 10 }, { x: 18, y: 10 }] }); this.puff(speed > 600 ? 7 : 3); this.nudge(to.surface, 1);
  }
  /** His weight moves what he lands on by a hair. */
  private nudge({ el, kind }: Surface, way: number) { if (kind === "picture" || kind === "button") el.animate({ translate: ["0 0", `0 ${3 * way}px`, `0 ${-way}px`, "0 0"] }, { duration: 320, easing: "ease-out" }); }

  private *climb(to: Spot, how: "rope" | "ladder"): Act {
    const k = this.size, { pos } = this, a = pos.y, b = to.surface.y; this.busy = true; const rope = this.rope(b, a, how, to.x);
    try {
      this.gaze = { x: to.x, y: b }; this.pose({ hands: [{ x: -4, y: -24 }, { x: 4, y: -20 }] }); yield* this.wait(.45); this.gaze = null;
      this.air = true; this.body.planted = false; const x = pos.x; let d = 0; const all = a - b;
      while (d < all) {
        d += (yield) * 105 * k * (1 + this.mood.joy * .2); pos.y = a - Math.min(d, all); pos.x = mix(x, to.x, clamp(d / 30)); const sway = how === "rope" ? Math.sin(d / 26) * .1 : 0, wide = how === "rope" ? 1 : 7;
        const grip = (i: number) => { const p = (d / k / 24 + i * .5) % 1; return p < .7 ? p / .7 : 1 - smooth((p - .7) / .3); }, floor = (b - pos.y) / k + 64 - 3;
        this.pose({ hip: { x: 0, y: -STAND + 5 }, turn: .15, lean: sway, hands: [{ x: -wide, y: Math.max(floor, mix(-25, -8, grip(0))) }, { x: wide, y: Math.max(floor, mix(-25, -8, grip(1))) }], feet: [{ x: -wide, y: mix(-16, 0, grip(1)) }, { x: wide, y: mix(-16, 0, grip(0)) }] });
      }
      this.land(to, 120); this.feel("joy", .4); yield* this.wait(.25); this.pose();
    } finally { rope.remove(); this.busy = this.air = false; }
  }

  /** Nothing under him any more, or the visitor pushed him to `push`. With `save` the boots light on the way down and carry him back there. */
  private *fall(push = 0, line: Line = "floor", save?: Spot): Act {
    this.busy = this.air = true; this.body.planted = false; this.clip = ""; this.sink = 0; this.feel("surprise", 1); this.say("!"); this.surveyed = -1e9; this.look();
    const { pos } = this, from = pos.y, aim = pos.x + push * 46 * this.size, off = ([a, b]: [number, number]) => Math.max(a - aim, aim - b, 0), below = this.all.filter((s) => s.y > pos.y + 4 && s.y < scrollY + innerHeight + 200 && s.free.some((span) => off(span) < 24)).sort((a, b) => a.y - b.y)[0], g = GRAVITY * this.size;
    const side = below?.free.reduce((a, b) => off(b) < off(a) ? b : a), to = side ? clamp(aim, side[0], side[1]) : aim; let v = 0; const flail = () => { const w = this.now / 45; this.pose({ hip: { x: 0, y: -STAND }, lean: Math.sin(w / 3) * .2 + push * .5, hands: [{ x: -18, y: -14 + Math.sin(w) * 8 }, { x: 18, y: -14 - Math.sin(w) * 8 }], feet: [{ x: -9, y: -6 + Math.sin(w) * 6 }, { x: 9, y: -6 - Math.sin(w) * 6 }] }); };
    while (pos.y < (below?.y ?? scrollY + innerHeight + 160)) {
      const dt = yield; v += g * dt; pos.y += v * dt; pos.x += (to - pos.x) * Math.min(1, dt * 9); flail();
      if (save && pos.y - from > 70 * this.size) { yield* this.rocket(save); yield* this.speak("boots", { again: 12 }); return; }
    }
    if (!below) { this.lost = 9; this.air = false; yield* this.wait(1); return; }
    const span = below.free.reduce((a, b) => off(b) < off(a) ? b : a); this.land({ surface: below, x: clamp(pos.x, span[0], span[1]), span }, v); this.feel("confused", .8);
    if (push) yield* this.dizzy(1.1); else yield* this.wait(.5);
    this.busy = false; yield* this.speak(line, { again: push ? 8 : 20 }); yield* this.scratch();
  }
  /** Sits where he landed, with stars going round. */
  private *dizzy(s: number): Act {
    this.body.planted = false; for (let t = 0, next = 0; t < s; t += yield) { if (t >= next) { next += .22; this.dust.push({ x: Math.sin(t * 9) * 22, y: -66, vx: Math.cos(t * 9) * 30, vy: -14, age: 0, text: "★", lives: .7 }); } this.pose({ hip: { x: 0, y: -6 }, lean: Math.sin(t * 7) * .14, tilt: Math.sin(t * 7 + 1) * .3, hands: [{ x: -13, y: 20 }, { x: 13, y: 20 }], feet: [{ x: -17, y: 0 }, { x: 17, y: 0 }] }); }
    yield* this.tween(.35, (t) => this.pose({ hip: { x: 0, y: mix(-6, -STAND, smooth(t)) }, lean: .15, feet: [{ x: mix(-17, -6, t), y: 0 }, { x: mix(17, 6, t), y: 0 }] })); this.ground();
  }

  // What the visitor does to him --------------------------------------------------------------------------

  /** The pointer is on his body. */
  private touched() { const { cursor, pos, size: k } = this, y = cursor.y + scrollY - pos.y; return Math.abs(cursor.x - pos.x) < 24 * k && y > -100 * k && y < 6; }
  /** Loses his balance towards `dir` and goes over the edge. Every third time the boots bring him back. */
  private *knock(dir: number): Act {
    const spot = { ...this.spot!, x: this.pos.x }, n = ++this.clicks; this.ground(); this.busy = true; this.feel("surprise", 1); this.say("!");
    yield* this.tween(.36, (t) => { const w = this.now / 40; this.pose({ hip: { x: dir * 10 * t, y: -STAND + 3 }, lean: dir * mix(-.15, .8, smooth(t)), hands: [{ x: -19, y: -8 + Math.sin(w) * 13 }, { x: 19, y: -8 - Math.sin(w) * 13 }] }); });
    yield* this.fall(dir, n % 2 ? "push1" : "push2", n % 3 ? undefined : spot);
  }
  /** The pointer pushes him along the edge. After some steps, or where the free part ends, he goes over. */
  private *shove(): Act {
    const { cursor, pos, feet, size: k } = this, dir = Math.sign(cursor.vx) || 1, from = pos.x; let free = 0; this.ground(); this.feel("surprise", .7); this.moving = true;
    try {
      while (free < .25) {
        const dt = yield, span = this.spot?.span; if (!span) return; const gap = dir * (pos.x - cursor.x), y = cursor.y + scrollY - pos.y, on = gap < 24 * k && gap > -40 * k && y > -110 * k && y < 10 && this.now - cursor.at < 160;
        free = on ? 0 : free + dt; if (on) { const step = clamp(20 * k - gap, 0, 900 * k * dt); pos.x += dir * step; feet.forEach((foot) => { foot.x += dir * step; }); }
        this.pose({ hip: { x: dir * 7, y: -STAND + 7 }, lean: -dir * .22, turn: -dir * .7, tilt: dir * .1, hands: [{ x: -dir * 19, y: 2 }, { x: -dir * 15, y: 9 }] });
        if (Math.abs(pos.x - from) > 120 * k || (dir > 0 ? pos.x > span[1] + 6 : pos.x < span[0] - 6)) { this.moving = false; this.last.set("knock", this.now); yield* this.knock(dir); return; }
      }
    } finally { this.moving = false; }
    yield* this.settle(); this.feel("confused", .6); this.say("?"); yield* this.wait(.5);
  }

  private rolled() {
    const now = performance.now(), gap = now - this.scrolled; this.roll = gap < 150 ? mix(this.roll, clamp((scrollY - this.rolledTo) / Math.max(8, gap) * 1000, -9000, 9000), .35) : 0; this.rolledTo = scrollY; this.scrolled = now; this.wake();
  }
  /** What scrolling does to him: when his edge leaves the screen he flies to the next one, on a fast ride he keeps his balance. */
  private ride() {
    const y = this.pos.y - scrollY, k = this.size, act = this.layer.dataset.act;
    if (this.now - this.scrolled < 300 && (y - TALL * k * .85 < this.top && this.roll > 0 || y > innerHeight - 14 && this.roll < 0) && Math.abs(y - innerHeight / 2) < innerHeight && this.ago("rocket") > 1.2) { this.surveyed = -1e9; this.look(); const to = this.landing(); if (to) { this.begin("rocket", this.rocket(to, true)); return; } }
    if (Math.abs(this.roll) > 750 && !this.talk && !this.moving && this.ago("surf") > 3 && act !== "present" && act !== "letter") this.begin("surf");
  }
  private *surf(): Act {
    this.ground(); this.feel("surprise", .4); let most = 0, t = 0;
    for (; t < 5 && (Math.abs(this.roll) > 180 || t < .45); t += yield) { const s = clamp(this.roll / 3000, -1, 1), w = Math.sin(this.now / 90); most = Math.max(most, Math.abs(this.roll)); this.pose({ hip: { x: w * 3, y: -STAND + 13 - s * 5 }, lean: s * .3 + w * .1, turn: .55, tilt: -w * .12, hands: [{ x: -25, y: -3 + w * 9 }, { x: 25, y: -3 - w * 9 }] }); }
    if (most > 4200) { this.feel("confused", .8); yield* this.dizzy(1); this.tell("wild", { again: 40 }); yield* this.wait(1.2); } else { this.feel("joy", .6); yield* this.settle(); yield* this.wait(.2); }
  }

  // Rocket boots, trips, bow and cork gun ------------------------------------------------------------------

  /** A free place on another edge that is on screen, preferably near the middle. */
  private landing(): Spot | null {
    const wide = ([a, b]: [number, number]) => b - a, list = this.all.filter((s) => s.kind !== "stage" && s.el !== this.spot?.surface.el && this.shown(s) && s.free.length).sort((a, b) => Math.abs(a.y - scrollY - innerHeight * .55) - Math.abs(b.y - scrollY - innerHeight * .55)).slice(0, 3);
    if (!list.length) return null; const surface = pick(list), span = surface.free.reduce((a, b) => wide(b) > wide(a) ? b : a); return { surface, span, x: any(mix(span[0], span[1], .25), mix(span[0], span[1], .75)) };
  }
  /** Flies over the screen, not over the page: scrolling does not carry him away, and a goal that has left the screen is exchanged for another. */
  private *rocket(to: Spot | null = this.landing(), quick = false): Act {
    const k = this.size, { pos, body } = this; let goal = to ?? { ...this.spot!, x: pos.x }; this.busy = this.flying = true; this.feel("joy", .6);
    try {
      if (!this.air) { this.ground(); this.gaze = { x: goal.x, y: goal.surface.y }; yield* this.tween(quick ? .12 : .5, (t) => { body.jets = t * .35; this.pose({ hip: { x: Math.sin(this.now / 22) * 1.2, y: -STAND + 12 }, hands: [{ x: -15, y: 16 }, { x: 15, y: 16 }] }); }); this.puff(8); }
      this.air = true; body.planted = false; const head = this.top + TALL * k, end = () => (edgeOf(goal.surface.el, goal.surface.kind)?.y ?? goal.surface.y) - scrollY, length = () => clamp(Math.hypot(goal.x - a.x, end() - a.y) / (430 * k), quick ? .7 : 1, 2.3);
      let a = { x: pos.x, y: clamp(pos.y - scrollY, head, innerHeight) }, time = length(), smoke = 0, look = 0, alone = 0;
      for (let t = 0; t < time; ) {
        const dt = yield; let y = end();
        if (y < head || y > innerHeight - 6) {
          // Nowhere to land yet: he hovers until the page stands still, and gives up after a while.
          if ((look -= dt) < 0) { look = .25; this.surveyed = -1e9; this.look(); const next = this.landing(); if (next) { goal = next; a = { x: pos.x, y: pos.y - scrollY }; t = 0; time = length(); y = end(); alone = 0; } }
          if (y < head || y > innerHeight - 6) { if ((alone += dt) > 2.5) { this.flying = false; this.lost = 9; return; } t = 0; a = { x: a.x, y: mix(a.y, clamp(a.y, head + 40, innerHeight - 120), dt * 4) }; time = length(); }
        }
        if (!alone) t += dt; const f = alone ? 0 : smooth(t / time), dir = Math.sign(goal.x - a.x) || 1, high = Math.max(Math.min(a.y, y) - 74 * k, head), over = 2 * Math.min(high, a.y, y) - (a.y + y) / 2, w = this.now / 110;
        pos.x = (1 - f) * (1 - f) * a.x + 2 * f * (1 - f) * (a.x + goal.x) / 2 + f * f * goal.x + Math.sin(w) * 3 * k * (1 - f); pos.y = scrollY + (1 - f) * (1 - f) * a.y + 2 * f * (1 - f) * over + f * f * y + (alone ? Math.sin(w * .6) * 4 : 0);
        body.jets = mix(1, .45, f); const tip = dir * clamp(Math.abs(goal.x - a.x) / 500, .06, .42) * Math.sin(f * Math.PI);
        this.pose({ hip: { x: 0, y: -STAND }, lean: tip, turn: dir * .5, hands: [{ x: -20, y: 8 + Math.sin(w) * 5 }, { x: 20, y: 8 - Math.sin(w) * 5 }], feet: [{ x: -5 - tip * 16, y: 1 }, { x: 5 - tip * 16, y: 1 }] });
        if ((smoke -= dt) < 0) { smoke = .05; this.dust.push({ x: any(-7, 7) - tip * 16, y: 24, vx: any(-20, 20), vy: any(50, 110), age: any(0, .15) }); }
      }
      body.jets = 0; this.land(goal, 210); this.gaze = null; yield* this.wait(.35); this.pose();
    } finally { body.jets = 0; this.busy = this.air = this.flying = false; this.gaze = null; }
  }

  /** Falls over nothing. */
  private *trip(): Act {
    const k = this.size, { pos } = this, { span } = this.spot!, side = span[1] - pos.x > pos.x - span[0] ? 1 : -1, room = side > 0 ? span[1] - pos.x : pos.x - span[0]; if (room > 80 * k) yield* this.walk(pos.x + side * Math.min(room - 40 * k, 90 * k));
    this.busy = true; this.body.planted = false; this.feel("surprise", 1); this.say("!");
    try {
      const from = pos.x; yield* this.tween(.34, (t) => { pos.x = from + side * 16 * k * t; this.pose({ hip: { x: 0, y: mix(-STAND, -12, t * t) }, lean: side * mix(.2, 1.35, smooth(t)), turn: side * .8, hands: [{ x: side * 20, y: -4 }, { x: side * 16, y: 4 }], feet: [{ x: -side * mix(4, 27, t), y: -6 * Math.sin(t * 3) }, { x: -side * mix(0, 33, t), y: -12 * Math.sin(t * 3) }] }); });
      this.pose({ hip: { x: 0, y: -6 }, lean: side * 1.48, turn: side * .8, hands: [{ x: side * 24, y: 4 }, { x: side * 19, y: 6 }], feet: [{ x: -side * 29, y: 0 }, { x: -side * 35, y: 0 }] }); this.puff(7); this.nudge(this.spot!.surface, 1); yield* this.wait(.9);
      yield* this.tween(.7, (t) => { const u = smooth(t); this.pose({ hip: { x: 0, y: mix(-6, -STAND + 6, u) }, lean: side * mix(1.48, .1, u), turn: side * .5, hands: [{ x: side * mix(22, -9, u), y: mix(14, 24, u) }, { x: side * mix(17, 9, u), y: mix(15, 24, u) }], feet: [{ x: mix(-side * 29, -6, u), y: 0 }, { x: mix(-side * 35, 6, u), y: 0 }] }); });
    } finally { this.busy = false; this.ground(); }
    this.pose({ turn: -side * .7, lean: -side * .08 }); this.gaze = { x: pos.x - side * 50, y: pos.y }; this.feel("confused", .8); yield* this.wait(.5); yield* this.speak("trip", { again: 60 }); this.gaze = null; this.pose();
  }

  /** Steps back until there is `need` in front of him, or as much as the edge has. */
  private *backUp(need: number): Act { const { span } = this.spot!, { x } = this.pos, right = span[1] - x > x - span[0], room = right ? span[1] - x : x - span[0]; if (room < need) yield* this.walk(right ? Math.max(span[0] + 4, x - need + room) : Math.min(span[1] - 4, x + need - room)); }
  /** The side with more room, and a holder there for things that stand on his edge. */
  private range(far: number): [el: HTMLElement, side: number, far: number] { const { span } = this.spot!, side = span[1] - this.pos.x > this.pos.x - span[0] ? 1 : -1; return [this.thing("buddy-range", this.pos.x, this.pos.y), side, Math.min(far, side > 0 ? span[1] - this.pos.x : this.pos.x - span[0])]; }
  private part(into: HTMLElement, name: string, x: number, y: number, w: number, h: number) { const el = document.createElement("div"); el.className = name; Object.assign(el.style, { left: `${x - w / 2}px`, top: `${y - h / 2}px`, width: `${w}px`, height: `${h}px` }); into.append(el); return el; }

  /** Three arrows at a target on his own edge: over it, on the rim, in the middle. */
  private *bow(): Act {
    const k = this.size, { body } = this, { span } = this.spot!; yield* this.backUp(260 * k); if (span[1] - span[0] < 150 * k) return;
    const [range, side, far] = this.range(300 * k), x = side * (far - 16 * k), y = -44 * k; this.part(range, "buddy-target", x, y, 34 * k, 34 * k).animate({ scale: ["0", "1.15", "1"] }, { duration: 320 });
    try {
      yield* this.take("bow");
      for (const [n, off] of [-34, 11, 0].entries()) {
        const hand = { x: side * 27, y: -66 }, up = n ? -6 - (n === 1 ? 2 : 0) : -22; body.aim = { x: side * 130, y: hand.y + up }; body.nocked = true; this.gaze = { x: this.pos.x + x, y: this.pos.y + y }; this.feel("focus", .9);
        yield* this.tween(.75, (t) => { body.pull = smooth(t); this.pose({ hip: { x: -side * 3, y: -STAND + 2 }, lean: -side * .06, turn: side * .85, hands: side > 0 ? [{ x: mix(20, -1, smooth(t)), y: -2 }, { x: 27, y: -3 }] : [{ x: -27, y: -3 }, { x: mix(-20, 1, smooth(t)), y: -2 }] }); }); yield* this.wait(n === 2 ? .6 : .25);
        body.nocked = false; body.pull = 0; body.drop(-20); const arrow = this.part(range, "buddy-arrow", 0, 0, 34 * k, 2.5), a = { x: side * 40 * k, y: hand.y * k }, b = n ? { x: x - side * 15 * k, y: y + off * k } : { x: x + side * 46 * k, y: -6 }, rise = (n ? 9 : 40) * k;
        yield* this.tween(n ? .3 : .5, (t) => { const px = mix(a.x, b.x, t), py = mix(a.y, b.y, t) - Math.sin(t * Math.PI) * rise, slope = (b.y - a.y - Math.cos(t * Math.PI) * Math.PI * rise) / Math.abs(b.x - a.x); arrow.style.transform = `translate(${px}px, ${py}px) rotate(${side > 0 ? Math.atan(slope) : Math.PI - Math.atan(slope)}rad)`; });
        if (!n) { arrow.animate({ opacity: [1, 0] }, { duration: 500, fill: "forwards" }); this.feel("confused", .5); } else { range.firstElementChild!.animate({ rotate: ["0deg", `${side * 7}deg`, `${-side * 4}deg`, "0deg"] }, { duration: 260 }); this.feel("joy", n === 2 ? 1 : .3); }
        yield* this.wait(.45);
      }
      this.mood.focus = 0; this.gaze = null; this.tell("bull", { again: 60 }); body.aim = { x: side * 20, y: -140 }; for (let i = 0; i < 2; i++) { this.pose({ hip: { x: 0, y: -STAND - 2 }, hands: [{ x: -15, y: -23 }, { x: 15, y: -23 }] }); body.drop(-120); yield* this.wait(.4); } yield* this.wait(1);
    } finally { body.prop = ""; body.pull = 0; body.nocked = false; this.gaze = null; range.animate({ opacity: [1, 0] }, { duration: 400 }).finished.then(() => range.remove(), () => range.remove()); }
    this.pose();
  }

  /** Hat on, three tin cans, a toy gun that shoots corks. */
  private *cowboy(): Act {
    const k = this.size, { body } = this, { span } = this.spot!; yield* this.backUp(190 * k); if (span[1] - span[0] < 110 * k) return;
    yield* this.take("bag"); body.prop = ""; body.hat = true; this.feel("joy", .5); this.pose({ hands: [{ x: -9, y: 24 }, { x: 13, y: -19 }] }); yield* this.wait(.5);
    const [range, side, far] = this.range(220 * k), cans = [-38, -19, 0].map((x, i) => { const can = this.part(range, "buddy-can", side * (far - 10 * k) + side * x * k, -9.5 * k, 13 * k, 18 * k); can.style.setProperty("--can", ["#d34722", "#2f6f93", "#07553d"][i]); return can; }), low: P = { x: side * 13, y: 21 }, both = (near: P): [P, P] => side > 0 ? [{ x: -14, y: 17 }, near] : [near, { x: 14, y: 17 }];
    try {
      this.gaze = { x: this.pos.x + side * far, y: this.pos.y - 10 }; this.pose({ hip: { x: 0, y: -STAND + 5 }, turn: side * .7, hands: both(low) }); this.feel("focus", 1); yield* this.wait(.9); body.prop = "gun";
      for (const can of cans) {
        body.aim = { x: side * 150, y: -34 }; this.pose({ hip: { x: -side * 2, y: -STAND + 5 }, lean: -side * .04, turn: side * .8, hands: both({ x: side * 26, y: 4 }) }); yield* this.wait(.34);
        body.flash = 1; this.dust.push({ x: side * 52, y: -72, vx: side * 6, vy: -26, age: 0, text: "pop!", lives: .8 }); this.pose({ hip: { x: -side * 5, y: -STAND + 6 }, lean: -side * .16, turn: side * .8, hands: both({ x: side * 21, y: -6 }) }); yield* this.wait(.07);
        can.animate([{ transform: "none", easing: "cubic-bezier(.2,.6,.5,1)" }, { transform: `translate(${side * 30 * k}px, ${-52 * k}px) rotate(${side * 300}deg)`, easing: "cubic-bezier(.5,0,.9,.6)" }, { transform: `translate(${side * 62 * k}px, ${130 * k}px) rotate(${side * 720}deg)`, opacity: 0 }], { duration: 900, fill: "forwards" }); yield* this.wait(.34);
      }
      this.mood.focus = 0; this.feel("joy", 1); this.gaze = null; yield* this.tween(.8, (t) => { const a = t * Math.PI * 6; body.aim = { x: side * 20 + Math.cos(a) * 60, y: -46 + Math.sin(a) * 60 }; this.pose({ turn: side * .3, hands: both({ x: side * 18, y: 6 }) }); });
      body.prop = ""; this.pose({ tilt: side * .14, nod: .4, hands: side > 0 ? [{ x: -12, y: 18 }, { x: 13, y: -17 }] : [{ x: -13, y: -17 }, { x: 12, y: 18 }] }); this.tell("howdy", { again: 60 }); yield* this.wait(1.5);
    } finally { body.prop = ""; body.hat = false; this.gaze = null; range.remove(); }
    this.pose();
  }

  /** Goes to an edge over the others, or ducks away and comes out there. */
  private *go(to: Surface, x?: number): Act {
    const { spot } = this; if (!spot) return; this.look();
    const goal = this.all.find(({ el, kind }) => el === to.el && kind === to.kind); if (!goal) return;
    if (this.spot!.surface !== goal) {
      const path = routes({ ...this.spot!, x: this.pos.x }, this.all.filter((s) => this.shown(s)), this.size).get(goal);
      if (path) for (const { how, from, to: next } of path) { yield* this.walk(from); if (how === "jump") yield* this.jump(next); else yield* this.climb(next, how); }
      else { this.busy = true; this.clip = "edge"; try { yield* this.behind(104, .5); const span = goal.free.reduce((a, b) => b[1] - b[0] > a[1] - a[0] ? b : a); this.place({ surface: goal, x: clamp(x ?? any(span[0], span[1]), span[0], span[1]), span }); yield* this.wait(.3); yield* this.behind(68, .4); yield* this.glance(.7); yield* this.behind(0, .5); } finally { this.sink = 0; this.clip = ""; this.busy = false; } }
    }
    if (x !== undefined) yield* this.walk(x);
  }

  // Things he does ---------------------------------------------------------------------------------------

  private *glance(s: number): Act { for (let t = 0; t < s; t += .55) { this.gaze = { x: this.pos.x + any(-400, 400), y: this.pos.y + any(-200, 160) }; yield* this.wait(any(.4, .8)); } this.gaze = null; }
  /** Moves down or up behind the edge, both hands on it. */
  private *behind(depth: number, s: number): Act { const a = this.sink; yield* this.tween(s, (t) => { this.sink = mix(a, depth, smooth(t)); this.pose(this.sink > 22 ? { hands: [{ x: -15, y: clamp(62 - this.sink, -24, 24) }, { x: 15, y: clamp(62 - this.sink, -24, 24) }] } : {}); }); }
  private *stroll(): Act { const { span } = this.spot!; yield* this.walk(any(span[0], span[1]), this.mood.joy > .6 && Math.random() < .5); yield* this.wait(any(.3, 1.2)); }
  private *explore(): Act {
    const others = this.all.filter((s) => this.shown(s) && s.el !== this.spot!.surface.el), ways = routes({ ...this.spot!, x: this.pos.x }, others, this.size), close = others.filter((s) => ways.has(s));
    const to = pick(close.length && Math.random() < .85 ? close : others); if (!to) { yield* this.stroll(); return; }
    this.feel("curious", .5); this.gaze = { x: clamp(this.pos.x, to.x0, to.x1), y: to.y }; yield* this.wait(.5); this.gaze = null; yield* this.go(to); yield* this.wait(.4);
  }
  private *sit(s = any(4, 9), stay: () => boolean = () => true): Act {
    const way = Math.random() < .5 ? -1 : 1, edge = this.spot!.surface.kind !== "floor", deep = this.spot!.surface.kind === "picture" ? 30 : 17; yield* this.settle();
    yield* this.tween(.4, (t) => this.pose({ hip: { x: 0, y: mix(-STAND, -12, smooth(t)) }, lean: Math.sin(t * 3) * .2, hands: [{ x: -14, y: 20 }, { x: 14, y: 20 }] }));
    try {
      this.body.planted = false; const pace = any(1.6, 3);
      for (let t = 0; t < s && stay(); t += yield) { const a = Math.sin(t * pace) * 5, b = Math.sin(t * pace + 1.9) * 5; this.pose(edge ? { hip: { x: 0, y: -3 }, lean: Math.sin(t * .6) * .05, hands: [{ x: -13, y: 24 }, { x: 13, y: 24 }], feet: [{ x: -6 + a, y: deep - Math.abs(a) * .4 }, { x: 6 + b, y: deep - Math.abs(b) * .4 }] } : { hip: { x: -6 * way, y: -4 }, turn: way * .6, lean: way * -.22, hands: [{ x: way * -12, y: 22 }, { x: way * (-9 + a * .2), y: 22 }], feet: [{ x: way * 24, y: 0 }, { x: way * (13 + a * .2), y: 0 }] }); }
      yield* this.tween(.3, (t) => this.pose({ hip: { x: 0, y: mix(-4, -STAND + 8, smooth(t)) }, lean: .25 * (1 - t), feet: [{ x: -6, y: 0 }, { x: 6, y: 0 }] }));
    } finally { this.ground(); }
    this.pose(); yield* this.wait(.2);
  }
  private *around(): Act { yield* this.settle(); this.feel("curious", .6); const hand = Math.random() < .5; if (hand) this.pose({ hands: [{ x: -9, y: 24 }, { x: 10, y: -14 }], lean: .08 }); yield* this.glance(any(1.5, 3)); this.pose(); }
  private *stretch(): Act { yield* this.settle(); this.pose({ hip: { x: 0, y: -STAND - 1.5 }, hands: [{ x: -11, y: -27 }, { x: 11, y: -27 }], nod: -.6 }); this.feel("focus", .3); yield* this.wait(.7); this.pose({ lean: .22, hands: [{ x: -2, y: -28 }, { x: 6, y: -27 }] }); yield* this.wait(.5); this.pose({ lean: -.22, hands: [{ x: -6, y: -27 }, { x: 2, y: -28 }] }); yield* this.wait(.5); this.pose(); this.mood.tired *= .5; yield* this.wait(.3); }
  private yawning = false;
  private *yawn(): Act { yield* this.settle(); this.yawning = true; try { this.pose({ lean: -.1, nod: -.7, hands: [{ x: -9, y: 24 }, { x: 7, y: -7 }] }); yield* this.wait(1.5); } finally { this.yawning = false; } this.pose({ nod: .4 }); yield* this.wait(.4); this.pose(); }
  private *scratch(): Act { yield* this.settle(); this.feel("confused", .6); if (Math.random() < .5) this.say("?"); yield* this.tween(1.5, (t) => this.pose({ tilt: -.16, hands: [{ x: -9, y: 24 }, { x: 11 + Math.sin(t * 40) * 1.6, y: -24 + Math.cos(t * 40) * 1.5 }] })); this.pose(); }
  private *read(s = any(5, 9)): Act {
    yield* this.settle(); this.body.prop = "book"; this.feel("focus", .9);
    try { for (let t = 0; t < s; t += yield) { this.feel("focus", .01); const page = t % 3.2 > 2.9; this.pose({ nod: .8, lean: .04, hands: [{ x: -8, y: 15 }, { x: page ? 1 : 8, y: page ? 11 : 15 }] }); this.gaze = { x: this.pos.x + (t * 22 % 26 - 13) * this.size, y: this.pos.y - 30 * this.size }; } } finally { this.body.prop = ""; this.gaze = null; }
    this.pose(); this.feel("joy", .2);
  }
  private *bag(): Act {
    yield* this.settle(); this.feel("curious", .8);
    try { this.body.prop = "bag"; this.pose({ hip: { x: -3, y: -STAND + 15 }, lean: .5, turn: .7, nod: .5, hands: [{ x: 12, y: 16 }, { x: 16, y: 15 }] }); yield* this.wait(.5); yield* this.tween(1.4, (t) => { this.body.want.hands[1].y = 16 + Math.sin(t * 22) * 4; this.body.want.hands[1].x = 14 + Math.sin(t * 15) * 4; });
      this.body.prop = "wrench"; this.feel("joy", .6); this.pose({ turn: .5, hands: [{ x: -9, y: 22 }, { x: 15, y: -6 }] }); this.gaze = { x: this.pos.x + 30 * this.size, y: this.pos.y - 90 * this.size }; yield* this.wait(1.1); yield* this.tween(.8, (t) => { this.body.want.hands[1].x = 15 + Math.sin(t * 18) * 4; }); this.pose({ hands: [{ x: -9, y: 24 }, { x: -6, y: 8 }] }); yield* this.wait(.35); } finally { this.body.prop = ""; this.gaze = null; }
    this.pose();
  }
  private *watchVisitor(): Act { yield* this.settle(); this.body.want.turn = 0; this.gaze = { x: this.pos.x, y: this.pos.y - 84 * this.size }; yield* this.wait(any(1.2, 2)); this.feel("joy", .7); this.body.want.tilt = .14; yield* this.wait(1.1); this.gaze = null; this.pose(); }
  private *peek(s: number): Act {
    if (this.spot!.surface.kind !== "picture" && this.spot!.surface.kind !== "heading") { const card = this.all.find((a) => a.kind === "picture" && this.shown(a)); if (card) yield* this.go(card); else { yield* this.around(); return; } }
    yield* this.settle(); this.clip = "edge"; try { yield* this.behind(100, .45); yield* this.wait(any(.5, 1.4)); yield* this.behind(72, .35); this.feel("curious", .8); yield* this.glance(s); if (Math.random() < .4) { yield* this.behind(100, .2); yield* this.wait(.7); yield* this.behind(66, .25); this.feel("joy", .7); yield* this.wait(.6); } yield* this.behind(0, .5); } finally { this.sink = 0; this.clip = ""; } this.pose();
  }
  /** Lowers himself over the edge, swings like a weight on a string, and pulls himself up. */
  private *hang(): Act {
    yield* this.settle(); const low = { x: 0, y: 51 }, hands = (y: number, sway: number): [P, P] => { const lift = -(y - 27) - 3; return [{ x: -10 - sway, y: clamp(lift, -27, 24) }, { x: 10 - sway, y: clamp(lift, -27, 24) }]; };
    this.busy = true; this.body.planted = false;
    try {
      yield* this.tween(.7, (t) => { const y = mix(-STAND, low.y, smooth(t)); this.pose({ hip: { x: 0, y }, hands: hands(y, 0), feet: [{ x: -5, y: y + STAND }, { x: 5, y: y + STAND }] }); });
      this.feel("joy", .5); let angle = .1, speed = 0; for (let t = 0, s = any(3, 5); t < s;) { const dt = yield; t += dt; speed += (-angle * 22 + (t < s - 1.4 ? Math.sign(speed || 1) * 1.6 : -speed * 2.5)) * dt; angle = clamp(angle + speed * dt, -.5, .5); const sway = Math.sin(angle) * 54; this.pose({ hip: { x: sway, y: low.y - Math.abs(angle) * 8 }, lean: -angle, hands: hands(low.y, sway * .45), feet: [{ x: sway * 1.7 - 5, y: low.y + 34 }, { x: sway * 1.7 + 5, y: low.y + 36 }] }); }
      yield* this.tween(.7, (t) => { const y = mix(low.y, -STAND + 6, smooth(t)); this.pose({ hip: { x: 0, y }, lean: Math.sin(t * 3) * .2, hands: hands(y, 0), feet: [{ x: -6, y: Math.min(y + STAND - 6, 60) }, { x: 6, y: Math.min(y + STAND - 6, 60) }] }); });
    } finally { this.busy = false; this.ground(); }
    this.pose(); this.feel("focus", .4); yield* this.wait(.3);
  }
  /** Pulls the picture up by its edge. It is too heavy: it slips and drops back. */
  private *haul(): Act {
    yield* this.settle(); const { el } = this.spot!.surface, side = Math.random() < .5 ? -1 : 1, grip = (deep: number, lift: number) => this.pose({ hip: { x: -side * 7, y: -STAND + deep }, lean: side * .55 - side * lift * .6, turn: side * .7, hands: [{ x: side * 11, y: 27 - lift * 6 }, { x: side * 15, y: 27 - lift * 6 }] });
    grip(15, 0); this.feel("focus", .9); yield* this.wait(.5);
    const pull = el.animate({ translate: ["0 0", "0 -3px", "0 -2px", "0 -8px", "0 -7px", "0 -9px"] }, { duration: 1500, easing: "ease-in-out", fill: "forwards" });
    try { yield* this.tween(1.5, (t) => { grip(15 - t * 5 + Math.sin(t * 60) * .7, t * .7); this.body.want.hip.x = -side * (7 + t * 5); }); } finally { pull.cancel(); }
    const drop = el.animate({ translate: ["0 -9px", "0 2px", "0 -1px", "0 0"] }, { duration: 300, easing: "ease-in" }); this.feel("surprise", 1); this.puff(6); this.body.drop(-150); this.tell("heavy");
    this.pose({ lean: -side * .35, turn: side * .6, hands: [{ x: -18, y: -10 }, { x: 18, y: -12 }] }); yield* this.wait(.45); drop.cancel();
    this.feel("confused", .5); this.pose({ hip: { x: 0, y: -STAND + 9 }, lean: side * .35, hands: [{ x: -9, y: 18 }, { x: 9, y: 18 }] }); yield* this.wait(.9); this.pose(); yield* this.wait(.2);
  }
  /** Carries the wrench to one end of the picture and tightens something there. */
  private *repair(): Act {
    yield* this.settle(); this.feel("focus", .9); this.body.prop = "wrench";
    try {
      const { span } = this.spot!, right = span[1] - this.pos.x > this.pos.x - span[0], side = right ? 1 : -1; yield* this.walk(right ? span[1] - 12 : span[0] + 12);
      this.feel("focus", .9); for (let n = 0; n < 3; n++) { yield* this.tween(.55, (t) => this.pose({ hip: { x: -side * 4, y: -STAND + 17 }, lean: side * .5, turn: side * .75, nod: .5, hands: side > 0 ? [{ x: 6, y: 20 }, { x: 15 + t * 5, y: 17 + t * 5 }] : [{ x: -15 - t * 5, y: 17 + t * 5 }, { x: -6, y: 20 }] })); this.feel("focus", .3); if (n === 2) this.nudge(this.spot!.surface, 1); yield* this.wait(.22); }
      this.mood.focus = 0; this.feel("joy", .9); this.pose({ turn: side * .3, hands: side > 0 ? [{ x: -13, y: 14 }, { x: 15, y: -8 }] : [{ x: -15, y: -8 }, { x: 13, y: 14 }] }); this.tell("fixed"); yield* this.wait(1.4);
    } finally { this.body.prop = ""; }
    this.pose();
  }
  /** Rests a shoulder against the heading or the text that ends his part of the floor. */
  private *leanOn(): Act { const { span, surface } = this.spot!, left = span[0] > surface.x0 + 20 && (Math.random() < .5 || span[1] > surface.x1 - 20), side = left ? -1 : 1; yield* this.walk(left ? span[0] : span[1]); this.feet[left ? 0 : 1].x += side * -3; this.pose({ hip: { x: side * 3, y: -STAND + 1 }, lean: side * .2, tilt: -side * .1, hands: [{ x: left ? -15 : -7, y: left ? 3 : 16 }, { x: left ? 7 : 15, y: left ? 16 : 3 }] }); yield* this.glance(any(2.5, 5)); yield* this.settle(); }
  private *follow(): Act { this.feel("curious", .7); for (let t = 0; t < 3; t += .2) { const to = this.cursor.x - Math.sign(this.cursor.x - this.pos.x) * 40; if (Math.abs(to - this.pos.x) > 24) yield* this.walk(to, Math.abs(to - this.pos.x) > 130); else { this.reachOut(); yield* this.wait(.5); } yield* this.wait(.2); } this.pose(); }
  private reachOut() { const k = this.size, dx = (this.cursor.x - this.pos.x) / k, dy = (this.cursor.y + scrollY - this.pos.y) / k + 64, d = Math.hypot(dx, dy) || 1, r = Math.min(27, d), side = dx > 0 ? 1 : 0, hand = { x: dx / d * r, y: dy / d * r }; this.pose({ lean: clamp(dx / 200, -.2, .2), hands: side ? [{ x: -10, y: 22 }, hand] : [hand, { x: 10, y: 22 }] }); }

  private *wave(): Act { yield* this.settle(); this.feel("joy", .8); this.last.set("wave", this.now); const side = this.cursor.x > this.pos.x ? 1 : 0; yield* this.tween(1.5, (t) => { const hand = { x: (side ? 1 : -1) * (16 + Math.sin(t * 24) * 6), y: -20 }; this.pose({ tilt: side ? -.1 : .1, hands: side ? [{ x: -9, y: 24 }, hand] : [hand, { x: 9, y: 24 }] }); }); this.pose(); yield* this.wait(.2); }
  private *startle(): Act {
    this.feel("surprise", 1); this.feel("nervous", .6); this.say("!"); const away = this.cursor.x > this.pos.x ? -1 : 1, { span } = this.spot!; this.ground(); this.body.drop(-170); this.pose({ lean: away * .2, hands: [{ x: -20, y: -12 }, { x: 20, y: -12 }] }); yield* this.wait(.35);
    const room = away > 0 ? span[1] - this.pos.x : this.pos.x - span[0]; if (room > 30) yield* this.walk(this.pos.x + away * Math.min(room, 120), true); else if (this.spot!.surface.kind === "picture") { yield* this.peek(1.5); return; }
    yield* this.around();
  }
  /** Pretends to hold and push the pointer. The real one is never touched. */
  private *grab(): Act { yield* this.settle(); this.feel("focus", .7); this.feel("joy", .3); for (let t = 0; t < 2.4; t += yield) { const dx = (this.cursor.x - this.pos.x) / this.size; if (Math.abs(dx) > 80) break; this.reachOut(); const { want } = this.body, push = Math.sin(t * 9) * 2, hand = want.hands[dx > 0 ? 1 : 0]; want.hands[dx > 0 ? 0 : 1] = { x: hand.x - Math.sign(dx) * 3, y: hand.y + 6 }; want.lean = Math.sign(dx) * .24; want.hip = { x: -Math.sign(dx) * 4 + push, y: -STAND + 6 }; } this.feel("joy", .5); this.pose(); yield* this.wait(.3); }
  private *sleep(): Act {
    yield* this.yawn(); yield* this.tween(.7, (t) => this.pose({ hip: { x: 0, y: mix(-STAND, -5, smooth(t)) }, hands: [{ x: -14, y: 20 }, { x: 14, y: 20 }] })); this.asleep = true; this.body.planted = false; this.layer.dataset.act = "asleep";
    try { for (let t = 0; ; t += yield) { if (t % 2.4 < .03) this.say("z"); this.pose({ hip: { x: 0, y: -4 }, lean: .1, tilt: .3, nod: .8, hands: [{ x: -6, y: 20 }, { x: 8, y: 20 }], turn: .6, feet: [{ x: 25, y: 0 }, { x: 15, y: 0 }] }); } } finally { this.asleep = false; this.ground(); }
  }
  private *waking(): Act { this.feel("surprise", .8); this.mood.tired = this.mood.bored = 0; this.say("!"); this.pose({ hip: { x: 0, y: -STAND - 1 } }); yield* this.wait(.5); this.tell("awake"); yield* this.stretch(); yield* this.wave(); }

  // What the page is about --------------------------------------------------------------------------------

  /** Shows the picture of the chosen project, says one thing about it, then where the full story is. */
  private *present(): Act {
    this.project = 0; this.staged = !TOUCH(); this.dust = this.dust.filter(({ text }) => !text); this.surveyed = -1e9; this.look();
    // On the picture if its edge can be reached, else in front of it, else from the chosen row or from where they are.
    const cards = this.all.filter((a) => (a.kind === "picture" || a.kind === "stage") && this.shown(a) && a.el.matches(".row-picture, .study-cover *")), fresh = cards.filter((a) => !this.met(a)), card = fresh.find((a) => a.el === this.spot?.surface.el) ?? fresh[0] ?? cards[0]; if (card) yield* this.go(card);
    else { const own = this.all.find((a) => a.el.matches(".row-name") && this.shown(a)); if (own && own.el !== this.spot?.surface.el) yield* this.go(own); }
    const row = card?.el.closest(".project-row") ?? document.querySelector(".project-row[data-on]"), slug = this.subject = row ? slugOf(row) : slugOf(null), k = this.size; if (!slug) { yield* this.around(); return; } this.last.set(`met:${slug}`, this.now);
    const picture = (row ?? document).querySelector(row ? ".row-picture" : ".study-cover")?.getBoundingClientRect(); if (ABOUT[slug]) yield* this.room(ABOUT[slug]); yield* this.settle(); this.feel("joy", .5); this.body.prop = "pointer";
    const show = (to: P) => { const side = to.x > this.pos.x ? 1 : -1; this.gaze = to; this.body.aim = { x: (to.x - this.pos.x) / k, y: (to.y - this.pos.y) / k }; this.pose({ turn: side * .5, lean: side * .1, hands: side > 0 ? [{ x: -10, y: 20 }, { x: 20, y: 12 }] : [{ x: -20, y: 12 }, { x: 10, y: 20 }] }); };
    try {
      const scene = this.ago(`scene:${slug}`) > 90 ? this.scene(slug) : null;
      for (let n = 0; n < (scene ? 1 : 2); n++) { if (picture?.width) show({ x: picture.left + picture.width * any(.2, .8), y: picture.top + scrollY + clamp(any(.2, .5) * picture.height, 60, 180) }); yield* this.wait(.5); if (!n && ABOUT[slug]) yield* this.speak(ABOUT[slug], { key: `about:${slug}` }); else yield* this.wait(.7); this.gaze = null; this.body.want.turn = 0; yield* this.wait(.3); }
      if (scene) { this.last.set(`scene:${slug}`, this.now); this.body.prop = ""; this.layer.dataset.scene = slug; yield* scene; delete this.layer.dataset.scene; yield* this.settle(); this.body.prop = "pointer"; }
      const link = row?.querySelector(".links a"), box = link?.getBoundingClientRect();
      if (box?.width && box.bottom < innerHeight && !memory.told.includes("study")) { show({ x: box.left + box.width / 2, y: box.top + scrollY }); yield* this.wait(.3); yield* this.speak("study"); }
    } finally { delete this.layer.dataset.scene; this.body.prop = ""; this.gaze = null; }
    this.pose();
  }
  /** A short play about the project they stand on. Not every project has one. */
  private scene(slug: string): Act | null {
    const scenes: Record<string, () => Act> = {
      snowdesk: () => this.snow(), openflow: () => this.dictate(), "mivi-official-website": () => this.dance(), "sculpt-verse": () => this.statue(), "forest-life": () => this.brink(), "3d-animal-world": () => this.feed(), "mood-clock": () => this.drift(),
      "pro-shoot": () => this.photo(), "apex-design-system": () => this.measure(), "apex-admin-panels": () => this.inspect(), "interview-coach": () => this.interview(),
      "meals-sdk-monorepo": () => this.serve(), staffly: () => this.clockIn(), nexadesk: () => this.juggle(), studioflow: () => this.approve(),
    };
    return Object.hasOwn(scenes, slug) ? scenes[slug]() : null;
  }
  /** Snow falls on them and nowhere else. */
  private *snow(): Act {
    let next = 0, at = this.now; const fall = () => { const dt = (this.now - at) / 1000; at = this.now; if ((next -= dt) < 0) { next = .09; this.dust.push({ x: any(-46, 46), y: -150, vx: any(-7, 7), vy: any(44, 66), age: 0, text: "*", lives: 2.7 }); } };
    try {
      yield* this.tween(1.4, () => { fall(); this.gaze = { x: this.pos.x, y: this.pos.y - 200 }; this.pose({ nod: -.4, hands: [{ x: -12, y: 20 }, { x: 16, y: -4 }] }); });
      this.feel("surprise", .6); yield* this.tween(2.8, () => { fall(); this.gaze = null; this.pose({ hip: { x: Math.sin(this.now / 24) * .9, y: -STAND + 5 }, lean: .08, tilt: .05, hands: [{ x: 7, y: 6 }, { x: -7, y: 9 }] }); });
      yield* this.tween(.7, () => this.pose({ tilt: Math.sin(this.now / 38) * .22, lean: 0 })); this.feel("joy", .6);
    } finally { this.gaze = null; }
  }
  /** Speaks into a microphone, and letters come out. */
  private *dictate(): Act {
    yield* this.take("mic"); let next = .2;
    try { for (let t = 0, i = 0; t < 2.6;) { const dt = yield; t += dt; this.pose({ turn: .35, lean: .04, nod: Math.sin(t * 9) * .15, hands: [{ x: -14 - Math.sin(t * 5) * 4, y: 8 }, { x: 9, y: -7 }] }); this.chatter = this.now + 120; if ((next -= dt) < 0) { next = .7; this.dust.push({ x: 36, y: -78, vx: 14, vy: -24, age: 0, text: ["hello", "one", "two", "three"][i++ % 4], lives: 1.6 }); } } } finally { this.body.prop = ""; }
    this.feel("joy", .5);
  }
  private *dance(): Act {
    yield* this.take("phones"); let next = 0;
    try { for (let t = 0; t < 4;) { const dt = yield; t += dt; const beat = Math.sin(t * Math.PI * 2), half = Math.sin(t * Math.PI); this.feel("joy", .05); this.pose({ hip: { x: half * 5, y: -STAND + 3 + Math.abs(beat) * 4 }, lean: -half * .12, tilt: half * .2, nod: Math.abs(beat) * .3, turn: half * .3, hands: [{ x: -15, y: half > 0 ? -12 : 8 }, { x: 15, y: half > 0 ? 8 : -12 }] }); if ((next -= dt) < 0) { next = .55; this.dust.push({ x: any(-26, 26), y: -96, vx: any(-8, 8), vy: -24, age: 0, text: pick(["♪", "♫"]), lives: 1.4 }); } } } finally { this.body.prop = ""; }
  }
  /** Stands like a sculpture, until a blink gives it away. */
  private *statue(): Act { this.still = true; try { this.mood.joy = 0; this.pose({ hip: { x: -3, y: -STAND - 1 }, lean: -.08, turn: .55, nod: -.25, hands: [{ x: -13, y: 15 }, { x: 15, y: -21 }] }); yield* this.wait(2.6); } finally { this.still = false; } this.feel("joy", .9); this.body.drop(-60); yield* this.wait(.5); }
  /** Goes to the end of the edge and looks down. */
  private *brink(): Act {
    const { span } = this.spot!, right = span[1] - this.pos.x < this.pos.x - span[0], side = right ? 1 : -1; yield* this.walk(right ? span[1] : span[0]);
    try { this.gaze = { x: this.pos.x + side * 30, y: this.pos.y + 160 }; this.pose({ hip: { x: -side * 5, y: -STAND + 8 }, lean: side * .45, turn: side * .7, nod: .5, hands: [{ x: -19, y: -4 }, { x: 19, y: -4 }] }); yield* this.wait(1.2); this.feel("nervous", .9); this.feel("surprise", .7); yield* this.tween(.7, (t) => this.pose({ hip: { x: side * Math.sin(t * 16) * 3, y: -STAND + 4 }, lean: side * Math.sin(t * 16) * .25, hands: [{ x: -20, y: -8 + Math.sin(t * 22) * 9 }, { x: 20, y: -8 - Math.sin(t * 22) * 9 }] })); } finally { this.gaze = null; }
    yield* this.walk(clamp(this.pos.x - side * 46, span[0], span[1]));
  }
  /** Kneels and holds something out to an animal. */
  private *feed(): Act { const { span } = this.spot!, side = span[1] - this.pos.x > this.pos.x - span[0] ? 1 : -1; try { this.gaze = { x: this.pos.x + side * 46, y: this.pos.y - 6 }; this.pose({ hip: { x: -side * 4, y: -STAND + 17 }, lean: side * .32, turn: side * .7, nod: .3, hands: side > 0 ? [{ x: -4, y: 19 }, { x: 21, y: 9 }] : [{ x: -21, y: 9 }, { x: 4, y: 19 }] }); this.feel("joy", .5); yield* this.wait(1); for (let i = 0; i < 3; i++) { this.dust.push({ x: side * 34, y: -24, vx: any(4, 12), vy: -18, age: 0, text: "♥", lives: 1.1 }); yield* this.wait(.5); } } finally { this.gaze = null; } }
  /** Moves a little to one side and back, as the clock does to protect the screen. */
  private *drift(): Act { const from = this.pos.x, { span } = this.spot!; this.feel("tired", .3); for (const to of [from + 14, from - 14, from]) { yield* this.walk(clamp(to, span[0], span[1])); yield* this.wait(.5); } }
  /** One bowl for several brands: it changes colour while they carry it. */
  private *serve(): Act { yield* this.take("bowl"); try { yield* this.tween(3.4, (t) => this.pose({ hip: { x: Math.sin(t * 14) * 2, y: -STAND + 3 }, tilt: Math.sin(t * 14) * .08, hands: [{ x: -8, y: 8 - smooth(t * 4) * 4 }, { x: 8, y: 8 - smooth(t * 4) * 4 }] })); this.feel("joy", .6); yield* this.wait(.4); } finally { this.body.prop = ""; } }
  /** Holds a card up to the reader and is checked in. */
  private *clockIn(): Act {
    yield* this.take("card"); try { this.pose({ turn: .5, lean: .14, hands: [{ x: -10, y: 21 }, { x: 23, y: -4 }] }); this.feel("focus", .5); yield* this.wait(.7); this.dust.push({ x: 40, y: -84, vx: 2, vy: -14, age: 0, text: "✓", lives: 1.6 }); this.feel("joy", .7); this.body.drop(-40); yield* this.wait(.7); } finally { this.body.prop = ""; }
    this.pose({ turn: .1, hip: { x: 0, y: -STAND - 2 }, hands: [{ x: -9, y: 23 }, { x: 9, y: -17 }] }); yield* this.wait(.8);
  }
  /** Orders, tasks, staff and bills, all in the air. */
  private *juggle(): Act { this.body.prop = "items"; try { this.feel("focus", .5); yield* this.tween(4.2, (t) => { const beat = t * 4.2 * .62 * 8 * Math.PI; this.gaze = { x: this.pos.x, y: this.pos.y - 190 }; this.pose({ hip: { x: Math.sin(beat / 4) * 2, y: -STAND + 4 }, nod: -.3, hands: [{ x: -15, y: 7 + Math.sin(beat) * 3 }, { x: 15, y: 7 - Math.sin(beat) * 3 }] }); }); this.feel("joy", .7); } finally { this.body.prop = ""; this.gaze = null; } }
  /** Keeps the picture back until there is a yes. */
  private *approve(): Act {
    yield* this.tween(1.5, (t) => this.pose({ turn: Math.sin(t * 17) * .6, lean: -.04, hands: [{ x: -5, y: 19 }, { x: 5, y: 19 }] })); this.gaze = { x: this.pos.x + 60, y: this.pos.y - 160 }; this.pose({ turn: .3, hands: [{ x: -5, y: 19 }, { x: 5, y: 19 }] }); yield* this.wait(.6);
    try { this.dust.push({ x: 22, y: -98, vx: 2, vy: -14, age: 0, text: "✓", lives: 1.5 }); this.feel("joy", .9); yield* this.wait(.5); this.gaze = null; this.body.prop = "card"; this.pose({ turn: .25, hands: [{ x: -12, y: 15 }, { x: 19, y: -12 }] }); yield* this.wait(1.6); } finally { this.body.prop = ""; this.gaze = null; }
  }
  private *interview(): Act { this.feel("nervous", .5); this.pose({ hip: { x: 0, y: -STAND - 2 }, hands: [{ x: -4, y: 21 }, { x: 4, y: 21 }] }); yield* this.glance(1.2); this.pose({ hip: { x: 0, y: -STAND - 2 }, tilt: .05, hands: [{ x: -8, y: 20 }, { x: 4, y: -2 }] }); yield* this.wait(.7); this.pose({ hip: { x: 0, y: -STAND - 2 }, nod: .25, hands: [{ x: -4, y: 21 }, { x: 4, y: 21 }] }); yield* this.wait(.4); this.feel("joy", .6); }
  private *guide(): Act { yield* this.read(2.5); this.tell("skills"); this.feel("joy", .8); this.pose({ hands: [{ x: -9, y: 24 }, { x: 14, y: -22 }] }); this.say("!"); yield* this.wait(.9); yield* this.read(3); }
  /** The end of the story: the letter arrives where it is written. */
  private *letter(): Act {
    const to = this.all.find((a) => this.shown(a) && (a.el.matches("#contact") || a.el.closest("#contact, .contact-form"))); if (to) yield* this.go(to); yield* this.room(fill("letter")); yield* this.settle(); yield* this.take("envelope"); this.feel("joy", .9);
    const button = document.querySelector("#contact .button-key, .contact-form button[type=submit]");
    try {
      const offer = () => this.pose({ turn: .35, lean: .1, hands: [{ x: -9, y: 22 }, { x: 20, y: -2 + Math.sin(this.now / 130) * 2 }] });
      offer(); if (!(yield* this.during(this.speak("letter"), offer))) yield* this.tween(1.6, offer);
      if (button) { this.pointAt(button); yield* this.wait(.4); if (document.querySelector("#contact")) yield* this.speak("ways"); yield* this.wait(.4); this.gaze = null; }
      if (!memory.delivered && document.querySelector("#contact")) {
        // Puts it down and steps back from it.
        const k = this.size; this.pose({ hip: { x: 0, y: -STAND + 15 }, lean: .45, turn: .6, hands: [{ x: 6, y: 20 }, { x: 15, y: 20 }] }); yield* this.wait(.45); this.body.prop = ""; const left = this.thing("buddy-letter", this.pos.x + 19 * k, this.pos.y);
        try { this.pose({ hip: { x: 0, y: -STAND - 2 }, hands: [{ x: -14, y: -22 }, { x: 14, y: -22 }] }); this.feel("joy", 1); this.body.drop(-120); memory.delivered = true; remember(); yield* this.speak("delivered"); yield* this.wait(1.2); } finally { left.animate({ opacity: [1, 0] }, { duration: 400 }).finished.then(() => left.remove(), () => left.remove()); }
      }
    } finally { this.body.prop = ""; this.gaze = null; }
    this.pose();
  }

  // Words -------------------------------------------------------------------------------------------------

  /** Says a line of the story, or a given sentence, if there is a free place for it beside the head. A line is said once; `again` allows it after so many seconds. */
  private tell(line: Line | (string & {}), { words = {}, key = line, again = 0 }: { words?: Record<string, string | number>; key?: string; again?: number } = {}) {
    if (this.away || this.sink || (again ? this.ago(`say:${key}`) < again : memory.told.includes(key))) return false;
    const text = key === line || Object.keys(words).length || again ? fill(line as Line, words) : line, box = document.createElement("div"); box.className = "buddy-say"; const before = this.talk;
    const spans = text.split(" ").map((word) => { const span = document.createElement("span"); span.textContent = `${word} `; box.append(span); return span; }); this.layer.append(box);
    // As wide as its longest line, no wider.
    box.style.width = `${Math.ceil(Math.max(...spans.map((span) => span.offsetLeft + span.offsetWidth)) + 18)}px`;
    this.talk = { box, words: spans, from: this.now, until: this.now + 1300 + spans.length * 80 + text.length * 48, w: box.offsetWidth, h: box.offsetHeight, checked: this.now, x: 0, y: 0 };
    if (!this.seat()) { box.remove(); this.talk = before; return false; }
    before?.box.remove();    this.spoke = this.now; this.last.set(`say:${key}`, this.now); if (!again) { memory.told.push(key); remember(); } return true;
  }
  private *speak(line: Line | (string & {}), options?: Parameters<Life["tell"]>[1]): Act<boolean> { if (!this.tell(line, options)) return false; while (this.talk && this.now < this.talk.until - 250) yield; return true; }
  private hush() { this.talk?.box.remove(); this.talk = null; }
  /** Looks for a place where the words hide nothing: above the head first, then beside it. */
  private seat() {
    const { talk, size: k } = this; if (!talk) return false; const { w, h } = talk, head = { x: this.pos.x + this.body.at.head.x * k, y: this.pos.y + Math.min(-60, this.body.at.head.y) * k }, place = this.clear(w, h, head, this.spot?.surface); if (!place) return false;
    talk.x = place.l - this.pos.x; talk.y = place.t - this.pos.y; talk.box.style.setProperty("--tail", `${clamp((head.x - place.l) / w, .12, .88) * 100}%`); talk.box.dataset.at = place.at; return true;
  }
  private clear(w: number, h: number, head: P, on?: Surface) {
    const k = this.size, wide = document.documentElement.clientWidth;
    for (const [x, y] of [[-w / 2, -h - 27 * k], [-w * .15, -h - 27 * k], [-w * .85, -h - 27 * k], [24 * k, -h * .6], [-w - 24 * k, -h * .6]]) {
      const l = clamp(head.x + x, 8, Math.max(8, wide - w - 8)), t = head.y + y; if (y > -h && Math.abs(l - head.x - x) > 4) continue;
      if (t - scrollY < this.top + 10 || t + h - scrollY > innerHeight || this.words.some((a) => a.r > l - 4 && a.l < l + w + 4 && a.b > t - 2 && a.t < t + h + 2)) continue;
      return { l, t, at: y > -h ? (x > 0 ? "right" : "left") : "top" };
    }
    // Standing on a picture there is always room on the picture itself, under the feet.
    if (on?.kind === "picture") { const l = clamp(head.x - w / 2, Math.max(8, on.x0 + 6), Math.max(8, Math.min(wide - 8, on.x1 - 6) - w)), t = on.y + 15; if (on.el.getBoundingClientRect().height > h + 40 && t + h - scrollY < innerHeight - 4 && !this.words.some((a) => a.r > l - 4 && a.l < l + w + 4 && a.b > t - 2 && a.t < t + h + 2)) return { l, t, at: "below" }; }
    return null;
  }
  /** Goes to the nearest place on screen where there is room to say this, if there is none here. */
  private *room(text: string): Act {
    const k = this.size, big = k > 1 ? 1.2 : 1, letter = 7.6 * big, most = Math.min(230 * big, innerWidth * .56), w = Math.min(most, text.length * letter + 28), h = Math.ceil((text.length * letter) / (most - 30)) * 20 * big + 20, free = (x: number, y: number, on?: Surface) => !!this.clear(w, h, { x, y: y - 84 * k }, on); if (free(this.pos.x, this.pos.y, this.spot?.surface)) return;
    const far = (a: Surface) => Math.hypot(clamp(this.pos.x, a.x0, a.x1) - this.pos.x, a.y - this.pos.y);
    for (const a of this.all.filter((a) => this.shown(a)).sort((a, b) => far(a) - far(b)).slice(0, 14)) for (const [l, r] of a.free) for (const x of [clamp(this.pos.x, l, r), (l + r) / 2, l, r]) if (free(x, a.y, a)) { yield* this.go(a, x); return; }
  }
  private voice() {
    const { talk } = this; if (!talk) return;
    if (this.now > talk.until) { this.hush(); return; }
    // He walks on while he talks: the words move to another free place, or stop.
    if (this.now - talk.checked > 220) { talk.checked = this.now; if (!this.seat()) { this.hush(); return; } }
    talk.words.forEach((word, i) => { const shown = this.now >= talk.from + i * 80 ? "1" : "0"; if (word.style.opacity !== shown) word.style.opacity = shown; });
    talk.box.style.transform = `translate(${(this.pos.x + talk.x).toFixed(1)}px, ${(this.pos.y + talk.y).toFixed(1)}px)`;
  }

  /** A greeting stops when the visitor chooses a project. */
  private *line(line: Line): Act { if (this.project || !this.tell(line)) return; while (this.talk && !this.project && this.now < this.talk.until - 250) yield; }
  /** First words after coming in. */
  private *greet(): Act {
    const home = !!document.querySelector("#index"), hour = new Date().getHours();
    if (home && !memory.last && !memory.told.includes("arrive")) {
      yield* this.line("arrive"); yield* this.take("envelope"); try { this.pose({ turn: .3, hands: [{ x: -9, y: 22 }, { x: 18, y: -4 }] }); this.gaze = { x: this.pos.x + 40, y: this.pos.y - 70 }; yield* this.wait(.4); this.gaze = null; yield* this.line("quest"); yield* this.wait(.3); } finally { this.body.prop = ""; this.gaze = null; } this.pose();
    } else if (!home && !memory.told.length && scrollY < 300) yield* this.line("hello");
    if (hour >= 23 || hour < 5) yield* this.line("late");
  }

  /** What there is to say about the part of the page on screen. Each of these is said once. */
  private topic(visible: (selector: string) => boolean): Act | null {
    const told = (key: string) => memory.told.includes(key) || this.ago(`try:${key}`) < 30, text = (selector: string) => document.querySelector(selector)?.firstChild?.textContent?.trim() ?? "", next = [...document.querySelectorAll(".study-next a")].find((a) => a.textContent?.startsWith("Next"))?.querySelector("strong")?.textContent;
    const status = [...document.querySelectorAll(".study-head dt")].find((term) => term.textContent === "Status")?.nextElementSibling?.textContent;
    const list: [selector: string, line: Line, at: string, words?: Record<string, string>][] = [
      ["#lab", "lab", "#lab h2"], [".clip", "play", ".clip button"], ["#about", "about", "#about > img"], ["#github", "repo", "#github li a", { name: text("#github li a") }],
      [".study-head", "head", ".study-head dl > div:nth-child(4)", { status: status?.trim() ?? "" }], ["#choices", "choices", "#choices + * h3", { title: text("#choices + * h3") }], ["#limits", "limits", "#limits"], [".study-pictures", "bigger", ".study-pictures button"], [".study-next", "next", ".study-next a:last-child", { title: next ?? "" }], [".journey-steps > li:nth-child(3)", "shop", ".journey-steps > li:nth-child(3) h2"], [".journey-steps", "journey", ".journey-steps h2"], [".courses", "courses", ".courses h2", { n: String(document.querySelectorAll(".courses li").length || "") }], [".now", "now", ".now a", { title: text(".now a") }], [".resume-skills", "skills", ".resume-skills"],
    ];
    if (location.pathname === "/resume" && visible("h1") && !told("resume")) return this.show("resume", ".button");
    const found = list.find(([selector, line, , words]) => !told(line) && visible(selector) && !(words && !Object.values(words)[0]));
    if (found) return this.show(found[1], found[2], found[3]);
    if (visible("#index") && memory.last && !told(`again:${memory.last}`)) { const title = memory.last; return this.show("again", ".row-name", { title }, "", `again:${title}`); }
    if (visible("#index") && !told("choose") && !told("chooseTouch") && this.now - this.seen > 2500) return this.show(TOUCH() ? "chooseTouch" : "choose", ".row-name");
    return null;
  }
  /** Turns to a thing on the page, shows it with the hand and says something about it. */
  private *show(line: Line, selector: string, words?: Record<string, string | number>, prop: Prop = "", key: string = line): Act {
    this.last.set(`try:${key}`, this.now); yield* this.room(fill(line, words ?? {}));
    // Room for the hand too.
    const [a, b] = this.spot?.span ?? [0, 0], x = clamp(this.pos.x, a + 30, b - 30); if (b - a > 64 && Math.abs(x - this.pos.x) > 6) yield* this.walk(x);
    yield* this.settle(); const el = [...document.querySelectorAll(selector)].find((item) => { const box = item.getBoundingClientRect(); return box.width > 0 && box.bottom > 70 && box.top < innerHeight; });
    this.body.prop = prop; this.feel("curious", .5);
    try { if (el) { this.pointAt(el); yield* this.wait(.45); } if (yield* this.speak(line, { key, words, ...(prop ? { again: 4 } : {}) })) this.gaze = null; yield* this.wait(.4); } finally { this.body.prop = ""; this.gaze = null; }
    this.pose();
  }
  private pointAt(el: Element) {
    const box = el.getBoundingClientRect(), k = this.size, to = { x: clamp(this.pos.x, box.left, box.right), y: clamp(this.pos.y, box.top + scrollY, box.bottom + scrollY) }; if (Math.abs(to.x - this.pos.x) < 4 && Math.abs(to.y - this.pos.y) < 20) to.x = box.left + box.width / 2;
    const dx = to.x - this.pos.x, dy = to.y - (this.pos.y - 62 * k), d = Math.hypot(dx, dy) || 1, side = dx < 0 ? -1 : 1, hand = { x: dx / d * 27, y: dy / d * 27 }; this.gaze = to;
    this.pose({ turn: side * .55, lean: side * .1, hands: side > 0 ? [{ x: -11, y: 19 }, hand] : [hand, { x: 11, y: 19 }] });
  }

  // What the visitor does ----------------------------------------------------------------------------------

  /** Cut short, by a jump of the page for example, the news waits for the next chance. */
  private *report(news: NonNullable<Life["news"]>): Act { let done = false; try { yield* news.run(); done = true; } finally { if (!done) this.news ??= news; } }
  private hear(run: () => Act) { this.news = { at: performance.now(), run }; }
  private listen(on: (target: EventTarget, name: string, run: (event: never) => void) => void) {
    const counter = () => document.querySelector(".index-count")?.textContent ?? ""; this.counted = counter();
    const count = () => {
      const now = counter(); if (now === this.counted) return; this.counted = now;
      const [n, all] = now.match(/\d+/g) ?? [], shown = document.querySelectorAll(".project-row").length, title = document.querySelector(".project-row h4")?.textContent ?? "";
      if (!n && shown) return; const line: Line = !shown ? "none" : shown === 1 ? "one" : all ? "found" : "all"; this.hear(() => this.show(line, line === "none" ? ".index-search input" : ".row-name", { n: n ?? 0, title }, "lens"));
    };
    const soon = (job: string, run: () => void, ms: number) => { clearTimeout(this.asked.get(job)); this.asked.set(job, window.setTimeout(run, ms)); };
    on(document, "input", ({ target }: Event) => { if ((target as Element).closest(".index-search")) soon("count", count, 650); });
    on(document, "click", ({ target }: Event) => {
      const item = target as Element;
      if (item.closest(".index-filters button, .index-count button, .index-search button")) soon("count", count, 400);
      else if (item.closest("#contact button, .contact-page button")) { const button = item.closest("button")!; soon("copy", () => { if (button.textContent === "Email copied") this.hear(() => this.show("copied", "#contact .button:last-child")); }, 250); }
    });
    on(document, "focusin", ({ target }: Event) => { const form = (target as Element).closest(".contact-form"); if (form && !memory.told.includes("form") && !form.querySelector("[aria-invalid=true]")) this.hear(() => this.show("form", ".contact-form :focus")); });
    on(document, "visibilitychange", () => { if (document.hidden) this.hiddenAt = performance.now(); else if (this.hiddenAt && performance.now() - this.hiddenAt > 45000) this.hear(() => this.speakAlone("back", 60)); });
    on(window, "resize", () => soon("size", () => { if (Math.abs(innerWidth - this.wide) > 60) { this.wide = innerWidth; this.hear(() => this.speakAlone("walls", 45)); } }, 700));
  }
  private notice(list: readonly MutationRecord[]) {
    for (const { attributeName, target } of list) {
      const el = target as HTMLElement;
      if (attributeName === "aria-invalid" && el.getAttribute("aria-invalid") === "true") { const name = (el as HTMLInputElement).labels?.[0]?.textContent?.trim(); if (name) this.hear(() => this.show("missing", ".contact-form [aria-invalid]", { name }, "", `missing:${name}`)); return; }
      if (attributeName === "data-state" && el.dataset.state === "playing") { this.hear(() => this.cinema(el)); return; }
    }
    if (document.querySelector(".form-status.success") && !memory.told.includes("sent")) this.hear(() => this.show("sent", ".form-status.success"));
  }
  private *speakAlone(line: Line, again: number): Act { yield* this.settle(); this.feel("curious", .4); yield* this.speak(line, { again }); }
  /** A film is running: sits down with tea and watches it to the end. */
  private *cinema(film: HTMLElement): Act {
    const seat = this.all.find((a) => this.shown(a) && (a.el === film || a.el.contains(film))); if (seat) yield* this.go(seat); yield* this.settle(); this.tell("watching"); yield* this.take("chai");
    try { yield* this.sit(12, () => { const box = film.getBoundingClientRect(); this.gaze = { x: box.left + box.width / 2, y: box.top + scrollY + box.height / 2 }; return film.dataset.state === "playing"; }); } finally { this.body.prop = ""; this.gaze = null; } this.feel("joy", .6);
  }

  // Tools --------------------------------------------------------------------------------------------------

  /** The top edge of a dark part still has the light page behind it. */
  private dark() { return !!this.spot?.surface.el.parentElement?.closest(".lab, .contact, .site-footer"); }
  /** Runs a behaviour and something else with it in every frame. */
  private *during<T>(act: Act<T>, each: (dt: number) => void): Act<T> { let dt = 0; try { for (;;) { const step = act.next(dt); if (step.done) return step.value; each(dt); dt = yield; } } finally { act.return(undefined as T); } }
  /** Reaches over the shoulder into the bag and comes back with a tool. */
  private *take(prop: Prop): Act { this.pose({ lean: -.08, tilt: .1, turn: .35, hands: [{ x: -9, y: 22 }, { x: -6, y: -6 }] }); this.feel("curious", .3); yield* this.wait(.32); this.body.prop = prop; this.pose({ turn: .35, hands: [{ x: -9, y: 22 }, { x: 15, y: 6 }] }); yield* this.wait(.3); }
  private *chai(): Act {
    yield* this.settle(); yield* this.take("chai"); this.tell("chai");
    try { for (let n = 0; n < 3; n++) { this.pose({ turn: .25, hands: [{ x: -10, y: 21 }, { x: 13, y: 9 }] }); yield* this.glance(any(.8, 1.6)); this.pose({ turn: .25, tilt: -.1, nod: -.35, hands: [{ x: -10, y: 21 }, { x: 5, y: -10 }] }); this.feel("joy", .35); yield* this.wait(1); } } finally { this.body.prop = ""; this.gaze = null; }
    this.mood.tired *= .4; this.feel("joy", .5); this.pose(); yield* this.wait(.4);
  }
  private *laptop(): Act {
    yield* this.settle(); yield* this.take("laptop"); const way = 1;
    yield* this.tween(.4, (t) => this.pose({ hip: { x: -3 * t, y: mix(-STAND, -9, smooth(t)) }, turn: way * .6, hands: [{ x: 8, y: 16 }, { x: 13, y: 16 }] }));
    try {
      this.body.planted = false; this.feel("focus", 1);
      for (let t = 0, s = any(5, 9); t < s; t += yield) {
        const think = t % 3.4 > 2.5; if (!think) this.feel("focus", .01); this.gaze = think ? { x: this.pos.x + 90, y: this.pos.y - 170 } : { x: this.pos.x + 24, y: this.pos.y - 22 };
        this.pose({ hip: { x: -6, y: -4 }, turn: way * .6, lean: think ? -.06 : .12, nod: think ? -.3 : .5, hands: [{ x: 9 + (think ? 0 : Math.sin(t * 31) * 1.3), y: 15 + (think ? 0 : Math.cos(t * 37)) }, { x: 14 + (think ? 0 : Math.sin(t * 27 + 2) * 1.3), y: 15 + (think ? 0 : Math.cos(t * 33 + 1)) }], feet: [{ x: 25, y: 0 }, { x: 15, y: 0 }] });
      }
      this.feel("joy", .7); yield* this.tween(.35, (t) => this.pose({ hip: { x: 0, y: mix(-4, -STAND + 8, smooth(t)) }, lean: .25 * (1 - t), turn: .3, hands: [{ x: 6, y: 14 }, { x: 12, y: 14 }] }));
    } finally { this.body.prop = ""; this.gaze = null; this.ground(); }
    this.pose();
  }
  /** Bends over the edge with a magnifier. If something is wrong there, it gets a hammer. */
  private *inspect(): Act {
    yield* this.settle(); yield* this.take("lens"); this.feel("curious", 1); this.tell("check", { again: 120 });
    try {
      for (let n = 0; n < 2; n++) { const { span } = this.spot!, to = clamp(this.pos.x + any(-70, 70), span[0], span[1]), side = to < this.pos.x ? -1 : 1; yield* this.walk(to); this.gaze = { x: this.pos.x + side * 24, y: this.pos.y }; this.pose({ hip: { x: -side * 6, y: -STAND + 13 }, lean: side * .6, turn: side * .8, nod: .4, hands: side > 0 ? [{ x: -4, y: 20 }, { x: 14, y: 17 }] : [{ x: -14, y: 17 }, { x: 4, y: 20 }] }); this.feel("curious", .5); yield* this.wait(any(.9, 1.5)); this.gaze = null; }
      this.pose({ turn: .2, hands: [{ x: -9, y: 22 }, { x: 14, y: 4 }] }); yield* this.wait(.3);
    } finally { this.body.prop = ""; this.gaze = null; }
    if (Math.random() < .55) yield* this.hammer(); else { this.feel("joy", .5); yield* this.speak("fine", { again: 90 }); }
    this.pose();
  }
  private *hammer(): Act {
    yield* this.settle(); yield* this.take("hammer"); const side = this.pos.x - this.spot!.span[0] > this.spot!.span[1] - this.pos.x ? -1 : 1, hands = (x: number, y: number): [P, P] => side > 0 ? [{ x: 2, y: 21 }, { x, y }] : [{ x: -x, y }, { x: -2, y: 21 }]; this.feel("focus", 1);
    try {
      for (let n = 0; n < 4; n++) {
        this.gaze = { x: this.pos.x + side * 22 * this.size, y: this.pos.y }; this.body.aim = { x: side * 2, y: -120 }; this.pose({ hip: { x: -side * 4, y: -STAND + 9 }, lean: side * .1, turn: side * .8, hands: hands(7, -20) }); yield* this.wait(n ? .26 : .5);
        this.body.aim = { x: side * 34, y: 2 }; this.pose({ hip: { x: -side * 3, y: -STAND + 16 }, lean: side * .55, turn: side * .8, nod: .4, hands: hands(15, 17) }); yield* this.wait(.11); this.nudge(this.spot!.surface, 1); this.sparks(side * 24); this.body.drop(40); this.feel("focus", .4); yield* this.wait(.2);
      }
      this.gaze = null; this.mood.focus = 0; this.feel("joy", .9); this.body.aim = { x: side * 30, y: -90 }; this.pose({ turn: side * .2, lean: -side * .08, hands: hands(14, 2) }); this.tell("fixed"); yield* this.wait(1.3);
    } finally { this.body.prop = ""; this.gaze = null; }
    this.pose();
  }
  /** Measures the real width of what they stand on, with a tape along its edge. */
  private *measure(): Act {
    const { span } = this.spot!, right = this.pos.x - span[0] < span[1] - this.pos.x, from = right ? span[0] : span[1], to = right ? Math.min(span[1], from + 330) : Math.max(span[0], from - 330); yield* this.walk(from); yield* this.take("tape"); this.body.aim = { x: right ? 12 : -12, y: -40 };
    const tape = this.thing("buddy-tape", from, this.pos.y), side = right ? 1 : -1; tape.style.transformOrigin = right ? "left" : "right"; if (!right) tape.style.translate = "-100% 0"; tape.style.width = `${Math.abs(to - from)}px`; tape.style.transform = "scaleX(0)";
    try {
      this.feel("focus", .8); yield* this.during(this.walk(to), () => { this.body.aim = { x: side * 16, y: -46 }; tape.style.transform = `scaleX(${clamp(Math.abs(this.pos.x - from) / Math.abs(to - from))})`; tape.style.top = `${this.pos.y}px`; });
      this.gaze = { x: this.pos.x - side * 60, y: this.pos.y }; this.pose({ hip: { x: 0, y: -STAND + 10 }, lean: -side * .35, turn: -side * .7, hands: [{ x: -14, y: 19 }, { x: 14, y: 19 }] }); yield* this.wait(.7); this.gaze = null; this.pose({ turn: -side * .1, hands: [{ x: -10, y: 18 }, { x: 13, y: 6 }] });
      yield* this.speak("width", { again: 60, words: { n: Math.round(Math.abs(to - from)) } });
      tape.animate({ transform: [tape.style.transform, "scaleX(0)"] }, { duration: 190, easing: "ease-in", fill: "forwards" }); yield* this.wait(.19); this.feel("surprise", .8); this.body.drop(-110); yield* this.wait(.5);
    } finally { tape.remove(); this.body.prop = ""; this.gaze = null; }
    this.pose();
  }
  /** Walks with a tool at the edge, as far as the free part goes, at most `far` pixels. */
  private *along(far: number, each: (dt: number, side: number, from: number) => void): Act { const { span } = this.spot!, from = this.pos.x, side = span[1] - from > from - span[0] ? 1 : -1; this.body.aim = { x: side * 24, y: 2 }; yield* this.during(this.walk(from + side * Math.min(far, side > 0 ? span[1] - from : from - span[0])), (dt) => { this.body.aim = { x: side * 24, y: 2 }; each(dt, side, from); }); }
  /** Paints the edge. The colour dries and is gone again. */
  private *paint(): Act {
    yield* this.settle(); yield* this.take("brush"); const line = this.thing("buddy-paint", this.pos.x, this.pos.y); this.feel("focus", .6);
    try { yield* this.along(190, (_, side, from) => { const now = this.pos.x + side * 20 * this.size; line.style.left = `${Math.min(from, now)}px`; line.style.top = `${this.pos.y}px`; line.style.width = `${Math.abs(now - from)}px`; }); this.feel("joy", .9); this.gaze = { x: this.pos.x - 60, y: this.pos.y }; this.body.aim = { x: 20, y: -100 }; this.pose({ turn: -.4, lean: .06, hands: [{ x: -12, y: 14 }, { x: 14, y: 4 }] }); yield* this.wait(1.4); } finally { this.body.prop = ""; this.gaze = null; line.animate({ opacity: [1, 0] }, { duration: 1600 }).finished.then(() => line.remove(), () => line.remove()); }
    this.pose();
  }
  private *sweep(): Act {
    yield* this.settle(); yield* this.take("broom"); this.tell("tidy"); let next = 0;
    try { yield* this.along(210, (dt, side) => { this.body.aim.x = side * (22 + Math.sin(this.now / 110) * 7); if ((next -= dt) < 0) { next = .24; this.dust.push({ x: side * 30, y: -2, vx: side * any(30, 80), vy: any(-30, -8), age: 0 }); } }); this.feel("joy", .4); this.body.aim = { x: 10, y: 6 }; this.pose({ lean: -.06, hands: [{ x: -10, y: 20 }, { x: 13, y: 4 }] }); yield* this.wait(.9); } finally { this.body.prop = ""; }
    this.pose();
  }
  /** Takes a picture of the visitor. Nothing is recorded: it is a drawing with a flash. */
  private *photo(): Act {
    yield* this.settle(); yield* this.take("camera"); this.tell("smile");
    try { this.pose({ hip: { x: 0, y: -STAND + 4 }, hands: [{ x: -8, y: -7 }, { x: 8, y: -7 }] }); this.feel("focus", .6); yield* this.wait(1.1); this.body.flash = 1; this.body.drop(25); yield* this.wait(.5); this.gaze = { x: this.pos.x, y: this.pos.y - 40 }; this.pose({ nod: .6, hands: [{ x: -7, y: 13 }, { x: 7, y: 13 }] }); yield* this.wait(.8); this.feel("joy", .9); this.gaze = null; this.pose({ tilt: .12, hands: [{ x: -7, y: 14 }, { x: 7, y: 14 }] }); yield* this.wait(1); } finally { this.body.prop = ""; this.gaze = null; }
    this.pose();
  }
  /** On the dark parts of the page: a walk with a light. */
  private *lantern(): Act { yield* this.settle(); yield* this.take("lantern"); this.tell("dark"); try { for (let n = 0; n < 2; n++) { const { span } = this.spot!; yield* this.walk(any(span[0], span[1])); this.pose({ turn: .3, hands: [{ x: -9, y: 22 }, { x: 16, y: -4 }] }); yield* this.glance(1.4); } } finally { this.body.prop = ""; } this.pose(); }
  private sparks(x: number) { for (let i = 0; i < 5; i++) this.dust.push({ x, y: -3, vx: any(-90, 90), vy: any(-130, -40), age: .25 }); }

  // Visitor ---------------------------------------------------------------------------------------------

  private point(e: PointerEvent) {
    if (e.pointerType !== "mouse") return; const { cursor } = this, now = performance.now(), dt = Math.max(8, now - cursor.at);
    if (dt < 200) cursor.speed = mix(cursor.speed, Math.hypot(e.clientX - cursor.x, e.clientY - cursor.y) / dt * 1000, .5); else cursor.speed = 0; cursor.vx = dt < 200 ? mix(cursor.vx, (e.clientX - cursor.x) / dt * 1000, .5) : 0; cursor.x = e.clientX; cursor.y = e.clientY; cursor.at = now; this.wake();
  }
  private press(e: PointerEvent) { this.wake(); if (this.away || this.busy || (e.target as Element).closest?.("a, button, input, textarea")) return; if (Math.abs(e.clientX - this.pos.x) < 30 * this.size && Math.abs(e.clientY + scrollY - (this.pos.y - 46 * this.size)) < 60 * this.size) this.begin("knock", this.knock(e.clientX > this.pos.x ? -1 : 1)); }

  // Face, things and drawing ----------------------------------------------------------------------------

  private express() {
    const { mood: m, body: { face, want, at }, cursor, size: k } = this, head = { x: this.pos.x + at.head.x * k, y: this.pos.y + (at.head.y + this.sink) * k };
    const sees = this.now - cursor.at < 5000 && Math.hypot(cursor.x - head.x, cursor.y + scrollY - head.y) < 620, to = this.gaze ?? (sees && !this.moving ? { x: cursor.x, y: cursor.y + scrollY } : null), dx = to ? to.x - head.x : Math.sin(this.now / 2300) * 50, dy = to ? to.y - head.y : Math.sin(this.now / 3100) * 20, d = Math.max(60, Math.hypot(dx, dy));
    const calmFace = calm(); Object.assign(face, calmFace); face.gaze = { x: clamp(dx / d * 1.1, -1, 1), y: clamp(dy / d * 1.1, -1, 1) };
    if (!this.moving && !this.busy && !want.turn) want.turn = 0; if (!this.moving && to && Math.abs(want.turn) < .05) want.turn = clamp(dx / 260, -.75, .75); else if (!this.moving && this.gaze) want.turn = mix(want.turn, clamp(dx / 200, -.9, .9), .5);
    face.curve = .2 + m.joy * .8 - m.nervous * .8 - m.bored * .25 - m.confused * .4; face.happy = m.joy > .72 && m.focus < .45 ? 1 : 0; face.open = clamp(1 + m.surprise * .35 - m.bored * .3 - m.tired * .4 - m.focus * .12, .3, 1.35); face.brow = m.surprise + m.curious * .4 + m.nervous * .5 - m.focus * .25 - m.bored * .2; face.skew = m.curious * .7 + m.confused; face.mouth = m.surprise > .35 ? m.surprise : 0;
    // Eyes never rest on one point for long.
    if (this.now > this.glanceAt) { this.glanceAt = this.now + any(350, 1700); this.stray = { x: any(-.22, .22), y: any(-.16, .16) }; } face.gaze.x = clamp(face.gaze.x + this.stray.x, -1, 1); face.gaze.y = clamp(face.gaze.y + this.stray.y, -1, 1);
    if (this.still) face.gaze.x = face.gaze.y = 0;
    if (this.now < this.chatter) face.mouth = .2 + Math.abs(Math.sin(this.now / 75)) * .45;
    if (this.talk && this.now > this.talk.from && this.now < this.talk.from + this.talk.words.length * 80 + 150) face.mouth = .2 + Math.abs(Math.sin(this.now / 75)) * .45;
    if (this.yawning) { face.mouth = 1; face.open = .1; face.brow = .6; } if (this.asleep) { face.open = .06; face.happy = 0; face.mouth = .14; face.curve = .1; face.brow = 0; }
  }

  private thing(name: string, x: number, y: number) { const el = document.createElement("div"); el.className = name; Object.assign(el.style, { left: `${x}px`, top: `${y}px` }); this.layer.append(el); return el; }
  private rope(top: number, bottom: number, how: "rope" | "ladder" = "rope", x = this.pos.x) { const el = this.thing(`buddy-${how}`, x, top); el.style.height = `${bottom - top}px`; el.animate({ clipPath: ["inset(0 0 100% 0)", "inset(0 0 0 0)"] }, { duration: 320, easing: "ease-in" }); this.layer.prepend(el); return el; }
  private puff(n: number) { for (let i = 0; i < n; i++) { const a = any(-1, 1); this.dust.push({ x: a * 16, y: -2, vx: a * 70, vy: any(-26, -4), age: any(0, .2) }); } this.canvas.hidden = false; }

  private draw(dt: number) {
    const { c, size: k } = this, w = this.canvas.width, h = this.canvas.height, scale = w / 240, ox = 120, oy = 195, left = this.pos.x - ox * k, top = this.pos.y - oy * k;
    this.canvas.style.transform = `translate(${left.toFixed(2)}px, ${top.toFixed(2)}px)`;
    c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, w, h); c.setTransform(scale, 0, 0, scale, ox * scale, oy * scale);
    c.save(); if (this.clip) { c.beginPath(); if (this.clip === "edge") c.rect(-120, -195, 240, 195); else c.rect(-28, -102, 56, 102); c.clip(); }
    c.translate(0, this.sink); this.body.draw(c, { x: this.pos.x / k, y: this.pos.y / k + this.sink }); c.restore();
    this.voice();
    this.dust = this.dust.filter((p) => (p.age += dt) < (p.lives ?? .6)); for (const p of this.dust) { p.x += p.vx * dt; p.y += p.vy * dt;
      if (p.text) { p.x += Math.sin(p.age * 3 + p.vx) * 9 * dt; c.globalAlpha = clamp(p.age * 5) * clamp((p.lives! - p.age) * 2); c.font = "700 14px system-ui, sans-serif"; c.textAlign = "center"; c.lineWidth = 3.5; c.lineJoin = "round"; c.strokeStyle = "#fbfaf6"; c.fillStyle = p.text === "*" ? "#5b93b5" : "#171815"; if (p.text === "*") { c.beginPath(); c.arc(p.x, p.y, 2.2, 0, 7); c.stroke(); c.fill(); } else { c.strokeText(p.text, p.x, p.y); c.fillText(p.text, p.x, p.y); } continue; }
      p.vx *= .94; c.globalAlpha = (1 - p.age / .6) * .5; c.fillStyle = "#8d877b"; c.beginPath(); c.arc(p.x, p.y, 2 + p.age * 9, 0, 7); c.fill(); } c.globalAlpha = 1;
    const age = (this.now - this.signAt) / 1000; if (this.sign && age < 1.5) { const { head } = this.body.at, slow = this.sign === "z"; c.globalAlpha = clamp((1.5 - age) * 2); c.font = `700 ${slow ? 13 : 19}px system-ui, sans-serif`; c.textAlign = "center"; c.lineWidth = 4.5; c.lineJoin = "round"; c.strokeStyle = "#fbfaf7"; c.fillStyle = "#d34722"; const x = head.x + 17 + (slow ? age * 7 : 0), y = head.y + this.sink - 13 - (slow ? age * 15 : Math.min(1, age * 7) * 5); c.strokeText(this.sign, x, y); c.fillText(this.sign, x, y); c.globalAlpha = 1; }
  }
}
