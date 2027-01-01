/** The stickman's body: skeleton, springs, inverse kinematics, face and drawing. Knows nothing about the page or about moods. */
export type P = { x: number; y: number };
export const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export const smooth = (t: number) => { const k = clamp(t); return k * k * (3 - 2 * k); };

const HEAD = 13, NECK = 5, TORSO = 27, LEG = 19.5, ARM = 14.5;
/** Height of the hips when standing, and of the whole figure. */
export const STAND = 37, TALL = 95;
const INK = "#171815", PAPER = "#fbfaf7", RED = "#d34722", RED_DEEP = "#9c2f12";

/** One number on a spring. Everything that moves goes through these, so no pose ever snaps into the next. */
class Spring {
  v = 0;
  constructor(public x: number) {}
  to(target: number, dt: number, stiff: number, damp = 1) {
    const c = 2 * Math.sqrt(stiff) * damp;
    for (let left = dt; left > 0; left -= 1 / 120) { const h = Math.min(left, 1 / 120); this.v += ((target - this.x) * stiff - this.v * c) * h; this.x += this.v * h; }
    return this.x;
  }
}

/** Two bones from `a` towards `b`: gives the joint between them and where the end really lands. `bend` picks the side. */
export function reach(a: P, b: P, one: number, two: number, bend: number): [joint: P, end: P] {
  const dx = b.x - a.x, dy = b.y - a.y, far = Math.hypot(dx, dy) || .001, d = clamp(far, Math.abs(one - two) + .5, one + two - .05);
  const ux = dx / far, uy = dy / far, along = (one * one - two * two + d * d) / (2 * d), out = Math.sqrt(Math.max(0, one * one - along * along)) * bend;
  return [{ x: a.x + ux * along - uy * out, y: a.y + uy * along + ux * out }, { x: a.x + ux * d, y: a.y + uy * d }];
}

/** What the body is asked to do. Lengths are from the point on the ground under it, y upwards is negative; hands count from the shoulders. */
export type Pose = { hip: P; lean: number; turn: number; tilt: number; nod: number; hands: [P, P]; feet: [P, P] };
export type Face = { brow: number; skew: number; open: number; curve: number; mouth: number; happy: number; gaze: P };
export type Prop = "" | "book" | "pointer" | "envelope" | "wrench" | "bag" | "chai" | "laptop" | "lens" | "tape" | "brush" | "hammer" | "broom" | "camera" | "lantern" | "mic" | "phones" | "bowl" | "card" | "items" | "bow" | "gun";
export const rest = (): Pose => ({ hip: { x: 0, y: -STAND }, lean: 0, turn: 0, tilt: 0, nod: 0, hands: [{ x: -9, y: 25 }, { x: 9, y: 25 }], feet: [{ x: -6, y: 0 }, { x: 6, y: 0 }] });
export const calm = (): Face => ({ brow: 0, skew: 0, open: 1, curve: .25, mouth: 0, happy: 0, gaze: { x: 0, y: 0 } });

export class Body {
  readonly want = rest();
  readonly face = calm();
  /** Feet that stand on something come from the stepping code and are not sprung: a planted foot does not slide. */
  planted = true;
  prop: Prop = "";
  aim: P = { x: 20, y: -10 };
  /** Where things are after the last frame, from the ground point: used to grip, to hit-test and for tests. */
  readonly at = { head: { x: 0, y: -82 }, hands: [{ x: 0, y: 0 }, { x: 0, y: 0 }] as [P, P], feet: [{ x: 0, y: 0 }, { x: 0, y: 0 }] as [P, P], shoulder: { x: 0, y: -64 } };
  private readonly s = { hx: new Spring(0), hy: new Spring(-STAND), lean: new Spring(0), turn: new Spring(0), tilt: new Spring(0), nod: new Spring(0), hand: [0, 1].map(() => [new Spring(0), new Spring(25)]), foot: [0, 1].map(() => [new Spring(0), new Spring(0)]) };
  private readonly f = calm();
  private blink = 2;
  /** The head turns before the body does, and the two hairs follow the head. */
  private readonly lead = new Spring(0);
  private readonly hair = new Spring(0);
  private was = { x: 0, y: 0 };
  /** Runs with time: steam, flicker, typing light. */
  private clock = 0;
  /** Strength of a camera flash, 1 when it fires. */
  flash = 0;
  /** How far the string of the bow is drawn, 0 to 1, and whether an arrow lies on it. */
  pull = 0; nocked = false;
  hat = false;
  /** Thrust of the rocket boots, 0 to 1. */
  jets = 0;
  private scarf: (P & { px: number; py: number })[] = [];

