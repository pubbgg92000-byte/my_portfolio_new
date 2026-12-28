import { existsSync, readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { CIRCLE_OBSTACLES, FESTIVE_TREE, FIXED_CIRCLES, groundHeight, insideHall, MARKET_WALLS, OBSTACLES, PIER, resolveCar, resolvePosition, WADE_RADIUS, WALKER_BARRIERS } from "../components/world/layout";
import { hillHeight } from "../components/world/hills";
import { Nav, type PackedNav, type Pt3, unpackNav } from "../components/world/nav";
import { navStamp } from "../components/world/nav-source";
import { MOVE, newBody, stepBody, type Env } from "../components/world/people-player";
import { approaches, frees, FREE_SOURCES, type Free, insideShape, measure, sdf, solids, SOLID_SOURCES } from "../components/world/solid-audit";
import { treeColliders } from "../components/world/tree-spots";

test.skip(({ isMobile }) => !!isMobile, "logic only");

const R = MOVE.outdoor.radius, CAR_R = 1;
const env: Env = { ground: groundHeight, resolve: resolvePosition, indoor: insideHall };
const BIG = .35, SMALL = .2;

/** The trees stand in the shared list while the world is drawn; a test puts them there and takes them out again. */
function withTrees<T>(run: () => T): T {
  const colliders = treeColliders(false), hut = MARKET_WALLS.map((w) => ({ ...w }));
  CIRCLE_OBSTACLES.push(...colliders, ...hut);
  try { return run(); } finally { for (const c of [...colliders, ...hut]) { const i = CIRCLE_OBSTACLES.indexOf(c); if (i >= 0) CIRCLE_OBSTACLES.splice(i, 1); } }
}
/** The same, without the huts (out of season). */
function withTreesOnly<T>(run: () => T): T {
  const colliders = treeColliders(false);
  CIRCLE_OBSTACLES.push(...colliders);
  try { return run(); } finally { for (const c of colliders) { const i = CIRCLE_OBSTACLES.indexOf(c); if (i >= 0) CIRCLE_OBSTACLES.splice(i, 1); } }
}

const resolveWalker = (x: number, z: number, r: number) => resolvePosition(x, z, r, 0);

const counts = new Map<string, { n: number; big: number; small: number; missing: number; shared: number; excepted: number; nav: number }>();
const tally = (category: string) => { let c = counts.get(category); if (!c) counts.set(category, c = { n: 0, big: 0, small: 0, missing: 0, shared: 0, excepted: 0, nav: 0 }); return c; };

test("every solid thing outdoors stops a walker at what is drawn: no invisible blocker, no walking into the mesh", () => {
  const list = solids(), bad: string[] = [];
  withTrees(() => {
    for (const s of list) {
      const c = tally(s.category); c.n++;
      const stops = measure(s, R, resolveWalker, list);
      if (s.exception) { c.excepted++; if (!stops.some((m) => m && m.offset === -Infinity)) continue; }
      for (const [side, m] of stops.entries()) {
        if (m === null) { c.shared++; continue; }
        const o = m.offset;
        if (o === -Infinity) { c.missing++; bad.push(`${s.category} ${s.id} side ${side}: nothing stops a body at the drawn face (missing collider)`); continue; }
        // Another solid within a body's width of this spot sets the number as well: not this one's fault.
        if (m.crowded) { c.shared++; continue; }
        if (o > (s.big ?? BIG)) { c.big++; bad.push(`${s.category} ${s.id} side ${side}: collider ${o.toFixed(2)} m beyond the drawn edge (too big)`); }
        else if (o < -SMALL - .015) { c.small++; bad.push(`${s.category} ${s.id} side ${side}: body ends ${(-o).toFixed(2)} m inside the drawn edge (too small)`); }
      }
    }
  });
  expect(list.length).toBeGreaterThan(400);
  expect(bad).toEqual([]);
});

test("a body that walks at every kind of solid from four sides never ends inside it (stepBody)", () => {
  const seen = new Set<string>(), bad: string[] = [];
  withTrees(() => {
    for (const s of solids()) {
      if (seen.has(s.category) && !/gate|plinth|column|board|wall/.test(s.category)) continue;
      if (s.exception && seen.has(s.category)) continue;
      seen.add(s.category);
      for (const { dir, reach } of approaches(s.drawn)) {
        const b = newBody(s.drawn.x - dir[0] * (reach + 3), s.drawn.z - dir[1] * (reach + 3), 0);
        if (insideAny(b.x, b.z)) continue;
        b.y = groundHeight(b.x, b.z, 0);
        for (let i = 0; i < 360; i++) stepBody(b, { dx: dir[0], dz: dir[1], run: false, jump: false }, 1 / 60, env);
        if (sdf(s.drawn, b.x, b.z) < 0 && !s.exception) bad.push(`${s.category} ${s.id}: ended inside at ${b.x.toFixed(2)}, ${b.z.toFixed(2)}`);
      }
    }
  });
  expect(bad).toEqual([]);
});
const insideAny = (x: number, z: number) => { const [rx, rz] = resolvePosition(x, z, R, 0); return Math.hypot(rx - x, rz - z) > .004; };

test("a driven car is stopped by every solid thing outdoors too", () => {
  const bad: string[] = [], exemptCars = /bench|fitting|lamp|sign|fence|gate leaf|signpost/;
  withTrees(() => {
    for (const s of solids()) {
      if (s.exception || exemptCars.test(s.category)) continue;
      // Small furniture is crossed by no car because it stands in the pavement or the lanes' reach, so only the big things are asked.
      if (s.drawn.kind === "disc" ? s.drawn.r < .5 : Math.min(s.drawn.w, s.drawn.d) < .9) continue;
      for (const { dir, reach } of approaches(s.drawn)) {
        let x = s.drawn.x - dir[0] * (reach + 5), z = s.drawn.z - dir[1] * (reach + 5);
        if (Math.hypot(resolveCar(x, z, CAR_R)[0] - x, resolveCar(x, z, CAR_R)[1] - z) > .004) continue;
        for (let i = 0; i < 240; i++) [x, z] = resolveCar(x + dir[0] * .05, z + dir[1] * .05, CAR_R);
        if (sdf(s.drawn, x, z) < 0) bad.push(`${s.category} ${s.id}: a car ends inside at ${x.toFixed(2)}, ${z.toFixed(2)}`);
      }
    }
  });
  expect(bad).toEqual([]);
});

test("every collider outdoors belongs to something drawn: nothing invisible stands in the list", () => {
  const list = solids(), stray: string[] = [];
  const near = (x: number, z: number, by: number) => list.some((o) => sdf(o.drawn, x, z) < by);
  for (const o of [...OBSTACLES, ...WALKER_BARRIERS]) { const x = (o.minX + o.maxX) / 2, z = (o.minZ + o.maxZ) / 2; if (!near(x, z, .6)) stray.push(`box at ${x.toFixed(1)}, ${z.toFixed(1)} (${(o.maxX - o.minX).toFixed(1)} x ${(o.maxZ - o.minZ).toFixed(1)})`); }
  // Hill posts belong to hills.ts (the observatory), the trees to env-trees: both are checked there.
  for (const c of FIXED_CIRCLES) if (!near(c.x, c.z, .6) && !(c.radius === 0.15 || c.z < -120)) stray.push(`circle at ${c.x.toFixed(1)}, ${c.z.toFixed(1)} r ${c.radius}`);
  expect(stray).toEqual([]);
});

// A street tree stands in its own pit.
test("no tree trunk stands inside a building, a stand, a bench or any other solid thing", () => {
  const list = solids(), trees = list.filter((s) => s.category === "tree trunk" && s.id.startsWith("tree-")), bad: string[] = [];
  for (const t of trees) for (const o of list) if (o !== t && o.category !== "tree trunk" && o.category !== "pit" && !o.exception && sdf(o.drawn, t.drawn.x, t.drawn.z) < (t.drawn.kind === "disc" ? t.drawn.r : 0)) bad.push(`${t.id} at ${t.drawn.x.toFixed(1)}, ${t.drawn.z.toFixed(1)} is inside ${o.id}`);
  expect(bad).toEqual([]);
});

// ---------------------------------------------------------------------------------------------------------------------------------
// The baked navigation mesh
// ---------------------------------------------------------------------------------------------------------------------------------
const FILE = "public/models/world/navmesh-v1.json";
const NAV_READY = existsSync(FILE) && JSON.parse(readFileSync(FILE, "utf8")).stamp === navStamp();
const data: PackedNav | null = existsSync(FILE) ? JSON.parse(readFileSync(FILE, "utf8")) : null;
const nav = data ? new Nav(unpackNav(data)) : null;

/** Centres of every polygon of the baked mesh. */
function polygonCentres(d: PackedNav) {
  const out: Pt3[] = [], { cell, high, tile, origin } = d;
  for (const { at: [tx, ty], v, p } of d.tiles) {
    const x0 = origin[0] + tx * tile, z0 = origin[2] + ty * tile;
    for (let i = 0; i < p.length;) {
      const n = p[i++]; let sx = 0, sy = 0, sz = 0;
      for (let k = 0; k < n; k++) { const vi = p[i + k] * 3; sx += x0 + v[vi] * cell; sy += origin[1] + v[vi + 1] * high; sz += z0 + v[vi + 2] * cell; }
      i += n * 2; out.push([sx / n, sy / n, sz / n]);
    }
  }
  return out;
}

test("no polygon of the baked navigation mesh stands inside a solid thing (bake it first: npm run navmesh)", () => {
  test.skip(!NAV_READY, "the navmesh file is stale or missing: the lead bakes it after merging");
  const centres = polygonCentres(data!), bad: string[] = [];
  // Round things are measured along their rim: a centre of a big polygon can sit well inside a drawn disc without a vertex doing so.
  withTrees(() => {
    for (const s of solids()) {
      if (s.drawn.kind === "box" && s.drawn.w > 60) continue;
      const hit = centres.filter(([x, y, z]) => sdf(s.drawn, x, z) < -.12 && Math.abs(y - groundHeight(x, z, 0)) < 1.2);
      if (hit.length) { tally(s.category).nav++; bad.push(`${s.category} ${s.id}: ${hit.length} polygon centre(s) inside, e.g. ${hit[0][0].toFixed(1)}, ${hit[0][2].toFixed(1)}`); }
    }
  });
  expect(bad).toEqual([]);
});

// ---------------------------------------------------------------------------------------------------------------------------------
// What must stay free
// ---------------------------------------------------------------------------------------------------------------------------------
type Walked = { reached: boolean; deviation: number; steps: number; stuckAt?: [number, number]; jump: number; endY: number };
/** Walks a line at walking speed with the real body physics and reports how far it strays from the line. */
function walk(points: [number, number][], seconds?: number): Walked {
  const length = points.slice(1).reduce((n, p, i) => n + Math.hypot(p[0] - points[i][0], p[1] - points[i][1]), 0);
  const limit = seconds ?? length / MOVE.outdoor.walk * 1.5 + 4;
  const b = newBody(points[0][0], 0, points[0][1]);
  b.y = groundHeight(b.x, b.z, 0); b.floor = b.y;
  let progress = 0, deviation = 0, jump = 0, ticks = 0;
  const along = (s: number): [number, number] => {
    let left = s;
    for (let i = 1; i < points.length; i++) {
      const seg = Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]);
      if (left <= seg) return [points[i - 1][0] + (points[i][0] - points[i - 1][0]) * left / seg, points[i - 1][1] + (points[i][1] - points[i - 1][1]) * left / seg];
      left -= seg;
    }
    return points[points.length - 1];
  };
  const distance = () => {
    let best = Infinity;
    for (let i = 1; i < points.length; i++) {
      const [ax, az] = points[i - 1], [bx, bz] = points[i], dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((b.x - ax) * dx + (b.z - az) * dz) / (dx * dx + dz * dz || 1)));
      best = Math.min(best, Math.hypot(b.x - ax - dx * t, b.z - az - dz * t));
    }
    return best;
  };
  const dt = 1 / 30;
  for (; ticks * dt < limit; ticks++) {
    // Aim a little ahead of wherever the body is along the line.
    let near = progress, bestD = Infinity;
    for (let s = Math.max(0, progress - 1); s <= Math.min(length, progress + 2.5); s += .1) { const [px, pz] = along(s); const d = Math.hypot(px - b.x, pz - b.z); if (d < bestD) { bestD = d; near = s; } }
    progress = Math.max(progress, near);
    const [tx, tz] = along(Math.min(length, progress + .9)), dx = tx - b.x, dz = tz - b.z, m = Math.hypot(dx, dz) || 1;
    const y0 = b.y;
    stepBody(b, { dx: dx / m, dz: dz / m, run: false, jump: false, top: MOVE.outdoor.walk }, dt, env);
    jump = Math.max(jump, Math.abs(b.y - y0));
    deviation = Math.max(deviation, distance());
    if (progress >= length - .25 && Math.hypot(points[points.length - 1][0] - b.x, points[points.length - 1][1] - b.z) < .6) return { reached: true, deviation, steps: ticks, jump, endY: b.y };
  }
  return { reached: false, deviation, steps: ticks, stuckAt: [b.x, b.z], jump, endY: b.y };
}

