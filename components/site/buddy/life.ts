import { Body, calm, clamp, mix, rest, smooth, STAND, TALL, type P } from "./body";
import { edgeOf, routes, survey, type Spot, type Surface } from "./world";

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

class Life {
  private readonly canvas = document.createElement("canvas");
  private readonly c = this.canvas.getContext("2d")!;
  private size = 0;
  private readonly body = new Body();
  private readonly mood = Object.fromEntries(Object.keys(FADE).map((key) => [key, 0])) as Record<Feeling, number>;
  private readonly off = new AbortController();
  private readonly watch: MutationObserver;
  private readonly cursor = { x: 0, y: 0, speed: 0, at: -1e9, near: false };
  private readonly last = new Map<string, number>();
  private all: Surface[] = [];
  private spot: Spot | null = null;
  private pos: P = { x: 0, y: 0 };
  private feet: [P, P] = [{ x: 0, y: 0 }, { x: 0, y: 0 }];
  private act: Act | null = null;
  private away = true; private busy = false; private moving = false; private air = false; private asleep = false;
  private sink = 0; private clip: "" | "edge" | "door" = "";
  private gaze: P | null = null; private sign = ""; private signAt = 0;
  private dust: (P & { vx: number; vy: number; age: number })[] = [];
  private now = performance.now(); private seen = performance.now(); private scrolled = 0; private surveyed = -1e9; private looked = -1e9; private lost = 0; private clicks = 0; private project = false;
  private raf = 0; private timer = 0;

  constructor(private readonly layer: HTMLElement) {
    this.fit(); this.canvas.hidden = true; layer.append(this.canvas);
    const on = (target: EventTarget, name: string, run: (event: never) => void) => target.addEventListener(name, run as EventListener, { passive: true, signal: this.off.signal });
    on(window, "pointermove", (e: PointerEvent) => this.point(e)); on(window, "pointerdown", (e: PointerEvent) => this.press(e));
    on(window, "keydown", () => this.wake()); on(window, "scroll", () => { this.scrolled = performance.now(); this.wake(); }); on(window, "resize", () => { this.surveyed = -1e9; this.fit(); });
    // Lets the tests ask for one behaviour by name.
    on(layer, "act", (e: CustomEvent<string>) => { if (!this.away && !this.busy) this.begin(e.detail); });
    this.watch = new MutationObserver((list) => { this.surveyed = -1e9; if (list.some(({ attributeName }) => attributeName === "data-on")) this.project = true; });
    this.watch.observe(document.querySelector("#content") ?? document.body, { subtree: true, childList: true, attributeFilter: ["data-on", "hidden", "open"] });
    this.loop();
  }

  stop() { this.off.abort(); this.watch.disconnect(); cancelAnimationFrame(this.raf); clearTimeout(this.timer); this.act?.return(); this.layer.replaceChildren(); delete this.layer.dataset.act; }

  /** Smaller on phones. Whole pixels in the canvas, so drawing and page agree exactly. */
  private fit() {
    const size = innerWidth < 700 ? .72 : .95, dpr = Math.min(2, devicePixelRatio || 1), width = Math.round(240 * size * dpr), height = Math.round(300 * size * dpr);
    this.size = size; if (this.canvas.width === width && this.canvas.height === height) return;
    Object.assign(this.canvas, { width, height }); Object.assign(this.canvas.style, { width: `${240 * size}px`, height: `${300 * size}px` });
  }

  // Time ------------------------------------------------------------------------------------------------

  private loop = () => {
    const now = performance.now(), dt = clamp((now - this.now) / 1000, .001, .05); this.now = now;
    if (this.away) { this.arrive(); if (this.away) { this.timer = window.setTimeout(this.loop, 300); return; } }
    // Decoration must never leave a broken figure on the page.
    try { this.frame(dt); } catch (error) { this.stop(); throw error; }
    this.raf = requestAnimationFrame(this.loop);
  };

