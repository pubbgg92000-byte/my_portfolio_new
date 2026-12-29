/** The mansion shell seen from outside: plinth, facade with arched windows, portico, pediment, cornice, balustrades and dome. */
import { type BufferGeometry, CylinderGeometry, LatheGeometry, Path, Shape, Uint32BufferAttribute, Vector2 } from "three";
import { Builder } from "./mansion-build";
import { addRail, ROTUNDA_DOME } from "./mansion-room-geo";
import { RAILS, TOWERS, WALLS, wallSpans, type WallSeg } from "./mansion-derive";
import { PAVILION } from "./gate-place";
import { GATE, LOGGIA, PLINTH, PORTICO, STEP_RISERS, STEPS, stepTop } from "./layout";
import { nameLetters } from "./name-letters";
import { ROOF } from "./mansion-derive";
import { FLOOR_BASE, STOREY, floorY } from "./mansion-rooms";

const STONE = "#f4ecd9", STONE2 = "#e6dcc3", GREEN = "#1f5a4d", GOLD = "#d9b46a", TOP = floorY(2) + STOREY;
const X0 = -48.4, X1 = 48.4, Z0 = -50.4, Z1 = -5.6;

/** `light` spaces out and simplifies the small stonework, for phones. */
export function buildExterior(light = false): Record<string, BufferGeometry> {
  const B = new Builder();

  /* plinth and steps */
  const P = FLOOR_BASE, F = STEPS.front;
  B.box("stone", 0, (P - .1) / 2, -26, 100, P - .1, 56, STONE2, 4); // under everything
  B.slab("marble", -50, -54, 50, 2, P, true, "#e9e0cc", 3);
  // The building footprint sits a hair lower so room floors never fight with it.
  B.box("stone", 0, P - .05, -28, 96.8, 0.1, 44.8, STONE2, 4);
  // Rusticated courses and a moulding round the base.
  for (const y of [P * .25, P * .5, P * .75]) for (const [x, z, w, d] of [[0, 2.02, 100.1, .04], [0, -54.02, 100.1, .04], [50.02, -26, .04, 56.1], [-50.02, -26, .04, 56.1]] as const) B.box("stone", x, y, z, w, .05, d, "#c9bda0");
  // A stone rail round the edge, open where the steps arrive.
  const rail = (x0: number, z0: number, x1: number, z1: number) => {
    const alongX = z0 === z1, len = alongX ? x1 - x0 : z1 - z0, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    B.box("stone", cx, P + .1, cz, alongX ? len : .5, .2, alongX ? .5 : len, STONE, 3);
    B.box("stone", cx, P + 1.02, cz, alongX ? len : .5, .16, alongX ? .5 : len, STONE, 3);
    const n = Math.floor(len / (light ? 2.2 : .62));
    for (let i = 0; i < n; i++) { const t = (i + .5) / n * len; B.column("stone", alongX ? x0 + t : cx, P + .2, alongX ? cz : z0 + t, .1, .75, STONE, light ? 4 : 6, .07); }
    for (const t of [0, len]) B.box("stone", alongX ? x0 + t : cx, P + .6, alongX ? cz : z0 + t, .7, 1.2, .7, STONE2);
  };
  rail(50, -54, 50, 2); rail(-50, -54, -50, STEPS.west.at - STEPS.west.half); rail(-50, STEPS.west.at + STEPS.west.half, -50, 2);
  for (const side of [-1, 1]) {
    const run = (z: number, half: number) => rail(Math.min(side * half, side * 50), z, Math.max(side * half, side * 50), z);
    run(2, F.half + 1.4); run(-54, STEPS.back.half);
  }
  const RISERS = STEP_RISERS;
  const steps = (centre: number, width: number, run: number, dir: "s" | "n" | "w") => {
    for (let i = 0; i < RISERS; i++) {
      const h = stepTop(i), d = run / RISERS, out = (i + .5) * d;
      if (dir === "s") B.box("stone", centre, h / 2, PLINTH.maxZ + out, width, h, d, "#fffaf0", 3);
      else if (dir === "n") B.box("stone", centre, h / 2, PLINTH.minZ - out, width, h, d, "#fffaf0", 3);
      else B.box("stone", PLINTH.minX - out, h / 2, centre, d, h, width, "#fffaf0", 3);
      // The red carpet runs up the middle of the front steps to the doors.
      if (dir === "s") { B.box("velvet", 0, h + .012, PLINTH.maxZ + out, 5.2, .024, d, "#9c1c2c"); B.box("velvet", 0, h - P / RISERS / 2 + .01, PLINTH.maxZ + out + d / 2 + .012, 5.2, P / RISERS, .024, "#7d1422"); B.box("gold", 0, h + .035, PLINTH.maxZ + out - d / 2 + .03, 5.3, .035, .035, GOLD); }
    }
  };
  // The last half step up to the plinth, under the carpet.
  B.box("velvet", 0, P - P / RISERS / 4 + .012, PLINTH.maxZ + .012, 5.2, P / RISERS / 2 + .024, .024, "#7d1422");
  steps(0, F.half * 2, F.run, "s"); steps(0, STEPS.back.half * 2, STEPS.back.run, "n"); steps(STEPS.west.at, STEPS.west.half * 2, STEPS.west.run, "w");
  B.box("velvet", 0, P + .02, -2.4, 5.2, .024, 8.8, "#9c1c2c");
  for (const x of [-2.5, 2.5]) B.box("gold", x, P + .034, -2.4, .07, .01, 8.8, GOLD);
  // Walls beside the front steps, stepping down to big urns and lamps.
  for (const side of [-1, 1]) {
    const x = side * (F.half + .7);
    for (const [from, to, y] of [[0, .36, P + .55], [.36, .7, P * .72 + .5], [.7, 1, P * .4 + .5]] as const) {
      const z = PLINTH.maxZ + F.run * (from + to) / 2, d = F.run * (to - from);
      B.box("stone", x, y / 2, z, 1.4, y, d, STONE, 3); B.box("stone", x, y + .08, z, 1.62, .16, d + .16, STONE2);
    }
    const foot = P * .4 + .66, end = PLINTH.maxZ + F.run * .85;
    B.geometry("stone", new LatheGeometry([[.42, 0], [.42, .12], [.16, .28], [.2, .5], [.62, .95], [.78, 1.5], [.92, 1.62], [.7, 1.62]].map(([r, y]) => new Vector2(r, y)), light ? 10 : 18).translate(x, foot, end), STONE);
    B.dome("green", x, end, foot + 1.5, .78, .62, "#3f7a45", 10, 4);
    const top = P + .63, lz = PLINTH.maxZ + F.run * .18;
    B.column("green", x, top, lz, .16, .5, "#23302c", 10, .1); B.column("green", x, top + .5, lz, .07, 2, "#23302c", 8);
    for (const [ox, oy] of [[0, 2.75], [-.5, 2.3], [.5, 2.3]]) { B.dome("lamp", x + ox, lz, top + oy, .2, .22, "#ffe0a4", 10, 4); B.column("lamp", x + ox, top + oy - .2, lz, .1, .2, "#ffe0a4", 8, .2); if (ox) B.box("green", x + ox / 2, top + oy - .16, lz, .5, .06, .06, "#23302c"); }
    // Rope posts along the carpet.
    for (let i = 0; i < 4; i++) {
      const px = side * 3.2, pz = 1.6 - i * 2;
      B.column("gold", px, P, pz, .19, .05, GOLD, 12); B.column("gold", px, P + .05, pz, .035, .95, GOLD, 8); B.dome("gold", px, pz, P + 1, .07, .07, GOLD, 8, 3);
      if (i) for (let k = 0; k < 6; k++) { const at = (t: number) => P + .92 - Math.sin(t / 6 * Math.PI) * .26; B.bar("velvet", [px, at(k), pz + 2 - k / 3], [px, at(k + 1), pz + 2 - (k + 1) / 3], .05, .05, "#8d1a2b"); }
    }
  }

  /* facade walls, window frames, glass and interior cards */
  const round = light ? 8 : 14;
  const sillAt = (s: (typeof WALLS)[number], c: number, y: number, depth: number, w: number, h: number, color: string) => {
    const o = s.outward * (s.t / 2 + depth / 2);
    if (s.axis === "x") B.box("stone", c, y, s.line + o, w, h, depth, color, 2, s.outward > 0 ? "-z" : "+z");
    else B.box("stone", s.line + o, y, c, depth, h, w, color, 2, s.outward > 0 ? "-x" : "+x");
  };
  for (const s of WALLS) {
    if (!s.exterior) continue;
    const y0 = floorY(s.floor);
    const out = s.outward;
    // Along the front, bays with work on the inside get a window that only shows from outside.
    const front = s.axis === "x" && out > 0;
    const bays = front ? [...s.windows, ...s.blind.map((c) => ({ c, w: s.floor ? 2.4 : 3.4, bottom: s.floor ? 1.1 : .12, h: s.floor ? 4.6 : 6.3, arch: s.floor < 2, kind: "window" as const, blind: true }))] : s.windows;
    /** The stretches of a-b that no window crosses at height y, leaving room for the surrounds. */
    const between = (a: number, b: number, y: number) => {
      const spans: [number, number][] = [];
      let from = a;
      for (const w of [...bays].sort((p, q) => p.c - q.c)) {
        if (w.c < a || w.c > b || y < w.bottom - .1 || y > w.bottom + w.h + .4) continue;
        if (w.c - w.w / 2 - .38 > from) spans.push([from, w.c - w.w / 2 - .38]);
        from = w.c + w.w / 2 + .38;
      }
      if (b > from) spans.push([from, b]);
      return spans;
    };
    B.wallFace("stone", s, y0, out * (s.t / 2), out, STOREY, STONE, 3);
    B.reveals("stone", s, y0, STONE);
    // Floor-line string course and a plinth band under the windows.
    for (const [a, b] of wallSpans(s)) {
      sillAt(s, (a + b) / 2, y0 + 0.15, 0.2, b - a, 0.3, STONE2);
      if (s.floor === 0) {
        for (const [lo, hi] of between(a, b, .7)) sillAt(s, (lo + hi) / 2, y0 + 0.5, 0.1, hi - lo, 1.0, "#e9dfc8");
        // Cut-stone courses give the ground floor its weight.
        for (let y = 1.75; y < STOREY - .4; y += light ? 1.64 : .82) for (const [lo, hi] of between(a, b, y)) sillAt(s, (lo + hi) / 2, y0 + y, 0.035, hi - lo, 0.05, "#cfc3a6");
      }
    }
    // Pilasters between bays.
    const centres = bays.map((w) => w.c).sort((p, q) => p - q);
    const marks = [s.a + 0.3, ...centres.slice(0, -1).map((c, i) => (c + centres[i + 1]) / 2), s.b - 0.3];
    if (centres.length > 1) for (const c of marks) if (s.doors.every((d) => Math.abs(c - d.c) > d.w / 2 + 0.8)) {
      if (s.floor === 0) { sillAt(s, c, y0 + STOREY / 2, 0.2, 0.9, STOREY, STONE); continue; }
      // Tall pilasters run through the two upper floors, with a base and a capital.
      sillAt(s, c, y0 + STOREY / 2, 0.3, 0.8, STOREY, "#fbf5e6");
      if (s.floor === 1) sillAt(s, c, y0 + .45, 0.4, 1.05, .9, STONE2);
      else { sillAt(s, c, y0 + STOREY - .55, 0.42, 1.05, .5, STONE2); sillAt(s, c, y0 + STOREY - .95, 0.36, .9, .12, GOLD); }
    }
    // Bays with work on the inside get a niche with an urn, so no stretch of wall is blank.
    if (!front) for (const c of s.blind) {
      const o = { c, w: 2.2, bottom: 1.1, h: 4.6, arch: true, kind: "window" as const }, off = out * (s.t / 2 + .012);
      B.pane("stone", s, y0, o, off, out, "#b9ad92");
      B.archStrip("stone", s, y0, o, off + out * .02, out, .36, STONE);
      sillAt(s, c, y0 + .98, .5, 3, .24, STONE);
      const at = s.line + out * (s.t / 2 + .3), [ux, uz] = s.axis === "x" ? [c, at] : [at, c];
      if (!light) B.geometry("stone", new LatheGeometry([[.24, 0], [.24, .1], [.1, .24], [.12, .42], [.36, .85], [.42, 1.25], [.3, 1.5], [.34, 1.62], [0, 1.9]].map(([r, y]) => new Vector2(r, y)), 12).translate(ux, y0 + 1.1, uz), "#fbf5e6");
    }
    for (const w of bays) {
      const blind = "blind" in w, face = (depth: number) => out * (s.t / 2 + (blind ? .06 : depth));
      // Hoods over the first-floor windows, pointed and flat in turn, with a small balcony under each on the front and back.
      if (s.floor === 1) {
        const y = y0 + w.bottom + w.h + .62, pointed = Math.round(w.c / 6) % 2 === 0;
        sillAt(s, w.c, y, .5, w.w + 1.5, .2, STONE); sillAt(s, w.c, y - .2, .3, w.w + 1.1, .22, STONE2);
        if (!light) for (const k of [-1, 1]) sillAt(s, w.c + k * (w.w / 2 + .5), y - .55, .34, .26, .6, STONE);
        if (s.axis === "x") {
          const z = s.line + out * (s.t / 2);
          if (pointed) B.prism("stone", w.c, y + .1, Math.min(z, z + out * .45), Math.max(z, z + out * .45), w.w + 1.5, .8, STONE);
          if (Math.abs(w.c) > 16) {
            const bz = z + out * .55, wide = w.w + 1.3;
            B.box("stone", w.c, y0 + .55, bz, wide, .2, 1.1, STONE);
            for (const k of [-1, 1]) B.box("stone", w.c + k * (wide / 2 - .3), y0 + .2, z + out * .35, .26, .5, .7, STONE2);
            B.box("stone", w.c, y0 + 1.5, z + out * 1, wide, .12, .16, STONE);
            const n = light ? 4 : 12;
            for (let i = 0; i <= n; i++) B.column("stone", w.c - wide / 2 + .1 + (wide - .2) * i / n, y0 + .65, z + out * 1, .06, .8, STONE, light ? 4 : 6, .045);
            for (const k of [-1, 1]) B.box("stone", w.c + k * (wide / 2 - .06), y0 + 1.5, z + out * .5, .12, .12, 1, STONE);
          }
        }
      } else if (s.floor === 2) { sillAt(s, w.c, y0 + w.bottom + w.h + .3, .34, w.w + .9, .18, STONE); }
      if (!light) sillAt(s, w.c, y0 + w.bottom + w.h + .1, .42, .42, .62, STONE2); // keystone
      const off = out * (s.t / 2 + 0.03);
      B.archStrip("stone", s, y0, w, off, out, 0.38, STONE, round);
      B.archStrip("gold", s, y0, { ...w, w: w.w + 0.2, h: w.h + 0.1 }, off + out * 0.01, out, 0.05, GOLD, round);
      sillAt(s, w.c, y0 + w.bottom - 0.12, 0.38, w.w + 1.0, 0.22, STONE);
      // Dark green frame with mullions and a transom bar; glass behind it.
      B.pane("glass", s, y0, w, face(-.12), out, "#ffffff");
      B.pane("card", s, y0, w, blind ? out * (s.t / 2 + .02) : out * (-s.t / 2 + 0.05), out, "#ffffff", true);
      const mullion = (c: number, y: number, ww: number, hh: number) => {
        const o = face(-.1);
        // The ends of the bars are inside the frame. On phones the thin sides go as well.
        const upright = hh > ww, omit = (light || upright ? "+y-y" : "") + (light || !upright ? (s.axis === "x" ? "+x-x" : "+z-z") : "");
        if (s.axis === "x") B.box("green", c, y0 + y, s.line + o, ww, hh, 0.07, GREEN, 2, omit);
        else B.box("green", s.line + o, y0 + y, c, 0.07, hh, ww, GREEN, 2, omit);
      };
      const spring = w.bottom + w.h - (w.arch ? w.w / 2 : 0);
      mullion(w.c, w.bottom + w.h / 2, 0.07, w.h - (w.arch ? 0 : 0));
      if (w.w > 3) {
        // Tall glass is divided like a pair of garden doors.
        for (const k of [-.25, .25]) mullion(w.c + k * w.w, w.bottom + (spring - w.bottom) / 2, .05, spring - w.bottom);
        for (const k of [.034, .36, .68]) mullion(w.c, w.bottom + (spring - w.bottom) * k, w.w, k < .1 ? .3 : .05);
      } else mullion(w.c, w.bottom + (spring - w.bottom) * 0.5, w.w, 0.07);
      mullion(w.c, spring, w.w, 0.09);
      mullion(w.c - w.w / 2 + 0.03, w.bottom + (spring - w.bottom) / 2, 0.08, spring - w.bottom);
      mullion(w.c + w.w / 2 - 0.03, w.bottom + (spring - w.bottom) / 2, 0.08, spring - w.bottom);
    }
    for (const d of s.doors) {
      const off = out * (s.t / 2 + 0.03);
      B.archStrip("stone", s, y0, d, off, out, d.style === "front" ? .4 : .5, STONE);
      B.archStrip("gold", s, y0, { ...d, w: d.w + 0.3, h: d.h + 0.15 }, off + out * 0.01, out, 0.07, GOLD);
      // Warm lanterns beside the doorway.
      if (d.style === "front" || d.style === "garden") {
        const reach = d.w / 2 + (d.style === "front" ? 1.7 : .9), lx = [d.c - reach, d.c + reach];
        for (const c of lx) {
          const o = out * (s.t / 2 + 0.16);
          if (s.axis === "x") { B.box("lamp", c, y0 + 3.3, s.line + o, 0.28, 0.55, 0.28, "#ffd691"); B.box("gold", c, y0 + 3.7, s.line + o, 0.36, 0.08, 0.36, GOLD); }
          else { B.box("lamp", s.line + o, y0 + 3.3, c, 0.28, 0.55, 0.28, "#ffd691"); B.box("gold", s.line + o, y0 + 3.7, c, 0.36, 0.08, 0.36, GOLD); }
        }
      }
    }
  }

  /* cornice, dentils, parapet, urns */
  const ring = [[X0, Z0, X1, Z0], [X0, Z1, X1, Z1], [X0, Z0, X0, Z1], [X1, Z0, X1, Z1]] as const;
  for (const [ax, az, bx, bz] of ring) {
    const horizontal = az === bz, len = horizontal ? bx - ax : bz - az, mid = horizontal ? (ax + bx) / 2 : (az + bz) / 2;
    const side = horizontal ? (az === Z0 ? -1 : 1) : (ax === X0 ? -1 : 1);
    const put = (key: string, y: number, hh: number, depth: number, color: string, length = len + 0.8) => {
      const o = side * depth / 2;
      if (horizontal) B.box(key, mid, y, az + o, length, hh, depth, color); else B.box(key, ax + o, y, mid, depth, hh, length, color);
    };
    put("stone", TOP + 0.45, 0.9, 1.3, STONE);
    put("stone", TOP + 0.05, 0.3, 1.0, STONE2);
    put("gold", TOP + 0.95, 0.08, 1.35, GOLD);
    const nd = Math.floor(len / (light ? 1.3 : 0.55));
    for (let i = 0; i < nd; i++) {
      const c = -len / 2 + (len * (i + 0.5)) / nd + mid;
      const o = side * 0.95;
      if (horizontal) B.box("stone", c, TOP - 0.12, az + o, 0.24, 0.22, 0.2, STONE); else B.box("stone", ax + o, TOP - 0.12, c, 0.2, 0.22, 0.24, STONE);
    }
    // Balustrade.
    put("stone", TOP + 1.07, 0.18, 0.5, STONE, len + 0.2);
    put("stone", TOP + 2.0, 0.2, 0.6, STONE, len + 0.2);
  }
  // Balusters as real columns (separate loop to keep the signature simple).
  for (const [ax, az, bx, bz] of ring) {
    const horizontal = az === bz, len = horizontal ? bx - ax : bz - az;
    const side = horizontal ? (az === Z0 ? -1 : 1) : (ax === X0 ? -1 : 1);
    const nb = Math.floor(len / (light ? 0.85 : 0.42));
    for (let i = 0; i <= nb; i++) {
      const c = (horizontal ? ax : az) + (len * i) / nb;
      const px = horizontal ? c : ax + side * 0.55, pz = horizontal ? az + side * 0.55 : c;
      B.column("stone", px, TOP + 1.15, pz, 0.09, 0.85, STONE, light ? 4 : 6);
    }
    const nu = Math.floor(len / 8);
    for (let i = 0; i <= nu; i++) {
      const c = (horizontal ? ax : az) + (len * i) / nu;
      const px = horizontal ? c : ax + side * 0.55, pz = horizontal ? az + side * 0.55 : c;
      B.box("stone", px, TOP + 1.55, pz, 0.8, 1.7, 0.8, STONE);
      B.box("stone", px, TOP + 2.55, pz, 1.0, 0.3, 1.0, STONE2);
      B.column("gold", px, TOP + 2.7, pz, 0.38, 0.7, GOLD, 10, 0.05);
    }
  }
  {
    const deck = new Shape();
    deck.moveTo(X0, Z0); deck.lineTo(X1, Z0); deck.lineTo(X1, Z1); deck.lineTo(X0, Z1); deck.closePath();
    const hole = new Path(); hole.absarc(ROTUNDA_DOME.x, ROTUNDA_DOME.z, ROTUNDA_DOME.radius + 0.9, 0, Math.PI * 2, true); deck.holes.push(hole);
    B.planeShape("stone", deck, TOP + 0.4, 1, STONE2, 4);
    // The spiral stair from the sky lounge comes up inside a small domed pavilion.
    const { x, z } = ROOF.stair, y = ROOF.y;
    B.box("stone", x, y + 1.4, z, 3.1, 2.8, 3.1, STONE, 3); B.box("stone", x, y + 2.95, z, 3.6, .3, 3.6, STONE2); B.box("gold", x, y + 3.13, z, 3.5, .06, 3.5, GOLD);
    B.dome("green", x, z, y + 3.15, 1.5, 1.1, "#3c8a77", 20, 6); B.column("gold", x, y + 4.2, z, .08, .6, GOLD, 8, .02);
    B.box("stone", x, y + 1.25, z + 1.56, 1.6, 2.5, .1, STONE2); B.box("green", x, y + 1.15, z + 1.6, 1.25, 2.3, .1, GREEN); B.box("gold", x + .45, y + 1.1, z + 1.68, .06, .3, .06, GOLD);
    // Somewhere to sit and look out over the front.
    for (const bx of [-9, -3.5, 3.5]) { B.box("stone", bx, y + .42, -7.6, 2.2, .12, .6, STONE); for (const k of [-.8, .8]) B.box("stone", bx + k, y + .18, -7.6, .24, .36, .5, STONE2); }
  }

  /* corner quoins */
  for (const [x, z] of [[X0, Z0], [X1, Z0], [X0, Z1], [X1, Z1]]) for (let i = 0, y = FLOOR_BASE; y < TOP - .6; i++, y += .86) {
    if (light && i % 2 === 0) continue; // every other stone still reads as a corner
    // The theatre's garden door stands close to the front east corner, so the stones beside it are short.
    const beside = x === X1 && z === Z1 && y < FLOOR_BASE + 4.9, long = beside ? .8 : i % 2 ? 1.5 : .95, sx = Math.sign(x), sz = z === Z1 ? 1 : -1;
    B.box("stone", x - sx * (long / 2 - .1), y + .4, z + sz * .06, long, .78, .3, "#fbf5e6"); B.box("stone", x + sx * .06, y + .4, z - sz * ((i % 2 ? .95 : 1.5) / 2 - .1), .3, .78, i % 2 ? .95 : 1.5, "#fbf5e6");
  }

  /* portico: balcony slab, columns, entablature with the name, pediment */
  const px0 = -16.4, px1 = 16.4, pz0 = -6, pz1 = -0.5;
  B.box("stone", 0, floorY(1) - 0.225, (-6 - 1.5) / 2, 31, 0.4, 4.5, STONE2, 3);
  for (const rl of RAILS) if (rl.room === "terrace") addRail(B, rl, floorY(1), STONE);
  const ey = floorY(2) - 1, base = FLOOR_BASE;
  // Flutes: a thin ridge every other side of the shaft.
  const shaft = (x: number, z: number, y: number, h: number, r: number) => {
    B.column("stone", x, y, z, r, h, STONE, light ? 16 : 32, r * .86);
    if (!light) for (let i = 0; i < 16; i++) {
      const a = i / 16 * Math.PI * 2, c = Math.cos(a), k = Math.sin(a), t = .055;
      const at = (rr: number, yy: number, o: number): [number, number, number] => [x + c * rr - k * o, yy, z + k * rr + c * o];
      B.quadAuto("stone", [at(r + .045, y + .3, -t), at(r + .045, y + .3, t), at(r * .86 + .045, y + h - .3, t), at(r * .86 + .045, y + h - .3, -t)], [c, 0, k], "#fffaf0");
    }
  };
  for (const x of PORTICO) {
    const z = -1.8;
    B.box("stone", x, base + .25, z, 2.3, .5, 2.3, STONE2);
    B.column("stone", x, base + .5, z, 1.08, .22, STONE, 24); B.column("stone", x, base + .72, z, .92, .16, STONE2, 24); B.column("stone", x, base + .88, z, 1, .18, STONE, 24);
    shaft(x, z, base + 1.06, ey - base - 2.16, .84);
    // Ionic capital: a collar, a scroll at each side, and a square slab.
    const cy = ey - .72;
    B.column("gold", x, ey - 1.12, z, .8, .1, GOLD, 24); B.box("stone", x, cy + .14, z, 1.9, .34, 1.5, STONE);
    for (const k of [-1, 1]) {
      B.geometry("stone", new CylinderGeometry(.42, .42, 1.62, light ? 10 : 18).rotateX(Math.PI / 2).translate(x + k * .86, cy - .06, z), "#fbf5e6");
      for (const f of [-1, 1]) B.geometry("gold", new CylinderGeometry(.15, .15, .06, 10).rotateX(Math.PI / 2).translate(x + k * .86, cy - .06, z + f * .83), GOLD);
    }
    B.box("stone", x, ey - .17, z, 2.2, .34, 2.1, STONE2);
  }
  // Two cloth banners hang between the columns, each side of the doors: over head height, in front of the balcony.
  for (const k of [-1, 1]) {
    const x = k * 8.55, z = -.95, top = ey - .5, foot = base + 5.2, half = 1.15, gold = "#d2a24c", cloth = "#8f1a2a", rows = light ? 4 : 10;
    B.box("gold", x, top, z, half * 2 + .5, .09, .09, GOLD);
    for (const e of [-1, 1]) { B.box("gold", x + e * (half + .27), top, z, .16, .16, .16, GOLD); B.box("gold", x + e * half * .8, top + .27, z, .03, .5, .03, GOLD); }
    // The cloth sways out a little on its way down, and ends in two points.
    const out = (t: number) => .05 + Math.sin(t * Math.PI * 1.5) * .07;
    for (let i = 0; i < rows; i++) {
      const [t0, t1] = [i / rows, (i + 1) / rows], [y0, y1] = [t0, t1].map((t) => top - .05 - (top - foot) * t);
      for (const f of [1, -1]) for (const [a, b, color, lift] of [[-half, half, cloth, 0], [-half + .1, -half + .2, gold, .008], [half - .2, half - .1, gold, .008]] as const) {
        const z0 = z + out(t0) + f * (.006 + lift), z1 = z + out(t1) + f * (.006 + lift), p: [number, number, number][] = [[x + a, y1, z1], [x + b, y1, z1], [x + b, y0, z0], [x + a, y0, z0]];
        B.quadAuto(color === cloth ? "velvet" : "gold", p, [0, 0, f], color);
      }
    }
    for (const f of [1, -1]) for (const e of [-1, 1]) {
      const zz = z + out(1) + f * .006, a: [number, number, number] = [x, foot, zz], b: [number, number, number] = [x + e * half, foot, zz], c: [number, number, number] = [x + e * half / 2, foot - .8, zz], p = [a, b, c, c];
      B.quadAuto("velvet", p, [0, 0, f], cloth);
    }
    for (const e of [-1, 1]) B.dome("gold", x + e * half / 2, z + out(1), foot - .93, .07, .14, GOLD, 8, 3);
  }
  const w = px1 - px0, cz = (pz0 + pz1) / 2, d = pz1 - pz0;
  B.box("stone", 0, ey + .35, cz, w + .6, .7, d, STONE, 3);
  B.box("gold", 0, ey + .73, cz, w + .8, .08, d + .16, GOLD);
  B.box("stone", 0, ey + 1.87, cz, w + .5, 2.2, d - .1, "#fbf5e6", 3);
  // The name of the house, raised in gold on the frieze.
  B.geometry("gold", nameLetters("ARVIND", 1.86, .22, .62).translate(0, ey + .95, pz1 - .04), "#c8963a");
  for (const k of [-1, 1]) for (let i = 0; i < 3; i++) { const x = k * (9.4 + i * 2.6); B.geometry("stone", new CylinderGeometry(.62, .62, .1, 20).rotateX(Math.PI / 2).translate(x, ey + 1.87, pz1), STONE2); B.geometry("gold", new CylinderGeometry(.3, .3, .16, 12).rotateX(Math.PI / 2).translate(x, ey + 1.87, pz1), GOLD); }
  B.box("stone", 0, ey + 3.1, cz, w + 1.2, .3, d + .7, STONE2); B.box("gold", 0, ey + 3.29, cz, w + 1.5, .08, d + 1, GOLD); B.box("stone", 0, ey + 3.48, cz, w + 1.9, .3, d + 1.2, STONE);
  const dent = light ? 24 : 56;
  for (let i = 0; i < dent; i++) B.box("stone", px0 + (i + .5) * w / dent, ey + 2.86, pz1 + .2, .3, .22, .3, STONE);
  const gy = ey + 3.63, gable = w + 1.9, rise = 5.6;
  B.prism("stone", 0, gy, pz0, pz1 + .1, gable - .4, rise - .1, "#e9dfc8");
  // Raking cornices stand proud of the field, which holds a laurel and a round window.
  for (const k of [-1, 1]) for (const [y, t, depth, color] of [[0, .5, .75, STONE], [-.42, .22, .5, STONE2]] as const) {
    const a: [number, number] = [k * gable / 2, gy + y + .1], b: [number, number] = [0, gy + rise + y + .1], z0 = pz1, z1 = pz1 + depth;
    const q = (p: [number, number], up: number, z: number): [number, number, number] => [p[0], p[1] + up, z];
    B.quadAuto("stone", [q(a, 0, z1), q(b, 0, z1), q(b, t, z1), q(a, t, z1)], [0, 0, 1], color);
    B.quadAuto("stone", [q(a, t, z0 - 5), q(b, t, z0 - 5), q(b, t, z1), q(a, t, z1)], [k * .3, .95, 0], color);
    B.quadAuto("stone", [q(a, 0, z0), q(b, 0, z0), q(b, 0, z1), q(a, 0, z1)], [-k * .3, -.95, 0], color);
  }
  const my = gy + 2.05, mz = pz1 + .12;
  B.geometry("gold", new CylinderGeometry(1.35, 1.35, .16, 32).rotateX(Math.PI / 2).translate(0, my, mz), GOLD);
  B.geometry("green", new CylinderGeometry(1.15, 1.15, .22, 32).rotateX(Math.PI / 2).translate(0, my, mz), "#1f5a4d");
  B.geometry("gold", nameLetters("A", 1.25, .12).translate(0, my - .62, mz + .1), GOLD);
  for (const k of [-1, 1]) for (let i = 0; i < 9; i++) { const t = i / 9, x = k * (1.8 + t * 5.4), y = my - .75 + Math.sin(t * 2.4) * .35 - t * .55; B.geometry("gold", new CylinderGeometry(.05, .3 * (1 - t * .5), .9, 5).scale(1, 1, .4).rotateZ(-k * (1.1 + (i % 2 ? .55 : -.45))).translate(x, y, mz), GOLD); }
  // Urns stand on the three corners of the gable.
  for (const [x, y] of [[-gable / 2 + .5, gy + .5], [gable / 2 - .5, gy + .5], [0, gy + rise + .5]]) B.geometry("stone", new LatheGeometry([[.5, 0], [.5, .3], [.2, .5], [.3, .8], [.62, 1.3], [.5, 1.7], [.2, 2], [0, 2.3]].map(([r, h]) => new Vector2(r, h)), 12).translate(x, y, pz1 - .4), "#fbf5e6");
  // The front door case: two half columns and a lintel of its own, close under the balcony. The glass doors are in entrance-doors.tsx.
  for (const k of [-1, 1]) { B.box("stone", k * 4.05, base + .2, -5.35, .9, .4, .7, STONE2); B.column("stone", k * 4.05, base + .4, -5.4, .36, 6.45, "#fffaf0", 16, .3); B.box("stone", k * 4.05, base + 6.98, -5.35, .95, .3, .75, STONE2); }
  B.box("stone", 0, base + 7.32, -5.4, 9.6, .4, .55, STONE); B.box("gold", 0, base + 7.16, -5.1, 9.6, .06, .06, GOLD);

  /* a columned pavilion at each end of the front, with a balcony for the top floor */
  for (const side of [-1, 1]) {
    const { z, radius } = LOGGIA, top = floorY(2), mid = side * (LOGGIA.from + LOGGIA.to) / 2, wide = LOGGIA.to - LOGGIA.from, back = -5.7, lip = z + 1.1, deep = lip - back;
    for (const at of LOGGIA.x) {
      const x = side * at;
      B.box("stone", x, base + .22, z, 1.8, .44, 1.8, STONE2); B.column("stone", x, base + .44, z, .92, .2, STONE, light ? 12 : 20); B.column("stone", x, base + .64, z, .8, .14, STONE2, light ? 12 : 20);
      B.column("stone", x, base + .78, z, radius, top - base - 2.68, STONE, light ? 12 : 24, radius * .86);
      B.column("gold", x, top - 1.9, z, radius * .95, .1, GOLD, light ? 12 : 20); B.column("stone", x, top - 1.8, z, radius * .86, .3, STONE, light ? 12 : 20, radius * 1.15); B.box("stone", x, top - 1.38, z, 1.85, .28, 1.85, STONE2);
    }
    B.box("stone", mid, top - .95, back + deep / 2, wide, .6, deep, STONE, 3); B.box("gold", mid, top - .62, back + deep / 2, wide + .1, .06, deep + .05, GOLD);
    B.box("stone", mid, top - .34, back + deep / 2, wide + .1, .5, deep, "#fbf5e6", 3); B.box("stone", mid, top + .02, back + deep / 2 + .15, wide + .6, .24, deep + .3, STONE2);
    const line = (x0: number, z0: number, x1: number, z1: number) => {
      const len = Math.hypot(x1 - x0, z1 - z0), n = Math.floor(len / (light ? 1.1 : .5)), flat = z0 === z1;
      B.box("stone", (x0 + x1) / 2, top + 1.05, (z0 + z1) / 2, flat ? len : .3, .16, flat ? .3 : len, STONE);
      for (let i = 0; i <= n; i++) B.column("stone", x0 + (x1 - x0) * i / n, top + .14, z0 + (z1 - z0) * i / n, .08, .84, STONE, light ? 4 : 6, .055);
    };
    const inner = side * LOGGIA.from, outer = side * LOGGIA.to;
    line(Math.min(inner, outer), lip - .1, Math.max(inner, outer), lip - .1); line(inner, back + .2, inner, lip - .1); line(outer, back + .2, outer, lip - .1);
    for (const at of [LOGGIA.from, ...LOGGIA.x.slice(1, 2), LOGGIA.to]) { B.box("stone", side * at, top + .7, lip - .1, .6, 1.16, .6, STONE); B.box("stone", side * at, top + 1.33, lip - .1, .74, .12, .74, STONE2); B.dome("gold", side * at, lip - .1, top + 1.39, .24, .42, GOLD, 8, 4); }
  }

  /* domed towers on the corners of the roof */
  for (const [x, z] of TOWERS.at) {
    const y = ROOF.y, h = TOWERS.half, body = h - .4, sides = light ? 16 : 28;
    B.box("stone", x, y + .4, z, h * 2, .8, h * 2, STONE2, 3); B.box("stone", x, y + 3.2, z, body * 2, 4.8, body * 2, STONE, 3);
    for (const [dx2, dz2] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) B.box("stone", x + dx2 * (body - .3), y + 3.2, z + dz2 * (body - .3), .9, 4.8, .9, "#fbf5e6");
    for (const axis of ["x", "z"] as const) for (const out of [-1, 1] as const) {
      const [along, line] = axis === "x" ? [x, z] : [z, x];
      const wall = { axis, line: line + out * body, a: along - body, b: along + body, t: 0, outward: out, doors: [], windows: [] } as unknown as WallSeg;
      const bay = { c: along, w: 2.7, bottom: 0, h: 3.9, arch: true, kind: "window" as const }, foot = y + 1.15;
      B.pane("card", wall, foot, bay, out * .03, out, "#ffffff", true); B.pane("glass", wall, foot, bay, out * .07, out, "#ffffff");
      B.archStrip("stone", wall, foot, bay, out * .06, out, .32, STONE); B.archStrip("gold", wall, foot, bay, out * .08, out, .07, GOLD);
      const bar = (c: number, v: number, w: number, tall: number) => axis === "x" ? B.box("green", c, foot + v, wall.line + out * .08, w, tall, .06, GREEN) : B.box("green", wall.line + out * .08, foot + v, c, .06, tall, w, GREEN);
      bar(along, 1.95, .07, 3.9); bar(along, 1.25, 2.7, .06); bar(along, 2.55, 2.7, .08);
    }
    B.box("stone", x, y + 5.85, z, h * 2 + .3, .5, h * 2 + .3, STONE); B.box("gold", x, y + 6.13, z, h * 2 + .4, .07, h * 2 + .4, GOLD);
    B.column("stone", x, y + 6.16, z, body - .1, .9, STONE2, sides); B.column("gold", x, y + 7.02, z, body, .12, GOLD, sides);
    B.dome("green", x, z, y + 7.12, body - .1, 3.5, "#3c8a77", sides, light ? 6 : 9);
    B.column("stone", x, y + 10.5, z, .5, .8, STONE, 10); B.dome("gold", x, z, y + 11.3, .6, .55, GOLD, 10, 4); B.column("gold", x, y + 11.8, z, .05, 1.6, GOLD, 6, .01);
  }

  /* dome */
  const { x: dx, z: dz, radius } = ROTUNDA_DOME;
  const DH = 8;
  B.column("stone", dx, TOP, dz, radius + 0.9, DH, STONE, 36);
  B.column("gold", dx, TOP + DH, dz, radius + 1.05, 0.3, GOLD, 36);
  B.column("gold", dx, TOP + 0.5, dz, radius + 1.0, 0.3, GOLD, 36);
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2 + Math.PI / 16;
    const cx = dx + Math.cos(a) * (radius + 0.95), cz = dz + Math.sin(a) * (radius + 0.95);
    B.box("lamp", cx, TOP + DH / 2 + 0.3, cz, 1.3, 4.6, 0.12, "#ffe3a8"); B.box("gold", cx, TOP + DH / 2 + 0.3, cz, 1.6, 0.14, 0.16, GOLD);
  }
  B.dome("green", dx, dz, TOP + DH, radius + 0.85, radius * 0.95, "#3c8a77", 40, 14, false, 0);
  B.dome("fresco", dx, dz, TOP, radius + 0.9, radius * 0.95 + 2.3, "#ffffff", 40, 14, true, 0);
  const studs = light ? 5 : 10;
  for (let i = 0; i < 20; i++) {
    const a = (i / 20) * Math.PI * 2;
    for (let j = 0; j < studs; j++) {
      const t = (j + 0.5) / studs * (Math.PI / 2);
      const rr = Math.cos(t) * (radius + 0.9), hh = Math.sin(t) * radius * 0.95;
      B.box("gold", dx + Math.cos(a) * rr, TOP + DH + hh, dz + Math.sin(a) * rr, 0.14, 0.14, 0.14, GOLD, 2, "-y");
    }
  }
  B.column("stone", dx, TOP + DH + radius * 0.95 - 0.1, dz, 1.1, 1.8, STONE, 16);
  B.dome("gold", dx, dz, TOP + DH + radius * 0.95 + 1.6, 1.3, 1.1, GOLD, 16, 6);
  B.column("gold", dx, TOP + DH + radius * 0.95 + 2.6, dz, 0.07, 2.2, GOLD, 8, 0.01);
  /* what shows behind the balcony door and the front doors while the rooms behind them are not drawn, last so they can be left out */
  const before = B.corners("card");
  for (const style of ["double", "front"]) for (const s of WALLS) if (s.exterior && s.axis === "x" && s.outward > 0) for (const d of s.doors) if (d.style === style) B.pane("card", s, floorY(s.floor), d, -s.t / 2 + .05, 1, "#ffffff", true);
  const doors = B.corners("card") - before, out = B.build();
  out.card.userData.doors = doors;
  return out;
}

