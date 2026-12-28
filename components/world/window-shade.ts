/**
 * What stands in the light from the windows: furniture, pedestals and people as a few simple shapes, which the shader of the walls and
 * floors asks about on its way back to the window (window-light.tsx). A turned box, or, where nothing about the thing is square, an ellipsoid.
 */
import { PEDESTALS, PLACED, propFootprint, roomById } from "./mansion-derive";
import { PEDESTAL_TOP } from "./mansion-objects";
import { floorY, PROPS, STOREY } from "./mansion-rooms";

/** Shapes the shader holds: furniture first, then `BODY` for each of two people. */
export const SHADES_MOST = 16, BODY = 3;
/** Middle, half sizes, turn. A `hollow` one, such as a bookcase, gives shade to everything but what stands in it. */
export type Shade = { x: number; y: number; z: number; hx: number; hy: number; hz: number; cos: number; sin: number; round: boolean; hollow?: boolean };

const shade = (x: number, y: number, z: number, hx: number, hy: number, hz: number, rot: number, round = false): Shade => ({ x, y, z, hx, hy, hz, cos: Math.cos(rot), sin: Math.sin(rot), round });
const rooms = new Map<string, Shade[]>();
/** Bookcases and wardrobes. Those in one row count as one long case, or each would darken the books of the next. */
function casesOf(id: string, foot: number, here: (x: number, y: number, z: number) => boolean) {
  const out: Shade[] = [];
  for (const p of PLACED) {
    const f = p.m === "bookcase" || p.m === "wardrobe" ? propFootprint(p) : null, y = floorY(p.floor) + p.y;
    if (!f || !here(p.x, y + .01, p.z)) continue;
    const s: Shade = { ...shade(f.x, y + f.h / 2, f.z, f.hw, f.h / 2, f.hd, f.rot), hollow: true };
    // How far the next one is along the row, and out of it.
    const row = out.find((o) => { const dx = s.x - o.x, dz = s.z - o.z; return o.hy === s.hy && Math.abs(o.cos - s.cos) < .01 && Math.abs(o.sin - s.sin) < .01 && Math.abs(dx * o.sin + dz * o.cos) < .1 && Math.abs(dx * o.cos - dz * o.sin) < o.hx + s.hx + .4; });
    if (!row) { out.push(s); continue; }
    const u = (s.x - row.x) * row.cos - (s.z - row.z) * row.sin, lo = Math.min(-row.hx, u - s.hx), hi = Math.max(row.hx, u + s.hx), mid = (lo + hi) / 2;
    row.x += mid * row.cos; row.z -= mid * row.sin; row.hx = (hi - lo) / 2;
  }
  return out;
}
/** Everything that stands in a room, on every storey it reaches. */
export function shadesOf(id: string): Shade[] {
  let list = rooms.get(id);
  if (list) return list;
  rooms.set(id, list = []);
  const room = roomById(id);
  if (!room) return list;
  const [x0, z0, x1, z1] = room.bounds, foot = floorY(room.floor), top = foot + STOREY * (room.storeys ?? 1);
  const here = (x: number, y: number, z: number) => x > x0 && x < x1 && z > z0 && z < z1 && y > foot - .1 && y < top - .5;
  list.push(...casesOf(id, foot, here));
  for (const p of PLACED) {
    const y = floorY(p.floor) + p.y, f = "hang" in PROPS[p.m] || p.m === "bookcase" || p.m === "wardrobe" ? null : propFootprint(p);
    if (!f || !here(p.x, y, p.z)) continue;
    const { x, z, hw, hd, h, rot } = f, back = (depth: number) => [x - Math.sin(rot) * (hd - depth), z - Math.cos(rot) * (hd - depth)] as const;
    // The drawn piece is a little smaller than its outline, so it does not darken its own front.
    if (p.m === "sofa" || p.m === "armchair" || p.m === "chair") {
      const seat = h * .5, [bx, bz] = back(hd * .26);
      list.push(shade(x, y + seat / 2, z, hw * .96, seat / 2, hd * .94, rot), shade(bx, y + (seat + h) / 2, bz, hw * .9, (h - seat) / 2, hd * .24, rot));
    } else if (p.m === "table" || p.m === "coffee" || p.m === "console") list.push(shade(x, y + h - .06, z, hw * .98, .06, hd * .98, rot)); // the legs hardly show
    else if (p.m === "bed") list.push(shade(x, y + .32, z, hw * .95, .32, hd * .95, rot));
    else if (p.m === "plant" || p.m === "plant2" || p.m === "vase" || p.m === "brass" || p.m === "bust" || p.m === "ottoman") list.push(shade(x, y + h * .52, z, hw * .8, h * .5, hd * .8, rot, true));
    else list.push(shade(x, y + h / 2, z, hw * .97, h / 2, hd * .97, rot));
  }
  for (const p of PEDESTALS) if (here(p.x, p.y, p.z)) list.push(shade(p.x, p.y + PEDESTAL_TOP / 2, p.z, .33, PEDESTAL_TOP / 2 - .03, .33, 0), shade(p.x, p.y + PEDESTAL_TOP + .22, p.z, .2, .24, .2, 0, true));
  return list;
}
/** The shapes nearest to the camera that the light can reach across, at most `most`. */
export const nearShades = (id: string, at: { x: number; z: number }, most: number) => shadesOf(id).map((s) => ({ s, d: Math.max(0, Math.hypot(s.x - at.x, s.z - at.z) - (s.hollow ? s.hx : 0)) })).sort((a, b) => a.d - b.d).slice(0, most).map(({ s }) => s);

