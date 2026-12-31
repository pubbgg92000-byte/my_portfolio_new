import { existsSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { BASE, UPPER } from "../components/world/architecture";
import { cat, pets } from "../components/world/companions";
import { groundHeight, insideHall, PLACES, resolvePosition } from "../components/world/layout";
import { derive, DOORS, FRAMES, PLACED, problems, ROOF, roomAt, ANCHORS, DOOR_SIGNS, TOWERS, WALLS, wallSpans } from "../components/world/mansion-derive";
import { buildExterior } from "../components/world/mansion-exterior-geo";
import { FLOOR_GUIDE, GUIDES, roomSummary, roomWork, whereabouts } from "../components/world/mansion-guide";
import { STARS } from "../components/world/secrets";
import { experiments } from "../content/projects/projects";
import { FLOOR_BASE, PROPS, ROOMS, STAIRS, floorY, type Room } from "../components/world/mansion-rooms";

const real = ROOMS.filter((r) => !r.open && !r.parent);

test("registry: valid, no overlaps, at least 24 real rooms, every door resolves", () => {
  expect(problems).toEqual([]);
  expect(real.length).toBeGreaterThanOrEqual(24);
  for (const a of ROOMS) for (const b of ROOMS) {
    if (a.id >= b.id || a.parent || b.parent || a.open || b.open) continue;
    const floors = (r: Room) => [...Array(r.storeys ?? 1)].map((_, i) => r.floor + i);
    if (!floors(a).some((f) => floors(b).includes(f))) continue;
    const ox = Math.min(a.bounds[2], b.bounds[2]) - Math.max(a.bounds[0], b.bounds[0]);
    const oz = Math.min(a.bounds[3], b.bounds[3]) - Math.max(a.bounds[1], b.bounds[1]);
    expect(ox > 0.01 && oz > 0.01, `${a.id} overlaps ${b.id}`).toBe(false);
  }
  expect(new Set(ROOMS.map((r) => r.id)).size).toBe(ROOMS.length);
  expect(DOORS.length).toBeGreaterThan(30);
  for (const f of FRAMES) {
    const wall = WALLS.find((s) => s.floor === f.floor && (s.axis === "x" ? Math.abs(s.line - (f.wall === "n" || f.wall === "s" ? f.z : s.line)) < 1 : true));
    void wall;
  }
});

test("registry: exhibits never sit on a doorway", () => {
  for (const f of FRAMES) for (const s of WALLS) {
    if (s.floor !== f.floor) continue;
    const onWall = s.axis === "x" ? Math.abs(f.z - s.line) < 0.6 : Math.abs(f.x - s.line) < 0.6;
    if (!onWall) continue;
    const c = s.axis === "x" ? f.x : f.z;
    for (const d of s.doors) expect(Math.abs(c - d.c) >= (d.w + f.w) / 2 + 0.2, `${f.id} blocks a door of ${s.rooms.join("/")}`).toBe(true);
  }
});

test("registry: no standing prop blocks a doorway", () => {
  const bad: string[] = [];
  for (const pl of PLACED) {
    if (pl.y > 0 || "hang" in PROPS[pl.m]) continue;
    const wide = pl.m === "bookcase" ? 1.6 : pl.m === "sofa" || pl.m === "table" || pl.m === "bed" ? 1.2 : 0.5;
    for (const d of DOORS) {
      if (d.floor !== pl.floor) continue;
      const along = d.axis === "x" ? pl.x : pl.z, across = d.axis === "x" ? pl.z : pl.x;
      const blocks = Math.abs(along - d.c) < d.w / 2 + 0.2 + wide && Math.abs(across - d.line) < 1.6;
      if (blocks) bad.push(`${pl.m} in ${pl.room} at ${pl.x},${pl.z} blocks the ${d.room}->${d.to} door`);
    }
  }
  expect(bad).toEqual([]);
});

/** Flood-fill over the walkable world using only resolvePosition and groundHeight. */
const STEP = 0.4;
function reach(startX: number, startZ: number, startH: number) {
  const key = (x: number, z: number, h: number) => `${Math.round(x / STEP)},${Math.round(z / STEP)},${Math.round(h / 1.5)}`;
  const seen = new Map<string, [number, number, number]>();
  const queue: [number, number, number][] = [[startX, startZ, startH]];
  seen.set(key(startX, startZ, startH), [startX, startZ, startH]);
  while (queue.length) {
    const [x, z, h] = queue.pop()!;
    for (const [dx, dz] of [[STEP, 0], [-STEP, 0], [0, STEP], [0, -STEP]]) {
      const nx = x + dx, nz = z + dz;
      if (nx < -58 || nx > 58 || nz < -62 || nz > 12) continue;
      const [rx, rz] = resolvePosition(nx, nz, 0.45, h);
      if (Math.abs(rx - nx) > 1e-6 || Math.abs(rz - nz) > 1e-6) continue;
      const nh = groundHeight(nx, nz, h);
      if (Math.abs(nh - h) > 0.7) continue;
      const k = key(nx, nz, nh);
      if (seen.has(k)) continue;
      seen.set(k, [nx, nz, nh]);
      queue.push([nx, nz, nh]);
    }
  }
  return [...seen.values()];
}
const near = (cells: [number, number, number][], x: number, z: number, h: number, tol = 0.7) =>
  cells.some(([cx, cz, ch]) => Math.hypot(cx - x, cz - z) < tol && Math.abs(ch - h) < 1.2);

test("every room is reachable on foot from the front door, across three storeys", () => {
  const cells = reach(0, 8, 0);
  for (const r of real) {
    const found = cells.some(([x, z, h]) => { const at = roomAt(x, z, h); return at?.id === r.id && Math.abs(h - floorY(r.floor)) < 0.3; });
    expect(found, `${r.id} unreachable`).toBe(true);
  }
  for (const r of ROOMS.filter((q) => q.open || q.parent)) {
    const [x0, z0, x1, z1] = r.bounds;
    expect(cells.some(([x, z, h]) => x > x0 && x < x1 && z > z0 && z < z1 && Math.abs(h - floorY(r.floor)) < 0.3), `${r.id} unreachable`).toBe(true);
  }
});

test("stairs work both ways, continuously, on every storey", () => {
  for (const st of STAIRS) {
    const [x0, z0, x1, z1] = st.rect;
    const mx = (x0 + x1) / 2, my = (z0 + z1) / 2;
    const foot: [number, number] = st.dir === "n" ? [mx, z1] : st.dir === "s" ? [mx, z0] : st.dir === "e" ? [x0, my] : [x1, my];
    const head: [number, number] = st.dir === "n" ? [mx, z0] : st.dir === "s" ? [mx, z1] : st.dir === "e" ? [x1, my] : [x0, my];
    for (const [from, to, h0, h1] of [[foot, head, floorY(st.floor), floorY(st.floor + 1)], [head, foot, floorY(st.floor + 1), floorY(st.floor)]] as const) {
      const n = Math.ceil(Math.hypot(to[0] - from[0], to[1] - from[1]) / 0.1);
      let x = from[0], z = from[1], h = groundHeight(x, z, h0);
      expect(h, `${st.id} start`).toBeCloseTo(h0, 1);
      for (let i = 0; i < n; i++) {
        [x, z] = resolvePosition(x + (to[0] - from[0]) / n, z + (to[1] - from[1]) / n, 0.45, h);
        const nh = groundHeight(x, z, h);
        expect(Math.abs(nh - h), `${st.id} step ${i}`).toBeLessThan(0.15);
        h = nh;
      }
      expect(h, `${st.id} end`).toBeCloseTo(h1, 0);
    }
  }
  const down = reach(0, -8, floorY(2));
  const up = reach(0, -8, floorY(2));
  expect(near(down, 0, 8, 0, 1.2) || near(up, 0, 3, 0, 1.2) || near(down, 0, -8, floorY(0), 1.2)).toBe(true);
  expect(down.some(([x, z, h]) => h < 1 && z > 3), "top floor reaches the street").toBe(true);
});

test("no travel point, camera or guide spot is inside an obstacle; every exhibit can be viewed", () => {
  for (const p of PLACES) {
    const floor = p.floor ?? (p.upper ? floorY(1) : 0);
    expect(resolvePosition(...p.position, 0.45, floor), p.id).toEqual(p.position);
    if (insideHall(...p.position)) expect(groundHeight(...p.position, floor), p.id).toBeCloseTo(floor, 0);
  }
  const cells = reach(0, 8, 0);
  for (const f of FRAMES) {
    expect(resolvePosition(...f.view, 0.45, floorY(f.floor)), `${f.id} view spot`).toEqual(f.view);
    expect(near(cells, f.view[0], f.view[1], floorY(f.floor)), `${f.id} view spot reachable`).toBe(true);
  }
  for (const s of STARS) {
    const spot = resolvePosition(s.x, s.z, 0.45, s.floor);
    expect(Math.hypot(spot[0] - s.x, spot[1] - s.z), `star ${s.id} is inside an obstacle`).toBeLessThan(1e-6);
    expect(Math.abs(groundHeight(s.x, s.z, s.floor) - s.floor), `star ${s.id} floor`).toBeLessThan(0.3);
    if (insideHall(s.x, s.z)) expect(near(cells, s.x, s.z, s.floor), `star ${s.id} reachable`).toBe(true);
  }
  expect(ANCHORS.length).toBeGreaterThan(20);
  expect(DOOR_SIGNS.length).toBeGreaterThan(40);
});

test("adding a sample room to a copy of the registry yields valid walls and doors", () => {
  const sample: Room = { id: "sample", name: "Sample", floor: 1, bounds: [48, -24, 60, -6], theme: "empty", doors: [{ to: "apps" }], exhibits: [{ kind: "board", wall: "e", at: 0, lines: [["Hello"]] }] };
  const d = derive([...ROOMS, sample], STAIRS);
  expect(d.problems).toEqual([]);
  const seg = d.WALLS.find((s) => s.rooms.includes("sample") && s.rooms.includes("apps"));
  expect(seg?.doors.length).toBe(1);
  expect(d.FRAMES.some((f) => f.room === "sample")).toBe(true);
  expect(d.COLLIDERS[1].length).toBeGreaterThan(0);
});

test("each companion has a connected joint hierarchy", () => {
  for (const rig of pets.map(cat)) {
    const names = new Set([""]);
    for (const bone of rig.bones) {
      expect(names.has(bone.parent)).toBe(true);
      expect(names.has(bone.name)).toBe(false);
      names.add(bone.name);
    }
    for (const shell of rig.shells) expect(names.has(shell.joint)).toBe(true);
  }
});

import { point, route, visiblePath, walk } from "../components/world/walk-route";

test("ARIA walks to each wing and returns across the staircase", () => {
  let start=point(0,-8);
  for (const upper of [false,true,false]) {
    for (const x of [-23,23]) for (const z of [-15,-33]) {
      const end=point(x,z,upper);
      const path=route(start,end);
      expect(path.at(-1)).toEqual(end);
      for (const target of path) {
        expect(visiblePath(start,target)).toBe(true);
        start=target;
      }
    }
  }
  expect(walk(point(0,-10,true),0,-12).z).toBeGreaterThan(-14);
  expect(walk(point(0,-36),0,10).z).toBeLessThan(-32);
});

import { framedStop, TOUR } from "../components/world/tour";

test("every tour stop keeps the camera and ARIA clear, with ARIA in frame", () => {
  for (const portrait of [false, true]) TOUR.forEach((stop, step) => {
    const { view, robot } = framedStop(step, portrait);
    const floor = view.floor ?? (view.upper ? UPPER : BASE);
    expect(resolvePosition(...view.position, .45, floor), `${stop.title} camera`).toEqual(view.position);
    expect(resolvePosition(...robot, .3, floor), `${stop.title} ARIA`).toEqual(robot);
    const dx = robot[0] - view.position[0], dz = robot[1] - view.position[1];
    const ahead = -dx * Math.sin(view.yaw) - dz * Math.cos(view.yaw);
    const aside = Math.abs(dx * Math.cos(view.yaw) - dz * Math.sin(view.yaw));
    // Half-width of a 62 degree vertical field of view at 16:10 or 360x780.
    const edge = ahead * Math.tan(31 * Math.PI / 180) * (portrait ? 360 / 780 : 1.6);
    expect(ahead, stop.title).toBeGreaterThan(2);
    expect(aside + .3, stop.title).toBeLessThan(edge);
  });
});

test("room labels: every work room is described and listed on the floor guide", () => {
  for (const r of ROOMS.filter((r) => roomWork(r))) {
    expect(roomSummary(r), r.id).toBeTruthy();
    expect(FLOOR_GUIDE.find((f) => f.floor === r.floor)?.work.map((w) => w.name), r.id).toContain(r.name);
  }
  for (const r of ROOMS.filter((r) => r.empty)) expect(roomSummary(r), r.id).toBe("Space for new work");
  for (const s of DOOR_SIGNS) expect(ROOMS.find((r) => r.id === s.to)?.name, s.text).toBe(s.text);
  expect(new Set(GUIDES.map((g) => g.floor))).toEqual(new Set([0, 1, 2]));
});

test("room labels: the current room follows the visitor's position and floor", () => {
  for (const r of real) {
    const x = (r.bounds[0] + r.bounds[2]) / 2, z = (r.bounds[1] + r.bounds[3]) / 2;
    expect(whereabouts(x, floorY(r.floor), z), r.id).toMatchObject({ id: r.id, floor: r.floor });
  }
  expect(whereabouts(0, floorY(1), -48)?.id).toBe("landing-1");
  expect(whereabouts(0, floorY(2), -33)?.id).toBe("landing-2");
  expect(whereabouts(0, 0.2, 60)).toBeNull();
});

test("experiments: every one hangs in exactly one room, and pictures have their three sizes", () => {
  const hung = ROOMS.flatMap((r) => r.exhibits ?? []).flatMap((e) => (e.kind === "experiment" ? [e.slug] : []));
  expect(hung.sort()).toEqual(experiments.map((e) => e.slug).sort());
  for (const e of experiments) {
    if (!e.image) continue;
    for (const size of ["", "-800", "-1200"]) expect(existsSync(`public${e.image.src.replace(".webp", `${size}.webp`)}`), `${e.slug}${size}`).toBe(true);
    expect(e.image.alt.length, e.slug).toBeGreaterThan(20);
  }
  for (const e of experiments) expect(Boolean(e.liveUrl || e.githubUrl), `${e.slug} links nowhere`).toBe(true);
});

test("outside doors: nothing in the facade crosses a doorway below its arch", () => {
  const { stone } = buildExterior();
  const at = stone.getAttribute("position"), index = stone.index!;
  const outside = DOORS.filter((d) => d.to === "out");
  expect(outside.length).toBeGreaterThan(4);
  for (const d of outside) {
    const y0 = floorY(d.floor) + .1, y1 = y0 + 2, half = d.w / 2 - .1;
    for (let i = 0; i < index.count; i += 3) {
      const p = [0, 1, 2].map((k) => index.getX(i + k));
      const along = p.map((v) => (d.axis === "x" ? at.getX(v) : at.getZ(v)) - d.c), off = p.map((v) => (d.axis === "x" ? at.getZ(v) : at.getX(v)) - d.line).map((v) => v * d.seg.outward), up = p.map((v) => at.getY(v));
      // Trim that stands out from the wall over the middle of the opening blocks the way. Door surrounds hug the sides.
      const blocks = Math.max(...along) > -half * .7 && Math.min(...along) < half * .7 && Math.max(...up) > y0 && Math.min(...up) < y1 && Math.max(...off) < .8 && Math.max(...off) > d.seg.t / 2 + .05;
      if (blocks) expect(along, `${d.room} ${d.edge}`).toEqual([]);
    }
  }
  for (const s of WALLS) for (const [a, b] of wallSpans(s)) for (const d of s.doors) expect(b <= d.c - d.w / 2 || a >= d.c + d.w / 2).toBe(true);
});

test("the kerb round the mansion is open at the top of every flight of outside steps", () => {
  const { stone } = buildExterior();
  const at = stone.getAttribute("position"), index = stone.index!;
  const onKerb = (x: number, z: number) => {
    for (let i = 0; i < index.count; i += 3) {
      const p = [0, 1, 2].map((k) => index.getX(i + k)), xs = p.map((v) => at.getX(v)), ys = p.map((v) => at.getY(v)), zs = p.map((v) => at.getZ(v));
      if (Math.min(...ys) > FLOOR_BASE + 1.09 && Math.max(...ys) < FLOOR_BASE + 1.11 && Math.min(...xs) <= x && Math.max(...xs) >= x && Math.min(...zs) <= z && Math.max(...zs) >= z) return true;
    }
    return false;
  };
  for (const x of [-14, 0, 14]) expect(onKerb(x, 2), `front ${x}`).toBe(false);
  for (const x of [-7, 0, 7]) expect(onKerb(x, -54), `back ${x}`).toBe(false);
  for (const z of [-33, -30, -27]) expect(onKerb(-50, z), `west ${z}`).toBe(false);
  expect(onKerb(20, 2) && onKerb(-20, -54) && onKerb(-50, -10) && onKerb(50, -30)).toBe(true);
});

test("the roof is a walkable floor with the balustrade, stair pavilion and dome closed off", () => {
  expect(groundHeight(0, -9, ROOF.y)).toBe(ROOF.y);
  expect(groundHeight(0, -9, floorY(2))).toBe(floorY(2));
  expect(insideHall(0, -9, ROOF.y)).toBe(false);
  expect(insideHall(0, -9, floorY(2))).toBe(true);
  expect(resolvePosition(0, -9, 0.3, ROOF.y)).toEqual([0, -9]);
  for (const [x, z] of [...TOWERS.at, [0, -5.5], [48.2, -20], [-48.2, -20], [0, -50.3], [0, -41], [ROOF.stair.x, ROOF.stair.z]]) {
    const [rx, rz] = resolvePosition(x, z, 0.3, ROOF.y);
    expect(Math.hypot(rx - x, rz - z), `${x},${z}`).toBeGreaterThan(0.1);
  }
  // Both ends of the stair can be reached on foot.
  for (const y of [floorY(2), ROOF.y]) expect(resolvePosition(ROOF.door.x, ROOF.door.z, 0.3, y)).toEqual([ROOF.door.x, ROOF.door.z]);
});

import { labelItemsFor } from "../components/world/mansion-labels";
import { cameraBlocked } from "../components/world/camera-walls";

test("no plaque or card sinks into the floor", () => {
  const sunk = ROOMS.flatMap((r) => labelItemsFor(r.id).map((item) => ({ room: r.id, above: +(item.y - item.h / 2 - floorY(r.floor)).toFixed(2) }))).filter(({ above }) => above < .1);
  expect(sunk).toEqual([]);
});

test("the camera stays out of the spiral stair to the roof", () => {
  const { x, z } = ROOF.stair, floor = floorY(2);
  for (const y of [floor + .5, floor + 3, ROOF.y - .5]) for (const [dx, dz] of [[0, 0], [1, 0], [0, -1]]) expect(cameraBlocked(x + dx, y, z + dz, .2, floor), `${y}`).toBe(true);
  expect(cameraBlocked(x, floor + 1.7, z + 2.4, .2, floor)).toBe(false);
});