/** How far behind the line of a side the camera still catches what stands out from it, past the corner: the front and back have balconies. */
const PEEK = { front: 30, back: 30, west: 6, east: 6 }, STANDS_OUT = { front: 2.1, back: 2.1, west: 1.4, east: 1.4 };
type Wall = "front" | "back" | "west" | "east";
/** A side of the house, the railing on the roof above it, or one of the parts that stand by themselves. */
export type Face = Wall | `${Wall} rail` | "terrace" | "porch" | "roof" | "gate" | "pavilion";
/** The side a face belongs to. */
export const sideOf = (face: Face) => face.replace(" rail", "") as Exclude<Face, `${Wall} rail`>;
const EDGE = { front: -6.4, back: -49.6, west: -47.6, east: 47.6 };
/** How far a point stands out beyond each side of the house, in metres (negative is inside). */
const beyond = (face: Wall, x: number, z: number) => face === "front" ? z - EDGE.front : face === "back" ? EDGE.back - z : face === "west" ? EDGE.west - x : x - EDGE.east;
const FACES = ["front", "back", "west", "east"] as const satisfies readonly Wall[];

/** Everything that stands wholly in front of the house: portico, steps, gate and pavilion. */
export const PORCH_LINE = -5.5;
/** Nothing of the porch can be in the picture of somebody behind that line who looks into the house (`back` and `up` point away from the view). */
export const porchBehind = (z: number, back: number, up: number) => z < PORCH_LINE && back > .85 && Math.abs(up) < .3;
/** True when that side of the house can be seen. From high up the far railings show across the roof, but the far walls never do. Indoors, window frames show from within. */
export const faceInView = (face: Face, at: { x: number; y: number; z: number }) => {
  if (face === "porch" || face === "gate" || face === "pavilion") return true;
  // The rail behind the house stands clear of it, so it is hidden only from squarely in front.
  if (face === "terrace") return at.y > 12 || at.z < 0 || Math.abs(at.x) > 40;
  const inside = FACES.every((f) => beyond(f, at.x, at.z) < 0);
  // Under a ceiling there is no roof or dome to see.
  if (face === "roof") return !inside || at.y > TOP - 1;
  const side = sideOf(face) as Wall;
  // The rails of the roof stand above that ceiling as well.
  if (inside && side !== face && at.y < TOP - 1) return false;
  return side !== face && at.y > 19 || beyond(side, at.x, at.z) > (inside ? -24 : -PEEK[side]);
};

