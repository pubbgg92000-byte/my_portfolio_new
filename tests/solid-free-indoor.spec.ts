import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { cameraBlocked } from "../components/world/camera-walls";
import { nearestSeat, seatsTaken, standSpot } from "../components/world/hero-actions";
import { groundHeight, insideHall, resolvePosition } from "../components/world/layout";
import { ceilingY, FURNITURE, ROOMS, roomAt, STAIRS } from "../components/world/mansion-derive";
import { floorY } from "../components/world/mansion-rooms";
import { Nav, unpackNav } from "../components/world/nav";
import { castArm, clearPivot, MOVE, newBody, stepBody, type Env } from "../components/world/people-player";
import { allFrees, allSolids, approaches, floorOf, shapeGap, wallBetween } from "../components/world/solid-audit-indoor";
import { TOUR } from "../components/world/tour";

test.skip(({ isMobile }) => !!isMobile, "logic only");

const env: Env = { ground: groundHeight, resolve: resolvePosition, indoor: insideHall, blocked: cameraBlocked };
const SOLIDS = allSolids(), FREES = allFrees();
const count = (items: { cat: string; storey: number }[]) => {
  const out: Record<string, Record<number, number>> = {};
  for (const i of items) { out[i.cat] ??= {}; out[i.cat][i.storey] = (out[i.cat][i.storey] ?? 0) + 1; }
  return out;
};
const radiusOf = (storey: number) => (storey >= 3 ? MOVE.outdoor.radius : MOVE.indoor.radius);
const free = (x: number, z: number, storey: number, r = .3) => { const [rx, rz] = resolvePosition(x, z, r, floorOf(storey)); return Math.hypot(rx - x, rz - z) < .02; };
/** Walks a body at walking pace towards a point and returns where it ends. */
function walkTo(from: [number, number], to: [number, number], storey: number, seconds = 5) {
  const b = newBody(from[0], floorOf(storey), from[1]);
  for (let t = 0; t < seconds; t += 1 / 60) {
    const dx = to[0] - b.x, dz = to[1] - b.z, d = Math.hypot(dx, dz);
    stepBody(b, { dx: d > .05 ? dx / d : 0, dz: d > .05 ? dz / d : 0, run: false, jump: false }, 1 / 60, env);
  }
  return b;
}

test("the audit lists solids and frees in every category and storey", () => {
  console.log("SOLIDS", JSON.stringify(count(SOLIDS)));
  console.log("FREES", JSON.stringify(count(FREES)));
  for (const cat of ["wall", "front-door-leaf", "pedestal", "empty-plinth", "empty-bench", "furniture", "theatre-seat", "stair-side", "stair-wedge", "rail", "roof-balustrade", "roof-pavilion", "roof-drum", "roof-tower", "roof-bench"])
    expect(SOLIDS.filter((s) => s.cat === cat).length, cat).toBeGreaterThan(0);
  for (const cat of ["doorway", "front-doorway", "stair-up", "stair-down", "landing", "balcony", "roof-access", "seat", "theatre-aisle", "exhibit-stand", "pedestal-stand", "quick-travel", "indoor-site"])
    expect(FREES.filter((f) => f.cat === cat).length, cat).toBeGreaterThan(0);
});

