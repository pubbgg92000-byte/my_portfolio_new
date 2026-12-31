// What stops the camera: real heights, unlike the flat outlines that stop people. No three.js, so tests/camera.spec.ts can check it.
import { groundHeight, insideHall, LOGGIA, PORTICO, resolvePosition, SEA_REACH } from "./layout";
import { ceilingY, FURNITURE, RAILS, rampHeight, ROOF, roomAt, STAIRS, TOWERS, WALLS } from "./mansion-derive";
import { FLOOR_BASE, floorY, STOREY } from "./mansion-rooms";
import { inQuarter, QUARTER_OVERHEAD } from "./quarter";

/** Mouldings, picture frames and pilasters stand out this far from a wall (m); curtains further. */
const TRIM = .16, CURTAIN = .4;

/** Whether a sphere at this point touches the mansion or anything outdoors. `floor` is the height of the storey the visitor is on. */
export function cameraBlocked(x: number, y: number, z: number, radius: number, floor: number): boolean {
  const near = x > -49.5 && x < 49.5 && z > -51.5 && z < 0;
  if (inQuarter(x, z) && QUARTER_OVERHEAD.some((s) => y > s.y0 - radius && y < s.y1 + radius && x > s.minX - radius && x < s.maxX + radius && z > s.minZ - radius && z < s.maxZ + radius)) return true;
  if (!near) { const [rx, rz] = resolvePosition(x, z, radius, floor, SEA_REACH); return Math.hypot(rx - x, rz - z) > .01; }
  const inside = insideHall(x, z, y);
  // The iron spiral stair from the sky lounge to the roof.
  if (y > floorY(2) - .2 && y < ROOF.y + radius && Math.hypot(x - ROOF.stair.x, z - ROOF.stair.z) < ROOF.stair.radius + .1 + radius) return true;
  // On the roof: the deck, the balustrade, the stair pavilion and the dome.
  if (floor > ROOF.y - 1 && y > ROOF.y - 1.5) {
    if (y < ROOF.y + radius) return true;
    if (y < ROOF.y + TOWERS.top && TOWERS.at.some(([tx, tz]) => Math.max(Math.abs(x - tx), Math.abs(z - tz)) < TOWERS.half + .4 + radius)) return true;
    if (y > ROOF.y + 3.4) return Math.hypot(x, z + 41) < 9.4 + radius && y < ROOF.y + 16;
    const [rx, rz] = resolvePosition(x, z, radius, floor);
    return Math.hypot(rx - x, rz - z) > .01 && (y < ROOF.y + 2 || Math.abs(x) < 12);
  }
  for (const s of WALLS) {
    const base = floorY(s.floor);
    if (y < base - .4 || y > base + STOREY + .4) continue;
    const across = s.axis === "x" ? z - s.line : x - s.line, along = s.axis === "x" ? x : z;
    if (along < s.a - radius || along > s.b + radius) continue;
    const gap = Math.abs(across) - s.t / 2;
    if (gap > CURTAIN + radius) continue;
    // In a doorway: under the arch and between the jambs.
    const h = y - base;
    if (s.doors.some((d) => {
      const u = Math.abs(along - d.c), half = d.w / 2 - radius, spring = d.h - (d.arch ? d.w / 2 : 0);
      return u < half && (h < spring - radius || d.arch && Math.hypot(u, h - spring) < half);
    })) continue;
    if (gap < TRIM + radius) return true;
    // Curtains hang on the inside of outer walls, beside and above each window.
    if (s.exterior && across * s.outward < 0 && s.windows.some((w) => Math.abs(along - w.c) < w.w / 2 + 1.3 + radius && h > w.bottom - .7 - radius)) return true;
  }
  if (inside) {
    const room = roomAt(x, z, floor + .1);
    if (room && y > ceilingY(room) - radius - .1) return true;
    // Landings and upper floors seen from below, as in the rotunda.
    for (const k of [1, 2]) { const slab = floorY(k); if (y > slab - .45 - radius && y < slab + radius && !(floor > slab - 1) && groundHeight(x, z, slab) >= slab - .1) return true; }
  }
  for (const st of STAIRS) {
    const h = rampHeight(st, x, z);
    if (h !== null && y < h + radius && (st.floor === 0 || y > h - .55 - radius)) return true;
  }
  for (const f of FURNITURE) {
    const base = floorY(f.floor);
    if (y < base - .2 || y > base + f.h + radius) continue;
    if (x > f.box.minX - radius && x < f.box.maxX + radius && z > f.box.minZ - radius && z < f.box.maxZ + radius) return true;
  }
  for (const r of RAILS) {
    const base = floorY(r.floor);
    if (y < base - .5 || y > base + 1.25 + radius) continue;
    const across = r.axis === "x" ? z - r.line : x - r.line, along = r.axis === "x" ? x : z;
    if (Math.abs(across) < .15 + radius && along > r.a - radius && along < r.b + radius) return true;
  }
  if (!inside) {
    // The portico: columns, the balcony floor, and the entablature above it.
    for (const cx of PORTICO) if (Math.hypot(x - cx, z + 1.8) < 1.15 + radius && y > FLOOR_BASE - .1) return true;
    // The pavilions at both ends: columns, and the balcony they carry.
    const end = Math.abs(x);
    if (y > FLOOR_BASE - .1 && y < floorY(2) + 1.2 + radius && LOGGIA.x.some((cx) => Math.hypot(end - cx, z - LOGGIA.z) < 1 + radius)) return true;
    if (end > LOGGIA.from - .3 - radius && end < LOGGIA.to + .3 + radius && z > -6.2 && z < LOGGIA.z + 1.3 + radius && y > floorY(2) - 1.3 - radius && y < floorY(2) + 1.2 + radius) return true;
    const slab = floorY(1);
    if (Math.abs(x) < 15.5 + radius && z > -6.2 && z < -1.3 + radius && y > slab - .55 - radius && y < slab + radius && floor < slab - 1) return true;
    if (Math.abs(x) < 17.5 + radius && z > -6.2 && z < .4 + radius && y > floorY(2) - 2 - radius) return true;
  }
  return false;
}