export const TINY = .45, FAR = 210;
/** Where the camera is on the whole way up the avenue: walking, driving or riding, from the beach to the plaza. */
export const AVENUE = { min: [-40, 0, 75], max: [40, 14, 280] } as const;
export const onAvenue = (at: { x: number; y: number; z: number }) => [at.x, at.y, at.z].every((v, i) => v > AVENUE.min[i] && v < AVENUE.max[i]);
/** Whether a triangle (corner, normal) turns its front to anywhere on the avenue. The answer is exact: it is largest at a corner of that box. */
const facesAvenue = (p: readonly number[], n: readonly number[]) => n.reduce((sum, v, i) => sum + Math.max(v * (AVENUE.min[i] - p[i]), v * (AVENUE.max[i] - p[i])), 0) > 0;
/**
 * Sorts the first `count` corners of a merged facade by side, so the sides that face away can be left out without extra
 * draw calls. Whatever stands clear of the walls (the portico, steps and balconies), or comes
 * after `count` has no side and is always drawn. The function it returns draws only the sides that pass the test, and with
 * `tiny` off it leaves out every triangle smaller than `TINY`: from `FAR` metres away they are less than a pixel. With `avenue` on it leaves
 * out what turns its back to the whole avenue, which the card would only throw away. Not for a material that shows both sides.
 */
