/** Merged interior geometry for one mansion room: floor, ceiling, wall faces, mouldings, door and window frames. */
import { COLOURS } from "./wardrobe";
import { Shape, Path, type BufferGeometry } from "three";
import { Builder } from "./mansion-build";
import { emptyFurniture, FRAMES, ANCHORS, PEDESTALS, PLACED, RAILS, WALLS, ceilingY, centre, type Rail, type WallSeg } from "./mansion-derive";
import { stampBook } from "./book-spines";
import { PEDESTAL_TOP } from "./mansion-objects";
import { FLIGHT_STEPS, flightTop, PROPS, STAIRS, STOREY, THEMES, floorY, type Room, type Stair } from "./mansion-rooms";

const lerpHex = (a: string, b: string, t: number) => {
  const pa = parseInt(a.slice(1), 16), pb = parseInt(b.slice(1), 16);
  const c = (s: number) => Math.round(((pa >> s) & 255) * (1 - t) + ((pb >> s) & 255) * t);
  return (c(16) << 16) | (c(8) << 8) | c(0);
};
const dark = (n: number, t: number) => lerpHex("#" + n.toString(16).padStart(6, "0"), "#000000", t);
export const ROTUNDA_DOME = { x: 0, z: -41, radius: 8.4 };

/** Free stretches of a wall face between doorways. */
function freeSpans(seg: WallSeg, gap = 0.35): [number, number][] {
  const out: [number, number][] = [];
  let cur = seg.a;
  for (const d of [...seg.doors].sort((p, q) => p.c - q.c)) {
    const lo = d.c - d.w / 2 - gap;
    if (lo > cur) out.push([cur, lo]);
    cur = d.c + d.w / 2 + gap;
  }
  if (seg.b > cur) out.push([cur, seg.b]);
  return out;
}
/** What is left of a stretch of wall below the sills: windows that reach the floor take their part out. */
function underWindows(seg: WallSeg, lo: number, hi: number): [number, number][] {
  const out: [number, number][] = [];
  let cur = lo;
  for (const w of [...seg.windows].sort((p, q) => p.c - q.c)) {
    if (w.bottom > 1 || w.c < lo || w.c > hi) continue;
    if (w.c - w.w / 2 - .2 > cur) out.push([cur, w.c - w.w / 2 - .2]);
    cur = w.c + w.w / 2 + .2;
  }
  if (hi > cur) out.push([cur, hi]);
  return out;
}

export type RoomGeo = Record<string, BufferGeometry>;