  /** A push from outside, such as a landing: the knees take it. */
  drop(speed: number) { this.s.hy.v += speed; }

  step(dt: number, world: P) {
    const { s, want, f, face } = this, stiff = 190;
    s.hx.to(want.hip.x, dt, stiff); s.hy.to(want.hip.y, dt, 260, .62); s.lean.to(want.lean, dt, 120, .8); s.turn.to(want.turn, dt, 130); s.tilt.to(want.tilt, dt, 110, .7); s.nod.to(want.nod, dt, 110, .8);
    if (this.planted) s.hy.x = clamp(s.hy.x, want.hip.y - 14, want.hip.y + 20);
    want.hands.forEach((h, i) => { s.hand[i][0].to(h.x, dt, 170, .75); s.hand[i][1].to(h.y, dt, 170, .75); });
    want.feet.forEach((p, i) => { const [x, y] = s.foot[i]; if (this.planted) { x.x = p.x; y.x = p.y; x.v = y.v = 0; } else { x.to(p.x, dt, 150, .7); y.to(p.y, dt, 150, .7); } });
    const k = 1 - Math.exp(-dt * 11), quick = 1 - Math.exp(-dt * 20);
    for (const key of ["brow", "skew", "open", "curve", "mouth", "happy"] as const) f[key] = mix(f[key], face[key], k);
    f.gaze.x = mix(f.gaze.x, face.gaze.x, quick); f.gaze.y = mix(f.gaze.y, face.gaze.y, quick);
    if ((this.blink -= dt) < -.13) this.blink = Math.random() < .18 ? .12 : 1.6 + Math.random() * 3.6;
    this.clock += dt; this.flash = Math.max(0, this.flash - dt * 4);
    const turned = this.lead.x; this.lead.to(want.turn, dt, 300, .85); if (Math.abs(this.lead.x - turned) > dt * 2.4 && this.blink > .3) this.blink = .02;
    const hx = world.x + this.at.head.x, hy = world.y + this.at.head.y; this.hair.to(clamp((this.was.x - hx) / dt * .004 + (hy - this.was.y) / dt * .0025, -1.1, 1.1), dt, 160, .28); this.was = { x: hx, y: hy };
    // Scarf: a short chain with weight, in page coordinates, so it lags behind every move.
    const n = { x: world.x + this.at.shoulder.x, y: world.y + this.at.shoulder.y };
    if (!this.scarf.length || Math.hypot(this.scarf[0].x - n.x, this.scarf[0].y - n.y) > 90) this.scarf = Array.from({ length: 5 }, (_, i) => ({ x: n.x, y: n.y + i * 5, px: n.x, py: n.y + i * 5 }));
    this.scarf.forEach((p, i) => { if (!i) { p.x = n.x; p.y = n.y; return; } const vx = (p.x - p.px) * .93, vy = (p.y - p.py) * .93; p.px = p.x; p.py = p.y; p.x += vx - s.turn.x * 9 * dt; p.y += vy + 620 * dt * dt; });
    for (let pass = 0; pass < 3; pass++) for (let i = 1; i < 5; i++) { const a = this.scarf[i - 1], b = this.scarf[i], dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1, off = (d - 5.4) / d; b.x -= dx * off; b.y -= dy * off; }
  }

