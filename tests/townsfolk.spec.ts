import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { resolvePosition } from "@/components/world/layout";
import { Nav, unpackNav } from "@/components/world/nav";
import { count, draws, LIMIT, openDraws, PERSON, take } from "@/components/world/draw-budget";
import { OUTFITS } from "@/components/world/people-assets";
import { CHATS, TRIOS, hello, QUEUE, RESIDENTS, TICKET_QUEUE, Town } from "@/components/world/townsfolk";
import { wrapPi } from "@/components/world/walker";

const nav = new Nav(unpackNav(JSON.parse(readFileSync("public/models/world/navmesh-v1.json", "utf8"))));
const DT = 1 / 30;

test("a quarter of an hour in town: walking, work, benches and conversations, and nobody through anything", () => {
  const town = new Town(nav, RESIDENTS);
  town.settle(16);
  let moving = 0, sideways = 0, inside = 0, touching = 0, jumps = 0;
  const did = new Set<string>(), said = new Set<string>();
  for (let i = 0; i < 15 * 60 / DT; i++) {
    const was = town.people.map((p) => [p.position.x, p.position.z]);
    town.step(DT, 16, { x: -20, y: 0, z: 172 });
    town.people.forEach((p, k) => {
      const dx = p.position.x - was[k][0], dz = p.position.z - was[k][1], v = Math.hypot(dx, dz) / DT;
      if (v > 5) jumps++;
      if (p.sitting) did.add("sit"); if (p.partner) did.add("chat"); if (p.gesture !== "none") did.add(p.gesture);
      if (p.line) said.add(p.line.text);
      if (p.settled || p.indoors) return;
      const [rx, rz] = resolvePosition(p.position.x, p.position.z, .25, p.position.y);
      if (Math.hypot(rx - p.position.x, rz - p.position.z) > .03) inside++;
      if (v > .3) { moving++; if (Math.abs(wrapPi(Math.atan2(dx, dz) - p.heading)) > .9) sideways++; }
    });
    for (const a of town.people) for (const b of town.people) if (a.index < b.index && Math.abs(a.position.y - b.position.y) < 1 && Math.hypot(a.position.x - b.position.x, a.position.z - b.position.z) < .4) touching++;
  }
  expect(moving).toBeGreaterThan(20_000);
  expect({ inside, touching, jumps }).toEqual({ inside: 0, touching: 0, jumps: 0 });
  expect(sideways / moving).toBeLessThan(.002);
  for (const what of ["sit", "chat", "talk", "present"]) expect(did).toContain(what);
  expect([...said].filter((s) => CHATS.flat().some(([, words]) => words === s)).length).toBeGreaterThan(4);
  // The museum guide's party has moved from work to work, and heard about each.
  expect([...said].filter((s) => s.startsWith("This is ")).length).toBeGreaterThan(3);
});

test("a resident greets the visitor once, remembers them, and gives way", () => {
  const town = new Town(nav, RESIDENTS.filter((r) => r.id === "bala"));
  town.settle(12);
  const p = town.people[0], said: string[] = [];
  const near = (seconds: number, metres: number) => {
    for (let i = 0; i < seconds / DT; i++) {
      const s = Math.sin(p.heading), c = Math.cos(p.heading);
      town.step(DT, 12, { x: p.position.x + s * metres, y: 0, z: p.position.z + c * metres });
      if (p.line && said.at(-1) !== p.line.text) said.push(p.line.text);
    }
  };
  near(6, 3);
  expect(said).toEqual([hello(12, 0)]);
  expect(p.mind.hasRecord(town.player)).toBe(true);
  near(80, 3);
  expect(said.slice(0, 2)).toEqual([hello(12, 0), "Hello again!"]);
});

test("they step back from a car", () => {
  const town = new Town(nav, RESIDENTS.filter((r) => r.id === "marco"));
  town.settle(12);
  const p = town.people[0], at = nav.nearest([9, 0, 80])!;
  p.place(...at); p.brain.clearSubgoals();
  let line = "", nearest = 9;
  for (let i = 0; i < 90; i++) {
    const z = 88 - i * .12, car = { x: 6.4, z, radius: 1.4, speed: 3.6 };
    town.step(DT, 12, { x: 0, y: 0, z: 60 }, [car]);
    line ||= p.line?.text ?? ""; nearest = Math.min(nearest, Math.hypot(p.position.x - car.x, p.position.z - z));
  }
  expect(line).toMatch(/careful|people/i);
  expect(nearest).toBeGreaterThan(1.5);
});

test("the night shift: most residents are up, some are at home", () => {
  const town = new Town(nav, RESIDENTS);
  town.settle(2);
  for (let i = 0; i < 12 * 60 * 20; i++) town.step(1 / 12, 2, null);
  const home = town.people.filter((p) => p.indoors).length;
  expect(home).toBeGreaterThan(0); expect(home).toBeLessThan(RESIDENTS.length / 2);
});

test("no two residents look the same, and nobody chats with their double", () => {
  const looks = RESIDENTS.map((r) => `${r.person} ${r.outfit}`);
  expect(new Set(looks).size).toBe(RESIDENTS.length);
  for (const r of RESIDENTS) expect(r.outfit, r.id).toBeLessThanOrEqual(OUTFITS[r.person].length);
  expect(new Set(RESIDENTS.map((r) => r.size)).size).toBeGreaterThan(5);
  const town = new Town(nav, RESIDENTS);
  town.settle(16);
  for (let i = 0; i < 8 * 60 / DT; i++) {
    town.step(DT, 16, null);
    for (const p of town.people) if (p.partner) expect(p.partner.who.person).not.toBe(p.who.person);
  }
});

