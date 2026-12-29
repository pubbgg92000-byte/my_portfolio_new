import { readdirSync, readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { BoxGeometry, type BufferGeometry, PerspectiveCamera, PlaneGeometry, Vector3 } from "three";
import { draws, LIMIT, openDraws, PERSON, sharpFits } from "../components/world/draw-budget";
import { createPatch, PER_CELL } from "../components/world/env-grass";
import { AVENUE, buildExterior, type Face, faceInView, onAvenue, porchBehind, sortByFace, TINY } from "../components/world/mansion-exterior-geo";
import { roomsFromOutside } from "../components/world/mansion-derive";
import { PAVILION } from "../components/world/gate-place";
import { GATE } from "../components/world/layout";
import { through } from "../components/world/outdoors";
import { createCone } from "../components/world/view-cone";

test.beforeEach(({}, info) => test.skip(info.project.name === "mobile", "Logic only"));

const drawn = (g: BufferGeometry) => Math.min(g.drawRange.count, g.index!.count) / 3;
/** Triangles as sorted lists of positions, so two geometries can be compared whatever their order. */
const triangles = (g: BufferGeometry, count: number) => {
  const p = g.attributes.position, out: string[] = [];
  for (let i = 0; i < count; i += 3) out.push([0, 1, 2].map((k) => { const v = g.index ? g.index.getX(i + k) : i + k; return [p.getX(v), p.getY(v), p.getZ(v)].map((n) => n.toFixed(3)).join(); }).join(" "));
  return out.sort();
};

test("the facade keeps every triangle, and drops the sides that face away", () => {
  const { stone } = buildExterior(), before = triangles(stone, stone.index ? stone.index.count : stone.attributes.position.count);
  const show = sortByFace(stone);
  show(() => true);
  expect(triangles(stone, stone.drawRange.count)).toEqual(before);
  const from = (x: number, y: number, z: number) => { show((f) => faceInView(f, { x, y, z })); return drawn(stone); };
  expect(from(0, 3, 90)).toBeLessThan(before.length * .55);
  // From high up the railings all round the roof are in sight, and still none of the far walls.
  expect(from(0, 40, 90)).toBeGreaterThan(from(0, 3, 90));
  expect(from(0, 40, 90)).toBeLessThan(before.length * .75);
  const p = stone.attributes.position, low = [...stone.index!.array].slice(0, stone.drawRange.count).filter((i) => p.getZ(i) < -50.4 && p.getY(i) > 5 && p.getY(i) < 26);
  expect(low.length / 3, "stonework on the back wall, apart from pieces at the corners").toBeLessThan(700);
});

test("stonework at a corner goes with the side it looks out from", () => {
  const strip = (x: number, z: number, turn: number) => new PlaneGeometry(1, 6).rotateY(turn).translate(x, 6, z);
  // On the east corner of the front: a strip of the front wall, one of the side wall, and a column of the end pavilion.
  const parts = [strip(47.8, -5.6, 0), strip(48.4, -6.2, Math.PI / 2), strip(47.4, -3.4, Math.PI / 2)], g = mergeGeometries(parts)!, show = sortByFace(g);
  show((f) => f !== "east"); expect(drawn(g), "all but the side wall").toBe(4);
  show((f) => f === "east"); expect(drawn(g), "the side wall").toBe(2);
});

test("nothing outside the house is hidden with a side", () => {
  // A fence panel in line with the west wall, but far in front of it.
  const wall = new BoxGeometry(.2, 4, 4).translate(-47.6, 2, -25), fence = new BoxGeometry(.2, 2, 4).translate(-47.6, 1, 66);
  const both = mergeGeometries([wall, fence])!, show = sortByFace(both, wall.index!.count);
  // The fence goes with the gate, which is hidden by its own place in the picture and not by a side of the house.
  show((f: Face) => f === "gate");
  expect(drawn(both)).toBe(12);
  show((f: Face) => f === "west" || f === "gate");
  expect(drawn(both)).toBe(24);
});

test("the porch is skipped only when none of it can be in the picture", () => {
  const { stone } = buildExterior(), show = sortByFace(stone), all = stone.attributes.position, spot = new Vector3();
  show(() => false);
  const always = stone.drawRange.count; // these come first, with no side of their own
  show((f) => f === "porch");
  const corners = [...new Set([...stone.index!.array].slice(always, stone.drawRange.count))];
  expect(corners.length).toBeGreaterThan(1000);
  let skipped = 0;
  for (const aspect of [16 / 9, 390 / 844]) for (const z of [-5.6, -9, -20]) for (const yaw of [-.5, -.2, 0, .3, .5, 1.2, 3]) for (const pitch of [-.28, 0, .28]) {
    const camera = new PerspectiveCamera(60, aspect, .1, 1000);
    camera.position.set(0, 3.9, z); camera.rotation.set(pitch, yaw, 0, "YXZ"); camera.updateMatrixWorld();
    const e = camera.matrixWorld.elements;
    if (!porchBehind(z, e[10], e[9])) continue;
    skipped++;
    expect(corners.some((i) => { spot.fromBufferAttribute(all, i).applyMatrix4(camera.matrixWorldInverse); return spot.z < -.1 && Math.abs(spot.x / spot.z) < Math.tan(Math.PI / 6) * aspect && Math.abs(spot.y / spot.z) < Math.tan(Math.PI / 6); }), `${z} ${yaw} ${pitch}`).toBe(false);
  }
  expect(skipped).toBeGreaterThan(20);
});

test("the garden shows through the house only where two doorways line up", () => {
  const sees = (x: number, z: number, tx: number, tz: number) => through(x, z).some((g) => { const d = Math.atan2(tx - x, tz - z) - g.angle; return Math.abs(Math.atan2(Math.sin(d), Math.cos(d))) < g.half; });
  expect(sees(0, -5.6, 0, -66), "the Skills Garden, straight through").toBe(true);
  expect(sees(0, 30, 0, -66), "and from the plaza").toBe(true);
  expect(sees(0, -5.6, 87, -85), "not the lofts behind solid walls").toBe(false);
  expect(sees(30, 40, 0, -66)).toBe(false);
});

test("grass is drawn in front of the camera only, and thins evenly", () => {
  const camera = new PerspectiveCamera(50, 16 / 9), cone = createCone(), patch = createPatch("grass");
  camera.position.set(33, 2, -71); camera.rotation.set(0, .8, 0); camera.updateMatrixWorld(); cone.aim(camera);
  const full = patch.update(cone, 33, -71, 1), ids = [...(patch.ids.array as Float32Array).slice(0, full)];
  expect(full).toBeGreaterThan(500);
  expect(full, "of the whole field").toBeLessThan(100 * PER_CELL.grass * .56);
  expect(new Set(ids).size).toBe(full);
  // Every cell whose centre is in the picture is there.
  const size = 4, wrap = (v: number, c: number) => c + (((v - c + 20) % 40) + 40) % 40 - 20, have = new Set(ids.map((i) => Math.floor(i / PER_CELL.grass)));
  for (let i = 0; i < 100; i++) {
    const x = wrap((i % 10 + .5) * size, 33), z = wrap((Math.floor(i / 10) + .5) * size, -71);
    const d = Math.hypot(x - 33, z + 71), ahead = ((x - 33) * -Math.sin(.8) + (z + 71) * -Math.cos(.8)) / d;
    if (d < 20 && ahead > Math.cos(.69)) expect(have.has(i), `cell ${i}`).toBe(true);
  }
  expect(patch.update(cone, 33, -71, .5) / full).toBeCloseTo(.5, 2);
});

test("flying high over the house loads no rooms, and standing at the front door does", () => {
  expect(roomsFromOutside(0, 1.7, 4).size).toBeGreaterThan(0);
  for (const [x, z] of [[0, 0], [-18, -50], [0, -25], [46, -30]]) expect(roomsFromOutside(x, 60, z).size, `${x},${z}`).toBe(0);
});

test("the roof and dome are drawn from outside, and never under a ceiling", () => {
  for (const at of [{ x: 0, y: 1.7, z: 20 }, { x: 0, y: 2, z: -60 }, { x: 0, y: 60, z: -25 }, { x: 5, y: 27, z: -20 }, { x: 0, y: 12, z: -3 }]) expect(faceInView("roof", at), JSON.stringify(at)).toBe(true);
  for (const at of [{ x: 0, y: 2.6, z: -24 }, { x: -30, y: 19, z: -30 }]) expect(faceInView("roof", at), JSON.stringify(at)).toBe(false);
});

test("somebody close by is drawn in low detail when the frame is full, never left out", () => {
  const fill = (triangles: number, frame: number) => { draws.place.calls = draws.place.triangles = draws.spent.calls = draws.spent.triangles = 0; openDraws({ calls: 60, triangles, frame }, 0, true); };
  fill(LIMIT.triangles - PERSON.sharp - 1, 1);
  expect(sharpFits()).toBe(true);
  expect(sharpFits(), "the second one no longer fits in full").toBe(false);
  expect(draws.spent.triangles).toBe(PERSON.sharp + PERSON.plain);
  fill(LIMIT.triangles + 5_000, 2);
  expect(sharpFits()).toBe(false);
  expect(draws.spent, "counted all the same").toEqual({ calls: 1, triangles: PERSON.plain });
});

test("from far away only the tiny stonework goes", () => {
  const { stone } = buildExterior(true), show = sortByFace(stone);
  show(() => true); const all = triangles(stone, stone.drawRange.count);
  show(() => true, false); const far = triangles(stone, stone.drawRange.count), kept = new Set(far);
  expect(far.length).toBeLessThan(all.length * .9);
  const size = (t: string) => { const [a, b, c] = t.split(" ").map((v) => new Vector3(...(v.split(",").map(Number) as [number, number, number]))); return Math.max(a.distanceTo(b), b.distanceTo(c), c.distanceTo(a)); };
  expect(far.every((t) => size(t) > TINY - .01)).toBe(true);
  expect(all.filter((t) => !kept.has(t)).every((t) => size(t) < TINY + .01)).toBe(true);
  show(() => true); expect(triangles(stone, stone.drawRange.count), "back again from close by").toEqual(all);
});

test("up the avenue the house loses only what turns its back to every place on it", () => {
  const { stone } = buildExterior(true), show = sortByFace(stone);
  show(() => true); const all = triangles(stone, stone.drawRange.count);
  show(() => true, true, true); const ahead = triangles(stone, stone.drawRange.count), kept = new Set(ahead);
  expect(ahead.length).toBeLessThan(all.length * .75);
  const p = stone.attributes.position, v = (i: number) => new Vector3(p.getX(i), p.getY(i), p.getZ(i)), left = new Set<string>();
  show(() => true);
  const spots = [0, 1].flatMap((i) => [0, 1].flatMap((j) => [0, 1].map((k) => new Vector3([AVENUE.min, AVENUE.max][i][0], [AVENUE.min, AVENUE.max][j][1], [AVENUE.min, AVENUE.max][k][2])))).concat(new Vector3(0, 2.4, 224), new Vector3(-6, 3, 90));
  for (let i = 0; i < stone.drawRange.count; i += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => v(stone.index!.getX(i + k))), name = [a, b, c].map((q) => q.toArray().map((n) => n.toFixed(3)).join()).join(" ");
    if (kept.has(name)) continue;
    const n = b.clone().sub(a).cross(c.clone().sub(a));
    if (spots.some((eye) => n.dot(eye.clone().sub(a)) > 1e-6)) left.add(name);
  }
  expect([...left]).toEqual([]);
  expect([onAvenue({ x: -4, y: 2.4, z: 224 }), onAvenue({ x: 0, y: 40, z: 224 }), onAvenue({ x: 0, y: 2, z: -80 })]).toEqual([true, false, false]);
});