  draw(c: CanvasRenderingContext2D, world: P) {
    const { s } = this, turn = clamp(s.turn.x, -1, 1), side = turn < 0 ? -1 : 1, aside = Math.abs(turn), profile = smooth((aside - .1) / .3);
    // Knees and elbows slide from the front view to the side view; switching them would show as a jerk.
    const hip = { x: s.hx.x, y: s.hy.x }, up = { x: Math.sin(s.lean.x), y: -Math.cos(s.lean.x) };
    const chest = { x: hip.x + up.x * TORSO, y: hip.y + up.y * TORSO }, curve = { x: (hip.x + chest.x) / 2 - side * aside * 1.6, y: (hip.y + chest.y) / 2 };
    const way = s.lean.x + s.tilt.x, head = { x: chest.x + Math.sin(way) * (NECK + HEAD) + turn * 2, y: chest.y - Math.cos(way) * (NECK + HEAD) };
    const legs = s.foot.map(([x, y], i) => { const from = { x: hip.x + (i ? 1 : -1) * 3 * (1 - aside), y: hip.y }, bend = mix(i ? -1 : 1, -side, profile); return [from, ...reach(from, { x: x.x, y: y.x }, LEG, LEG, bend)] as P[]; });
    const arms = s.hand.map(([x, y], i) => { const from = { x: chest.x + (i ? 1 : -1) * 4.5 * (1 - aside * .6), y: chest.y + 3 }, bend = mix(i ? -1 : 1, side, profile); return [from, ...reach(from, { x: from.x + x.x, y: from.y + y.x }, ARM, ARM, bend)] as P[]; });
    Object.assign(this.at.head, head); this.at.shoulder.x = chest.x; this.at.shoulder.y = chest.y;
    [0, 1].forEach((i) => { Object.assign(this.at.hands[i], arms[i][2]); Object.assign(this.at.feet[i], legs[i][2]); });

    c.lineCap = c.lineJoin = "round"; if (this.jets > .02) this.flames(c, legs.map((leg) => leg[2]));
    const line = (points: P[], w: number, color: string) => { c.lineWidth = w; c.strokeStyle = color; c.beginPath(); c.moveTo(points[0].x, points[0].y); if (points.length === 3) { c.lineTo(points[1].x, points[1].y); c.lineTo(points[2].x, points[2].y); } else for (const p of points.slice(1)) c.lineTo(p.x, p.y); c.stroke(); };
    const shoes = legs.map(([, knee, foot], i) => { const toe = aside > .25 ? side * 6 : i ? 4 : -4, lift = clamp((foot.x - knee.x) * side * .03, -.5, .5); return [foot, { x: foot.x + toe, y: foot.y - lift * 2 }]; });
    const scarf = this.scarf.map((p) => ({ x: p.x - world.x, y: p.y - world.y })), far = side > 0 ? 0 : 1;
    // A paper edge around everything keeps him readable on dark sections and pictures.
    for (const limb of [...legs, ...arms, [hip, curve, chest]]) line(limb, 10.5, PAPER);
    for (const shoe of shoes) line(shoe, 11, PAPER);
    c.fillStyle = PAPER; c.beginPath(); c.arc(head.x, head.y, HEAD + 3.6, 0, 7); c.fill();

    line(arms[far], 4.6, INK);
    line(legs[far], 5, INK); line(shoes[far], 5.6, INK);
    if (this.prop !== "bag") this.bag(c, { x: chest.x - side * aside * 8, y: chest.y + 13 }, s.lean.x, aside);
    line([hip, curve, chest, { x: mix(chest.x, head.x, .5), y: mix(chest.y, head.y, .5) }], 5.2, INK);
    line(legs[1 - far], 5, INK); line(shoes[1 - far], 5.6, INK);
    if (scarf.length) { c.lineWidth = 6; c.strokeStyle = RED_DEEP; c.beginPath(); c.moveTo(scarf[0].x, scarf[0].y - 1); for (const p of scarf) c.lineTo(p.x, p.y); c.stroke(); }
    line([{ x: chest.x - 5, y: chest.y - 1 }, { x: chest.x + 5, y: chest.y - 1 }], 6.4, RED);
    this.look(c, head, way, clamp(this.lead.x, -1, 1));
    this.hold(c, arms, chest, side);
    line(arms[1 - far], 4.6, INK);
    if (["book", "camera", "laptop", "bowl"].includes(this.prop)) line(arms[far], 4.6, INK);
  }