/* ------------------------------- solids ------------------------------ */
test("every solid stops a body pushed at it from four sides, and neither swallows it nor holds it far away", () => {
  const tooSmall: string[] = [], tooBig: string[] = [], unreached = { n: 0 };
  const byCat: Record<string, { sides: number; small: number; big: number }> = {};
  for (const s of SOLIDS) {
    const r = radiusOf(s.storey), c = (byCat[s.cat] ??= { sides: 0, small: 0, big: 0 });
    for (const a of approaches(s.drawn, 1.6)) {
      // A walker must really be able to stand where the push starts: on that floor, free, not on a flight (flights are climbed, tested on their own).
      const onFlight = !s.cat.startsWith("stair") && STAIRS.some((st) => a.from[0] > st.rect[0] - .3 && a.from[0] < st.rect[2] + .3 && a.from[1] > st.rect[1] - .3 && a.from[1] < st.rect[3] + .3);
      if (!free(a.from[0], a.from[1], s.storey, r) || Math.abs(groundHeight(a.from[0], a.from[1], floorOf(s.storey)) - floorOf(s.storey)) > .05 || onFlight || SOLIDS.some((o) => o !== s && shapeGap(o.drawn, ...a.from) < r)) { unreached.n++; continue; }
      // From the middle of the side. Stairs are climbed, not stopped by their steps, so a flight's walls are pushed sideways only.
      const b = walkTo(a.from, a.to, s.storey, 4);
      const gap = shapeGap(s.drawn, b.x, b.z);
      // Something else stands in the way first: not this one's fault, and that one is tested in its own right.
      if (gap > r + .3 && SOLIDS.some((o) => o !== s && shapeGap(o.drawn, b.x, b.z) < r + .45)) { unreached.n++; continue; }
      c.sides++;
      if (gap < r - .15) { c.small++; tooSmall.push(`${s.id} ${gap.toFixed(2)} (${b.x.toFixed(1)},${b.z.toFixed(1)})`); }
      else if (gap > r + .3 + (s.slack?.extra ?? 0)) { c.big++; tooBig.push(`${s.id} ${gap.toFixed(2)} (${b.x.toFixed(1)},${b.z.toFixed(1)})`); }
    }
  }
  console.log("PUSHED", JSON.stringify(byCat), "unreached sides", unreached.n);
  expect(tooSmall, "collider smaller than what is drawn:\n" + tooSmall.join("\n")).toEqual([]);
  expect(tooBig, "collider bigger than what is drawn:\n" + tooBig.join("\n")).toEqual([]);
});

const NAV = (() => { const data = JSON.parse(readFileSync("public/models/world/navmesh-v1.json", "utf8")); return { data, nav: new Nav(unpackNav(data)) }; })();
/** The centre of every polygon of the baked mesh: [x, y, z]. */
function polygonCentres() {
  const { data } = NAV, out: [number, number, number][] = [];
  for (const { at: [tx, ty], v, p } of data.tiles) {
    const ox = data.origin[0] + tx * data.tile, oz = data.origin[2] + ty * data.tile;
    for (let i = 0; i < p.length;) {
      const n = p[i++]; let x = 0, y = 0, z = 0;
      for (let k = 0; k < n; k++) { const c = p[i + k]; x += ox + v[c * 3] * data.cell; y += data.origin[1] + v[c * 3 + 1] * data.high; z += oz + v[c * 3 + 2] * data.cell; }
      out.push([x / n, y / n, z / n]); i += n * 2;
    }
  }
  return out;
}
test("the drum of the dome stops a body all the way round, within a quarter of a metre of the circle it is drawn as", () => {
  const drum = SOLIDS.find((s) => s.cat === "roof-drum")!.drawn as { x: number; z: number; r: number }, r = radiusOf(3), y = floorOf(3);
  let reached = 0;
  for (let k = 0; k < 144; k++) {
    const a = k / 144 * Math.PI * 2, sx = Math.sin(a), cz = Math.cos(a);
    let x = drum.x + sx * (drum.r + 2), z = drum.z + cz * (drum.r + 2);
    // Only from where the roof is: north and south of the drum the balustrade or the stair pavilion is in the way.
    if (!free(x, z, 3, r) || Math.abs(groundHeight(x, z, y) - y) > .1) continue;
    reached++;
    for (let i = 0; i < 120; i++) [x, z] = resolvePosition(x - sx * .04, z - cz * .04, r, y);
    const gap = Math.hypot(x - drum.x, z - drum.z) - drum.r - r;
    expect(gap, `into the drum at ${Math.round(a * 180 / Math.PI)} degrees`).toBeGreaterThan(-.25);
    expect(gap, `held off the drum at ${Math.round(a * 180 / Math.PI)} degrees`).toBeLessThan(.25);
  }
  expect(reached).toBeGreaterThan(90);
});

test("no walkable polygon of the navigation mesh has its centre inside a solid", () => {
  const centres = polygonCentres().filter(([x, , z]) => x > -52 && x < 52 && z > -56 && z < 0), bad: string[] = [];
  for (const s of SOLIDS) {
    const lo = floorOf(s.storey) - .4, hi = s.cat.startsWith("stair") ? floorY(2) + 1 : floorOf(s.storey) + 1.2;
    for (const [x, y, z] of centres) if (y > lo && y < hi && shapeGap(s.drawn, x, z) < 0) bad.push(`${s.id} (${x.toFixed(1)},${y.toFixed(1)},${z.toFixed(1)})`);
  }
  expect(bad, bad.join("\n")).toEqual([]);
});

