/** The optional mission: six short steps that lead a visitor through the work and end at the contact pier. */
import { useSyncExternalStore } from "react";
import { PLACES, type Place } from "./layout";
import { STOREY } from "./mansion-rooms";
import type { WorldPanel } from "./places";
import { TOUR } from "./tour";

export type MissionStep = {
  title: string; hint: string;
  /** Where the beacon stands, and where "Take me there" goes. */
  place: Place;
  /** Done when the visitor is this close (metres), or when a panel of this kind opens. */
  radius?: number; opens?: WorldPanel["kind"];
};
const place = (id: string): Place => {
  const p = PLACES.find((q) => q.id === id);
  if (!p) throw new Error(`mission: unknown place ${id}`);
  return p;
};
const [ariaX, ariaZ] = TOUR[0].robot;

/** Where ARIA stands now. She moves with a tour and stays where it ended. Written by <Guide>. */
export const aria = { x: ariaX as number, y: 0, z: ariaZ as number };

export const MISSION: MissionStep[] = [
  { title: "Meet ARIA", hint: "She can show you around", place: { id: "mission-aria", label: "ARIA", position: [ariaX, ariaZ + 3], yaw: 0 }, radius: 3.5 },
  { title: "Step inside the mansion", hint: "Up the front steps", place: place("museum"), radius: 4 },
  { title: "Open a project", hint: "Any frame in the west gallery", place: place("gallery-w"), opens: "project" },
  { title: "See the video theatre", hint: "Recent work on the big screen", place: place("theatre"), radius: 6 },
  { title: "Try an AI tool", hint: "Upstairs, off the rotunda", place: place("ai-tools"), opens: "experiment" },
  { title: "Say hello at the pier", hint: "A long way: take the car", place: place("contact"), radius: 12 },
];

/** The first step leads to ARIA herself, the others to a fixed place. */
export function targetOf(step: MissionStep): Place {
  if (step !== MISSION[0]) return step.place;
  // In front of her, so quick travel never lands on her.
  return { ...step.place, position: [aria.x, aria.z + (aria.y > 1 ? 1.6 : 3)], floor: aria.y, upper: aria.y > STOREY };
}

export type MissionState = { step: number; hidden: boolean };
const KEY = "world-mission";
const START: MissionState = { step: 0, hidden: true };
let state = START, loaded = false;
const listeners = new Set<() => void>();

function read(): MissionState {
  if (loaded || typeof window === "undefined") return state;
  loaded = true;
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? "null") as Partial<MissionState> | null;
    if (saved && Number.isInteger(saved.step)) state = { step: Math.min(MISSION.length, Math.max(0, saved.step!)), hidden: saved.hidden !== false };
  } catch { /* storage may be blocked */ }
  return state;
}
function write(next: MissionState) {
  state = next;
  try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* storage may be blocked */ }
  listeners.forEach((l) => l());
}

/** Next point on the way, written by the beacon in the canvas and read by the compass and map. */
export const waypoint = { on: false, x: 0, y: 0, z: 0, distance: 0 };

export const CELEBRATE_EVENT = "world:celebrate";
export const mission = {
  get: read,
  hide: (hidden: boolean) => write({ ...read(), hidden }),
  restart: () => write({ step: 0, hidden: false }),
  /** The step to do now, or null when hidden or finished. */
  current: () => { const s = read(); return s.hidden ? null : MISSION[s.step] ?? null; },
  /** Report where the visitor stands (feet height). */
  at(x: number, y: number, z: number) {
    const step = mission.current();
    if (!step?.radius) return;
    const target = targetOf(step), [px, pz] = target.position;
    if (Math.abs((target.floor ?? 0) - y) < 2.5 && Math.hypot(px - x, pz - z) <= step.radius) advance();
  },
  /** Report that a details panel opened. */
  opened(kind: WorldPanel["kind"]) { if (mission.current()?.opens === kind) advance(); },
};
function advance() {
  const next = read().step + 1;
  write({ ...read(), step: next });
  if (next === MISSION.length && typeof window !== "undefined") window.dispatchEvent(new Event(CELEBRATE_EVENT));
}
export const useMission = () => useSyncExternalStore((l) => { listeners.add(l); return () => { listeners.delete(l); }; }, read, () => START);
