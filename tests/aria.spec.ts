import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { Aria, type Company, greeting, placeFor } from "@/components/world/aria-mind";
import { topicAt } from "@/components/world/aria-talk";
import { groundHeight, resolvePosition } from "@/components/world/layout";
import { floorY } from "@/components/world/mansion-rooms";
import { Nav, type Pt3, unpackNav } from "@/components/world/nav";
import { projects } from "@/content/projects/projects";

const nav = new Nav(unpackNav(JSON.parse(readFileSync("public/models/world/navmesh-v1.json", "utf8")))), DT = 1 / 30;
const visitor = (x: number, y: number, z: number): Company => ({ x, y, z, yaw: 0, speed: 0, away: false, cx: x, cz: z + 4 });

/** Takes the visitor along a route at `pace`, with the camera 4 m behind, and measures how ARIA does. */
function stroll(goals: Pt3[], pace: number) {
  const start = goals[0], v = visitor(...start), aria = new Aria(start[0] + 1.7, start[1], start[2]), said: string[] = [];
  let far = 0, steps = 0, blocked = 0, inside = 0, worst = 0;
  const step = () => {
    v.cx = v.x + Math.sin(v.yaw) * 4; v.cz = v.z + Math.cos(v.yaw) * 4;
    aria.rounds = [{ x: v.x, z: v.z, radius: .4, reach: 1.25 }];
    aria.keepUp(DT, nav, v, () => true);
    aria.before(); aria.update(DT); aria.after(DT, nav);
    const p = aria.position, d = Math.hypot(p.x - v.x, p.z - v.z), dx = v.x - v.cx, dz = v.z - v.cz, t = ((p.x - v.cx) * dx + (p.z - v.cz) * dz) / 16;
    steps++; worst = Math.max(worst, d); if (d > 9) far++;
    if (t > .1 && t < .9 && Math.hypot(p.x - v.cx - dx * t, p.z - v.cz - dz * t) < .4) blocked++;
    const [rx, rz] = resolvePosition(p.x, p.z, .25, p.y); if (Math.hypot(rx - p.x, rz - p.z) > .03) inside++;
    if (aria.say && said.at(-1) !== aria.say.id) said.push(aria.say.id);
  };
  for (const goal of goals.slice(1)) {
    for (const [gx, , gz] of nav.route([v.x, v.y, v.z], goal)!) {
      for (;;) {
        const dx = gx - v.x, dz = gz - v.z, d = Math.hypot(dx, dz), k = Math.min(1, pace * DT / (d || 1));
        if (d < .02) break;
        v.x += dx * k; v.z += dz * k; v.y = groundHeight(v.x, v.z, v.y); v.yaw = Math.atan2(-dx, -dz); v.speed = pace;
        step();
      }
    }
    v.speed = 0;
    for (let i = 0; i < 9 / DT; i++) step();
  }
  const p = aria.position;
  return { far: far / steps, blocked: blocked / steps, inside, worst, said, apart: Math.hypot(p.x - v.x, p.z - v.z), up: Math.abs(p.y - v.y) };
}

test("ARIA keeps the visitor company from the plaza up the stairs, never through a wall", () => {
  const r = stroll([[0, 0, 40], [0, floorY(0), -12], [-18, floorY(0), -28], [0, floorY(0), -36.6], [16, floorY(1), -30]], 1.6);
  expect(r.inside).toBe(0); expect(r.up).toBeLessThan(.3);
  expect(r.apart).toBeGreaterThan(.9); expect(r.apart).toBeLessThan(3.4);
  expect(r.far).toBeLessThan(.02); expect(r.blocked).toBeLessThan(.1);
  expect(r.said.some((id) => id.startsWith("project:"))).toBe(true);
});
test("she runs when the visitor runs, and is beside them again soon after", () => {
  const r = stroll([[9, 0, 60], [9, 0, 100], [-60, 0, 172]], 4.4);
  expect(r.inside).toBe(0); expect(r.worst).toBeLessThan(14); expect(r.apart).toBeLessThan(3.4);
});
test("she talks about what is really there, once", () => {
  expect(topicAt(-19, floorY(0), -28)?.id).toMatch(/^project:/);
  const staffly = projects.find((p) => p.slug === "staffly")!;
  const seen = new Set<string>();
  for (let z = 60; z < 200; z++) for (const x of [-11, 11]) { const t = topicAt(x, 0, z); if (t) seen.add(t.title); }
  expect(seen).toContain(staffly.title);
  expect(topicAt(-70, 0, 150.3)?.id).toBe("find:clocks");
  const r = stroll([[-19, floorY(0), -28], [-18, floorY(0), -20], [-19, floorY(0), -28]], 1.4);
  expect(new Set(r.said).size).toBe(r.said.length);
});
test("the greeting remembers the last visit", () => {
  expect(greeting(1).title).toContain("ARIA");
  const place = placeFor("project:meals-sdk-monorepo");
  expect(place?.id).toBe("gallery-w");
  const back = greeting(3, { title: place!.label, go: place!.id });
  expect(back.title).toBe("Welcome back!"); expect(back.text).toContain("West gallery"); expect(back.go).toBe("gallery-w");
  expect(placeFor("room:theatre")?.id).toBe("theatre"); expect(placeFor("painting:x")).toBeNull();
});
test("what she says about a place does not follow a flight to the next one", () => {
  const aria = new Aria(0, 0, 200), land = (x: number, z: number, seconds: number) => {
    const v = { ...visitor(x, groundHeight(x, z, 0), z), fly: true, lift: 7 };
    for (let i = 0; i < seconds / DT; i++) { aria.keepUp(DT, nav, v, () => true); aria.before(); aria.update(DT); aria.after(DT, nav); }
    return aria.say?.id;
  };
  aria.hush();
  land(118, 139, 7); // whatever she says first, about taking off
  expect(land(118, 139, 1)).toBe("place:lighthouse");
  expect(land(-77, 75, .5)).not.toBe("place:lighthouse");
  expect(land(-77, 75, 2)).toBe("place:sculpture");
});