/* -------------------------------- frees ------------------------------ */
/** Walks a polyline with a fat body (radius .45) in small steps: returns the largest push off the line, and the slice of the walk that was blocked. */
function sweep(line: [number, number][], storey: number, r: number) {
  let worst = 0, at = "";
  for (let i = 1; i < line.length; i++) {
    const [a, b] = [line[i - 1], line[i]], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / .1));
    for (let k = 0; k <= n; k++) {
      const x = a[0] + (b[0] - a[0]) * k / n, z = a[1] + (b[1] - a[1]) * k / n, [rx, rz] = resolvePosition(x, z, r, floorOf(storey));
      const d = Math.hypot(rx - x, rz - z);
      if (d > worst) { worst = d; at = `${x.toFixed(2)},${z.toFixed(2)}`; }
    }
  }
  return { worst, at };
}
test("every doorway, balcony way and roof way can be walked end to end, both ways, by a wide body", () => {
  const bad: string[] = [];
  for (const f of FREES.filter((f) => f.line)) {
    for (const dir of [1, -1]) {
      const line = dir > 0 ? f.line! : [...f.line!].reverse();
      const { worst, at } = sweep(line, f.storey, .45);
      if (worst > .25) bad.push(`${f.id} ${dir > 0 ? "there" : "back"}: pushed ${worst.toFixed(2)} at ${at}`);
    }
  }
  expect(bad, bad.join("\n")).toEqual([]);
});
test("a doorway leaves at least a metre clear between its jambs", () => {
  const bad: string[] = [];
  for (const f of FREES.filter((f) => f.cat === "doorway" || f.cat === "front-doorway")) {
    const [a, b] = f.line!, horizontal = Math.abs(b[0] - a[0]) < Math.abs(b[1] - a[1]); // the walk runs along z, so the wall runs along x
    const mid: [number, number] = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    let lo = 0, hi = 0;
    for (const sign of [-1, 1]) { let t = 0; for (; t < f.width! / 2 + 1; t += .05) { const [x, z] = horizontal ? [mid[0] + sign * t, mid[1]] : [mid[0], mid[1] + sign * t]; if (!free(x, z, f.storey, 0)) break; } if (sign < 0) lo = t; else hi = t; }
    if (lo + hi < 1) bad.push(`${f.id}: ${(lo + hi).toFixed(2)} m clear of ${f.width}`);
  }
  expect(bad, bad.join("\n")).toEqual([]);
});

test("stairs climb and descend steadily, with no stop and no lip at either end", () => {
  const bad: string[] = [];
  for (const f of FREES.filter((f) => f.stair)) {
    const { rect: [x0, z0, x1, z1], dir, floor } = f.stair!, up = f.cat === "stair-up", mx = (x0 + x1) / 2, mz = (z0 + z1) / 2;
    const foot: [number, number] = dir === "n" ? [mx, z1 + 1.2] : dir === "s" ? [mx, z0 - 1.2] : dir === "e" ? [x0 - 1.2, mz] : [x1 + 1.2, mz];
    const head: [number, number] = dir === "n" ? [mx, z0 - 1.2] : dir === "s" ? [mx, z1 + 1.2] : dir === "e" ? [x1 + 1.2, mz] : [x0 - 1.2, mz];
    const [from, to] = up ? [foot, head] : [head, foot], yFrom = floorY(up ? floor : floor + 1), yTo = floorY(up ? floor + 1 : floor);
    const b = newBody(from[0], yFrom, from[1]);
    let last = b.y, jump = 0, still = 0, stuck = 0;
    for (let t = 0; t < 20; t += 1 / 60) {
      const dx = to[0] - b.x, dz = to[1] - b.z, d = Math.hypot(dx, dz);
      if (d < .15) break;
      const x0p = b.x, z0p = b.z;
      stepBody(b, { dx: dx / d, dz: dz / d, run: false, jump: false }, 1 / 60, env);
      jump = Math.max(jump, Math.abs(b.y - last)); last = b.y;
      // Stopped for more than a quarter of a second once it was up to speed.
      if (t > 1 && Math.hypot(b.x - x0p, b.z - z0p) < MOVE.indoor.walk / 60 * .3) { still++; stuck = Math.max(stuck, still); } else still = 0;
    }
    const where = `${f.id}: ends (${b.x.toFixed(2)},${b.z.toFixed(2)}) y ${b.y.toFixed(2)} of ${yTo}`;
    if (Math.hypot(b.x - to[0], b.z - to[1]) > .3 || Math.abs(b.y - yTo) > .3) bad.push(where);
    else if (jump > .12) bad.push(`${f.id}: height jumps ${jump.toFixed(2)} in one move`);
    else if (stuck > 15) bad.push(`${f.id}: stops for ${(stuck / 60).toFixed(2)} s`);
  }
  expect(bad, bad.join("\n")).toEqual([]);
});

