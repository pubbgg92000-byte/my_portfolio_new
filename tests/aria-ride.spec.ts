import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { Aria, type Company } from "@/components/world/aria-mind";
import { BOARD_TIME, carQuat, crown, hillNotes, hipsOf, qInv, qRot, REMARK_GAP, type RideLike, SEATED_HEIGHT, setHillNotes } from "@/components/world/aria-ride";
import { HILL_ROAD } from "@/components/world/hill-road";
import { groundHeight } from "@/components/world/layout";
import { Nav, unpackNav } from "@/components/world/nav";

test.skip(({ isMobile }) => !!isMobile, "logic only");
const nav = new Nav(unpackNav(JSON.parse(readFileSync("public/models/world/navmesh-v1.json", "utf8")))), DT = 1 / 30, deg = Math.PI / 180;
const newRide = (x = 3, z = 40): RideLike => ({ on: false, seat: { x, y: groundHeight(x, z, 0) + .55, z, yaw: 0, pitch: 0, roll: 0 }, headroom: .95, out: { x: x + 1.3, z }, door: 0, to: null });
const visitor = (x: number, y: number, z: number): Company => ({ x, y, z, yaw: 0, speed: 0, away: false, cx: x, cz: z });
const io = (ride: RideLike, aria: Aria, reduced = false, speed = 0) => ({ ride, nav, reduced, speed, visitor: visitor(ride.seat.x, ride.seat.y, ride.seat.z) });
const run = (aria: Aria, ride: RideLike, seconds: number, each?: (t: number) => void, reduced = false) => {
  for (let t = 0; t < seconds; t += DT) { each?.(t); aria.passenger.update(DT, io(ride, aria, reduced)); if (!aria.passenger.held) { aria.before(); aria.update(DT); aria.after(DT, nav); } }
};
const headAbove = (ride: RideLike, aria: Aria, height = SEATED_HEIGHT) => {
  const pose = aria.passenger.pose!, up = qRot(pose.q, [0, height, 0]), s = ride.seat;
  const hips = hipsOf(pose), top = [hips[0] + up[0], hips[1] + up[1], hips[2] + up[2]] as const;
  return qRot(qInv(carQuat(s.yaw, s.pitch, s.roll)), [top[0] - s.x, top[1] - s.y, top[2] - s.z])[1];
};

test("seated, her hips are at the seat and her head under the roof lining, at any pitch, roll and yaw", () => {
  for (const height of [SEATED_HEIGHT, 1.05]) for (const pitch of [-8, 0, 8]) for (const roll of [-8, 0, 8]) for (const yaw of [0, 1, 2.5, -2, 4]) {
    const ride = newRide(), aria = new Aria(ride.out.x + 1, ride.seat.y - .5, ride.out.z);
    aria.passenger.height = height;
    Object.assign(ride.seat, { yaw, pitch: pitch * deg, roll: roll * deg }); ride.on = true;
    aria.passenger.update(DT, io(ride, aria, true)); aria.passenger.update(DT, io(ride, aria, true));
    const hips = hipsOf(aria.passenger.pose!);
    expect(Math.hypot(hips[0] - ride.seat.x, hips[1] - ride.seat.y, hips[2] - ride.seat.z)).toBeLessThan(1e-6);
    expect(headAbove(ride, aria, height)).toBeLessThanOrEqual(ride.headroom - .04 + 1e-6);
  }
  expect(crown(SEATED_HEIGHT, 0, 0)[1]).toBe(SEATED_HEIGHT);
});

test("walk to the door, in, seated, out, following: with the door signals", () => {
  const ride = newRide(), aria = new Aria(ride.out.x + 12, ride.seat.y - .55, ride.out.z + 4), phases = new Set<string>();
  ride.on = true;
  run(aria, ride, 8, (t) => { ride.door = t > 1.5 && t < 6 ? 1 : 0; phases.add(aria.passenger.phase); });
  expect(aria.passenger.phase).toBe("seated");
  for (const p of ["approach", "wait", "moving", "seated"]) expect(phases.has(p)).toBe(true);
  expect(aria.say?.text ?? "").toBeTruthy();
  ride.on = false; ride.door = 1;
  run(aria, ride, BOARD_TIME + 1);
  expect(aria.passenger.phase).toBe("foot");
  expect(Math.hypot(aria.position.x - ride.out.x, aria.position.z - ride.out.z)).toBeLessThan(2.5);
  // Following again.
  const v = visitor(ride.out.x + 3, aria.position.y, ride.out.z); aria.settled = false;
  for (let t = 0; t < 8; t += DT) { aria.keepUp(DT, nav, v, () => true); aria.before(); aria.update(DT); aria.after(DT, nav); }
  expect(Math.hypot(aria.position.x - v.x, aria.position.z - v.z)).toBeLessThan(3.6);
});