  private look(c: CanvasRenderingContext2D, head: P, angle: number, turn: number) {
    const f = this.f, nod = this.s.nod.x * 4, shut = this.blink < 0 ? .08 : 1, open = clamp(f.open * shut, .06, 1.35);
    c.save(); c.translate(head.x, head.y); c.rotate(angle * .8);
    for (const [w, color] of [[6.5, PAPER], [2.4, INK]] as const) { c.lineWidth = w; c.strokeStyle = color; c.beginPath(); for (const k of [-1, 1]) { const lean = this.hair.x * 8 + k * 2.6 - turn * 2; c.moveTo(k * 1.4 - turn, -HEAD + 1); c.quadraticCurveTo(k * 1.6 - turn, -HEAD - 4, lean, -HEAD - 7 + k * .8); } c.stroke(); }
    c.fillStyle = PAPER; c.strokeStyle = INK; c.lineWidth = 3.6; c.beginPath(); c.arc(0, 0, HEAD, 0, 7); c.fill(); c.stroke();
    c.beginPath(); c.arc(0, 0, HEAD - 1.5, 0, 7); c.clip();
    for (const k of [-1, 1]) {
      const x = turn * 5.6 + k * 5 * (1 - Math.abs(turn) * .22), y = -1.5 + nod;
      if (f.happy > .6 && f.open > .5) { c.lineWidth = 2; c.beginPath(); c.arc(x, y + 1.6, 3, Math.PI * 1.12, Math.PI * 1.88); c.stroke(); }
      else {
        c.lineWidth = 1.3; c.fillStyle = "#fff"; c.beginPath(); c.ellipse(x, y, 3.9, 4.5 * open, 0, 0, 7); c.fill(); c.stroke();
        if (open > .25) { c.save(); c.clip(); c.fillStyle = INK; c.beginPath(); c.arc(x + f.gaze.x * 2, y + f.gaze.y * 2.3, 2.1, 0, 7); c.fill(); c.restore(); }
      }
      c.lineWidth = 2; c.beginPath(); const by = y - 7.4 - f.brow * 2.4 - (k > 0 ? f.skew * 2 : 0), slope = f.brow < 0 ? -f.brow * 2.2 : 0; c.moveTo(x - 3 * k, by + slope); c.lineTo(x + 3 * k, by - slope * .4); c.stroke();
    }
    const mx = turn * 6.4, my = 6 + nod;
    c.lineWidth = 1.9; c.beginPath();
    if (f.mouth > .12) { c.ellipse(mx, my + .6, 2.6 + f.curve, .8 + f.mouth * 3.2, 0, 0, 7); c.fillStyle = INK; c.fill(); } else { c.moveTo(mx - 3.8, my - f.curve * 1.2); c.quadraticCurveTo(mx, my + f.curve * 4.2, mx + 3.8, my - f.curve * 1.2); c.stroke(); }
    c.restore();
    if (this.hat) {
      c.save(); c.translate(head.x, head.y); c.rotate(angle * .8 + .04); const x = -turn * 1.5, y = -HEAD + 3 + nod * .4;
      const shape = () => { c.beginPath(); c.moveTo(x - 23, y - 5); c.quadraticCurveTo(x - 15, y + 3, x, y + 2); c.quadraticCurveTo(x + 15, y + 3, x + 23, y - 5); c.quadraticCurveTo(x + 14, y - 1, x + 11, y - 3); c.lineTo(x + 8.5, y - 15); c.quadraticCurveTo(x + 4, y - 18, x, y - 14); c.quadraticCurveTo(x - 4, y - 18, x - 8.5, y - 15); c.lineTo(x - 11, y - 3); c.quadraticCurveTo(x - 14, y - 1, x - 23, y - 5); c.closePath(); };
      shape(); c.lineWidth = 6.5; c.strokeStyle = PAPER; c.stroke(); c.fillStyle = "#a8692f"; c.fill(); c.lineWidth = 2; c.strokeStyle = INK; c.stroke();
      c.lineWidth = 2.6; c.strokeStyle = RED_DEEP; c.beginPath(); c.moveTo(x - 10, y - 5); c.quadraticCurveTo(x, y - 2.5, x + 10, y - 5); c.stroke(); c.restore();
    }
    if (this.prop === "phones") {
      c.save(); c.translate(head.x, head.y); c.rotate(angle * .8); for (const [w, color] of [[7, PAPER], [3.2, INK]] as const) { c.lineWidth = w; c.strokeStyle = color; c.beginPath(); c.arc(-turn * 1.5, -1, HEAD + 2.5, Math.PI, 0); c.stroke(); }
      for (const k of [-1, 1]) { c.fillStyle = RED; c.strokeStyle = INK; c.lineWidth = 2; c.beginPath(); c.ellipse(k * (HEAD + 1.5) - turn * 1.5, 1, 4, 6.5, 0, 0, 7); c.fill(); c.stroke(); } c.restore();
    }
  }