test("every spot to stand on is free, on its own floor, and in sight of what it looks at", () => {
  const bad: string[] = [];
  for (const f of FREES.filter((f) => f.spot && f.cat !== "pedestal-stand")) {
    const [x, z] = f.spot!, r = f.cat === "indoor-site" ? .4 : .3;
    if (!free(x, z, f.storey, r)) bad.push(`${f.id}: blocked at ${x.toFixed(2)},${z.toFixed(2)}`);
    else if (Math.abs(groundHeight(x, z, floorOf(f.storey)) - floorOf(f.storey)) > .3) bad.push(`${f.id}: not on its floor`);
    else if (f.look && wallBetween([x, z], f.look, f.storey)) bad.push(`${f.id}: a wall stands between it and the work`);
  }
  expect(bad, bad.join("\n")).toEqual([]);
});
test("the tour's stops are free and not behind a wall from where ARIA stands", () => {
  const bad: string[] = [];
  TOUR.forEach((t, i) => {
    const [x, z] = t.view.position, storey = t.view.floor === undefined ? 0 : Math.round((t.view.floor - 3) / 8);
    if (!insideHall(x, z, floorOf(storey))) return;
    if (!free(x, z, storey)) bad.push(`tour ${i} ${t.title}: visitor spot blocked`);
    const [rx, rz] = t.robot;
    if (!free(rx, rz, storey, .3)) bad.push(`tour ${i} ${t.title}: ARIA's spot blocked`);
    if (wallBetween([x, z], [rx, rz], storey)) bad.push(`tour ${i} ${t.title}: a wall between the visitor and ARIA`);
  });
  expect(bad, bad.join("\n")).toEqual([]);
});
test("each pedestal has a free place to stand within reach of its prompt, with a clear view", () => {
  const bad: string[] = [];
  for (const f of FREES.filter((f) => f.cat === "pedestal-stand")) {
    const [px, pz] = f.spot!;
    let ok = false;
    for (let k = 0; k < 16 && !ok; k++) for (const d of [1.5, 1.9, 2.3]) {
      const x = px + Math.sin(k * Math.PI / 8) * d, z = pz + Math.cos(k * Math.PI / 8) * d;
      if (free(x, z, f.storey) && !wallBetween([x, z], [px, pz], f.storey)) { ok = true; break; }
    }
    if (!ok) bad.push(f.id);
  }
  expect(bad, bad.join("\n")).toEqual([]);
});

test("each seat is found from where it is approached, and standing up leaves a free spot in the same room, clear of the furniture", () => {
  const bad: string[] = [];
  const seats = FREES.filter((f) => f.seat);
  for (const f of seats) {
    const s = f.seat!, stand = standSpot({ ...s }), y = s.floor;
    seatsTaken.clear();
    // Approached from the side it is used from: 0.7 m in front of it, the nearest seat is this one.
    const found = nearestSeat(s.x + Math.sin(s.facing) * .7, s.z + Math.cos(s.facing) * .7, y);
    if (!found || Math.hypot(found.seat.x - s.x, found.seat.z - s.z) > .05) bad.push(`${f.id}: not found from its approach`);
    if (!free(stand[0], stand[1], f.storey)) bad.push(`${f.id}: stand-up spot (${stand[0].toFixed(2)},${stand[1].toFixed(2)}) is blocked`);
    const here = roomAt(s.x, s.z, y + .1), there = roomAt(stand[0], stand[1], y + .1);
    if (here && there && here.id !== there.id) bad.push(`${f.id}: stands up in another room (${there.id}, from ${here.id})`);
    const own = FURNITURE.find((o) => o.floor === Math.round((y - 3) / 8) && s.x > o.box.minX && s.x < o.box.maxX && s.z > o.box.minZ && s.z < o.box.maxZ);
    if (own) {
      const dx = Math.max(own.box.minX - stand[0], 0, stand[0] - own.box.maxX), dz = Math.max(own.box.minZ - stand[1], 0, stand[1] - own.box.maxZ);
      if (Math.hypot(dx, dz) < .5) bad.push(`${f.id}: stand-up spot only ${Math.hypot(dx, dz).toFixed(2)} m from its own seat`);
    }
    if (FURNITURE.some((o) => o.floor === Math.round((y - 3) / 8) && stand[0] > o.box.minX && stand[0] < o.box.maxX && stand[1] > o.box.minZ && stand[1] < o.box.maxZ)) bad.push(`${f.id}: stand-up spot is inside furniture`);
  }
  console.log("SEATS", seats.length);
  expect(bad, bad.join("\n")).toEqual([]);
});

