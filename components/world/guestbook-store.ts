/** The visitor's own guestbook note, kept in their browser so they can see it on the wall while it waits for approval. */
import { useSyncExternalStore } from "react";
import { guestbook, type GuestNote } from "@/content/guestbook";

export type WallNote = GuestNote & { /** Only this visitor can see it. */ waiting?: boolean };

const KEY = "world-guestbook";
const isNote = (v: unknown): v is GuestNote => {
  const n = v as GuestNote | null;
  return !!n && typeof n.name === "string" && typeof n.note === "string" && typeof n.date === "string";
};

/** Notes for the wall: the visitor's own first, unless it has been approved by now. */
export function wallNotes(own: GuestNote | null, approved: GuestNote[] = guestbook): WallNote[] {
  const waiting = own && !approved.some((n) => n.name === own.name && n.note === own.note);
  return waiting ? [{ ...own, waiting: true }, ...approved] : approved;
}

const none: WallNote[] = wallNotes(null);
let notes = none, loaded = false;
const listeners = new Set<() => void>();

function read() {
  if (loaded || typeof window === "undefined") return notes;
  loaded = true;
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(KEY) ?? "null");
    if (isNote(saved)) notes = wallNotes(saved);
  } catch { /* storage may be blocked */ }
  return notes;
}

export function keepNote(note: GuestNote | null) {
  loaded = true;
  notes = wallNotes(note);
  try { if (note) localStorage.setItem(KEY, JSON.stringify(note)); else localStorage.removeItem(KEY); } catch { /* storage may be blocked */ }
  listeners.forEach((l) => l());
}

export const useWallNotes = () => useSyncExternalStore((l) => { listeners.add(l); return () => { listeners.delete(l); }; }, read, () => none);
