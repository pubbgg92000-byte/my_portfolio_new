import { existsSync, readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { experiments, projects } from "../content/projects/projects";
import { profile } from "../content/profile";
import { DOORS, FRAMES, FURNITURE, PEDESTALS, roomAt } from "../components/world/mansion-derive";
import { museumObject, OBJECTS, objectUrl, type ObjectKey } from "../components/world/mansion-objects";
import { PLACES, resolvePosition } from "../components/world/layout";
import { floorY } from "../components/world/mansion-rooms";

const keys = Object.keys(OBJECTS) as ObjectKey[];

test("every museum object is on show once, credited, and leads to real work", () => {
  expect(PEDESTALS.map((p) => p.object).sort()).toEqual([...keys].sort());
  const credits = readFileSync("public/models/mansion/CREDITS.md", "utf8");
  for (const key of keys) {
    const o = museumObject(key);
    expect(existsSync(`public${objectUrl(key)}`), key).toBe(true);
    expect(credits, key).toContain(`${o.file}.glb`);
    for (const slug of o.projects ?? []) expect(projects.some((p) => p.slug === slug), slug).toBe(true);
    for (const slug of o.experiments ?? []) expect(experiments.some((e) => e.slug === slug), slug).toBe(true);
    if (o.skill !== undefined) expect(profile.skillGroups[o.skill]).toBeTruthy();
    expect(Boolean(o.projects?.length || o.experiments?.length || o.journey), `${key} leads nowhere`).toBe(true);
  }
});

test("pedestals are solid, stand in their room and leave doors, furniture and viewing spots clear", () => {
  for (const p of PEDESTALS) {
    expect(roomAt(p.x, p.z, p.y)?.id, p.object).toBe(p.room);
    const [x, z] = resolvePosition(p.x + .1, p.z, .45, p.y);
    expect(Math.hypot(x - p.x, z - p.z), `${p.object} is solid`).toBeGreaterThan(.8);
    for (const d of DOORS) {
      if (d.floor !== p.floor) continue;
      const along = d.axis === "x" ? p.x : p.z, across = d.axis === "x" ? p.z : p.x;
      expect(Math.abs(along - d.c) < d.w / 2 + 1.1 && Math.abs(across - d.line) < 3, `${p.object} blocks ${d.room}->${d.to}`).toBe(false);
    }
    const near = FURNITURE.filter((f) => f.floor === p.floor && f.box.minX < p.x + 1.4 && f.box.maxX > p.x - 1.4 && f.box.minZ < p.z + 1.4 && f.box.maxZ > p.z - 1.4);
    expect(near.length, `${p.object} is too close to furniture`).toBe(1);
    for (const f of FRAMES) if (f.floor === p.floor) expect(Math.hypot(f.view[0] - p.x, f.view[1] - p.z), `${p.object} stands where ${f.id} is viewed`).toBeGreaterThan(1.2);
    for (const place of PLACES) if (Math.abs((place.floor ?? 0) - floorY(p.floor)) < 1) expect(Math.hypot(place.position[0] - p.x, place.position[1] - p.z), place.id).toBeGreaterThan(1.2);
  }
});