  private frame(dt: number) {
    for (const key in FADE) this.mood[key as Feeling] *= Math.exp(-dt / FADE[key as Feeling]);
    const idle = (this.now - this.seen) / 1000; if (idle > 12) { this.feel("bored", dt * .05); this.feel("tired", dt * .04); }
    if (!this.air) this.hold();
    if (this.away) return;
    const above = this.pos.y - scrollY;
    this.lost = above < 40 || above > innerHeight + 110 ? this.lost + dt : 0;
    if (this.lost > .6) { this.vanish(); return; }
    if (!this.busy) this.react();
    if (!this.act || this.act.next(dt).done) { this.act = null; this.busy = this.moving = false; this.choose(); }
    if (this.away) return;
    this.express();
    const { want } = this.body, breath = Math.sin(this.now / (this.asleep ? 900 : 520)) * (this.asleep ? 1.2 : .6);
    if (this.body.planted) this.feet.forEach((foot, i) => { want.feet[i].x = (foot.x - this.pos.x) / this.size; want.feet[i].y = foot.y / this.size; });
    want.hip.y += breath; this.body.step(dt, { x: this.pos.x / this.size, y: this.pos.y / this.size + this.sink }); want.hip.y -= breath;
    this.draw(dt);
  }

  // The page under him -----------------------------------------------------------------------------------

