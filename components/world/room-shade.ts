/**
 * The soft dark where walls, floor and ceiling meet, beside a bookcase and between its shelves: light from all sides reaches less far into
 * a corner. It is baked once, from the walls themselves, into a small picture of the three floors seen from above, each at three heights, which the shader of
 * everything built into the rooms looks at (mansion-materials.ts). Doorways stay clear, because no wall stands there.
 */
import { ClampToEdgeWrapping, DataTexture, LinearFilter, RGBAFormat, UnsignedByteType } from "three";
import { WALLS } from "./mansion-derive";
import { floorY, ROOMS, STOREY } from "./mansion-rooms";
import { shadesOf } from "./window-shade";

/** The house from its north-west corner, points to the metre, and floors. Each floor has three layers: up to the top of a wardrobe, of a bookcase, of the room. */
const X0 = -48, Z0 = -50, W = 96, D = 44, PER = 4, FLOORS = 3, TOPS = [2.95, 5.7, STOREY], LAYERS = TOPS.length;
export const SHADE_SIZE = { w: W * PER, h: D * PER * FLOORS * LAYERS };
/** How much a wall `d` metres away takes: a narrow dark line in the corner and a wide faint one round it. */
export const hidden = (d: number) => .3 * Math.exp(-d / .22) + .2 * Math.exp(-d / 1.1);
const REACH = 3;

/** `from` and `to`: heights above the floor. A `wall` hides only what its long sides face: at a door, the piece beyond it does not stand out. */
type Rect = { x0: number; z0: number; x1: number; z1: number; floor: number; from: number; to: number; wall?: boolean };
/** What light has to go round: walls with their doors cut out, rows of bookcases, wardrobes. */
export function standing(): Rect[] {
  const out: Rect[] = [];
  for (const s of WALLS) {
    const put = (a: number, b: number, from = 0) => { if (b - a > .05) out.push({ ...(s.axis === "x" ? { x0: a, x1: b, z0: s.line - s.t / 2, z1: s.line + s.t / 2 } : { x0: s.line - s.t / 2, x1: s.line + s.t / 2, z0: a, z1: b }), floor: s.floor, from, to: STOREY, wall: true }); };
    let last = s.a;
    for (const d of [...s.doors].sort((p, q) => p.c - q.c)) { put(last, d.c - d.w / 2); put(d.c - d.w / 2, d.c + d.w / 2, d.bottom + d.h); last = d.c + d.w / 2; }
    put(last, s.b);
  }
  for (const room of ROOMS) for (const s of shadesOf(room.id)) {
    if (!s.hollow) continue;
    const turned = Math.abs(s.sin) > .7, hx = turned ? s.hz : s.hx, hz = turned ? s.hx : s.hz, floor = Math.round((s.y - s.hy - floorY(0)) / STOREY);
    out.push({ x0: s.x - hx, x1: s.x + hx, z0: s.z - hz, z1: s.z + hz, floor, from: 0, to: s.hy * 2 });
  }
  return out;
}