test("with no door signal she gets in anyway; too far, she is just in her seat", () => {
  const ride = newRide(), near = new Aria(ride.out.x + 6, ride.seat.y - .55, ride.out.z);
  ride.on = true; run(near, ride, 9);
  expect(near.passenger.phase).toBe("seated");
  const far = new Aria(ride.out.x + 80, ride.seat.y - .55, ride.out.z), r2 = newRide(); r2.on = true;
  let seatedAt = -1, hiddenSeen = false; far.passenger.height = SEATED_HEIGHT;
  run(far, r2, 8, (t) => { if (seatedAt < 0 && far.passenger.phase === "seated") seatedAt = t; hiddenSeen ||= far.passenger.hidden; });
  expect(far.passenger.phase).toBe("seated"); expect(seatedAt).toBeLessThan(5); expect(hiddenSeen).toBe(true);
  expect(far.passenger.hidden).toBe(false);
});

test("the visitor gets out and in again at once: she gets back in", () => {
  const ride = newRide(), aria = new Aria(ride.out.x + 3, ride.seat.y - .55, ride.out.z);
  ride.on = true; ride.door = 1; run(aria, ride, 4);
  expect(aria.passenger.phase).toBe("seated");
  ride.on = false; run(aria, ride, .5);
  expect(aria.passenger.phase).toBe("leaving");
  ride.on = true; run(aria, ride, 2);
  expect(aria.passenger.phase).toBe("seated"); expect(aria.passenger.held).toBe(true);
});

test("with reduced motion she is in her seat at once; without a door she leaves after two seconds", () => {
  const ride = newRide(), aria = new Aria(ride.out.x + 12, ride.seat.y - .55, ride.out.z);
  ride.on = true; run(aria, ride, DT * 2, undefined, true);
  expect(aria.passenger.phase).toBe("seated");
  ride.on = false; let left = -1;
  run(aria, ride, 4, (t) => { if (left < 0 && aria.passenger.phase === "leaving" && aria.passenger.b < 1) left = t; });
  expect(left).toBeGreaterThan(1.8); expect(left).toBeLessThan(2.3); expect(aria.passenger.phase).toBe("foot");
});

test("sent away or on tour: from the seat she is beside her door at once, on the way there she stops, and the next ride starts afresh", () => {
  const ride = newRide(), aria = new Aria(ride.out.x + 1, ride.seat.y - .55, ride.out.z);
  ride.on = true; run(aria, ride, 6, undefined, true);
  expect(aria.passenger.phase).toBe("seated");
  aria.passenger.drop(io(ride, aria));
  expect(aria.passenger.phase).toBe("foot"); expect(aria.passenger.held).toBe(false); expect(aria.passenger.pose).toBe(null); expect(aria.settled).toBe(false);
  expect(Math.hypot(aria.position.x - ride.out.x, aria.position.z - ride.out.z)).toBeLessThan(2.5);
  expect(Math.abs(aria.position.y - groundHeight(aria.position.x, aria.position.z, aria.position.y))).toBeLessThan(.05);
  // The car is still there with its seat free: asked again, she gets in again.
  run(aria, ride, 9, (t) => { ride.door = t > 1 && t < 5 ? 1 : 0; });
  expect(aria.passenger.phase).toBe("seated");
  // On her way to the door she stops where she is.
  const r2 = newRide(), walker = new Aria(r2.out.x + 9, r2.seat.y - .55, r2.out.z + 3);
  r2.on = true; run(walker, r2, .8);
  expect(walker.passenger.phase).toBe("approach");
  const was = { x: walker.position.x, z: walker.position.z };
  walker.passenger.drop(io(r2, walker));
  expect(walker.passenger.phase).toBe("foot");
  // She was running (BRISK), so she needs a stride or two to pull up; then she stands.
  for (let t = 0; t < 1.5; t += DT) { walker.before(); walker.update(DT); walker.after(DT, nav); }
  const stopped = { x: walker.position.x, z: walker.position.z };
  expect(Math.hypot(stopped.x - was.x, stopped.z - was.z)).toBeLessThan(1.6);
  for (let t = 0; t < .5; t += DT) { walker.before(); walker.update(DT); walker.after(DT, nav); }
  expect(Math.hypot(walker.position.x - stopped.x, walker.position.z - stopped.z)).toBeLessThan(.05);
  expect(Math.hypot(walker.position.x - r2.out.x, walker.position.z - r2.out.z)).toBeGreaterThan(2);
});