  /** Fire under both boots: three tongues that flicker, the inner one brightest. */
  private flames(c: CanvasRenderingContext2D, feet: P[]) {
    for (const { x, y } of feet) for (const [wide, long, color] of [[6, 30, RED], [4.2, 21, "#f59b2f"], [2.3, 12, "#ffe9a8"]] as const) {
      const tip = long * this.jets * (.82 + Math.sin(this.clock * 47 + x) * .18); c.fillStyle = color; c.beginPath(); c.moveTo(x - wide, y + 2); c.quadraticCurveTo(x - wide * .7, y + tip * .6, x + Math.sin(this.clock * 31 + y) * 2, y + 3 + tip); c.quadraticCurveTo(x + wide * .7, y + tip * .6, x + wide, y + 2); c.closePath(); c.fill();
    }
  }

  private bag(c: CanvasRenderingContext2D, at: P, lean: number, aside: number) {
    c.save(); c.translate(at.x, at.y); c.rotate(lean); const w = mix(16, 13, aside);
    c.lineWidth = 7; c.strokeStyle = PAPER; c.beginPath(); if (c.roundRect) c.roundRect(-w / 2, -10, w, 21, 5); else c.rect(-w / 2, -10, w, 21); c.stroke();
    c.fillStyle = RED; c.fill(); c.lineWidth = 2; c.strokeStyle = INK; c.stroke(); c.beginPath(); c.moveTo(-w / 2, -2); c.lineTo(w / 2, -2); c.stroke(); c.restore();
  }