test("somebody joins two people who are talking, and the three stand together and part again", () => {
  let trios = 0, tight = 0, wide = 0, stuck = 0;
  const said = new Set<string>(), since = new Map<string, number>();
  for (const hour of [11, 16]) {
    const town = new Town(nav, RESIDENTS);
    town.settle(hour);
    for (let i = 0; i < 8 * 60 / DT; i++) {
      town.step(DT, hour, null);
      for (const p of town.people) {
        if (p.line) said.add(p.line.text);
        if (p.partner) { since.set(p.who.id, (since.get(p.who.id) ?? 0) + DT); if (since.get(p.who.id)! > 130) stuck++; } else since.set(p.who.id, 0);
        // The one who joined points at somebody whose own partner is another.
        const o = p.partner, q = o?.partner;
        if (!o || !q || q === p || !p.line) continue;
        trios++;
        expect(new Set([p, o, q].map((a) => a.who.person)).size).toBe(3);
        for (const [a, b] of [[p, o], [p, q], [o, q]]) { const d = Math.hypot(a.position.x - b.position.x, a.position.z - b.position.z); if (d < .7) tight++; if (d > 2.6) wide++; }
      }
    }
  }
  expect(trios).toBeGreaterThan(30);
  expect(TRIOS.flat().filter(([, words]) => said.has(words)).length).toBeGreaterThan(4);
  expect({ tight, wide, stuck }).toEqual({ tight: 0, wide: 0, stuck: 0 });
});

test("the optional people only get what the place leaves of a frame, and come back slowly", () => {
  let frame = 100, drawn = 0;
  // One frame: the renderer reports the place and whatever was granted in the frame before; then everyone asks again.
  const run = (place: number, phone = false) => {
    openDraws({ calls: phone ? 90 : place + drawn, triangles: phone ? place + drawn : 0, frame: frame++ }, 1 / 60, phone);
    let given = 0;
    for (let i = 0; i < 8; i++) if (phone ? take(1, PERSON.plain) : take(1, PERSON.sharp)) given++;
    drawn = phone ? given * PERSON.plain : given;
    return given;
  };
  for (let i = 0; i < 600; i++) run(LIMIT.calls - 20);
  expect(run(LIMIT.calls - 20)).toBe(8);
  // The street fills: at once only what is left is handed out, and the frame never goes over.
  expect(run(LIMIT.calls - 3)).toBe(3);
  expect(run(LIMIT.calls + 2)).toBe(0);
  // Lighter again: nobody is back in the next frame, but one by one within a few seconds.
  expect(run(LIMIT.calls - 6)).toBe(0);
  let back = 0;
  for (let i = 0; i < 150; i++) back = run(LIMIT.calls - 6);
  expect(back).toBeGreaterThan(0); expect(back).toBeLessThan(6);
  for (let i = 0; i < 300; i++) back = run(LIMIT.calls - 6);
  expect(back).toBe(6);
  // A second caller in the same frame does not start it again, and what is always drawn is not taken for the place.
  openDraws({ calls: 100, triangles: 0, frame }, 1 / 60, false); count(1, 9000);
  openDraws({ calls: 100, triangles: 0, frame }, 1 / 60, false);
  expect(draws.spent.calls).toBe(1);
  // A phone counts triangles instead.
  drawn = 0; frame += 5;
  for (let i = 0; i < 3000; i++) run(LIMIT.triangles - 4 * PERSON.plain, true);
  expect(run(LIMIT.triangles - 4 * PERSON.plain, true)).toBe(4);
  expect(run(LIMIT.triangles - PERSON.plain + 10, true)).toBe(0);
});

test("homes, workplaces and the café queue are on the mesh and clear of everything solid", () => {
  const spots = [...RESIDENTS.map((r) => [`${r.id} home`, r.home] as const), ...RESIDENTS.flatMap((r) => r.work ? [[`${r.id} work`, r.work.spot.at] as const] : []), ...TICKET_QUEUE.map((q, i) => [`ticket ${i}`, q.at] as const), ...QUEUE.map((q, i) => [`queue ${i}`, q.at] as const)];
  for (const [name, at] of spots) {
    const on = nav.nearest(at, 1.2);
    expect(on, `${name} is on the mesh`).not.toBeNull();
    const [rx, rz] = resolvePosition(on![0], on![2], .25, on![1]);
    expect(Math.hypot(rx - on![0], rz - on![2]), `${name} is clear of solid things`).toBeLessThan(.03);
  }
});

test("people queue at the ticket pavilion too, one behind the other, and are served in turn", () => {
  let longest = 0, served = 0;
  for (const seed of [1, 5, 9]) {
    const town = new Town(nav, RESIDENTS, seed);
    town.settle(11);
    let before = 0;
    for (let i = 0; i < 1800 * 10; i++) {
      town.step(.1, 11, null);
      const n = town.lines[1].people.length;
      longest = Math.max(longest, n); if (n < before) served++;
      before = n;
    }
  }
  expect(longest).toBeGreaterThan(0); expect(longest).toBeLessThanOrEqual(TICKET_QUEUE.length);
  expect(served).toBeGreaterThan(0);
});