test("sent away while she rides, she keeps her seat and says nothing more", () => {
  const ride = newRide(), aria = new Aria(ride.out.x + 1, ride.seat.y - .55, ride.out.z);
  ride.on = true; ride.to = "beach";
  const quiet = { ...io(ride, aria, true), quiet: true };
  for (let t = 0; t < 40; t += DT) aria.passenger.update(DT, quiet);
  expect(aria.passenger.phase).toBe("seated");
  expect(aria.say).toBe(null);
  // Asked back, the first line comes at once.
  aria.passenger.update(DT, io(ride, aria, true));
  expect(aria.say?.id).toBe("in");
});

test("the car calls back once it has moved: a second update in the frame puts her on the seat as it is now, and measures nothing", () => {
  const ride = newRide(), aria = new Aria(ride.out.x + 1, ride.seat.y - .55, ride.out.z);
  ride.on = true; run(aria, ride, 3, undefined, true);
  // Her own frame runs before the car's: she is placed, then the car moves 0.4 m (25 m/s at 60 frames a second) and calls back.
  for (let k = 0; k < 120; k++) {
    aria.passenger.update(1 / 60, io(ride, aria, true, 25));
    ride.seat.z += 25 / 60; ride.seat.yaw += .01;
    const before = hipsOf(aria.passenger.pose!);
    expect(Math.hypot(before[0] - ride.seat.x, before[2] - ride.seat.z)).toBeGreaterThan(.3);
    expect(aria.passenger.update(0, io(ride, aria, true, 25))).toBe(true);
    const hips = hipsOf(aria.passenger.pose!);
    expect(Math.hypot(hips[0] - ride.seat.x, hips[1] - ride.seat.y, hips[2] - ride.seat.z)).toBeLessThan(1e-6);
  }
  // The lean still comes from how the car turns between frames (0.6 rad/s to the left at 25 m/s): it is not zeroed by the second call.
  const up = qRot(aria.passenger.pose!.q, [0, 1, 0]), local = qRot(qInv(carQuat(ride.seat.yaw, 0, 0)), up);
  expect(Math.abs(local[0])).toBeGreaterThan(.01);
});

test("at 25 m/s her hips are on the seat every frame", () => {
  const ride = newRide(), aria = new Aria(ride.out.x, ride.seat.y, ride.out.z);
  ride.on = true; run(aria, ride, DT * 2, undefined, true);
  let worst = 0, roof = -9;
  for (let i = 0; i < 300; i++) {
    const t = i * DT; ride.seat.x += 25 * DT * Math.sin(ride.seat.yaw); ride.seat.z += 25 * DT * Math.cos(ride.seat.yaw);
    ride.seat.yaw += Math.sin(t) * .02; ride.seat.pitch = Math.sin(t * .7) * 8 * deg; ride.seat.roll = Math.cos(t * .9) * 8 * deg;
    aria.passenger.update(DT, { ...io(ride, aria, true), speed: 25 + 5 * Math.sin(t * 2) });
    const h = hipsOf(aria.passenger.pose!); worst = Math.max(worst, Math.hypot(h[0] - ride.seat.x, h[1] - ride.seat.y, h[2] - ride.seat.z));
    roof = Math.max(roof, headAbove(ride, aria) - (ride.headroom - .04));
  }
  expect(worst).toBeLessThan(1e-6); expect(roof).toBeLessThanOrEqual(1e-6);
});

test("the hill notes come once each, in order, only on the road, never within 12 s of another remark", () => {
  // A straight made-up road stands in for the real one while this test runs; the real one is put back afterwards, because
  // every test file in this worker shares it.
  const road = HILL_ROAD as unknown as { x: number; y: number; z: number }[], was = hillNotes, real = road.slice();
  road.length = 0;
  for (let i = 0; i <= 100; i++) road.push({ x: 400, y: 0, z: -400 + i * 6 });
  try {
    setHillNotes([{ s: 60, text: "one" }, { s: 120, text: "two" }, { s: 300, text: "three" }]);
    const ride = newRide(400, -400), aria = new Aria(400, 0, -400), said: { text: string; at: number }[] = [];
    ride.on = true; ride.seat.y = 0.5; run(aria, ride, DT * 2, undefined, true);
    let clock = 0;
    const drive = (x: number, z: number, speed: number, seconds: number) => {
      for (let t = 0; t < seconds; t += DT, clock += DT) {
        ride.seat.x += (x - ride.seat.x) * Math.min(1, speed * DT / (Math.hypot(x - ride.seat.x, z - ride.seat.z) || 1)); ride.seat.z += (z - ride.seat.z) * Math.min(1, speed * DT / (Math.hypot(x - ride.seat.x, z - ride.seat.z) || 1));
        aria.passenger.update(DT, { ...io(ride, aria, true), speed, visitor: visitor(ride.seat.x, 0, ride.seat.z) });
        if (aria.say && said.at(-1)?.text !== aria.say.text) said.push({ text: aria.say.text, at: clock });
      }
    };
    drive(300, -400, 20, 6); // beside the road, not on it: nothing
    expect(said.filter((s) => ["one", "two", "three"].includes(s.text))).toHaveLength(0);
    drive(400, -400, 20, 6); drive(400, 200, 25, 30); drive(400, 200, 0, 20);
    const notes = said.map((s) => s.text).filter((t) => ["one", "two", "three"].includes(t));
    expect(notes).toEqual(["one", "two", "three"]);
    for (let i = 1; i < said.length; i++) expect(said[i].at - said[i - 1].at).toBeGreaterThanOrEqual(REMARK_GAP - .2);
  } finally { road.length = 0; road.push(...real); setHillNotes(was); }
});