  private look() { if (this.now - this.surveyed > 900) { this.all = survey(this.size); this.surveyed = this.looked = this.now; this.refind(); } }
  private shown(s: Surface) { const y = s.y - scrollY; return y - TALL * this.size > 66 && y < innerHeight - 6; }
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
    const acts: Record<string, () => Act> = {
      fall: () => this.fall(), wake: () => this.waking(), wave: () => this.wave(), startle: () => this.startle(), grab: () => this.grab(), poke: () => this.poke(), sulk: () => this.peek(2.5), sleep: () => this.sleep(),
      stroll: () => this.stroll(), sit: () => this.sit(), around: () => this.around(), stretch: () => this.stretch(), yawn: () => this.yawn(), scratch: () => this.scratch(), read: () => this.read(), bag: () => this.bag(), watch: () => this.watchVisitor(), hop: () => this.explore(), peek: () => this.peek(any(1.5, 3)), hang: () => this.hang(), lean: () => this.leanOn(), follow: () => this.follow(), haul: () => this.haul(), repair: () => this.repair(),
      present: () => this.present(), guide: () => this.guide(), letter: () => this.letter(),
    };
    const next = run ?? acts[name]?.(); if (!next) return;
    this.act?.return(); this.busy = this.moving = this.asleep = false; this.body.prop = ""; this.gaze = null;
    this.act = next; this.layer.dataset.act = name; this.last.set(name, this.now);
  }
  private ago(name: string) { return (this.now - (this.last.get(name) ?? -1e9)) / 1000; }

  /** Quick answers to the visitor. They come before everything else. */
  private react() {
    const { cursor, spot } = this; if (!spot || this.asleep) return;
    const dx = cursor.x - this.pos.x, dy = cursor.y + scrollY - (this.pos.y - 48 * this.size), far = Math.hypot(dx, dy * .8), fresh = this.now - cursor.at < 250;
    if (fresh && far < 90 * this.size && cursor.speed > 1500 && this.ago("startle") > 4) this.begin("startle");
    else if (far < 46 * this.size && this.now - cursor.at < 2500) { if (!cursor.near) { cursor.near = true; this.begin(this.ago("wave") > 12 ? "wave" : this.ago("grab") > 6 ? "grab" : "around"); } }
    else if (far > 90 * this.size) cursor.near = false;
    cursor.speed *= .9;
  }

  private choose() {
    this.look(); const { spot, mood } = this; if (!spot) { this.vanish(); return; }
    if (this.gap(spot.span) > 6) { this.begin("stroll"); return; }
    const visible = (selector: string) => { const box = document.querySelector(selector)?.getBoundingClientRect(); return !!box && box.top < innerHeight * .6 && box.bottom > innerHeight * .35; };
    if (this.project && this.ago("present") > 5) { this.project = false; this.begin("present"); return; }
    if (visible("#contact, .contact-form") && this.ago("letter") > 40) { this.begin("letter"); return; }
    if (visible("#skills, .resume-skills") && this.ago("guide") > 40) { this.begin("guide"); return; }
    if (visible(".study-cover") && this.ago("present") > 45) { this.begin("present"); return; }
    if ((this.now - this.seen) / 1000 > SLEEPY) { this.begin("sleep"); return; }
    const { kind, el } = spot.surface, wide = spot.span[1] - spot.span[0], tall = el.getBoundingClientRect().height, beside = spot.span[0] > spot.surface.x0 + 20 || spot.span[1] < spot.surface.x1 - 20;
    const near = this.now - this.cursor.at < 3000 && Math.abs(this.cursor.x - this.pos.x) < 320 && Math.abs(this.cursor.y + scrollY - this.pos.y) < 200;
    const options: [string, number][] = [
      ["stroll", wide > 60 ? 3 + mood.bored * 3 : 0], ["hop", 3 + mood.bored * 4 + mood.joy * 2], ["sit", kind === "button" || kind === "sign" ? 0 : 2.4 + mood.tired * 4], ["around", 1.6 + mood.curious * 2], ["stretch", .9 + mood.tired], ["yawn", .3 + mood.tired * 3 + mood.bored], ["scratch", .8 + mood.confused * 3],
      ["read", 1.4], ["bag", kind === "button" ? 0 : 1.3 + mood.curious], ["watch", 1.5], ["peek", kind === "picture" || kind === "heading" ? 1.6 + mood.nervous * 5 : 0], ["hang", kind === "picture" && tall > 130 * this.size ? 1.3 + mood.joy * 2 : 0], ["lean", beside && kind === "floor" ? 1.8 : 0], ["follow", near && wide > 60 ? 4 : 0], ["haul", kind === "picture" && this.now - this.seen > 4000 ? 1.3 + mood.joy : 0], ["repair", kind === "picture" && wide > 80 ? 1.6 : 0],
    ];
    const weights = options.map(([name, w]) => w * clamp(this.ago(name) / 30, .03, 1)); let roll = Math.random() * weights.reduce((a, b) => a + b, 0);
    this.begin(options[Math.max(0, weights.findIndex((w) => (roll -= w) <= 0))][0]);
  }

  // Coming and going ------------------------------------------------------------------------------------

  private vanish() { this.act?.return(); this.act = null; this.spot = null; this.away = true; this.busy = this.air = this.asleep = false; this.lost = 0; this.sink = 0; this.clip = ""; this.canvas.hidden = true; this.surveyed = -1e9; this.layer.dataset.act = "away"; }

  private arrive() {
    if (document.hidden || this.now - this.scrolled < 350) return;
    const first = document.querySelector("#index"); if (first && first.getBoundingClientRect().top > innerHeight * .7) return;
    // Nothing fitted here a moment ago: look again only after the page changed, or now and then.
    if (this.surveyed > this.scrolled && this.now - this.surveyed < 5000) return;
    this.look(); const seen = this.all.filter((s) => this.shown(s)), room = (s: Surface) => s.free.filter(([a, b]) => b - a > 100 * this.size);
    const solid = seen.filter((s) => s.kind !== "button" && s.kind !== "sign" && room(s).length), floors = solid.filter(({ kind }) => kind === "floor"), doors = floors.length ? floors : visits ? [] : solid, behind = seen.filter(({ kind }) => kind === "picture" || kind === "heading");
    const useDoor = doors.length && (!visits || !behind.length || Math.random() < .15), surface = useDoor ? doors[0] : pick(behind.length ? behind : seen);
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
      leaf.animate({ translate: ["0", "1.5px", "-1.5px", "1px", "0"] }, { duration: 280 }); yield* this.wait(.45);
      open(38, 500); this.feel("curious", .9); this.pose({ turn: side * .8, lean: side * .2, hip: { x: side * 7, y: -STAND + 4 }, tilt: side * .15 });
      yield* this.wait(.4); this.gaze = { x: this.pos.x + side * 300, y: this.pos.y - 40 }; yield* this.wait(.5); this.gaze = { x: this.pos.x - side * 300, y: this.pos.y + 60 }; yield* this.wait(.5); this.gaze = null;
      open(112, 420); this.pose({ turn: side * .6, hands: [{ x: side * 16, y: 6 }, { x: side * 22, y: 4 }] }); this.feel("joy", .8);
      yield* this.wait(.3); doors[1].classList.add("open"); this.clip = ""; yield* this.walk(this.pos.x + side * 58 * k);
      this.pose({ turn: -side * .9, lean: -side * .1, hands: [{ x: -side * 20, y: 6 }, { x: -side * 24, y: 8 }] }); yield* this.wait(.25); open(0, 260); yield* this.wait(.3); this.puff(4);
      for (const door of doors) door.animate({ transform: ["translate(-50%,-100%)", "translate(-50%,-94%) scale(1.05,.94)", `translate(-50%, calc(-100% - 760px))`], opacity: [1, 1, 0] }, { duration: 620, easing: "ease-in", fill: "forwards" });
      this.pose(); this.gaze = { x: this.pos.x - side * 60, y: this.pos.y - 300 }; yield* this.wait(.6); this.gaze = null;
      this.busy = false; yield* this.wave();
    } finally { for (const door of doors) door.remove(); this.sink = 0; this.clip = ""; this.canvas.hidden = false; }
  }

  /** Climbs up from behind the edge he will stand on. */
  private *rise(): Act { this.busy = true; this.sink = 100; this.clip = "edge"; this.canvas.hidden = false; try { yield* this.behind(68, .5); this.feel("curious", .7); yield* this.glance(any(.8, 1.6)); yield* this.behind(0, .55); } finally { this.sink = 0; this.clip = ""; } this.body.drop(60); this.busy = false; yield* this.wave(); }
  /** Slides down a rope from the navigation bar. */
  private *slide(): Act {
    this.busy = this.air = true; const top = scrollY + 64, end = this.pos.y, rope = this.rope(top, end); this.canvas.hidden = false; this.body.planted = false;
    try {
      yield* this.tween(Math.max(.7, (end - top) / 260), (t) => { const swing = Math.sin(t * 9) * (1 - t); this.pos.y = mix(top + 20, end, t * t * .4 + t * .6); this.pose({ turn: .3, lean: swing * .12, hands: [{ x: 1, y: -22 }, { x: -1, y: -13 }], feet: [{ x: 2, y: -7 }, { x: -2, y: -2 }] }); });
    } finally { rope.remove(); this.air = false; this.pos.y = this.spot?.surface.y ?? end; this.ground(); }
    this.body.drop(140); this.puff(5); this.feel("joy", .4); this.pose(); yield* this.wait(.4); this.busy = false; yield* this.wave();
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

  /** Nothing under him any more. */
  private *fall(): Act {
    this.busy = this.air = true; this.body.planted = false; this.clip = ""; this.sink = 0; this.feel("surprise", 1); this.say("!"); this.surveyed = -1e9; this.look();
    const { pos } = this, below = this.all.filter((s) => s.y > pos.y + 4 && s.y < scrollY + innerHeight + 200 && s.free.some((span) => this.gap(span) < 24)).sort((a, b) => a.y - b.y)[0], g = GRAVITY * this.size;
    const side = below?.free.reduce((a, b) => this.gap(b) < this.gap(a) ? b : a), to = side ? clamp(pos.x, side[0], side[1]) : pos.x; let v = 0; const flail = () => { const w = this.now / 45; this.pose({ hip: { x: 0, y: -STAND }, lean: Math.sin(w / 3) * .2, hands: [{ x: -18, y: -14 + Math.sin(w) * 8 }, { x: 18, y: -14 - Math.sin(w) * 8 }], feet: [{ x: -9, y: -6 + Math.sin(w) * 6 }, { x: 9, y: -6 - Math.sin(w) * 6 }] }); };
    while (pos.y < (below?.y ?? scrollY + innerHeight + 160)) { const dt = yield; v += g * dt; pos.y += v * dt; pos.x += (to - pos.x) * Math.min(1, dt * 9); flail(); }
    if (!below) { this.lost = 9; this.air = false; yield* this.wait(1); return; }
    const span = below.free.reduce((a, b) => this.gap(b) < this.gap(a) ? b : a); this.land({ surface: below, x: clamp(pos.x, span[0], span[1]), span }, v); this.feel("confused", .8); yield* this.wait(.5); this.busy = false; yield* this.scratch();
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
  private *sit(s = any(4, 9)): Act {
    const way = Math.random() < .5 ? -1 : 1, edge = this.spot!.surface.kind !== "floor", deep = this.spot!.surface.kind === "picture" ? 30 : 17; yield* this.settle();
    yield* this.tween(.4, (t) => this.pose({ hip: { x: 0, y: mix(-STAND, -12, smooth(t)) }, lean: Math.sin(t * 3) * .2, hands: [{ x: -14, y: 20 }, { x: 14, y: 20 }] }));
    try {
      this.body.planted = false; const pace = any(1.6, 3);
      for (let t = 0; t < s; t += yield) { const a = Math.sin(t * pace) * 5, b = Math.sin(t * pace + 1.9) * 5; this.pose(edge ? { hip: { x: 0, y: -3 }, lean: Math.sin(t * .6) * .05, hands: [{ x: -13, y: 24 }, { x: 13, y: 24 }], feet: [{ x: -6 + a, y: deep - Math.abs(a) * .4 }, { x: 6 + b, y: deep - Math.abs(b) * .4 }] } : { hip: { x: -6 * way, y: -4 }, turn: way * .6, lean: way * -.22, hands: [{ x: way * -12, y: 22 }, { x: way * (-9 + a * .2), y: 22 }], feet: [{ x: way * 24, y: 0 }, { x: way * (13 + a * .2), y: 0 }] }); }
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
    const drop = el.animate({ translate: ["0 -9px", "0 2px", "0 -1px", "0 0"] }, { duration: 300, easing: "ease-in" }); this.feel("surprise", 1); this.say("!"); this.puff(6); this.body.drop(-150);
    this.pose({ lean: -side * .35, turn: side * .6, hands: [{ x: -18, y: -10 }, { x: 18, y: -12 }] }); yield* this.wait(.45); drop.cancel();
    this.feel("confused", .5); this.pose({ hip: { x: 0, y: -STAND + 9 }, lean: side * .35, hands: [{ x: -9, y: 18 }, { x: 9, y: 18 }] }); yield* this.wait(.9); this.pose(); yield* this.wait(.2);
  }
  /** Carries the wrench to one end of the picture and tightens something there. */
  private *repair(): Act {
    yield* this.settle(); this.feel("focus", .9); this.body.prop = "wrench";
    try {
      const { span } = this.spot!, right = span[1] - this.pos.x > this.pos.x - span[0], side = right ? 1 : -1; yield* this.walk(right ? span[1] - 12 : span[0] + 12);
      this.feel("focus", .9); for (let n = 0; n < 3; n++) { yield* this.tween(.55, (t) => this.pose({ hip: { x: -side * 4, y: -STAND + 17 }, lean: side * .5, turn: side * .75, nod: .5, hands: side > 0 ? [{ x: 6, y: 20 }, { x: 15 + t * 5, y: 17 + t * 5 }] : [{ x: -15 - t * 5, y: 17 + t * 5 }, { x: -6, y: 20 }] })); this.feel("focus", .3); if (n === 2) this.nudge(this.spot!.surface, 1); yield* this.wait(.22); }
      this.mood.focus = 0; this.feel("joy", .9); this.pose({ turn: side * .3, hands: side > 0 ? [{ x: -13, y: 14 }, { x: 15, y: -8 }] : [{ x: -15, y: -8 }, { x: 13, y: 14 }] }); yield* this.wait(1.1);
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
  private *poke(): Act {
    this.ground(); this.clicks++;
    if (this.clicks % 4 === 0) { this.feel("nervous", 1); yield* this.peek(2); return; }
    this.feel("surprise", .5); this.feel("joy", 1); this.say("♥"); this.pose({ hip: { x: 0, y: -STAND + 12 } }); yield* this.wait(.16); this.busy = this.air = true; this.body.planted = false; const y = this.pos.y, turns = Math.random() < .5;
    try { yield* this.tween(.5, (t) => { this.pos.y = y - Math.sin(t * Math.PI) * 30 * this.size; this.pose({ turn: turns ? Math.sin(t * Math.PI * 2) : 0, hands: [{ x: -17, y: -20 }, { x: 17, y: -20 }], feet: [{ x: -10, y: -8 }, { x: 10, y: -8 }] }); }); } finally { this.busy = this.air = false; this.pos.y = y; this.ground(); }
    this.body.drop(150); this.pose({ hip: { x: 0, y: -STAND + 8 } }); yield* this.wait(.2); this.pose(); yield* this.wait(.4);
  }
  private *sleep(): Act {
    yield* this.yawn(); yield* this.tween(.7, (t) => this.pose({ hip: { x: 0, y: mix(-STAND, -5, smooth(t)) }, hands: [{ x: -14, y: 20 }, { x: 14, y: 20 }] })); this.asleep = true; this.body.planted = false; this.layer.dataset.act = "asleep";
    try { for (let t = 0; ; t += yield) { if (t % 2.4 < .03) this.say("z"); this.pose({ hip: { x: 0, y: -4 }, lean: .1, tilt: .3, nod: .8, hands: [{ x: -6, y: 20 }, { x: 8, y: 20 }], turn: .6, feet: [{ x: 25, y: 0 }, { x: 15, y: 0 }] }); } } finally { this.asleep = false; this.ground(); }
  }
  private *waking(): Act { this.feel("surprise", .8); this.mood.tired = this.mood.bored = 0; this.say("!"); this.pose({ hip: { x: 0, y: -STAND - 1 } }); yield* this.wait(.5); yield* this.stretch(); yield* this.wave(); }

  // What the page is about --------------------------------------------------------------------------------

  /** Shows the picture of the chosen project. */
  private *present(): Act {
    const card = this.all.find((s) => s.kind === "picture" && this.shown(s) && s.el.matches(".row-picture, .study-cover *")); if (!card) { yield* this.around(); return; }
    yield* this.go(card); if (this.spot?.surface.el !== card.el) return; yield* this.settle(); this.feel("joy", .6); this.body.prop = "pointer"; const box = () => this.spot!.surface, k = this.size;
    try { for (let n = 0; n < 3; n++) { const to = { x: mix(box().x0, box().x1, any(.2, .8)), y: box().y + any(60, 160) }, side = to.x > this.pos.x ? 1 : -1; this.gaze = to; this.body.aim = { x: (to.x - this.pos.x) / k, y: (to.y - this.pos.y) / k }; this.pose({ turn: side * .5, lean: side * .1, hands: side > 0 ? [{ x: -10, y: 20 }, { x: 20, y: 12 }] : [{ x: -20, y: 12 }, { x: 10, y: 20 }] }); yield* this.wait(any(.9, 1.4)); this.gaze = null; this.body.want.turn = 0; yield* this.wait(.6); } } finally { this.body.prop = ""; this.gaze = null; }
    this.pose();
  }
  private *guide(): Act { yield* this.read(3.5); this.feel("joy", .8); this.pose({ hands: [{ x: -9, y: 24 }, { x: 14, y: -22 }] }); this.say("!"); yield* this.wait(.9); yield* this.read(3); }
  private *letter(): Act {
    const to = this.all.find((s) => this.shown(s) && (s.el.matches("#contact") || s.el.closest("#contact, .contact-form"))); if (to) yield* this.go(to); yield* this.settle(); this.body.prop = "envelope"; this.feel("joy", .9);
    try { yield* this.tween(2.4, (t) => this.pose({ turn: .35, lean: .1, hands: [{ x: -9, y: 22 }, { x: 20 + Math.sin(t * 12) * 2, y: -2 + Math.sin(t * 24) * 3 }] })); this.gaze = { x: this.pos.x, y: this.pos.y - 80 * this.size }; yield* this.wait(1); const { span } = this.spot!; this.gaze = null; this.body.want.hands[1] = { x: 14, y: 6 }; yield* this.wait(.3); if (span[1] - span[0] > 80) yield* this.walk(any(span[0], span[1])); this.pose({ turn: .3, hands: [{ x: -9, y: 22 }, { x: 19, y: 0 }] }); yield* this.wait(1.6); } finally { this.body.prop = ""; this.gaze = null; }
    this.pose();
  }

  // Visitor ---------------------------------------------------------------------------------------------

  private point(e: PointerEvent) {
    if (e.pointerType !== "mouse") return; const { cursor } = this, now = performance.now(), dt = Math.max(8, now - cursor.at);
    if (dt < 200) cursor.speed = mix(cursor.speed, Math.hypot(e.clientX - cursor.x, e.clientY - cursor.y) / dt * 1000, .5); else cursor.speed = 0; cursor.x = e.clientX; cursor.y = e.clientY; cursor.at = now; this.wake();
  }
  private press(e: PointerEvent) { this.wake(); if (this.away || this.busy || (e.target as Element).closest?.("a, button, input, textarea")) return; if (Math.abs(e.clientX - this.pos.x) < 30 * this.size && Math.abs(e.clientY + scrollY - (this.pos.y - 46 * this.size)) < 60 * this.size) this.begin("poke"); }

  // Face, things and drawing ----------------------------------------------------------------------------

  private express() {
    const { mood: m, body: { face, want, at }, cursor, size: k } = this, head = { x: this.pos.x + at.head.x * k, y: this.pos.y + (at.head.y + this.sink) * k };
    const sees = this.now - cursor.at < 5000 && Math.hypot(cursor.x - head.x, cursor.y + scrollY - head.y) < 620, to = this.gaze ?? (sees && !this.moving ? { x: cursor.x, y: cursor.y + scrollY } : null), dx = to ? to.x - head.x : Math.sin(this.now / 2300) * 50, dy = to ? to.y - head.y : Math.sin(this.now / 3100) * 20, d = Math.max(60, Math.hypot(dx, dy));
    const calmFace = calm(); Object.assign(face, calmFace); face.gaze = { x: clamp(dx / d * 1.1, -1, 1), y: clamp(dy / d * 1.1, -1, 1) };
    if (!this.moving && !this.busy && !want.turn) want.turn = 0; if (!this.moving && to && Math.abs(want.turn) < .05) want.turn = clamp(dx / 260, -.75, .75); else if (!this.moving && this.gaze) want.turn = mix(want.turn, clamp(dx / 200, -.9, .9), .5);
    face.curve = .2 + m.joy * .8 - m.nervous * .8 - m.bored * .25 - m.confused * .4; face.happy = m.joy > .72 && m.focus < .45 ? 1 : 0; face.open = clamp(1 + m.surprise * .35 - m.bored * .3 - m.tired * .4 - m.focus * .12, .3, 1.35); face.brow = m.surprise + m.curious * .4 + m.nervous * .5 - m.focus * .25 - m.bored * .2; face.skew = m.curious * .7 + m.confused; face.mouth = m.surprise > .35 ? m.surprise : 0;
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
    this.dust = this.dust.filter((p) => (p.age += dt) < .6); for (const p of this.dust) { p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= .94; c.globalAlpha = (1 - p.age / .6) * .5; c.fillStyle = "#8d877b"; c.beginPath(); c.arc(p.x, p.y, 2 + p.age * 9, 0, 7); c.fill(); } c.globalAlpha = 1;
    const age = (this.now - this.signAt) / 1000; if (this.sign && age < 1.5) { const { head } = this.body.at, slow = this.sign === "z"; c.globalAlpha = clamp((1.5 - age) * 2); c.font = `700 ${slow ? 13 : 19}px system-ui, sans-serif`; c.textAlign = "center"; c.lineWidth = 4.5; c.lineJoin = "round"; c.strokeStyle = "#fbfaf7"; c.fillStyle = "#d34722"; const x = head.x + 17 + (slow ? age * 7 : 0), y = head.y + this.sink - 13 - (slow ? age * 15 : Math.min(1, age * 7) * 5); c.strokeText(this.sign, x, y); c.fillText(this.sign, x, y); c.globalAlpha = 1; }
  }
}