test("every seat outdoors: the spot where somebody stands up is free, and one of eight sides leads up to it", () => {
  const seats = frees().filter((f): f is Extract<Free, { kind: "seat" }> => f.kind === "seat"), bad: string[] = [];
  withTreesOnly(() => {
    for (const q of seats) {
      tally("sit zone").n++;
      const [sx, sz] = q.stand, [rx, rz] = resolvePosition(sx, sz, R, 0);
      if (Math.hypot(rx - sx, rz - sz) > .02) { bad.push(`${q.id} at ${q.x.toFixed(1)}, ${q.z.toFixed(1)}: the stand-up spot is pushed ${Math.hypot(rx - sx, rz - sz).toFixed(2)} m`); continue; }
      const open = Array.from({ length: 8 }, (_, k) => { const a = k / 8 * Math.PI * 2, p: [number, number] = [sx + Math.sin(a) * 2, sz + Math.cos(a) * 2]; return walk([p, [sx, sz]]); }).some((w) => w.reached && w.deviation < .3);
      if (!open) bad.push(`${q.id} at ${q.x.toFixed(1)}, ${q.z.toFixed(1)}: nobody can walk up to the stand-up spot from any side`);
    }
  });
  expect(seats.length).toBeGreaterThan(20);
  expect(bad).toEqual([]);
});