export function sortByFace(geometry: BufferGeometry, count = Infinity) {
  const at = geometry.attributes.position, source = geometry.index, total = source ? source.count : at.count;
  const corner = (i: number) => (source ? source.getX(i) : i);
  const lists = new Map<Face | null, number[]>([[null, []], ["terrace", []], ["porch", []], ["roof", []], ["gate", []], ["pavilion", []], ...FACES.flatMap((f) => [[f, []], [`${f} rail`, []]] as [Face, number[]][])]);
  for (let i = 0; i < total; i += 3) {
    const tri = [corner(i), corner(i + 1), corner(i + 2)];
    let best: Face | null = null, close = .9;
    if (i < count) {
      const x = tri.map((k) => at.getX(k)), y = tri.map((k) => at.getY(k)), z = tri.map((k) => at.getZ(k));
      // Balusters and dentils along the roof stand further out than the walls. Long mouldings turn the corner, so they stay.
      const small = [x, y, z].every((v) => Math.max(...v) - Math.min(...v) < 1);
      const rail = small && Math.min(...y) > TOP - .4;
      if (rail) close = 2.6;
      // Stonework at a corner belongs to the side it looks out from, not to the one it touches.
      const [ux, uy, uz, vx, vy, vz] = [x[1] - x[0], y[1] - y[0], z[1] - z[0], x[2] - x[0], y[2] - y[0], z[2] - z[0]];
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, size = Math.hypot(nx, ny, nz) || 1;
      for (const face of FACES) {
        const alongX = face === "front" || face === "back", ends = alongX ? (["west", "east"] as const) : (["front", "back"] as const);
        const past = Math.max(...ends.flatMap((end) => x.map((v, k) => beyond(end, v, z[k]))));
        if (past > 1.4 || past > -1.4 && (face === "front" ? nz : face === "back" ? -nz : face === "east" ? nx : -nx) < size * .5) continue;
        const out = x.map((v, k) => beyond(face, v, z[k])), far = Math.max(...out.map(Math.abs));
        if (far < close || !best && !rail && Math.min(...out) > -.9 && far < STANDS_OUT[face]) { close = Math.min(close, far); best = rail ? `${face} rail` : face; }
      }
      if (small && Math.max(...z) < -53.5 && Math.max(...y) < FLOOR_BASE + 1.3) best = "terrace";
    }
    if (!best && i >= count && tri.every((k) => at.getZ(k) > GATE.z - 6)) best = "gate";
    if (!best && i >= count && tri.every((k) => Math.hypot(at.getX(k) - PAVILION.at[0], at.getZ(k) - PAVILION.at[2]) < 4)) best = "pavilion";
    if (!best && tri.every((k) => at.getZ(k) > PORCH_LINE)) best = "porch";
    if (!best && i < count && tri.every((k) => at.getY(k) > TOP - .1)) best = "roof";
    lists.get(best)!.push(...tri);
  }
  const edge = (a: number, b: number) => Math.hypot(at.getX(a) - at.getX(b), at.getY(a) - at.getY(b), at.getZ(a) - at.getZ(b));
  const sides = [...lists].map(([face, list]) => {
    // Larger triangles first, so that the tiny ones can be cut off at the end.
    const large: number[] = [], small: number[] = [], ahead: number[] = [], aheadSmall: number[] = [];
    for (let i = 0; i < list.length; i += 3) {
      const [a, b, c] = [list[i], list[i + 1], list[i + 2]];
      const tiny = Math.max(edge(a, b), edge(b, c), edge(c, a)) < TINY;
      (tiny ? small : large).push(a, b, c);
      const [p, q, r] = [a, b, c].map((k) => [at.getX(k), at.getY(k), at.getZ(k)]), u = q.map((v, k) => v - p[k]), w = r.map((v, k) => v - p[k]);
      if (facesAvenue(p, [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]])) (tiny ? aheadSmall : ahead).push(a, b, c);
    }
    const all = { large: large.length, corners: new Uint32Array([...large, ...small]) };
    return { face, all, avenue: { large: ahead.length, corners: new Uint32Array([...ahead, ...aheadSmall]) } };
  });
  const index = new Uint32BufferAttribute(new Uint32Array(total), 1);
  geometry.setIndex(index);
  let shown: string | null = null;
  return (visible: (face: Face) => boolean, tiny = true, avenue = false) => {
    const now = sides.filter((s) => s.all.corners.length && (!s.face || visible(s.face))), key = `${tiny} ${avenue} ${now.map((s) => s.face).join()}`;
    if (key === shown) return;
    shown = key;
    let n = 0;
    for (const s of now) { const { corners, large } = avenue ? s.avenue : s.all, part = tiny ? corners : corners.subarray(0, large); (index.array as Uint32Array).set(part, n); n += part.length; }
    index.needsUpdate = true;
    geometry.setDrawRange(0, n);
  };
}