export function buildRoomGeometry(r: Room): RoomGeo {
  const B = new Builder();
  const th = THEMES[r.theme];
  const [x0, z0, x1, z1] = r.bounds;
  const y0 = floorY(r.floor);
  const top = ceilingY(r);
  const trim = th.trim, wallTint = th.wall;
  const panel = lerpHex(wallTint, trim, 0.45);
  const open = !!r.open;

  /* floor and ceiling */
  // Ground-floor rooms sit on the plinth, so lift them slightly off its top.
  B.slab(th.floor, x0, z0, x1, z1, r.floor === 0 ? y0 + .015 : y0, true, th.floor === "carpet" ? "#8d5560" : "#ffffff", th.floor === "carpet" ? 3 : 4);
  if (open) B.slab("ceil", x0, z0, x1, z1, y0, false, "#e9dcc4");
  if (!open) {
    if (r.theme === "rotunda") {
      const s = new Shape();
      s.moveTo(x0, z0); s.lineTo(x1, z0); s.lineTo(x1, z1); s.lineTo(x0, z1); s.closePath();
      const h = new Path(); h.absarc(ROTUNDA_DOME.x, ROTUNDA_DOME.z, ROTUNDA_DOME.radius, 0, Math.PI * 2, true); s.holes.push(h);
      B.planeShape("ceil", s, top, -1, "#efe4cf");
    } else B.slab(r.theme === "hall" ? "fresco" : "ceil", x0, z0, x1, z1, top, false, "#f2e8d4", 8);
  }
  const w = x1 - x0, d = z1 - z0;

  if (!open) {
    // Border inlay and rug.
    // Wooden floors get a darker wood border. A pale tint of the accent colour looked like a gap under the wall.
    const inset = 0.45, bw = 0.5, bc = th.floor === "parquet" || th.floor === "wood" ? "#8a5f3d" : lerpHex(th.accent, "#ffffff", 0.35);
    const fy = y0 + 0.006;
    B.box("trim", (x0 + x1) / 2, fy, z0 + inset + bw / 2, w - 2 * inset, 0.012, bw, bc);
    B.box("trim", (x0 + x1) / 2, fy, z1 - inset - bw / 2, w - 2 * inset, 0.012, bw, bc);
    B.box("trim", x0 + inset + bw / 2, fy, (z0 + z1) / 2, bw, 0.012, d - 2 * inset - 2 * bw, bc);
    B.box("trim", x1 - inset - bw / 2, fy, (z0 + z1) / 2, bw, 0.012, d - 2 * inset - 2 * bw, bc);
    if (th.rug && w > 9 && d > 7) {
      const rw = Math.min(w - 7, 12), rd = Math.min(d - 6, 9);
      const [cx, cz] = centre(r);
      B.box("velvet", cx, y0 + 0.02, cz, rw, 0.03, rd, th.rug, 2);
      B.box("gold", cx, y0 + 0.037, cz - rd / 2 + 0.3, rw - 0.6, 0.006, 0.08, "#d9b46a");
      B.box("gold", cx, y0 + 0.037, cz + rd / 2 - 0.3, rw - 0.6, 0.006, 0.08, "#d9b46a");
      B.box("gold", cx - rw / 2 + 0.3, y0 + 0.037, cz, 0.08, 0.006, rd - 0.6, "#d9b46a");
      B.box("gold", cx + rw / 2 - 0.3, y0 + 0.037, cz, 0.08, 0.006, rd - 0.6, "#d9b46a");
    }
    // Ceiling coffers and rose.
    const nx = Math.max(1, Math.round(w / 4)), nz = Math.max(1, Math.round(d / 4));
    const cy = top - 0.07;
    for (let i = 1; i < nx; i++) B.box("trim", x0 + (w * i) / nx, cy, (z0 + z1) / 2, 0.28, 0.14, d - 0.6, trim);
    for (let j = 1; j < nz; j++) B.box("trim", (x0 + x1) / 2, cy, z0 + (d * j) / nz, w - 0.6, 0.14, 0.28, trim);
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
      const cx = x0 + (w * (i + 0.5)) / nx, cz = z0 + (d * (j + 0.5)) / nz;
      B.column("gold", cx, top - 0.16, cz, 0.38, 0.09, "#d9b46a", 14);
      if (r.theme === "hall" || r.theme === "foyer" || r.theme === "salon") {
        const hw = Math.min(w / nx, d / nz) / 2 - 0.55, py = top - 0.1;
        B.quadAuto("fresco", [[cx - hw, py, cz - hw], [cx + hw, py, cz - hw], [cx + hw, py, cz + hw], [cx - hw, py, cz + hw]], [0, -1, 0], "#ffffff");
        for (const s of [-1, 1]) {
          B.box("gold", cx, py + 0.02, cz + s * hw, hw * 2 + 0.12, 0.06, 0.1, "#d9b46a");
          B.box("gold", cx + s * hw, py + 0.02, cz, 0.1, 0.06, hw * 2 + 0.12, "#d9b46a");
        }
      }
    }
  }

  /* walls */
  for (const s of WALLS) {
    if (!s.rooms.includes(r.id)) continue;
    const facing = (s.exterior ? -s.outward : s.rooms[0] === r.id ? -1 : 1) as 1 | -1;
    const t2 = s.t / 2;
    const base = y0 + (s.floor - r.floor) * STOREY;
    B.wallFace("wall", s, base, facing * t2, facing, STOREY, wallTint);
    if (!s.exterior && s.rooms[0] === r.id) B.reveals("trim", s, base, trim);
    const off = facing * (t2 + 0.02);
    const put = (key: string, lo: number, hi: number, y: number, hgt: number, depth: number, color: string | number) => {
      const len = hi - lo, mid = (lo + hi) / 2;
      const o = facing * (t2 + depth / 2);
      if (len <= 0.05) return;
      if (s.axis === "x") B.box(key, mid, base + y, s.line + o, len, hgt, depth, color);
      else B.box(key, s.line + o, base + y, mid, depth, hgt, len, color);
    };
    const spans = freeSpans(s, 0.0);
    const hung = FRAMES.filter((f) => f.room === r.id && Math.abs((s.axis === "x" ? f.z : f.x) - s.line) < 0.9);
    for (const [lo, hi] of spans) {
      for (const [a, b] of underWindows(s, lo, hi)) {
        put("trim", a, b, 0.14, 0.28, 0.05, trim);
        put("wall", a, b, 0.66, 0.78, 0.035, panel);
        put("trim", a, b, 1.08, 0.07, 0.075, trim);
      }
      put("trim", lo, hi, STOREY - 0.2, 0.4, 0.14, trim);
      put("gold", lo, hi, STOREY - 0.43, 0.05, 0.1, "#d9b46a");
      put("trim", lo, hi, 4.9, 0.07, 0.06, trim);
      // Pilasters on long runs.
      const n = Math.floor((hi - lo) / 5);
      for (let i = 0; i <= n && hi - lo > 5; i++) {
        const c = lo + 0.25 + ((hi - lo - 0.5) * i) / Math.max(n, 1);
        // Nothing may stick out behind a picture.
        if (hung.some((f) => Math.abs((s.axis === "x" ? f.x : f.z) - c) < f.w / 2 + 0.45)) continue;
        put("trim", c - 0.2, c + 0.2, 0.28 + (STOREY - 0.7) / 2, STOREY - 0.7, 0.1, trim);
        put("gold", c - 0.26, c + 0.26, 0.38, 0.12, 0.13, "#d9b46a");
        put("gold", c - 0.26, c + 0.26, STOREY - 0.55, 0.12, 0.13, "#d9b46a");
        // Wall light: gilded arm, candle lamp and a soft pool on the wall.
        put("gold", c - 0.05, c + 0.05, 3.1, 0.34, 0.2, "#d9b46a");
        put("lamp", c - 0.07, c + 0.07, 3.42, 0.26, 0.2, "#fff0c0");
        put("gold", c - 0.12, c + 0.12, 3.6, 0.04, 0.24, "#d9b46a");
      }
    }
    // Door frames.
    for (const dr of s.doors) {
      B.archStrip("trim", s, base, dr, off, facing, 0.24, trim);
      B.archStrip("gold", s, base, { ...dr, w: dr.w + 0.5, h: dr.h + 0.25 }, off + facing * 0.012, facing, 0.05, "#d9b46a");
      const hi = dr.h - dr.w / 2 + dr.w / 2;
      put("gold", dr.c - 0.12, dr.c + 0.12, hi + 0.38, 0.28, 0.12, "#d9b46a");
    }
    // Windows: frames, sills and curtains.
    for (const win of s.windows) {
      B.archStrip("trim", s, base, win, off, facing, 0.2, trim);
      put("trim", win.c - win.w / 2 - 0.2, win.c + win.w / 2 + 0.2, win.bottom - 0.08, 0.12, 0.22, trim);
      const cr = lerpHex(th.accent, "#5a1f2a", 0.5);
      const cw = 0.55, ch = win.h + 1.1;
      for (const side of [-1, 1]) {
        const lo = win.c + side * (win.w / 2 + 0.55) - cw / 2;
        for (let k = 0; k < 6; k++) {
          const a = lo + (cw * k) / 6;
          put("velvet", a, a + cw / 6, win.bottom + ch / 2 - 0.5, ch - (k % 2 ? 0.08 : 0), k % 2 ? 0.2 : 0.34, dark(cr, k % 2 ? 0.28 : 0));
        }
        // Tieback.
        put("gold", win.c + side * (win.w / 2 + 0.55) - cw / 2, win.c + side * (win.w / 2 + 0.55) + cw / 2, win.bottom + 0.9, 0.1, 0.4, "#d9b46a");
      }
      put("velvet", win.c - win.w / 2 - 1.2, win.c + win.w / 2 + 1.2, win.bottom + ch - 0.8, 0.5, 0.36, dark(cr, 0.15));
      put("gold", win.c - win.w / 2 - 1.3, win.c + win.w / 2 + 1.3, win.bottom + ch - 0.45, 0.14, 0.3, "#d9b46a");
    }
    // Fake mirrors in the great hall.
    if (r.theme === "hall") {
      for (const [lo, hi] of freeSpans(s, 0.5)) {
        const n = Math.floor((hi - lo - 0.4) / 4.2);
        for (let i = 0; i < n; i++) {
          const c = lo + ((hi - lo) * (i + 0.5)) / n;
          const mw = 2.7, mh = 4.5, my = 1.4 + mh / 2;
          put("gold", c - mw / 2 - 0.14, c + mw / 2 + 0.14, my, mh + 0.28, 0.09, "#d9b46a");
          put("mirror", c - mw / 2, c + mw / 2, my, mh, 0.1, "#ffffff");
          put("gold", c - mw / 2 - 0.2, c + mw / 2 + 0.2, my + mh / 2 + 0.2, 0.18, 0.13, "#e6c47a");
        }
      }
    }
  }

  for (const p of PEDESTALS) if (p.room === r.id) {
    B.box("trim", p.x, y0 + 0.08, p.z, 0.94, 0.16, 0.94, trim);
    B.box("marble", p.x, y0 + 0.55, p.z, 0.74, 0.8, 0.74, "#f4f1ea");
    B.box("gold", p.x, y0 + 0.98, p.z, 0.84, 0.05, 0.84, "#d9b46a");
    B.box("marble", p.x, y0 + PEDESTAL_TOP - 0.03, p.z, 0.8, 0.06, 0.8, "#fbf8f0");
  }
  if (r.empty) for (const e of emptyFurniture(r)) {
    if (e.kind === "plinth") {
      B.box("marble", e.x, y0 + 0.55, e.z, 1, 1.1, 1, "#f4f1ea");
      B.box("gold", e.x, y0 + 1.13, e.z, 1.12, 0.06, 1.12, "#d9b46a");
      B.box("trim", e.x, y0 + 0.06, e.z, 1.14, 0.12, 1.14, trim);
    } else {
      const wide = e.w, dep = e.d;
      B.box("wood", e.x, y0 + 0.42, e.z, wide, 0.1, dep, "#6b4a2d");
      B.box("velvet", e.x, y0 + 0.5, e.z, wide - 0.1, 0.1, dep - 0.1, "#2f4d58");
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) B.box("gold", e.x + sx * (wide / 2 - 0.1), y0 + 0.2, e.z + sz * (dep / 2 - 0.1), 0.07, 0.4, 0.07, "#d9b46a");
    }
  }

  /* picture lights and light pools */
  for (const f of FRAMES) {
    if (f.room !== r.id) continue;
    const nx = Math.sin(f.rotY), nz = Math.cos(f.rotY);
    B.box("lamp", f.x + nx * 0.3, f.y + f.h / 2 + 0.28, f.z + nz * 0.3, Math.abs(nz) > 0.5 ? Math.min(f.w * 0.5, 2) : 0.1, 0.05, Math.abs(nx) > 0.5 ? Math.min(f.w * 0.5, 2) : 0.1, "#fff2c8");
    B.box("gold", f.x + nx * 0.18, f.y + f.h / 2 + 0.22, f.z + nz * 0.18, Math.abs(nz) > 0.5 ? 0.9 : 0.07, 0.07, Math.abs(nx) > 0.5 ? 0.9 : 0.07, "#c9a45c");
    // Frame: dark backing and a gold border.
    {
      const ux2 = nz, uz2 = -nx, bw = f.exhibit.kind === "screen" ? 0.24 : 0.13;
      const sizeX = (a: number) => Math.abs(ux2) > 0.5 ? a : 0.09, sizeZ = (a: number) => Math.abs(uz2) > 0.5 ? a : 0.09;
      const colr = f.exhibit.kind === "screen" ? "#1b1b1f" : "#d9b46a";
      const put = (cu: number, cv: number, wu: number, hv: number, depth: number, key: string, c: string) => B.box(key, f.x + ux2 * cu + nx * depth / 2, f.y + cv, f.z + uz2 * cu + nz * depth / 2, Math.abs(ux2) > 0.5 ? wu : depth, hv, Math.abs(uz2) > 0.5 ? wu : depth, c);
      void sizeX; void sizeZ;
      put(0, 0, f.w + bw * 2, f.h + bw * 2, 0.05, "trim", "#17232b");
      put(0, f.h / 2 + bw / 2, f.w + bw * 2, bw, 0.11, "gold", colr);
      put(0, -f.h / 2 - bw / 2, f.w + bw * 2, bw, 0.11, "gold", colr);
      put(-f.w / 2 - bw / 2, 0, bw, f.h, 0.11, "gold", colr);
      put(f.w / 2 + bw / 2, 0, bw, f.h, 0.11, "gold", colr);
    }
    // Wash on the wall, additive.
    const gw = f.w * 1.8, gh = f.h * 1.8;
    const ux = nz, uz = -nx; // along the wall
    const p = (a: number, b: number): [number, number, number] => [f.x + ux * a + nx * 0.015, f.y + b, f.z + uz * a + nz * 0.015];
    B.quad("glow", [p(-gw / 2, -gh / 2), p(gw / 2, -gh / 2), p(gw / 2, gh / 2), p(-gw / 2, gh / 2)], [nx, 0, nz], "#ffe7b0", [[0, 0], [1, 0], [1, 1], [0, 1]]);
  }
  for (const p of PLACED) {
    if (p.room !== r.id || !("hang" in PROPS[p.m]) || p.y < 0.5) continue;
    B.box("gold", p.x, top - p.y / 2, p.z, 0.05, p.y, 0.05, "#d9b46a");
    B.column("gold", p.x, top - 0.12, p.z, 0.3, 0.12, "#d9b46a", 10);
  }
  for (const a of ANCHORS) {
    if (a.room !== r.id) continue;
    const rad = Math.min(5.5, Math.max(3.2, Math.min(w, d) * 0.4));
    const fy = y0 + 0.045;
    B.quad("glow", [[a.x - rad, fy, a.z + rad], [a.x + rad, fy, a.z + rad], [a.x + rad, fy, a.z - rad], [a.x - rad, fy, a.z - rad]], [0, 1, 0], a.color, [[0, 0], [1, 0], [1, 1], [0, 1]]);
  }

  for (const p of PLACED) if (p.room === r.id && p.m === "bookcase") addBookcase(B, p.x, p.y + y0, p.z, p.rotY, p.scale);
  for (const p of PLACED) if (p.room === r.id && p.m === "wardrobe") addWardrobe(B, p.x, p.y + y0, p.z, p.rotY);

  /* railings of landings and terraces, stair bodies */
  for (const rl of RAILS) if (rl.room === r.id && r.id !== "terrace") addRail(B, rl, y0, trim);
  if (r.theme === "rotunda") for (const st of STAIRS) addFlight(B, st, trim);
  return B.build();
}

