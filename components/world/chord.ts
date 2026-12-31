// Keys pressed for the computer, not for the world: a screenshot (⌘⇧4, Ctrl+Shift, Win+Shift+S), copy, a new tab. No React, so tests can check it.
type Keys = { metaKey: boolean; ctrlKey: boolean; altKey: boolean };
export const chord = (e: Keys) => e.metaKey || e.ctrlKey || e.altKey;
/**
 * Brings the keys held for moving in step with an event of the keyboard or the mouse. A shortcut lets go of all of them; and macOS keeps
 * the release of a key to itself while ⌘ is down, so a Shift that the event no longer shows is let go of as well.
 */
export function syncHeld(held: Set<string>, e: Keys & { shiftKey: boolean }) {
  if (!held.size) return;
  if (chord(e)) held.clear(); else if (!e.shiftKey) { held.delete("ShiftLeft"); held.delete("ShiftRight"); }
}
/** In flight Shift goes down only when held this long (ms), so that a shortcut that begins with Shift does not dip first. */
export const SHIFT_DOWN = 170;
