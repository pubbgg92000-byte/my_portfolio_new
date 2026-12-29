import { existsSync, readFileSync, statSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { backStreetAt, STREET_PIECES } from "../components/world/back-streets";
import { groundHeight, resolvePosition } from "../components/world/layout";
import { OLD_CARS, sizeOf } from "../components/world/old-cars";
import { ANIMATION_URL, GESTURE_CLIP, PEOPLE, type PersonId } from "../components/world/people-assets";
import { POSED_SITES } from "../components/world/people-outside";
import { RESIDENTS } from "../components/world/townsfolk";
import { PIECE_SIZE, WALK_TOP } from "../components/world/terrace";

test.beforeEach(({}, info) => test.skip(info.project.name === "mobile", "Logic only"));

type Gltf = {
  nodes: { name: string; translation?: number[]; mesh?: number; children?: number[] }[]; meshes: { primitives: { indices: number; attributes: Record<string, number> }[] }[];
  accessors: { count: number; min?: number[]; max?: number[] }[]; skins?: { joints: number[] }[]; animations?: { name: string; channels: { target: { node: number; path: string } }[] }[]; materials: unknown[];
};
function open(file: string): Gltf { const b = readFileSync(`public${file}`); return JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString()); }
const triangles = (g: Gltf) => g.meshes.reduce((s, m) => s + m.primitives.reduce((n, p) => n + g.accessors[p.indices].count / 3, 0), 0);
const NEW: PersonId[] = ["kabir", "rohan", "vikram", "meera", "lakshmi"];

test("the new people have the skeleton of everybody else, one material and a light copy", () => {
  const bones = (g: Gltf) => g.skins![0].joints.map((j) => g.nodes[j].name);
  for (const id of NEW) {
    const p = PEOPLE[id], full = open(p.url), far = open(p.lodUrl), like = open(PEOPLE[p.gender === "f" ? "grace" : "leo"].url);
    expect(bones(full), id).toEqual(bones(like)); expect(bones(far), `${id} far`).toEqual(bones(like));
    expect(full.materials).toHaveLength(1); expect(full.meshes).toHaveLength(1);
    expect(triangles(full), id).toBeLessThan(10_000); expect(triangles(far), `${id} far`).toBeLessThan(3_100);
    expect(statSync(`public${p.url}`).size).toBeLessThan(900_000);
    // They stand on the ground, as tall as a grown person.
    const { min, max } = full.accessors[full.meshes[0].primitives[0].attributes.POSITION];
    expect(Math.abs(min![1]), id).toBeLessThan(.02); expect(max![1]).toBeGreaterThan(1.6); expect(max![1]).toBeLessThan(1.95);
  }
});

test("each of them is somewhere on the island, and the boxer has his clip", () => {
  const seen = new Set<PersonId>([...RESIDENTS.map((r) => r.person), ...POSED_SITES.flatMap((s) => s.people.map((p) => p.person))]);
  for (const id of NEW) expect(seen.has(id), id).toBe(true);
  const clips = open(ANIMATION_URL.m), box = clips.animations!.find((a) => a.name === GESTURE_CLIP.box)!;
  expect(box.channels.length).toBeGreaterThan(40);
  expect(box.channels.some((c) => c.target.path === "translation" && clips.nodes[c.target.node].name === "Bip01 Pelvis")).toBe(true);
  // Only men have the clip.
  for (const s of POSED_SITES) for (const p of s.people) if (p.act?.gesture === "box") expect(PEOPLE[p.person].gender).toBe("m");
});

test("the helicopter's rotors are nodes of their own with the hub in the middle, in both files", () => {
  for (const [file, most] of [["helicopter-v3", 13_500], ["helicopter-lite-v2", 6_000]] as const) {
    const g = open(`/models/world/${file}.glb`), node = (name: string) => g.nodes.find((n) => n.name === name)!;
    expect(triangles(g), file).toBeLessThan(most); expect(g.materials).toHaveLength(1);
    const main = node("rotor"), tail = node("tail_rotor");
    for (const n of [main, tail]) { expect(n.mesh, "the hub holds the shape, so that it is the pivot").toBeUndefined(); expect(n.children).toHaveLength(1); }
    // Above the cabin, and at the end of the tail.
    expect(main.translation![1]).toBeGreaterThan(3.5); expect(Math.abs(main.translation![0])).toBeLessThan(.1);
    expect(tail.translation![2]).toBeLessThan(-9);
  }
  expect(existsSync("public/models/world/helicopter-v2.glb")).toBe(false);
});

test("the old cars stand on the pavement, clear of the furniture, and stop a body", () => {
  for (const car of OLD_CARS) {
    const { width, length } = sizeOf(car), at = `${car.model} at ${car.x},${car.z}`;
    for (const across of [-1, 1]) for (const along of [-1, 0, 1]) {
      const x = car.x + across * width / 2, z = car.z + along * length / 2;
      expect(backStreetAt(x, z), at).toBe("pavement"); expect(groundHeight(x, z, 0), at).toBeCloseTo(WALK_TOP, 3);
    }
    for (const along of [-.4, 0, .4]) { const z = car.z + along * length, [rx, rz] = resolvePosition(car.x + .1, z, .3, 0); expect(Math.hypot(rx - car.x - .1, rz - z), at).toBeGreaterThan(.2); }
    for (const p of STREET_PIECES) { const [w, d] = PIECE_SIZE[p.kind]; expect(Math.abs(p.x - car.x) < (w + width) / 2 && Math.abs(p.z - car.z) < (d + length) / 2, `${at} and ${p.kind}`).toBe(false); }
  }
  const g = open("/models/vehicles/parked/old-cars-v1.glb");
  for (const { model } of OLD_CARS) if (model !== "neon") expect(g.nodes.some((n) => n.name === `old_${model}`)).toBe(true);
  expect(triangles(open("/models/vehicles/parked/neon-coupe-lite-v1.glb"))).toBeLessThan(3_500);
});