const freeWalkerLines = () => frees().filter((f): f is Extract<Free, { kind: "line" }> => f.kind === "line");

test("every path, gate, road, step, shop front, sit approach and way into the water can be walked end to end", () => {
  const bad: string[] = [], list = freeWalkerLines().filter((f) => !f.id.startsWith("market-"));
  withTreesOnly(() => {
    for (const f of list) {
      const w = walk(f.points);
      const c = tally(f.category); c.n++;
      if (!w.reached) bad.push(`${f.category} ${f.id}: stopped near ${w.stuckAt?.map((v) => v.toFixed(1))} (strayed ${w.deviation.toFixed(2)} m)`);
      else if (w.deviation > .3) bad.push(`${f.category} ${f.id}: pushed ${w.deviation.toFixed(2)} m off the line`);
      else if (f.climb && w.jump > .25) bad.push(`${f.category} ${f.id}: height jumps ${w.jump.toFixed(2)} m in one step`);
    }
  });
  expect(list.length).toBeGreaterThan(40);
  expect(bad).toEqual([]);
});

test("steps climb to the plinth and come down again without a jump, and the top is the ground floor", () => {
  const up = walk([[0, 12], [0, 0]]), down = walk([[0, 0], [0, 12]]);
  expect(up.reached && down.reached).toBe(true);
  expect(up.endY).toBeGreaterThan(groundHeight(0, -10, 0) - .2);
  expect(down.endY).toBeLessThan(.3);
  expect(Math.max(up.jump, down.jump)).toBeLessThan(.25);
});

