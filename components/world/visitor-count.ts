// Who is in the city right now, and how often this browser has come. Plain TypeScript, no React or three.js, so tests can load it.
// There is no server store for one number for everybody (the guestbook is an email that Arvind approves by hand), so the
// total is "visits from this browser" and the live count is the visitor, ARIA and the residents: never other real people.
import { ISLAND_RADIUS, insideHall } from "./layout";
import { visits } from "./visit";

/** Where the sign stands: on the lawn just inside the estate gate, east of the east footpath, facing the avenue (+z). `radius` is its solid footprint. */
export const VISITOR_SIGN = { x: 14.5, z: 60.5, facing: 0, radius: .6 } as const;

type Standing = { x: number; z: number; floor?: number };
type Source = { read: () => readonly Standing[] | null | undefined; auto: boolean };
export type Place = "museum" | "city" | "beach";
export type City = { visits: number; saved: boolean; people: number; museum: number; city: number; beach: number; aria: boolean };

/** Museum when inside the hall, beach beyond the island's edge towards the sea, otherwise the city. */
export function placeOf(p: Standing): Place {
  if (insideHall(p.x, p.z)) return "museum";
  return Math.hypot(p.x, p.z) > ISLAND_RADIUS ? "beach" : "city";
}

const sources = new Map<string, Source>();
/**
 * The registry of people who are really being simulated, whether or not they are drawn just now. Groups are named by their
 * owner ("crowd", "residents", "indoors", "hosts"); the special names are "you" (the visitor) and "aria".
 * A name ending in ":auto" is a fallback that only counts while nothing explicit stands in for it: the shared
 * `crowdNow.people` (only the people drawn near the visitor) fills in until the owners register their whole group.
 */
export const census = {
  /** A fixed list; call again with a new one whenever it changes. */
  set(group: string, people: readonly Standing[]) { sources.set(group, { read: () => people, auto: group.endsWith(":auto") }); },
  /** A list read at each tick, for a group that moves: no copy is made. Return null when the group is not there (ARIA away). */
  watch(group: string, read: () => readonly Standing[] | null | undefined) { sources.set(group, { read, auto: group.endsWith(":auto") }); },
  clear(group: string) { sources.delete(group); },
  has: (group: string) => sources.has(group),
  reset() { sources.clear(); published = null; lastAt = -1e9; },
};

const same = (a: City, b: City) => a.visits === b.visits && a.saved === b.saved && a.people === b.people && a.museum === b.museum && a.city === b.city && a.beach === b.beach && a.aria === b.aria;

/** Counts everybody once. Pure apart from reading the registry and the visit count. */
export function takeCensus(): City {
  const n = { museum: 0, city: 0, beach: 0 };
  const add = (list: readonly Standing[]) => { for (const p of list) n[placeOf(p)]++; };
  const you = sources.get("you")?.read();
  if (you?.length) add(you.slice(0, 1)); else n.city++;
  const aria = (sources.get("aria") ?? sources.get("aria:auto"))?.read() ?? null;
  if (aria?.length) add(aria.slice(0, 1));
  let explicit = false;
  for (const [name, s] of sources) if (!s.auto && name !== "you" && name !== "aria") { explicit = true; const l = s.read(); if (l) add(l); }
  if (!explicit) for (const [name, s] of sources) if (s.auto && name !== "you" && name !== "aria:auto") { const l = s.read(); if (l) add(l); }
  return { visits: visits.get().count, saved: visits.persisted(), people: n.museum + n.city + n.beach, ...n, aria: !!aria?.length };
}

/** The numbers change at most this often (ms): twice a second. */
export const TICK_MS = 500;
let published: City | null = null, lastAt = -1e9;
/** What the screen shows. A new census is taken only when 500 ms have passed, and the same object stays while nothing changed. */
export function publish(now: number): City {
  if (published && now - lastAt < TICK_MS) return published;
  lastAt = now;
  const next = takeCensus();
  if (!published || !same(published, next)) published = next;
  return published;
}
/** The last published numbers without taking a new census. */
export const latest = (): City => published ?? publish(Date.now());

const listeners = new Set<() => void>();
let timer: ReturnType<typeof setInterval> | undefined;
/** One shared timer for the chip and the sign, running only while one of them is on screen. */
export function subscribe(listener: () => void) {
  listeners.add(listener);
  if (!timer && typeof window !== "undefined") timer = setInterval(() => { const was = published; if (publish(Date.now()) !== was) listeners.forEach((l) => l()); }, TICK_MS);
  return () => { listeners.delete(listener); if (!listeners.size && timer) { clearInterval(timer); timer = undefined; } };
}

/** Honest wording, shared by the chip and the sign. */
export const WORDS = {
  visits: "Your visits",
  visitsNote: "counted in this browser",
  visitsUnsaved: "this visit only: this browser will not keep the number",
  city: "People in the city now",
  cityNote: "you, ARIA and the residents",
  noOthers: "Not other visitors: nobody else's visit is counted or shown.",
};
export const visitsNote = (c: City) => c.saved ? WORDS.visitsNote : WORDS.visitsUnsaved;
export const chipText = (c: City) => `Visits ${c.visits} · In the city ${c.people}`;
export const placesText = (c: City) => `Museum ${c.museum} · City ${c.city} · Beach ${c.beach}`;