test("the gate and the pavilion have a face of their own, and the roof rails go once the visitor is inside", () => {
  for (const face of ["gate", "pavilion"] as const) expect(faceInView(face, { x: 0, y: 4, z: -20 })).toBe(true);
  expect(faceInView("front rail", { x: 0, y: 4, z: -20 })).toBe(false);
  expect(faceInView("front rail", { x: 0, y: 4, z: 60 })).toBe(true);
  // A gate post, a pavilion and a tree-high thing between them, all after the triangles of the house.
  const wall = new BoxGeometry(4, 4, .2).translate(0, 4, -6.4), post = new BoxGeometry(1, 4, 1).translate(6, 2, GATE.z), bower = new BoxGeometry(2, 3, 2).translate(PAVILION.at[0], 1.5, PAVILION.at[2]);
  const g = mergeGeometries([wall, post, bower])!, show = sortByFace(g, wall.index!.count);
  show((f) => f === "gate"); expect(drawn(g)).toBe(12);
  show((f) => f === "pavilion"); expect(drawn(g)).toBe(12);
  show(() => true); expect(drawn(g)).toBe(36);
});

test("see-through materials that show both sides are drawn once, not once for each side", () => {
  const twice = readdirSync("components/world").filter((file) => /\.tsx?$/.test(file)).flatMap((file) =>
    readFileSync(`components/world/${file}`, "utf8").split("\n").flatMap((line, i) =>
      /DoubleSide/.test(line) && /transparent(: | = )?true|\btransparent\b(?!:)/.test(line) && !/forceSinglePass|new ShaderMaterial/.test(line) && !/^import|^\s*(\/\/|\*)/.test(line) ? [`${file}:${i + 1}`] : []));
  expect(twice).toEqual([]);
});