test("the Christmas market leaves its aisles open, and the fir its approach", () => {
  const bad: string[] = [];
  withTrees(() => {
    for (const f of freeWalkerLines().filter((l) => l.id.startsWith("market-"))) { const w = walk(f.points); if (!w.reached || w.deviation > .3) bad.push(`${f.id}: ${w.reached ? `pushed ${w.deviation.toFixed(2)}` : `stopped near ${w.stuckAt?.map((v) => v.toFixed(1))}`}`); }
    const [fx, fz] = [FESTIVE_TREE.x - FESTIVE_TREE.radius - .8, FESTIVE_TREE.z], [rx, rz] = resolvePosition(fx, fz, R, 0);
    if (Math.hypot(rx - fx, rz - fz) > .01) bad.push("the fir's approach is blocked");
  });
  expect(bad).toEqual([]);
});

test("every spot people may use is left where it is, and is on the navigation mesh", () => {
  const spots = frees().filter((f): f is Extract<Free, { kind: "spot" }> => f.kind === "spot" && !f.car), bad: string[] = [], offMesh: string[] = [];
  withTreesOnly(() => {
    for (const s of spots) {
      const c = tally(s.category); c.n++;
      const [rx, rz] = resolvePosition(s.x, s.z, R, 0), pushed = Math.hypot(rx - s.x, rz - s.z);
      if (pushed > .02) bad.push(`${s.category} ${s.id} at ${s.x.toFixed(1)}, ${s.z.toFixed(1)} is pushed ${pushed.toFixed(2)} m`);
      for (const o of solids()) if (!o.exception && insideShape(o.drawn, s.x, s.z)) { bad.push(`${s.category} ${s.id} stands inside ${o.id}`); break; }
      if (nav && NAV_READY && !/seat-stand|place-|tour-/.test(s.id) && !onMesh([s.x, groundHeight(s.x, s.z, 0) + .1, s.z], .5)) offMesh.push(`${s.id}`);
    }
  });
  expect(spots.length).toBeGreaterThan(45);
  expect(bad).toEqual([]);
  expect(offMesh).toEqual([]);
});

