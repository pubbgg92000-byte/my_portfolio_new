import { expect, test } from "@playwright/test";
import { HOSTS } from "../components/world/hosts";
import { resolvePosition } from "../components/world/layout";
import { roomAt } from "../components/world/mansion-derive";
import { MISSION, mission } from "../components/world/mission";
import { findRoute, type Spot } from "../components/world/mission-route";

const spot = (i: number): Spot => ({ x: MISSION[i].place.position[0], y: MISSION[i].place.floor ?? 0, z: MISSION[i].place.position[1] });
const far = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.z - b.z) + Math.abs(a.y - b.y);

/** Walks from waypoint to waypoint and returns the points visited. */
function follow(from: Spot, to: Spot) {
  const path = [from];
  let at = from, left = Infinity;
  for (let i = 0; i < 30 && far(at, to) > 0.1; i++) {
    const { next, distance } = findRoute(at, to);
    expect(distance).toBeLessThan(left + 0.01);
    left = distance; at = next; path.push(at);
  }
  return path;
}

test("the beacon leads on foot from every mission step to the next", () => {
  let from: Spot = { x: 0, y: 0, z: 60 };
  for (let i = 0; i < MISSION.length; i++) {
    const path = follow(from, spot(i));
    expect(far(path[path.length - 1], spot(i)), MISSION[i].title).toBeLessThan(0.1);
    from = spot(i);
  }
});

test("the way indoors goes through the front door and upstairs by the stairs", () => {
  const front = findRoute({ x: 0, y: 0, z: 40 }, spot(1)).next;
  expect(front.z).toBeCloseTo(-6, 0);
  const up = follow(spot(3), spot(4));
  expect(up.some((p, i) => i > 0 && p.y > up[i - 1].y + 5 && Math.abs(p.x - up[i - 1].x) < 0.1)).toBe(true);
});

test("outdoor routes go around the house", () => {
  const { next, distance } = findRoute({ x: 40, y: 0, z: 10 }, { x: 40, y: 0, z: -70 });
  expect(Math.abs(next.x)).toBeGreaterThan(48);
  expect(distance).toBeGreaterThan(80);
});

test("steps finish in order, by arriving or by opening the right panel", () => {
  expect(mission.current()).toBeNull();
  mission.restart();
  expect(mission.current()).toBe(MISSION[0]);
  mission.hide(true);
  mission.at(spot(0).x, spot(0).y, spot(0).z);
  expect(mission.get().step).toBe(0);
  mission.hide(false);
  mission.at(spot(1).x, spot(1).y, spot(1).z);
  expect(mission.get().step).toBe(0);
  for (let i = 0; i < MISSION.length; i++) {
    const { x, y, z } = spot(i);
    if (MISSION[i].opens) { mission.at(x, y, z); expect(mission.get().step).toBe(i); mission.opened(MISSION[i].opens!); }
    else mission.at(x, y, z);
    expect(mission.get().step).toBe(i + 1);
  }
  expect(mission.current()).toBeNull();
});

test("hosts stand on clear floor in the right room", () => {
  for (const h of HOSTS) {
    const [x, z] = resolvePosition(h.x, h.z, 0.3, h.y);
    expect(Math.hypot(x - h.x, z - h.z), h.id).toBeLessThan(0.02);
    if (h.id !== "pier") expect(roomAt(h.x, h.z, h.y), h.id).not.toBeNull();
  }
});
