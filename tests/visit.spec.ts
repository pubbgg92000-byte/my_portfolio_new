import { expect, test } from "@playwright/test";
import { census, chipText, publish, TICK_MS, takeCensus, visitsNote, VISITOR_SIGN, WORDS } from "../components/world/visitor-count";
import { visits } from "../components/world/visit";
import { HALL, ISLAND_RADIUS } from "../components/world/layout";

test.skip(({ isMobile }) => !!isMobile, "logic only");

type Store = Record<string, string>;
const fake = (data: Store, blocked = false) => ({
  getItem: (k: string) => { if (blocked) throw new Error("blocked"); return data[k] ?? null; },
  setItem: (k: string, v: string) => { if (blocked) throw new Error("blocked"); data[k] = v; },
});
const g = globalThis as unknown as Record<string, unknown>;
/** A fresh page load in the given storage. */
function load(local: Store, session: Store, blocked = false) {
  g.window = {}; g.localStorage = fake(local, blocked); g.sessionStorage = fake(session, blocked);
  visits.reset(); census.reset();
}
test.afterEach(() => { delete g.window; delete g.localStorage; delete g.sessionStorage; visits.reset(); census.reset(); });

test("one count for one session however often open() is called", () => {
  const local: Store = {}, session: Store = {};
  load(local, session);
  visits.open(); visits.open(); visits.open();
  expect(visits.get().count).toBe(1);
  expect(JSON.parse(local["world-visits"]).count).toBe(1);
});

test("a reload in the same session does not count, a new session counts once", () => {
  const local: Store = {}, session: Store = {};
  load(local, session); visits.open();
  load(local, session); visits.open(); visits.open();
  expect(visits.get().count).toBe(1);
  const another: Store = {};
  load(local, another); visits.open(); visits.open();
  expect(visits.get().count).toBe(2);
  load(local, another); visits.open();
  expect(visits.get().count).toBe(2);
});

test("blocked storage does not throw and the total is for this visit only", () => {
  load({}, {}, true);
  expect(() => { visits.open(); visits.open(); }).not.toThrow();
  expect(visits.get().count).toBe(1);
  expect(visits.persisted()).toBe(false);
  expect(visitsNote(takeCensus())).not.toContain("counted in this browser");
  expect(visitsNote(takeCensus())).toContain("this visit only");
});

test("a broken saved value is ignored rather than shown", () => {
  load({ "world-visits": "{nope" }, {});
  visits.open();
  expect(visits.get().count).toBe(1);
  load({ "world-visits": JSON.stringify({ count: -4 }) }, {});
  visits.open();
  expect(visits.get().count).toBe(1);
});

test("the census adds the visitor, ARIA and each group and places them", () => {
  load({}, {}); visits.open();
  const mid = (HALL.minX + HALL.maxX) / 2, midZ = (HALL.minZ + HALL.maxZ) / 2;
  census.set("you", [{ x: 0, z: 40 }]);
  census.set("aria", [{ x: mid, z: midZ }]);
  census.set("residents", [{ x: 10, z: 100 }, { x: ISLAND_RADIUS + 10, z: 0 }]);
  census.set("indoors", [{ x: mid + 1, z: midZ }]);
  const c = takeCensus();
  expect(c).toMatchObject({ people: 5, museum: 2, city: 2, beach: 1, aria: true, visits: 1, saved: true });
  census.clear("aria");
  expect(takeCensus()).toMatchObject({ people: 4, aria: false });
});

test("the shared drawn-people list only fills in until groups are registered", () => {
  load({}, {});
  census.set("shown:auto", [{ x: 5, z: 50 }, { x: 6, z: 50 }]);
  expect(takeCensus().people).toBe(3);
  census.set("residents", [{ x: 5, z: 50 }, { x: 6, z: 50 }, { x: 7, z: 50 }, { x: 8, z: 50 }]);
  expect(takeCensus().people).toBe(5);
});

test("the numbers change at most twice a second and only when they differ", () => {
  load({}, {}); visits.open();
  let n = 1; const list = [{ x: 3, z: 50 }];
  census.watch("residents", () => list.slice(0, n));
  const first = publish(1000);
  expect(first.people).toBe(2);
  n = 1; list.push({ x: 4, z: 50 }); n = 2;
  expect(publish(1100)).toBe(first);
  expect(publish(1000 + TICK_MS - 1)).toBe(first);
  const next = publish(1000 + TICK_MS);
  expect(next).not.toBe(first); expect(next.people).toBe(3);
  expect(publish(1000 + TICK_MS * 2)).toBe(next);
  let changes = 0, last = next;
  for (let t = 2000; t < 3000; t += 16) { n = 1 + Math.floor(t / 100) % 2; const p = publish(t); if (p !== last) { changes++; last = p; } }
  expect(changes).toBeLessThanOrEqual(2);
});

test("labels are honest about what is counted", () => {
  load({}, {}); visits.open();
  expect(visitsNote(takeCensus())).toContain("this browser");
  expect(WORDS.visitsNote).toContain("this browser");
  expect(WORDS.city).toBe("People in the city now");
  expect(WORDS.cityNote).toBe("you, ARIA and the residents");
  expect(chipText(takeCensus())).toMatch(/^Visits 1 · In the city 1$/);
  expect(`${WORDS.visits} ${WORDS.visitsNote} ${WORDS.city} ${WORDS.cityNote}`).not.toMatch(/online|other visitors|users/i);
});

test("the sign stands inside the gate facing the avenue", () => {
  expect(VISITOR_SIGN.x).toBeGreaterThan(8);
  expect(VISITOR_SIGN.z).toBeLessThan(65);
  expect(VISITOR_SIGN.radius).toBeGreaterThan(0);
});
