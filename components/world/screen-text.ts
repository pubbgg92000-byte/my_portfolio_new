import { useSyncExternalStore } from "react";

/** What the visitor wants to read on the screen while exploring, kept in this browser. */
export type ScreenText = { hints: boolean; visitors: boolean; compass: boolean };
const KEY = "world-screen", DEFAULTS: ScreenText = { hints: true, visitors: false, compass: false };
let state: ScreenText | null = null;
const listeners = new Set<() => void>();

/** Keep the controls shortcut available and opt in to the extra overlays. */
export function parseScreenText(raw: string | null): ScreenText {
  try {
    const saved = JSON.parse(raw ?? "null") as Partial<ScreenText> | null;
    return { hints: saved?.hints !== false, visitors: saved?.visitors === true, compass: saved?.compass === true };
  } catch { return DEFAULTS; }
}
function read() {
  if (state) return state;
  let raw: string | null = null;
  try { raw = localStorage.getItem(KEY); } catch { /* storage may be blocked */ }
  return state = parseScreenText(raw);
}
export function setScreenText(change: Partial<ScreenText>) {
  state = { ...read(), ...change };
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* the choice is good for this visit only */ }
  listeners.forEach((listener) => listener());
}
const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };
export const useScreenText = () => useSyncExternalStore(subscribe, read, () => DEFAULTS);