export function addRail(B: Builder, rl: Rail, y0: number, trim: string) {
  const len = rl.b - rl.a, n = Math.max(2, Math.round(len / 0.32));
  const ry = y0;
  if (rl.axis === "x") {
    B.box("gold", (rl.a + rl.b) / 2, ry + 1.12, rl.line, len, 0.1, 0.18, "#d9b46a");
    B.box("trim", (rl.a + rl.b) / 2, ry + 0.1, rl.line, len, 0.2, 0.22, trim);
    for (let i = 0; i <= n; i++) B.column("trim", rl.a + (len * i) / n, ry + 0.2, rl.line, 0.045, 0.92, trim, 8);
  } else {
    B.box("gold", rl.line, ry + 1.12, (rl.a + rl.b) / 2, 0.18, 0.1, len, "#d9b46a");
    B.box("trim", rl.line, ry + 0.1, (rl.a + rl.b) / 2, 0.22, 0.2, len, trim);
    for (let i = 0; i <= n; i++) B.column("trim", rl.line, ry + 0.2, rl.a + (len * i) / n, 0.045, 0.92, trim, 8);
  }
}

/** A straight flight: flush treads and risers, plaster stringers and soffit, a continuous gilded handrail and balusters. */
function addFlight(B: Builder, st: Stair, trim: string) {
  const [x0, z0, x1, z1] = st.rect;
  const sy = floorY(st.floor), L = z1 - z0, steps = FLIGHT_STEPS;
  const zAt = (t: number) => (st.dir === "n" ? z1 - L * t : z0 + L * t);
  const ramp = (t: number) => sy + STOREY * t;
  const topOf = (i: number) => sy + flightTop(i);
  const sgn = st.dir === "n" ? -1 : 1; // z direction of climbing
  const mx = (x0 + x1) / 2;
  for (let i = 0; i < steps; i++) {
    const zf = zAt(i / steps), zh = zAt((i + 1) / steps), top = topOf(i), prev = i === 0 ? sy : topOf(i - 1);
    B.quadAuto("marble", [[x0, top, zf], [x1, top, zf], [x1, top, zh], [x0, top, zh]], [0, 1, 0], "#ffffff", [[0, 0], [1, 0], [1, 0.4], [0, 0.4]]);
    B.quadAuto("wall", [[x0, prev, zf], [x1, prev, zf], [x1, top, zf], [x0, top, zf]], [0, 0, -sgn], "#f6efe0");
    // Carpet runner and brass rods.
    B.box("velvet", mx, top + 0.012, (zf + zh) / 2, (x1 - x0) * 0.55, 0.024, Math.abs(zh - zf) * 0.78, "#7a1f2b");
  }
  for (const x of [x0, x1]) {
    const out = x === x0 ? -1 : 1;
    const bottom = (t: number) => (st.floor === 0 ? sy : ramp(t) - 0.5);
    for (const [xx, nn] of [[x + out * 0.0, out], [x - out * 0.2, -out]] as const) {
      B.quadAuto("wall", [[xx, bottom(0), zAt(0)], [xx, bottom(1), zAt(1)], [xx, ramp(1) + 0.02, zAt(1)], [xx, ramp(0) + 0.02, zAt(0)]], [nn, 0, 0], "#f6efe0", [[0, 0], [1, 0], [1, 0.5], [0, 0.5]]);
    }
    // Handrail, balusters and newel posts.
    const hy = 1.0;
    B.bar("gold", [x - out * 0.1, ramp(0) + hy, zAt(0)], [x - out * 0.1, ramp(1) + hy, zAt(1)], 0.09, 0.07, "#d9b46a");
    B.bar("trim", [x - out * 0.1, ramp(0) + 0.1, zAt(0)], [x - out * 0.1, ramp(1) + 0.1, zAt(1)], 0.07, 0.07, trim);
    for (let i = 0; i < steps; i += 1) {
      const t = (i + 0.5) / steps, z = zAt(t), top = topOf(i);
      B.column("trim", x - out * 0.1, top, z, 0.022, ramp(t) + hy - top, trim, 6);
    }
    for (const t of [0, 1]) {
      B.box("trim", x - out * 0.1, ramp(t) + 0.6, zAt(t), 0.16, 1.2, 0.16, trim);
      B.box("gold", x - out * 0.1, ramp(t) + 1.28, zAt(t), 0.2, 0.1, 0.2, "#d9b46a");
    }
  }
  // The high end of a ground-floor flight is open underneath: a plaster wall closes it, and stops a walker there.
  if (st.floor === 0) B.quadAuto("wall", [[x0, sy, zAt(1)], [x1, sy, zAt(1)], [x1, ramp(1), zAt(1)], [x0, ramp(1), zAt(1)]], [0, 0, sgn], "#f6efe0", [[0, 0], [1, 0], [1, 2], [0, 2]]);
  if (st.floor > 0) B.quadAuto("wall", [[x0, ramp(0) - 0.5, zAt(0)], [x1, ramp(0) - 0.5, zAt(0)], [x1, ramp(1) - 0.5, zAt(1)], [x0, ramp(1) - 0.5, zAt(1)]], [0, -1, 0], "#efe6d2");
}