/* -------------------------------- camera ----------------------------- */
test("the third-person arm never ends beyond a wall, under the floor or over the ceiling, from every room and doorway", () => {
  const spots: { id: string; x: number; z: number; storey: number }[] = [];
  for (const r of ROOMS) {
    if (r.open && !r.parent) continue;
    const storey = Math.min(2, r.floor), cx = (r.bounds[0] + r.bounds[2]) / 2, cz = (r.bounds[1] + r.bounds[3]) / 2;
    // The middle of the room, or the nearest free place to it.
    let best: [number, number] | null = null;
    for (let d = 0; d < 6 && !best; d += .5) for (let k = 0; k < 12 && !best; k++) { const x = cx + Math.cos(k * Math.PI / 6) * d, z = cz + Math.sin(k * Math.PI / 6) * d; if (free(x, z, storey, .45)) best = [x, z]; }
    if (best) spots.push({ id: r.id, x: best[0], z: best[1], storey });
  }
  for (const f of FREES.filter((f) => f.cat === "doorway" || f.cat === "front-doorway")) { const [a, b] = f.line!; spots.push({ id: f.id, x: (a[0] + b[0]) / 2, z: (a[1] + b[1]) / 2, storey: f.storey }); }
  const bad: string[] = []; let n = 0;
  for (const s of spots) {
    const y = floorOf(s.storey);
    for (let k = 0; k < 16; k++) for (const pitch of [-.1, .5]) {
      const yaw = k * Math.PI / 8, cp = Math.cos(pitch), fx = -Math.sin(yaw) * cp, fy = Math.sin(pitch), fz = -Math.cos(yaw) * cp;
      const [qx, qz] = clearPivot(env, s.x, y + 1.55, s.z, .28, y), p0: [number, number, number] = [qx, y + 1.55, qz];
      const len = castArm(env, p0, [-fx, -fy, -fz], 3, .28, .2, y, Infinity), end: [number, number, number] = [p0[0] - fx * len, p0[1] - fy * len, p0[2] - fz * len];
      n++;
      const room = roomAt(end[0], end[2], y + .1);
      const fail = wallBetween([qx, qz], [end[0], end[2]], s.storey) ? "beyond a wall" : end[1] < groundHeight(end[0], end[2], y) + .05 ? "under the floor" : room && end[1] > ceilingY(room) + .01 ? "over the ceiling" : "";
      if (fail) bad.push(`${s.id} yaw ${k} pitch ${pitch}: ${fail} (${end.map((v) => v.toFixed(1)).join(",")})`);
    }
  }
  console.log("CAMERA", spots.length, "spots", n, "arms");
  expect(bad, bad.slice(0, 40).join("\n")).toEqual([]);
});