test("cars drive the roads and the bay and are not pushed", () => {
  const bad: string[] = [];
  withTreesOnly(() => {
    for (const f of frees().filter((q): q is Exclude<Free, { kind: "seat" }> => q.kind !== "seat" && !!q.car)) {
      const pts = f.kind === "spot" ? [[f.x, f.z] as [number, number]] : f.points, samples: [number, number][] = [];
      for (let i = 1; i < pts.length || pts.length === 1; i++) {
        if (pts.length === 1) { samples.push(pts[0]); break; }
        const n = Math.max(1, Math.ceil(Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]) / 1.5));
        for (let k = 0; k <= n; k++) samples.push([pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * k / n, pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * k / n]);
      }
      const worst = Math.max(...samples.map(([x, z]) => { const [rx, rz] = resolveCar(x, z, CAR_R); return Math.hypot(rx - x, rz - z); }));
      if (worst > .05) bad.push(`${f.category} ${f.id}: a car is pushed ${worst.toFixed(2)} m`);
    }
  });
  expect(bad).toEqual([]);
});

test("water: the sea is waded into up to the limit and nothing stands in the way; the pier deck is walkable", () => {
  // Along the radius to the south, a body goes from the sand to the wading limit without a wall or a hole.
  const angle = Math.PI / 2 + .1;
  for (let r = 230; r < WADE_RADIUS - .2; r += .5) {
    const x = Math.cos(angle) * r, z = Math.sin(angle) * r, [rx, rz] = withTreesOnly(() => resolvePosition(x, z, R, 0));
    expect(Math.hypot(rx - x, rz - z), `at radius ${r}`).toBeLessThan(.02);
    expect(Number.isFinite(groundHeight(x, z, 0))).toBe(true);
  }
  const edge = resolvePosition(Math.cos(angle) * 300, Math.sin(angle) * 300, R, 0);
  expect(Math.hypot(...edge)).toBeLessThanOrEqual(WADE_RADIUS + .01);
  expect(groundHeight(PIER.x, 260, 0)).toBeCloseTo(.4, 2);
});