test("in flight she stays on the ground and out of the camera, and is beside the visitor soon after a landing far away", () => {
  const start = [9, 0, 60] as const, aria = new Aria(start[0] + 3, groundHeight(12, 60, 0), start[2]);
  const v: Company = { ...visitor(start[0], groundHeight(9, 60, 0), start[2]), yaw: Math.PI, fly: true, lift: 3, ey: 3 };
  const cone = (x: number, z: number) => { const dx = x - v.cx, dz = z - v.cz, d = Math.hypot(dx, dz) || 1; return d < 100 && (dx * -Math.sin(v.yaw) + dz * -Math.cos(v.yaw)) / d > Math.cos(50 * deg); };
  let near = 1e9, up = 0, appeared = false, last = { x: aria.position.x, z: aria.position.z };
  const frame = (speed: number, lift: number) => {
    v.speed = speed; v.z += speed * DT; v.cx = v.x; v.cz = v.z; v.y = groundHeight(v.x, v.z, v.y); v.lift = lift; v.ey = v.y + lift;
    aria.keepUp(DT, nav, v, (x, _y, z) => cone(x, z)); aria.before(); aria.update(DT); aria.after(DT, nav);
    const p = aria.position, h = Math.hypot(p.x - v.cx, p.z - v.cz);
    near = Math.min(near, lift < 6 ? h : Math.hypot(h, lift)); up = Math.max(up, Math.abs(p.y - groundHeight(p.x, p.z, p.y)));
    if (Math.hypot(p.x - last.x, p.z - last.z) > 2.5 && cone(p.x, p.z)) appeared = true;
    last = { x: p.x, z: p.z };
  };
  for (let i = 0; i < 6 / DT; i++) frame(0, 3);             // takes off beside her
  for (let i = 0; i < 6 / DT; i++) frame(4, 3);             // low and slow: she follows
  expect(aria.say || aria.told.has("fly:up")).toBeTruthy();
  for (let i = 0; i < 2 / DT; i++) frame(18, 3);            // low and fast: she waits, and the camera passes
  const stood = { x: aria.position.x, z: aria.position.z };
  for (let i = 0; i < 2 / DT; i++) frame(25, 60);           // high and fast
  expect(Math.hypot(aria.position.x - stood.x, aria.position.z - stood.z)).toBeLessThan(2);
  v.z = stood.z - 60; v.x = 9; v.cz = v.z; v.cx = v.x; v.yaw = 0;
  last = { x: aria.position.x, z: aria.position.z };
  let t = 0, close = -1;
  for (; t < 8; t += DT) { frame(0, 2); if (close < 0 && Math.hypot(aria.position.x - v.x, aria.position.z - v.z) < 6) close = t; }
  expect(near).toBeGreaterThanOrEqual(2.5); expect(up).toBeLessThan(.05); expect(appeared).toBe(false);
  expect(close).toBeGreaterThanOrEqual(0); expect(close).toBeLessThan(8);
});

test("on the hilltop she talks about the observatory, not the mansion's roof", async () => {
  const { topicAt } = await import("@/components/world/aria-talk");
  const { DECK, OBSERVATORY } = await import("@/components/world/observatory");
  const { SUMMIT } = await import("@/components/world/hills");
  expect(topicAt(OBSERVATORY.x, SUMMIT.y, OBSERVATORY.z)?.id).toBe("place:observatory-inside");
  expect(topicAt(DECK.minX + 1, SUMMIT.y, DECK.maxZ - 1)?.id).not.toBe("place:rooftop");
  expect(topicAt(0, 27, -20)?.id).not.toBe("place:observatory-inside");
});