/** The open wardrobe: suits on two rails, folded shirts and shoes on the shelves between them, drawers below. Merged into the room mesh. */
function addWardrobe(B: Builder, px: number, y0: number, pz: number, rot: number) {
  const W = 3, D = .6, H = 2.8, sx = Math.round(Math.sin(rot)), cx = Math.round(Math.cos(rot)), turned = Math.abs(sx) > .7;
  const bx = (key: string, u: number, y: number, w: number, bw: number, bh: number, bd: number, c: string) =>
    B.box(key, px + cx * u + sx * w, y0 + y, pz - sx * u + cx * w, turned ? bd : bw, bh, turned ? bw : bd, c);
  const wood = "#6b4429", dark = "#3f2817", brass = "#c9a45c";
  bx("wood", 0, H / 2, .1, W, H, .2, dark); // deep enough to hide the pilaster on the wall behind it
  for (const u of [-W / 2 + .03, -.5, .5, W / 2 - .03]) bx("wood", u, H / 2, D / 2, .06, H, D, wood);
  for (const y of [.05, .56, H - .03]) bx("wood", 0, y, D / 2, W, .06, D, wood);
  bx("wood", 0, H + .05, D / 2 + .03, W + .1, .1, D + .06, wood); bx("gold", 0, H + .12, D / 2 + .03, W + .14, .03, D + .1, brass);
  for (const u of [-1, 0, 1]) { bx("wood", u, .3, D - .03, .92, .44, .04, "#7d5233"); bx("gold", u, .32, D + .005, .22, .025, .03, brass); }
  // Suits in the colours of the panel, shoulders narrower than the skirt.
  const suits = COLOURS.jacket.map(([, c]) => c);
  [-1, 1].forEach((side, s) => {
    bx("gold", side, 2.42, D / 2, .92, .03, .03, brass);
    for (let i = 0; i < 6; i++) {
      const u = side + (i - 2.5) * .145, c = suits[(i + s * 5) % suits.length];
      bx("gold", u, 2.36, D / 2, .015, .1, .015, brass);
      bx("trim", u, 2.27, D / 2, .06, .08, .34, c); bx("trim", u, 1.9, D / 2, .085, .66, .42, c); bx("trim", u, 1.27, D / 2, .06, .6, .24, c);
    }
  });
  for (const y of [1.02, 1.46, 1.9, 2.34]) bx("wood", 0, y, D / 2, .94, .035, D, wood);
  COLOURS.shirt.slice(0, 6).forEach(([, c], i) => { for (let k = 0; k < 3; k++) bx("trim", (i % 3 - 1) * .29, (i < 3 ? 1.94 : 1.5) + k * .055, D / 2 + .04, .24, .05, .34, k === 1 ? "#f1efea" : c); });
  COLOURS.shoes.slice(0, 3).forEach(([, c], i) => { for (const o of [-.06, .06]) { bx("trim", (i - 1) * .29 + o, 1.07, D / 2 + .08, .09, .06, .28, c); bx("trim", (i - 1) * .29 + o, 1.12, D / 2 - .01, .08, .07, .1, c); } });
  COLOURS.tie.slice(0, 7).forEach(([, c], i) => bx("trim", (i - 3) * .115, .66, D / 2 + .06, .08, .06, .3, c));
}