/** A standing person, feet at `y`: head, trunk with arms, legs. */
export const personShades = (x: number, y: number, z: number, yaw: number): Shade[] => [
  shade(x, y + 1.63, z, .1, .14, .12, yaw, true), shade(x, y + 1.14, z, .25, .4, .15, yaw, true), shade(x, y + .44, z, .16, .52, .13, yaw, true),
];

/**
 * `shaded(p, d)`: the share of light left at `p` when it comes from `d`, 1 to 0. A box counts by how far the light runs through it (a hollow one,
 * with its depth below zero, not for what is inside), a
 * round shape by how near its middle the light passes; both edges grow softer with distance, as the edge of the window does.
 */
export const SHADED = /* glsl */ `
uniform int uShadeN; uniform vec4 uShadeA[${SHADES_MOST}], uShadeB[${SHADES_MOST}];
float shaded(vec3 p, vec3 d){
  float left = 1.;
  for (int i = 0; i < ${SHADES_MOST}; i++) {
    if (i >= uShadeN) break;
    vec4 a = uShadeA[i], b = uShadeB[i];
    vec3 o = p - a.xyz, h = vec3(abs(b.x), a.w, abs(b.y)), q = vec3(b.z * o.x - b.w * o.z, o.y, b.w * o.x + b.z * o.z), e = vec3(b.z * d.x - b.w * d.z, d.y, b.w * d.x + b.z * d.z);
    if (b.y < 0. && all(lessThan(abs(q), h + .06))) continue;
    if (b.x < 0.) {
      q /= h; e /= h; float ee = dot(e, e), t = -dot(q, e) / ee, soft = .1 + .05 * max(t, 0.);
      if (t > 0.) { vec3 c = q + e * t; left *= smoothstep(1. - soft * 1.6, 1. + soft, sqrt(dot(c, c))); }
    } else {
      vec3 m = 1. / (e + vec3(1e-5)), n = m * q, k = abs(m) * h, t1 = -n - k, t2 = -n + k;
      float from = max(max(max(t1.x, t1.y), t1.z), 0.), to = min(min(t2.x, t2.y), t2.z);
      left *= 1. - smoothstep(.02, .06 + .03 * from, to - from);
    }
    if (left < .01) return 0.;
  }
  return left;
}`;
