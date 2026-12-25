/** What this browser remembers between visits: how often, what was looked at last, and how ARIA should behave. Nothing leaves the device. */
import { useSyncExternalStore } from "react";

export type Visits = {
  /** Visits from this browser, this one included. */ count: number;
  /** Topic ids (aria-talk.ts), newest first. */ places: string[]; exhibits: string[];
  guide: boolean; speaker: boolean;
};
const KEY = "world-visits", SESSION = "world-visit-open", FRESH: Visits = { count: 0, places: [], exhibits: [], guide: true, speaker: false };
const strings = (v: unknown) => Array.isArray(v) ? v.filter((s): s is string => typeof s === "string").slice(0, 6) : [];
let state = FRESH, loaded = false, before: Visits | null = null;
/** False once this browser has refused to keep the number: then it is good for this visit only. */
let stored = true;
const listeners = new Set<() => void>();

function read(): Visits {
  if (loaded || typeof window === "undefined") return state;
  loaded = true;
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? "null") as Partial<Visits> | null;
    if (s) state = { count: Number.isInteger(s.count) && s.count! >= 0 ? s.count! : 0, places: strings(s.places), exhibits: strings(s.exhibits), guide: s.guide !== false, speaker: s.speaker === true };
  } catch { stored = false; /* storage may be blocked */ }
  return state;
}
function write(next: Visits) {
  state = next;
  try { localStorage.setItem(KEY, JSON.stringify(next)); stored = true; } catch { stored = false; /* storage may be blocked */ }
  listeners.forEach((l) => l());
}
const first = (id: string, list: string[]) => list[0] === id ? list : [id, ...list.filter((v) => v !== id)].slice(0, 6);

export const visits = {
  get: read,
  /** Counts this visit, once however often it is called: a reload in the same tab is still the same visit. */
  open() {
    const now = read();
    if (before) return;
    before = now;
    let known = false;
    try { known = sessionStorage.getItem(SESSION) === "1"; sessionStorage.setItem(SESSION, "1"); } catch { /* storage may be blocked */ }
    if (!known || !now.count) write({ ...now, count: now.count + 1 });
  },
  /** Whether the total is kept between visits. False when storage is blocked: the number then counts this visit only. */
  persisted: () => (read(), stored),
  /** For tests: forgets what is in memory, as a fresh page load would. Storage itself is left alone. */
  reset() { state = FRESH; loaded = false; before = null; stored = true; },
  /** How things stood when this visit began. */
  before: () => before ?? read(),
  saw(id: string) {
    const now = read(), place = id.startsWith("room:") || id.startsWith("place:") || id.startsWith("find:");
    const next = place ? { ...now, places: first(id, now.places) } : { ...now, exhibits: first(id, now.exhibits) };
    if (next.places !== now.places || next.exhibits !== now.exhibits) write(next);
  },
  set: (change: Partial<Pick<Visits, "guide" | "speaker">>) => write({ ...read(), ...change }),
};
export const useVisits = () => useSyncExternalStore((l) => { listeners.add(l); return () => { listeners.delete(l); }; }, read, () => FRESH);