// ---------------------------------------------------------------------------------------------------------------------------------
// Player collision and the navigation mesh agree
// ---------------------------------------------------------------------------------------------------------------------------------
/** Whether the mesh has ground within `reach` metres sideways (the query returns the closest point of any polygon whose box it touches). */
const onMesh = (at: Pt3, reach: number) => { const hit = nav!.nearest(at, reach); return !!hit && Math.hypot(hit[0] - at[0], hit[2] - at[2]) <= reach + .02; };
test("player and navmesh agree on a 1.5 m grid", () => {
  test.skip(!NAV_READY, "the navmesh file is stale or missing: the lead bakes it after merging");
  const step = 1.5, half = 258, n = Math.round(2 * half / step), cells = new Map<number, "player" | "mesh">();
  withTreesOnly(() => {
    for (let i = 0; i <= n; i++) for (let j = 0; j <= n; j++) {
      const x = -half + i * step, z = -half + j * step, r = Math.hypot(x, z);
      if (r > 255 || (Math.abs(x) < 54 && z > -58 && z < 8) || hillHeight(x, z) > .05) continue;
      const [rx, rz] = resolvePosition(x, z, R, 0), stands = Math.hypot(rx - x, rz - z) < .05;
      const y = groundHeight(x, z, 0), at: Pt3 = [x, y + .05, z];
      // Standing with no mesh within .45 m, or on the mesh (within a tenth of a metre) where nobody can stand.
      if (stands && !onMesh(at, .45)) cells.set(i * 1000 + j, "player");
      else if (!stands && onMesh(at, .1)) cells.set(i * 1000 + j, "mesh");
    }
  });
  // Clusters of cells that touch.
  const seen = new Set<number>(), clusters: { kind: string; cells: number; at: [number, number] }[] = [];
  for (const [key, kind] of cells) {
    if (seen.has(key)) continue;
    const queue = [key]; seen.add(key); let size = 0, sx = 0, sz = 0;
    while (queue.length) {
      const k = queue.pop()!, i = Math.floor(k / 1000), j = k % 1000; size++; sx += -half + i * step; sz += -half + j * step;
      for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]]) { const q = (i + a) * 1000 + j + b; if (!seen.has(q) && cells.get(q) === kind) { seen.add(q); queue.push(q); } }
    }
    clusters.push({ kind, cells: size, at: [Math.round(sx / size), Math.round(sz / size)] });
  }
  const big = clusters.filter((c) => c.cells * step * step > 4).sort((a, b) => b.cells - a.cells);
  const area = (kind: string) => clusters.filter((c) => c.kind === kind).reduce((s, c) => s + c.cells * step * step, 0);
  console.log(`grid disagreement: player-only ${area("player").toFixed(0)} m², mesh-only ${area("mesh").toFixed(0)} m²; clusters over 4 m²: ${big.length}`);
  for (const c of big.slice(0, 40)) console.log(`  ${c.kind}-only ${(c.cells * step * step).toFixed(0)} m² around ${c.at}`);
  expect(big.filter((c) => c.kind === "mesh").reduce((s, c) => s + c.cells, 0) * step * step).toBeLessThan(100);
  // Player-only: the Christmas huts, which the baked mesh keeps clear all year (nav-source bakes them in and out of season).
  expect(big.filter((c) => c.kind === "player").reduce((s, c) => s + c.cells, 0) * step * step).toBeLessThan(100);
});

test("the registry: counts by category", () => {
  const list = solids(), freeList = frees();
  const by = (xs: { category: string }[]) => { const m = new Map<string, number>(); for (const x of xs) m.set(x.category, (m.get(x.category) ?? 0) + 1); return [...m].sort().map(([k, v]) => `${k} ${v}`).join(", "); };
  console.log(`solids ${list.length}: ${by(list)}`);
  console.log(`frees ${freeList.length}: ${by(freeList)}`);
  for (const [category, c] of [...counts].sort()) console.log(`  ${category}: n ${c.n}, big ${c.big}, small ${c.small}, missing ${c.missing}, crowded ${c.shared}, excepted ${c.excepted}, in navmesh ${c.nav}`);
  expect(Object.keys(SOLID_SOURCES).length).toBeGreaterThan(10);
  expect(Object.keys(FREE_SOURCES).length).toBeGreaterThan(5);
});