/* ------------------------------ the navmesh -------------------------- */
/** The mesh point nearest to a spot, if it is within `reach` (Nav.nearest alone answers for any polygon whose box is near). */
const meshWithin = (x: number, y: number, z: number, reach: number) => { const h = NAV.nav.nearest([x, y, z], reach); return !!h && Math.hypot(h[0] - x, h[2] - z) <= reach; };
test("the player's ground and the navigation mesh agree, storey by storey", () => {
  const STEP = .75, X0 = -48.4, X1 = 48.4, Z0 = -50.4, Z1 = -1, nx = Math.round((X1 - X0) / STEP), nz = Math.round((Z1 - Z0) / STEP);
  const lines: string[] = [];
  let totalA = 0, totalB = 0, floors = 0;
  const big: string[] = [];
  for (const storey of [0, 1, 2, 3]) {
    const floor = floorOf(storey), stand = new Uint8Array((nx + 1) * (nz + 1)), mesh = new Uint8Array((nx + 1) * (nz + 1));
    const roomOn = (x: number, z: number) => storey === 3 ? x > X0 && x < X1 && z > Z0 && z < -5.6 : ROOMS.some((r) => r.floor === storey && x >= r.bounds[0] && x < r.bounds[2] && z >= r.bounds[1] && z < r.bounds[3]);
    for (let i = 0; i <= nx; i++) for (let j = 0; j <= nz; j++) {
      const x = X0 + i * STEP, z = Z0 + j * STEP, k = i * (nz + 1) + j;
      const onFlight = STAIRS.some((st) => x > st.rect[0] - .2 && x < st.rect[2] + .2 && z > st.rect[1] - .2 && z < st.rect[3] + .2);
      stand[k] = roomOn(x, z) && free(x, z, storey, .3) && Math.abs(groundHeight(x, z, floor) - floor) < .05 ? 1 : 0;
      // Flights are climbed, not stood on: they are tested on their own. A mesh cell counts only where not even a point-sized walker fits.
      mesh[k] = !onFlight && roomOn(x, z) && meshWithin(x, floor, z, .12) && !(roomOn(x, z) && free(x, z, storey, .1) && Math.abs(groundHeight(x, z, floor) - floor) < .05) ? 1 : 0;
      if (onFlight) stand[k] = 0;
    }
    const clusters = (kind: 0 | 1) => {
      const seen = new Uint8Array(stand.length), out: { area: number; x: number; z: number; w: number; d: number }[] = [];
      for (let s = 0; s < stand.length; s++) {
        const near = (k: number) => (kind === 0 ? stand[k] === 1 && !meshWithin(X0 + Math.floor(k / (nz + 1)) * STEP, floor, Z0 + k % (nz + 1) * STEP, .8) : mesh[k] === 1);
        if (seen[s] || !near(s)) continue;
        const todo = [s]; seen[s] = 1; let n = 0, minI = 1e9, maxI = -1, minJ = 1e9, maxJ = -1;
        while (todo.length) {
          const k = todo.pop()!, i = Math.floor(k / (nz + 1)), j = k % (nz + 1); n++; minI = Math.min(minI, i); maxI = Math.max(maxI, i); minJ = Math.min(minJ, j); maxJ = Math.max(maxJ, j);
          for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]]) {
            const ni = i + di, nj = j + dj; if (ni < 0 || nj < 0 || ni > nx || nj > nz) continue;
            const q = ni * (nz + 1) + nj; if (!seen[q] && near(q)) { seen[q] = 1; todo.push(q); }
          }
        }
        out.push({ area: n * STEP * STEP, x: X0 + (minI + maxI) / 2 * STEP, z: Z0 + (minJ + maxJ) / 2 * STEP, w: (maxI - minI + 1) * STEP, d: (maxJ - minJ + 1) * STEP });
      }
      return out;
    };
    const a = clusters(0), b = clusters(1), sum = (c: typeof a) => c.reduce((n, o) => n + o.area, 0);
    totalA += sum(a); totalB += sum(b);
    if (storey < 3) { floors += sum(a) + sum(b); for (const c of [...a, ...b]) if (c.area > 2) big.push(`storey ${storey} at ${c.x.toFixed(1)},${c.z.toFixed(1)} ${c.area.toFixed(1)} m2`); }
    lines.push(`storey ${storey}: stand-but-no-mesh ${sum(a).toFixed(1)} m2 (${a.length} patches), mesh-but-no-stand ${sum(b).toFixed(1)} m2 (${b.length} patches)`);
    for (const c of a.filter((o) => o.area > (process.env.GRID_ALL ? 0 : 2))) lines.push(`   NO-MESH ${c.area.toFixed(1)} m2 at ${c.x.toFixed(1)},${c.z.toFixed(1)} (${c.w.toFixed(1)} x ${c.d.toFixed(1)})  ${roomAt(c.x, c.z, floor + .1)?.id ?? "-"}`);
    for (const c of b.filter((o) => o.area > (process.env.GRID_ALL ? 0 : 2))) lines.push(`   NO-STAND ${c.area.toFixed(1)} m2 at ${c.x.toFixed(1)},${c.z.toFixed(1)} (${c.w.toFixed(1)} x ${c.d.toFixed(1)})  ${roomAt(c.x, c.z, floor + .1)?.id ?? "-"}`);
  }
  console.log("GRID\n" + lines.join("\n") + `\ntotal ${totalA.toFixed(1)} + ${totalB.toFixed(1)} m2`);
  // The roof (storey 3) has no mesh at all: nav-source.ts bakes storeys 0 to 2, and the roof is reached by the lift prompt. It is reported, not asserted.
  expect(big, "patches of more than 2 m2 on the three floors:\n" + big.join("\n")).toEqual([]);
  expect(floors, "square metres of disagreement on the three floors").toBeLessThan(15);
});