  private hold(c: CanvasRenderingContext2D, arms: P[][], chest: P, side: number) {
    const [l, r] = [arms[0][2], arms[1][2]], near = side > 0 ? r : l, mid = { x: (l.x + r.x) / 2, y: (l.y + r.y) / 2 };
    c.save(); c.lineWidth = 2; c.strokeStyle = INK;
    if (this.prop === "book") {
      c.translate(mid.x, mid.y - 2);
      for (const k of [-1, 1]) { c.fillStyle = k > 0 ? "#07553d" : "#0a6b4d"; c.beginPath(); c.moveTo(0, 2); c.lineTo(k * 13, -2); c.lineTo(k * 13, 12); c.lineTo(0, 16); c.closePath(); c.fill(); c.stroke(); }
      c.fillStyle = PAPER; c.beginPath(); c.moveTo(0, 2); c.lineTo(-11, -4); c.lineTo(0, -1); c.lineTo(11, -4); c.closePath(); c.fill(); c.stroke();
    } else if (this.prop === "pointer") {
      const d = Math.hypot(this.aim.x - near.x, this.aim.y - near.y) || 1, tip = { x: near.x + (this.aim.x - near.x) / d * 38, y: near.y + (this.aim.y - near.y) / d * 38 };
      for (const [w, color] of [[6.5, PAPER], [2.8, INK]] as const) { c.lineWidth = w; c.strokeStyle = color; c.beginPath(); c.moveTo(near.x, near.y); c.lineTo(tip.x, tip.y); c.stroke(); }
      c.fillStyle = RED; c.beginPath(); c.arc(tip.x, tip.y, 3, 0, 7); c.fill();
    } else if (this.prop === "envelope") {
      c.translate(near.x + side * 5, near.y - 4); c.rotate(side * -.12); c.fillStyle = "#fff"; c.beginPath(); c.rect(-13, -9, 26, 18); c.fill(); c.stroke(); c.beginPath(); c.moveTo(-13, -9); c.lineTo(0, 2); c.lineTo(13, -9); c.stroke(); c.fillStyle = RED; c.beginPath(); c.arc(0, 2, 2.6, 0, 7); c.fill();
    } else if (this.prop === "wrench") {
      c.translate(near.x, near.y); c.rotate(side * -.5); for (const [w, color] of [[8, PAPER], [4, "#6b7075"]] as const) { c.lineWidth = w; c.strokeStyle = color; c.beginPath(); c.moveTo(0, 4); c.lineTo(0, -12); c.stroke(); c.beginPath(); c.arc(0, -16, 4, 2.2, 7.2); c.stroke(); }
    } else if (this.prop === "chai") {
      c.translate(near.x + side * 3, near.y - 5); c.beginPath(); c.moveTo(-5, -7); c.lineTo(5, -7); c.lineTo(3.8, 6); c.lineTo(-3.8, 6); c.closePath(); c.fillStyle = PAPER; c.lineWidth = 5; c.strokeStyle = PAPER; c.stroke(); c.fill(); c.lineWidth = 1.6; c.strokeStyle = INK;
      c.save(); c.clip(); c.fillStyle = "#b8763a"; c.fillRect(-6, -4, 12, 12); c.restore(); c.stroke();
      c.strokeStyle = "#a59c8d"; c.lineWidth = 1.5; for (const k of [-2, 2]) { c.beginPath(); for (let y = 0; y <= 10; y += 2) c.lineTo(k + Math.sin(this.clock * 4 + y * .6 + k) * 1.5, -10 - y); c.globalAlpha = .7; c.stroke(); } c.globalAlpha = 1;
    } else if (this.prop === "laptop") {
      c.translate(mid.x + side * 3, mid.y + 1); c.scale(1.25, 1.25); c.lineWidth = 1.8; c.fillStyle = "#c9ccc8"; c.beginPath(); c.roundRect?.(-11, 0, 22, 4, 1.5); c.fill(); c.stroke(); c.fillStyle = "#2b3034"; c.beginPath(); c.moveTo(side * 9, 0); c.lineTo(side * 15, -15); c.lineTo(side * 18, -15); c.lineTo(side * 12, 1); c.closePath(); c.fill(); c.stroke();
      c.globalAlpha = .28 + Math.sin(this.clock * 9) * .05; c.fillStyle = "#8fd0f0"; c.beginPath(); c.moveTo(side * 9, -1); c.lineTo(side * 14, -14); c.lineTo(-side * 8, -24); c.lineTo(-side * 6, -4); c.closePath(); c.fill(); c.globalAlpha = 1;
    } else if (this.prop === "lens") {
      const o = { x: near.x + side * 9, y: near.y - 1 }; for (const [w, color] of [[7, PAPER], [3, INK]] as const) { c.lineWidth = w; c.strokeStyle = color; c.beginPath(); c.moveTo(near.x, near.y); c.lineTo(o.x, o.y); c.stroke(); c.beginPath(); c.arc(o.x + side * 7, o.y, 8, 0, 7); c.stroke(); }
      c.fillStyle = "rgb(160 210 235 / .45)"; c.beginPath(); c.arc(o.x + side * 7, o.y, 7, 0, 7); c.fill(); c.lineWidth = 1.6; c.strokeStyle = "#fff"; c.beginPath(); c.arc(o.x + side * 7, o.y, 4.6, 3.5, 4.7); c.stroke();
    } else if (this.prop === "tape") {
      c.lineWidth = 5; c.strokeStyle = INK; c.beginPath(); c.moveTo(near.x, near.y); c.lineTo(this.aim.x, this.aim.y); c.stroke(); c.lineWidth = 3.4; c.strokeStyle = "#f2c230"; c.stroke();
      c.lineWidth = 2; c.strokeStyle = INK; c.fillStyle = "#f2c230"; c.beginPath(); c.arc(near.x, near.y - 1, 6, 0, 7); c.fill(); c.stroke(); c.fillStyle = INK; c.beginPath(); c.arc(near.x, near.y - 1, 2, 0, 7); c.fill();
    } else if (this.prop === "brush" || this.prop === "broom" || this.prop === "hammer") {
      const d = Math.hypot(this.aim.x - near.x, this.aim.y - near.y) || 1, ux = (this.aim.x - near.x) / d, uy = (this.aim.y - near.y) / d, long = this.prop === "broom" ? 30 : this.prop === "hammer" ? 15 : 13, back = this.prop === "broom" ? 20 : 4, tip = { x: near.x + ux * long, y: near.y + uy * long };
      for (const [w, color] of [[7, PAPER], [3, "#8a6a3d"]] as const) { c.lineWidth = w; c.strokeStyle = color; c.beginPath(); c.moveTo(near.x - ux * back, near.y - uy * back); c.lineTo(tip.x, tip.y); c.stroke(); }
      c.translate(tip.x, tip.y); c.rotate(Math.atan2(uy, ux)); c.lineWidth = 1.8; c.strokeStyle = INK; c.beginPath();
      if (this.prop === "hammer") { c.fillStyle = "#6b7075"; c.rect(-4, -11, 9, 22); } else if (this.prop === "brush") { c.fillStyle = RED; c.moveTo(-1, -3.5); c.lineTo(8, -3); c.lineTo(11, 0); c.lineTo(8, 3); c.lineTo(-1, 3.5); c.closePath(); } else { c.fillStyle = "#d9b25f"; c.moveTo(-3, -3); c.lineTo(10, -8); c.lineTo(10, 8); c.lineTo(-3, 3); c.closePath(); }
      c.fill(); c.stroke();
    } else if (this.prop === "bow") {
      const far = side > 0 ? l : r, a = Math.atan2(this.aim.y - near.y, this.aim.x - near.x); c.translate(near.x, near.y); c.rotate(a);
      const dx = far.x - near.x, dy = far.y - near.y, string = this.pull > .05 ? { x: dx * Math.cos(a) + dy * Math.sin(a), y: -dx * Math.sin(a) + dy * Math.cos(a) } : { x: -9, y: 0 }, bend = 7 + this.pull * 5, tip = 25 - this.pull * 2;
      c.lineWidth = 1.4; c.strokeStyle = INK; c.beginPath(); c.moveTo(-bend, -tip); c.lineTo(string.x, string.y); c.lineTo(-bend, tip); c.stroke();
      for (const [w, color] of [[7.5, PAPER], [3.6, "#8a4a14"]] as const) { c.lineWidth = w; c.strokeStyle = color; c.beginPath(); c.moveTo(-bend, -tip); c.quadraticCurveTo(6 + bend * .5, 0, -bend, tip); c.stroke(); }
      if (this.nocked) { for (const [w, color] of [[5, PAPER], [2.2, INK]] as const) { c.lineWidth = w; c.strokeStyle = color; c.beginPath(); c.moveTo(string.x, string.y); c.lineTo(string.x + 32, string.y * .1); c.stroke(); } c.fillStyle = RED; c.fillRect(string.x - 1, string.y - 2.5, 7, 5); c.fillStyle = INK; c.beginPath(); c.moveTo(string.x + 38, 0); c.lineTo(string.x + 31, -3.6); c.lineTo(string.x + 31, 3.6); c.fill(); }
    } else if (this.prop === "gun") {
      // A toy: bright orange, and it shoots corks.
      const a = Math.atan2(this.aim.y - near.y, this.aim.x - near.x); c.translate(near.x, near.y); c.rotate(a); if (Math.abs(a) > Math.PI / 2) c.scale(1, -1);
      const shape = () => { c.beginPath(); c.moveTo(-4, -6); c.lineTo(17, -6); c.lineTo(17, -1); c.lineTo(6, -1); c.lineTo(4, 3); c.lineTo(1, 3); c.lineTo(-2, 9); c.lineTo(-7, 8); c.closePath(); };
      shape(); c.lineWidth = 5; c.strokeStyle = PAPER; c.stroke(); c.fillStyle = "#f08a24"; c.fill(); c.lineWidth = 1.8; c.strokeStyle = INK; c.stroke(); c.fillStyle = "#8a6a3d"; c.fillRect(17, -5.5, 3, 4);
      if (this.flash > 0) { c.globalAlpha = this.flash; c.fillStyle = "#fff3c4"; c.strokeStyle = INK; c.lineWidth = 1.5; c.beginPath(); for (let i = 0; i < 12; i++) { const b = i / 12 * Math.PI * 2, q = i % 2 ? 4 : 11; c.lineTo(27 + Math.cos(b) * q, -3.5 + Math.sin(b) * q); } c.closePath(); c.fill(); c.stroke(); c.globalAlpha = 1; }
    } else if (this.prop === "camera") {
      c.translate(mid.x, mid.y + 2); c.fillStyle = "#2b3034"; c.strokeStyle = PAPER; c.lineWidth = 5; c.beginPath(); c.rect(-10, -7, 20, 14); c.stroke(); c.fill(); c.fillStyle = RED; c.fillRect(4, -10, 5, 3); c.lineWidth = 2; c.strokeStyle = "#c9ccc8"; c.fillStyle = "#7fb4cf"; c.beginPath(); c.arc(0, 0, 4.6, 0, 7); c.fill(); c.stroke();
      if (this.flash > 0) { c.globalAlpha = this.flash; c.fillStyle = "#fff"; c.beginPath(); for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2, q = i % 2 ? 9 : 34; c.lineTo(6 + Math.cos(a) * q, -9 + Math.sin(a) * q); } c.fill(); c.globalAlpha = 1; }
    } else if (this.prop === "mic") {
      c.translate(near.x, near.y); c.rotate(-side * .45); for (const [w, color] of [[8, PAPER], [4, INK]] as const) { c.lineWidth = w; c.strokeStyle = color; c.beginPath(); c.moveTo(0, 6); c.lineTo(0, -7); c.stroke(); } c.fillStyle = "#c9ccc8"; c.strokeStyle = INK; c.lineWidth = 2; c.beginPath(); c.arc(0, -11, 5.4, 0, 7); c.fill(); c.stroke();
    } else if (this.prop === "bowl") {
      // Same bowl, another colour for each brand.
      c.translate(mid.x, mid.y - 3); c.fillStyle = ["#07553d", RED, "#e0a92e", "#2f6f93"][Math.floor(this.clock * 1.4) % 4]; c.strokeStyle = PAPER; c.lineWidth = 6; c.beginPath(); c.moveTo(-13, -3); c.lineTo(13, -3); c.quadraticCurveTo(11, 9, 0, 9); c.quadraticCurveTo(-11, 9, -13, -3); c.closePath(); c.stroke(); c.fill(); c.strokeStyle = INK; c.lineWidth = 2; c.stroke();
      c.fillStyle = "#7fae5a"; for (const x of [-7, 0, 7]) { c.beginPath(); c.arc(x, -5, 4, Math.PI, 0); c.fill(); c.stroke(); }
    } else if (this.prop === "card") {
      c.translate(near.x + side * 6, near.y - 6); c.rotate(side * .08); c.fillStyle = "#fff"; c.strokeStyle = PAPER; c.lineWidth = 5; c.beginPath(); c.rect(-10, -13, 20, 26); c.stroke(); c.fill(); c.strokeStyle = INK; c.lineWidth = 2; c.stroke(); c.fillStyle = RED; c.fillRect(-6, -9, 12, 9); c.lineWidth = 1.6; c.beginPath(); c.moveTo(-6, 4); c.lineTo(6, 4); c.moveTo(-6, 8); c.lineTo(3, 8); c.stroke();
    } else if (this.prop === "items") {
      for (let i = 0; i < 4; i++) { const t = (this.clock * .62 + i / 4) % 1, x = mix(l.x, r.x, t), y = mix(l.y, r.y, t) - 9 - Math.sin(t * Math.PI) * 52; c.save(); c.translate(x, y); c.rotate(this.clock * 3 + i); c.fillStyle = [RED, "#07553d", "#e0a92e", "#2f6f93"][i]; c.strokeStyle = PAPER; c.lineWidth = 5; c.beginPath(); if (i % 2) c.arc(0, 0, 5.5, 0, 7); else c.rect(-5, -5, 10, 10); c.stroke(); c.fill(); c.strokeStyle = INK; c.lineWidth = 1.8; c.stroke(); c.restore(); }
    } else if (this.prop === "lantern") {
      const x = near.x + side * 2, y = near.y + 11, glow = c.createRadialGradient(x, y, 2, x, y, 46 + Math.sin(this.clock * 7) * 2); glow.addColorStop(0, "rgb(255 205 120 / .6)"); glow.addColorStop(1, "rgb(255 190 90 / 0)"); c.fillStyle = glow; c.beginPath(); c.arc(x, y, 50, 0, 7); c.fill();
      c.lineWidth = 1.8; c.strokeStyle = PAPER; c.beginPath(); c.arc(x, y - 7, 5, Math.PI, 0); c.stroke(); c.fillStyle = "#ffd98a"; c.beginPath(); c.rect(x - 5, y - 6, 10, 12); c.fill(); c.strokeStyle = INK; c.stroke();
    } else if (this.prop === "bag") { c.restore(); this.bag(c, { x: chest.x + side * 13, y: Math.min(-11, mid.y + 6) }, 0, 0); return; }
    c.restore();
  }
}