/** Red: hidden by what stands to the east or west. Green: to the north or south. Blue: a floor lies here. Alpha: a ceiling. */
export function bakeRoomShade() {
  const { w, h } = SHADE_SIZE, data = new Uint8Array(w * h * 4), rows = D * PER;
  const start = (floor: number, layer: number, j: number) => ((floor * LAYERS + layer) * rows + j) * w;
  for (const room of ROOMS) {
    if (room.open) continue;
    const [i0, j0, i1, j1] = room.bounds.map((v, k) => Math.round((v - (k % 2 ? Z0 : X0)) * PER)), last = room.floor + (room.storeys ?? 1) - 1;
    for (let floor = room.floor; floor <= last; floor++) for (let layer = 0; layer < LAYERS; layer++) for (let j = j0; j < j1; j++) for (let i = i0, at = (start(floor, layer, j) + i0) * 4; i < i1; i++, at += 4) {
      data[at + 2] = floor === room.floor ? 255 : 0; data[at + 3] = floor === last ? 255 : 0;
    }
  }
  const STEP = 32, table = Uint8Array.from({ length: REACH * STEP + 1 }, (_, k) => Math.round(hidden(k / STEP) * 510));
  for (const r of standing()) {
    const i0 = Math.max(0, Math.floor((r.x0 - REACH - X0) * PER)), i1 = Math.min(w - 1, Math.ceil((r.x1 + REACH - X0) * PER));
    const j0 = Math.max(0, Math.floor((r.z0 - REACH - Z0) * PER)), j1 = Math.min(rows - 1, Math.ceil((r.z1 + REACH - Z0) * PER));
    // A layer counts what fills most of it.
    const along = r.z1 - r.z0 > r.x1 - r.x0, layers = TOPS.flatMap((top, k) => { const foot = k ? TOPS[k - 1] : 0; return Math.min(r.to, top) - Math.max(r.from, foot) > (top - foot) * .5 ? [k] : []; });
    for (let j = j0; j <= j1; j++) {
      const z = Z0 + (j + .5) / PER, dz = Math.max(r.z0 - z, z - r.z1, 0), base = layers.map((k) => start(r.floor, k, j));
      for (let i = i0; i <= i1; i++) {
        const x = X0 + (i + .5) / PER, dx = Math.max(r.x0 - x, x - r.x1, 0), d = Math.sqrt(dx * dx + dz * dz);
        if (d > REACH) continue;
        const v = table[Math.round(d * STEP)], to = i * 4 + ((r.wall ? along : dx > dz) ? 0 : 1);
        for (let k = 0; k < base.length; k++) { const at = base[k] * 4 + to; if (v > data[at]) data[at] = v; }
      }
    }
  }
  return data;
}

export const roomShade = { value: null as DataTexture | null };
export function getRoomShade() {
  if (roomShade.value) return roomShade.value;
  const t = new DataTexture(bakeRoomShade(), SHADE_SIZE.w, SHADE_SIZE.h, RGBAFormat, UnsignedByteType);
  t.minFilter = t.magFilter = LinearFilter; t.wrapS = t.wrapT = ClampToEdgeWrapping; t.generateMipmaps = false; t.needsUpdate = true;
  return (roomShade.value = t);
}

/**
 * `roomOpen(p, n)`: how much of the light from all sides reaches a point `p` whose surface faces `n`, 1 in the open. It looks a hand's
 * breadth in front of the surface, so that both sides of a wall ask about their own room, and a wall does not count as hiding itself.
 */
export const ROOM_OPEN = /* glsl */ `
uniform sampler2D uRoomShade;
float roomHidden(float d){ return .3 * exp(-max(d, 0.) / .22) + .2 * exp(-max(d, 0.) / 1.1); }
float roomOpen(vec3 p, vec3 n){
  vec3 q = p + n * .2; float y = (q.y - ${floorY(0).toFixed(3)}) / ${STOREY.toFixed(1)}, k = floor(y), z = (q.z - (${Z0.toFixed(1)})) * ${PER.toFixed(1)}, x = (q.x - (${X0.toFixed(1)})) / ${W.toFixed(1)};
  if (k < 0. || k > ${(FLOORS - 1).toFixed(1)} || x < 0. || x > 1. || z < 0. || z > ${(D * PER).toFixed(1)}) return 1.;
  float h = (y - k) * ${STOREY.toFixed(1)}, e = smoothstep(-.3, .3, h - ${TOPS[0].toFixed(2)}) + smoothstep(-.3, .3, h - ${TOPS[1].toFixed(2)}), l = floor(e);
  vec2 at = vec2(x, ((k * ${LAYERS.toFixed(1)} + l) * ${(D * PER).toFixed(1)} + clamp(z, .5, ${(D * PER - .5).toFixed(1)})) / ${SHADE_SIZE.h.toFixed(1)});
  vec4 s = textureLod(uRoomShade, at, 0.);
  if (e > l) s = mix(s, textureLod(uRoomShade, at + vec2(0., ${(1 / FLOORS / LAYERS).toFixed(6)}), 0.), e - l);
  vec3 a = abs(n); float low = s.b * roomHidden(h), high = s.a * roomHidden(${STOREY.toFixed(1)} - h);
  // Each surface asks about the ones that meet it, not about itself.
  return (1. - s.r * .5 * (1. - a.x)) * (1. - s.g * .5 * (1. - a.z)) * (1. - max(low, high) * (1. - a.y));
}`;
