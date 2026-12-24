/** The mansion shell seen from outside: plinth, facade with arched windows, portico, pediment, cornice, balustrades and dome. */
import { BufferGeometry, Float32BufferAttribute, Path, Shape } from "three";
import { Builder } from "./mansion-build";
import { addRail, ROTUNDA_DOME } from "./mansion-room-geo";
import { RAILS, WALLS, wallSpans } from "./mansion-derive";
import { FLOOR_BASE, STOREY, floorY } from "./mansion-rooms";

const STONE = "#f4ecd9", STONE2 = "#e6dcc3", GREEN = "#1f5a4d", GOLD = "#d9b46a", TOP = floorY(2) + STOREY; // 22.5
const X0 = -48.4, X1 = 48.4, Z0 = -50.4, Z1 = -5.6;
export const TITLE = { y: 16.35, z: -0.98, width: 27 };

/** `light` spaces out and simplifies the small stonework, for phones. */
export function buildExterior(light = false): Record<string, BufferGeometry> {
  const B = new Builder();

  /* plinth and steps */
  B.box("stone", 0, 0.7, -26, 100, 1.4, 56, STONE2, 4); // under everything
  B.slab("marble", -50, -54, 50, 2, FLOOR_BASE, true, "#e9e0cc", 3);
  // The building footprint sits a hair lower so room floors never fight with it.
  B.box("stone", 0, 1.45, -28, 96.8, 0.1, 44.8, STONE2, 4);
  // A kerb round the edge, open where the steps arrive.
  B.box("stone", 50, 1.65, -26, 0.5, 0.3, 56, STONE, 3);
  for (const [z0, z1] of [[-54, -34], [-26, 2]]) B.box("stone", -50, 1.65, (z0 + z1) / 2, 0.5, 0.3, z1 - z0, STONE, 3);
  for (const [z, half] of [[2, 15], [-54, 8]]) for (const side of [-1, 1]) B.box("stone", side * (50 + half) / 2, 1.65, z, 50 - half, 0.3, 0.5, STONE, 3);
  const steps = (cx: number, cz: number, width: number, dir: "s" | "n" | "w") => {
    for (let i = 0; i < 9; i++) {
      const h = (FLOOR_BASE * (9 - i)) / 9, d = 3.3 / 9;
      if (dir === "s") B.box("marble", cx, h / 2, 2 + (i + 0.5) * d, width, h, d, "#f1eadb", 3);
      else if (dir === "n") B.box("marble", cx, h / 2, -54 - (i + 0.5) * d, width, h, d, "#f1eadb", 3);
      else B.box("marble", -50 - (i + 0.5) * d, h / 2, cz, d, h, width, "#f1eadb", 3);
    }
  };
  steps(0, 0, 30, "s"); steps(0, 0, 16, "n"); steps(0, -30, 8, "w");

  /* facade walls, window frames, glass and interior cards */
  const sillAt = (s: (typeof WALLS)[number], c: number, y: number, depth: number, w: number, h: number, color: string) => {
    const o = s.outward * (s.t / 2 + depth / 2);
    if (s.axis === "x") B.box("stone", c, y, s.line + o, w, h, depth, color);
    else B.box("stone", s.line + o, y, c, depth, h, w, color);
  };
  for (const s of WALLS) {
    if (!s.exterior) continue;
    const y0 = floorY(s.floor);
    const out = s.outward;
    B.wallFace("stone", s, y0, out * (s.t / 2), out, STOREY, STONE, 3);
    B.reveals("stone", s, y0, STONE);
    // Floor-line string course and a plinth band under the windows.
    for (const [a, b] of wallSpans(s)) {
      sillAt(s, (a + b) / 2, y0 + 0.15, 0.2, b - a, 0.3, STONE2);
      if (s.floor === 0) sillAt(s, (a + b) / 2, y0 + 0.5, 0.1, b - a, 1.0, "#e9dfc8");
    }
    // Pilasters between bays.
    const centres = s.windows.map((w) => w.c).sort((p, q) => p - q);
    const marks = [s.a + 0.3, ...centres.slice(0, -1).map((c, i) => (c + centres[i + 1]) / 2), s.b - 0.3];
    if (centres.length > 1) for (const c of marks) if (s.doors.every((d) => Math.abs(c - d.c) > d.w / 2 + 0.8)) sillAt(s, c, y0 + STOREY / 2, 0.22, 0.5, STOREY - 0.4, STONE);
    for (const w of s.windows) {
      const off = out * (s.t / 2 + 0.03);
      B.archStrip("stone", s, y0, w, off, out, 0.38, STONE);
      B.archStrip("gold", s, y0, { ...w, w: w.w + 0.2, h: w.h + 0.1 }, off + out * 0.01, out, 0.05, GOLD);
      sillAt(s, w.c, y0 + w.bottom - 0.12, 0.38, w.w + 1.0, 0.22, STONE);
      // Dark green frame with mullions and a transom bar; glass behind it.
      B.pane("glass", s, y0, w, out * (s.t / 2 - 0.12), out, "#ffffff");
      B.pane("card", s, y0, w, out * (-s.t / 2 + 0.05), out, "#ffffff", true);
      const mullion = (c: number, y: number, ww: number, hh: number) => {
        const o = out * (s.t / 2 - 0.1);
        if (s.axis === "x") B.box("green", c, y0 + y, s.line + o, ww, hh, 0.07, GREEN);
        else B.box("green", s.line + o, y0 + y, c, 0.07, hh, ww, GREEN);
      };
      const spring = w.bottom + w.h - (w.arch ? w.w / 2 : 0);
      mullion(w.c, w.bottom + w.h / 2, 0.07, w.h - (w.arch ? 0 : 0));
      mullion(w.c, w.bottom + (spring - w.bottom) * 0.5, w.w, 0.07);
      mullion(w.c, spring, w.w, 0.09);
      mullion(w.c - w.w / 2 + 0.03, w.bottom + (spring - w.bottom) / 2, 0.08, spring - w.bottom);
      mullion(w.c + w.w / 2 - 0.03, w.bottom + (spring - w.bottom) / 2, 0.08, spring - w.bottom);
    }
    for (const d of s.doors) {
      const off = out * (s.t / 2 + 0.03);
      B.archStrip("stone", s, y0, d, off, out, 0.5, STONE);
      B.archStrip("gold", s, y0, { ...d, w: d.w + 0.3, h: d.h + 0.15 }, off + out * 0.01, out, 0.07, GOLD);
      if (d.style === "front" && s.axis === "x") {
        // A fanlight over the double doors, which are in entrance-doors.tsx.
        const spring = d.h - d.w / 2, z = s.line - out * (s.t / 2 - 0.06);
        B.pane("glass", s, y0, { ...d, bottom: spring, h: d.w / 2 }, -out * (s.t / 2 - 0.06), out, "#ffffff");
        B.box("green", d.c, y0 + spring + 0.05, z, d.w, 0.14, 0.12, GREEN);
        for (const k of [-0.25, 0, 0.25]) { const tall = Math.sqrt(0.25 - k * k) * d.w; B.box("green", d.c + k * d.w, y0 + spring + tall / 2, z, 0.07, tall, 0.07, GREEN); }
      }
      // Warm lanterns beside the doorway.
      if (d.style === "front" || d.style === "garden") {
        const lx = [d.c - d.w / 2 - 0.9, d.c + d.w / 2 + 0.9];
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
  }

  /* portico: balcony slab, columns, entablature, pediment */
  const px0 = -15.8, px1 = 15.8, pz0 = -6, pz1 = -0.9;
  B.box("stone", 0, floorY(1) - 0.2, (-6 - 1.5) / 2, 31, 0.4, 4.5, STONE2, 3);
  for (const rl of RAILS) if (rl.room === "terrace") addRail(B, rl, floorY(1), STONE);
  for (const x of [-15, -9, -3, 3, 9, 15]) {
    B.box("stone", x, FLOOR_BASE + 0.3, -1.8, 2.3, 0.6, 2.3, STONE2);
    B.column("stone", x, FLOOR_BASE + 0.6, -1.8, 0.85, 13.3, STONE, 24, 0.78);
    B.box("stone", x, floorY(2) + 0.35 - 1, -1.8, 2.1, 0.5, 2.1, STONE2);
    B.column("gold", x, floorY(2) - 1.0 + 0.55, -1.8, 0.95, 0.12, GOLD, 24);
  }
  const ey = floorY(2) - 0.2;
  B.box("stone", 0, ey + 0.8, (pz0 + pz1) / 2, px1 - px0 + 1, 1.6, pz1 - pz0, STONE, 3);
  B.box("gold", 0, ey + 1.65, (pz0 + pz1) / 2, px1 - px0 + 1.3, 0.1, pz1 - pz0 + 0.3, GOLD);
  B.box("stone", 0, ey + 1.85, (pz0 + pz1) / 2, px1 - px0 + 1.8, 0.3, pz1 - pz0 + 0.5, STONE2);
  B.prism("stone", 0, ey + 2.0, pz0, pz1 + 0.2, px1 - px0 + 1.8, 5.0, STONE);
  B.prism("stone", 0, ey + 2.5, pz1 + 0.18, pz1 + 0.24, px1 - px0 - 2.6, 3.0, "#e6d5ae");
  B.column("gold", 0, ey + 3.9, pz1 + 0.3, 1.2, 0.08, GOLD, 24);
  // Behind the colonnade, tall portico windows echo the reference (a recessed green transom).
  B.box("green", 0, floorY(1) + 3.5, -5.5, 6, 7, 0.1, "#194b48");
  for (let i = -2; i <= 2; i++) B.box("gold", i, floorY(1) + 3.5, -5.42, 0.09, 7, 0.07, GOLD);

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
  for (let i = 0; i < 20; i++) {
    const a = (i / 20) * Math.PI * 2;
    for (let j = 0; j < 10; j++) {
      const t = (j + 0.5) / 10 * (Math.PI / 2);
      const rr = Math.cos(t) * (radius + 0.9), hh = Math.sin(t) * radius * 0.95;
      B.box("gold", dx + Math.cos(a) * rr, TOP + DH + hh, dz + Math.sin(a) * rr, 0.14, 0.14, 0.14, GOLD);
    }
  }
  B.column("stone", dx, TOP + DH + radius * 0.95 - 0.1, dz, 1.1, 1.8, STONE, 16);
  B.dome("gold", dx, dz, TOP + DH + radius * 0.95 + 1.6, 1.3, 1.1, GOLD, 16, 6);
  B.column("gold", dx, TOP + DH + radius * 0.95 + 2.6, dz, 0.07, 2.2, GOLD, 8, 0.01);
  return B.build();
}

export type Face = "front" | "back" | "west" | "east";
const EDGE = { front: -7, back: -49.6, west: -47.6, east: 47.6 };
/** How far a point stands out beyond each side of the house, in metres (negative is inside). */
const beyond = (face: Face, x: number, z: number) => face === "front" ? z - EDGE.front : face === "back" ? EDGE.back - z : face === "west" ? EDGE.west - x : x - EDGE.east;
const FACES: Face[] = ["front", "back", "west", "east"];

/** True when that side of the house can be seen. High viewpoints see every side; indoors, window frames show from within. */
export const faceInView = (face: Face, at: { x: number; y: number; z: number }) => {
  const inside = FACES.every((f) => beyond(f, at.x, at.z) < 0);
  return at.y > 19 || beyond(face, at.x, at.z) > (inside ? -24 : -.6);
};

/**
 * Splits a merged facade by side, so a phone can skip the sides that face away. Whatever stands clear of the walls
 * (the portico, steps and balconies) or well inside the roof stays in one piece with no face, and is always drawn.
 */
export function splitByFace(source: BufferGeometry): { face: Face | null; geometry: BufferGeometry }[] {
  const flat = source.index ? source.toNonIndexed() : source, at = flat.attributes.position;
  const buckets = new Map<Face | null, number[]>();
  for (let i = 0; i < at.count; i += 3) {
    let best: Face | null = null, close = .9;
    for (const face of FACES) {
      const d = [0, 1, 2].map((k) => beyond(face, at.getX(i + k), at.getZ(i + k)));
      const far = Math.max(...d.map(Math.abs));
      if (far < close) { close = far; best = face; }
    }
    const list = buckets.get(best); if (list) list.push(i); else buckets.set(best, [i]);
  }
  const parts = [...buckets].map(([face, starts]) => {
    const geometry = new BufferGeometry();
    for (const [name, a] of Object.entries(flat.attributes)) {
      const n = a.itemSize * 3, out = new Float32Array(starts.length * n);
      starts.forEach((s, k) => { for (let j = 0; j < 3; j++) for (let c = 0; c < a.itemSize; c++) out[k * n + j * a.itemSize + c] = a.getComponent(s + j, c); });
      geometry.setAttribute(name, new Float32BufferAttribute(out, a.itemSize));
    }
    return { face, geometry };
  });
  if (flat !== source) flat.dispose();
  source.dispose();
  return parts;
}