/** Wall-height bookcase full of books: carcass, shelves and many varied spines, all merged into the room mesh. */
function addBookcase(B: Builder, px: number, y0: number, pz: number, rot: number, scale: number) {
  const W = 3 * scale, D = 0.55, H = 5.6, shelves = 8, gap = (H - 0.3) / shelves;
  const turned = Math.abs(Math.sin(rot)) > 0.7;
  const sx = Math.round(Math.sin(rot)), cx = Math.round(Math.cos(rot));
  // Local (u across, w forward) to world.
  const wx = (u: number, w: number) => px + cx * u + sx * w, wz = (u: number, w: number) => pz - sx * u + cx * w;
  const bx = (key: string, u: number, y: number, w: number, bw: number, bh: number, bd: number, c: string, omit = "") => {
    const cxw = wx(u, w), czw = wz(u, w);
    if (turned) B.box(key, cxw, y0 + y, czw, bd, bh, bw, c, 2, omit); else B.box(key, cxw, y0 + y, czw, bw, bh, bd, c, 2, omit);
  };
  /** The world's name for a side of the bookcase, for `omit`. */
  const side = (du: number, dw: number) => { const x = cx * du + sx * dw, z = -sx * du + cx * dw; return x > .5 ? "+x" : x < -.5 ? "-x" : z > .5 ? "+z" : "-z"; };
  const unseen = `-y ${side(0, -1)}`, left = side(-1, 0), right = side(1, 0);
  const wood = "#7a5030", dark = "#4a2f1c";
  bx("wood", 0, H / 2, -0.02, W, H, 0.06, dark);
  for (const s of [-1, 1]) bx("wood", s * (W / 2 - 0.04), H / 2, D / 2, 0.08, H, D, wood);
  for (let k = 0; k <= shelves; k++) bx("wood", 0, 0.15 + k * gap, D / 2, W, 0.05, D, wood);
  bx("wood", 0, H + 0.02, D / 2 + 0.03, W + 0.16, 0.14, D + 0.12, wood);
  bx("gold", 0, H + 0.11, D / 2 + 0.07, W + 0.2, 0.04, D + 0.16, "#c9a45c");
  bx("wood", 0, 0.08, D / 2 + 0.02, W + 0.08, 0.16, D + 0.06, dark);
  const pal = ["#7a2430", "#23405a", "#2f5a3c", "#8a6a2a", "#5a3a6a", "#a85a32", "#1f2f3a", "#d9c9a0", "#6a1f1f", "#3e5a5a", "#c9a45c", "#e8dcc0"];
  let seed = Math.abs(Math.round(px * 131 + pz * 71)) + 7, books = seed;
  const rnd = () => ((seed = (seed * 16807 + 11) % 2147483647) / 2147483647);
  for (let k = 0; k < shelves; k++) {
    const base = 0.175 + k * gap;
    let u = -W / 2 + 0.12;
    const row: { u: number; w: number; h: number; d: number; c: string }[] = [];
    while (u < W / 2 - 0.14) {
      const bw = 0.035 + rnd() * 0.04, bh = gap * (0.55 + rnd() * 0.38), bd = 0.26 + rnd() * 0.16;
      if (u + bw > W / 2 - 0.1) break;
      if (rnd() < 0.05) { u += 0.18 + rnd() * 0.2; continue; }
      const c = pal[Math.floor(rnd() * pal.length)];
      row.push({ u, w: bw, h: bh, d: bd, c });
      u += bw + 0.004;
    }
    // The spines are flush, so only the top and what stands above the next book can be seen. A library has two thousand books.
    row.forEach((b, i) => {
      const covered = (n?: { u: number; w: number; h: number }) => !!n && n.h >= b.h && Math.min(Math.abs(b.u - n.u - n.w), Math.abs(n.u - b.u - b.w)) < .01;
      const omit = `${unseen}${covered(row[i - 1]) ? ` ${left}` : ""}${covered(row[i + 1]) ? ` ${right}` : ""}`;
      const from = B.count("trim"), id = books++;
      bx("trim", b.u + b.w / 2, base + b.h / 2, D / 2 + 0.04 + (0.34 - b.d) / 2, b.w, b.h, b.d, b.c, omit);
      B.restamp("trim", from, (corner, [nx, ny, nz]) => stampBook(id, ny > .5 ? "top" : nx * sx + nz * cx > .5 ? "spine" : "board", corner, turned));
    });
  }
}
