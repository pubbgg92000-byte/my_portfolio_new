import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { cat, PLACED, pets } from "@/components/world/companions";
import { groundHeight, ISLAND_RADIUS, POND, resolvePosition, STEPS } from "@/components/world/layout";
import { Nav, unpackNav } from "@/components/world/nav";
import { onRoad } from "@/components/world/people-crowd";

test.skip(({ isMobile }) => !!isMobile, "logic only");

const nav = new Nav(unpackNav(JSON.parse(readFileSync("public/models/world/navmesh-v1.json", "utf8"))));
const byId = (id: string) => PLACED.find((c) => c.id === id)!;
const NEW = PLACED.filter((c) => c.url.startsWith("/models/animals/"));

test("the three cats that were already placed are still placed, as they were", () => {
  expect(byId("pip")).toMatchObject({ name: "Pip", url: "/models/people/pip-v3.glb", home: pets[0], festive: null });
  expect(byId("saffron")).toMatchObject({ name: "Saffron", url: "/models/people/saffron-v3.glb", home: pets[1], festive: "market" });
  expect(byId("courtyard")).toMatchObject({ name: "Courtyard cat", url: "/models/people/saffron-v3.glb", home: { x: -57.6, z: 144.6 } });
  // The mounts are in the files that own them.
  expect(readFileSync("components/world/quarter-view.tsx", "utf8")).toContain("<YardCat at={{ x: -57.6, z: 144.6 }} />");
  expect(readFileSync("components/world/world.tsx", "utf8")).toContain("<GlbCats festive={festive} />");
  expect(new Set(PLACED.map((c) => c.id)).size).toBe(PLACED.length);
});

test("two cats from SnowDesk are added, one in the museum grounds and one in the city", () => {
  expect(NEW.map((c) => c.id)).toEqual(["midnight", "kitten"]);
  expect(byId("midnight").where).toBe("museum grounds");
  expect(byId("kitten").where).toBe("Maker Street café");
  // Not the courtyard of the Lantern Quarter, where a cat lives already.
  expect(Math.hypot(byId("kitten").home.x - byId("courtyard").home.x, byId("kitten").home.z - byId("courtyard").home.z)).toBeGreaterThan(50);
});

test("every new cat's home is free ground for a walker, on the navigation mesh", () => {
  for (const c of NEW) {
    const { x, z } = c.home, y = groundHeight(x, z), [rx, rz] = resolvePosition(x, z, .3, y);
    expect(Math.hypot(rx - x, rz - z), `${c.id} is not inside anything solid`).toBeLessThan(.05);
    expect(y, `${c.id} ground height`).toBeGreaterThan(-.2);
    expect(y, `${c.id} ground height`).toBeLessThan(1.5);
    expect(onRoad(x, z), `${c.id} is not on a road`).toBe(false);
    expect(Math.hypot(x, z), `${c.id} is on the island`).toBeLessThan(ISLAND_RADIUS - 20);
    expect(Math.hypot(x - POND.x, z - POND.z), `${c.id} is not in the pond`).toBeGreaterThan(POND.radius + 2);
    const on = nav.nearest([x, y, z], .5);
    expect(on, `${c.id} is on the navmesh`).not.toBeNull();
    expect(Math.hypot(on![0] - x, on![2] - z)).toBeLessThan(.5);
  }
});

test("the cats are at least 3 m apart, and the new ones keep clear of the walk to the front steps", () => {
  for (let i = 0; i < PLACED.length; i++) for (let j = i + 1; j < PLACED.length; j++) {
    const a = PLACED[i].home, b = PLACED[j].home;
    expect(Math.hypot(a.x - b.x, a.z - b.z), `${PLACED[i].id} and ${PLACED[j].id}`).toBeGreaterThanOrEqual(3);
  }
  // The walk to the steps is 30 m wide (STEPS.front.half each side of the middle), from the plaza to the plinth.
  for (const c of NEW) if (c.home.z > -10 && c.home.z < 60) expect(Math.abs(c.home.x), c.id).toBeGreaterThanOrEqual(STEPS.front.half + 3);
});

test("the models are small and carry what the world needs", () => {
  for (const c of NEW) {
    const file = readFileSync(`public${c.url}`), json = JSON.parse(file.subarray(20, 20 + file.readUInt32LE(12)).toString());
    expect(file.length, c.url).toBeLessThan(600_000);
    let tris = 0, calls = 0;
    for (const m of json.meshes) for (const p of m.primitives) { tris += json.accessors[p.indices].count / 3; calls++; }
    expect(tris, c.url).toBeLessThanOrEqual(6000);
    expect(calls, `${c.url} is one draw`).toBe(1);
    expect(json.animations.map((a: { name: string }) => a.name), c.url).toContain("Walk");
    const names = json.nodes.map((n: { name: string }) => n.name);
    for (const n of ["head", "ear1", "ear-1"]) expect(names, `${c.url} has ${n} for the Santa hat`).toContain(n);
  }
});

test("source and licence of each imported cat are recorded", () => {
  const credits = readFileSync("public/models/animals/CREDITS.md", "utf8");
  for (const c of NEW) expect(credits).toContain(c.url.split("/").pop());
  expect(credits).toContain("MIT");
  expect(credits).toContain("Tools/ClassicCats/Classic.blend");
});

test("companions still gives the lightweight walk what it uses", () => {
  expect(pets).toHaveLength(2);
  const walk = readFileSync("components/world/walk-scene.ts", "utf8");
  expect(walk).toContain('import { pets, cat } from "./companions"');
  const rig = cat(pets[0]);
  expect(rig.bones.map((b) => b.name)).toEqual(["body", "head", "tail", "tip"]);
  expect(rig.shells.length).toBeGreaterThan(10);
});
