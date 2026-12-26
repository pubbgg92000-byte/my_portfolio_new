"use client";

import { type RefObject, useEffect, useState } from "react";

import { loadMove, MOVE_EVENT, MOVE_REQUEST, type MoveRequest } from "./fly";
import { doAction } from "./photo";
import type { PlayerBridge } from "./player";
import styles from "./world.module.css";

export const requestMove = (detail: MoveRequest) => window.dispatchEvent(new CustomEvent<MoveRequest>(MOVE_REQUEST, { detail }));

/** Whether the visitor is flying now, and a short line for what just changed (also read out by screen readers). */
export function useMoveMode() {
  const [state, setState] = useState<{ fly: boolean; note: string }>({ fly: true, note: "" });
  useEffect(() => {
    setState((now) => ({ ...now, fly: loadMove() === "fly" }));
    const on = (event: Event) => { const { fly, note } = (event as CustomEvent<{ fly: boolean; note?: string }>).detail; setState({ fly, note: note ?? (fly ? "Flying" : "Walking") }); };
    window.addEventListener(MOVE_EVENT, on);
    return () => window.removeEventListener(MOVE_EVENT, on);
  }, []);
  return state;
}

/** The Fly switch: pressed while flying. The F key does the same. */
export function FlyToggle({ fly, note }: { fly: boolean; note: string }) {
  const [shown, setShown] = useState("");
  // A line that says what changed, for a few seconds. The live region below keeps it for screen readers.
  useEffect(() => {
    if (!note) return;
    setShown(note);
    const timer = window.setTimeout(() => setShown(""), 3500);
    return () => window.clearTimeout(timer);
  }, [note, fly]);
  return (
    <div className={styles.flyBox}>
      <button type="button" className={styles.flyToggle} aria-pressed={fly} aria-keyshortcuts="F" title={fly ? "Flying: press to land and walk (F)" : "Walking: press to take off (F)"} onClick={() => requestMove({})}>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M2 12l9 2 3 8 2-8 6-3-6-3-2-8-3 8z" /></svg>
        <span>Fly</span><kbd>F</kbd>
      </button>
      <span className={styles.flyNote} role="status" aria-live="polite" data-shown={shown ? "" : undefined}>{shown || note}</span>
    </div>
  );
}

/** Phones: jump, also over a low wall or a planter ahead. The space bar does the same. */
export function JumpButton() {
  return (
    <div className={styles.flyPad}>
      <button type="button" aria-label="Jump" onClick={() => doAction("jump")}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M4 17C6 7 16 5 20 13M20 13l.6-5M20 13l-4.8-1.4M3 21h18" /></svg></button>
    </div>
  );
}

/** Phones: up and down while flying, held with the other thumb. */
export function FlyButtons({ bridge }: { bridge: RefObject<PlayerBridge> }) {
  const hold = (value: number) => ({
    onPointerDown: (event: React.PointerEvent<HTMLButtonElement>) => { event.currentTarget.setPointerCapture(event.pointerId); bridge.current.lift = value; },
    onPointerUp: () => { bridge.current.lift = 0; },
    onPointerCancel: () => { bridge.current.lift = 0; },
    onLostPointerCapture: () => { bridge.current.lift = 0; },
    onContextMenu: (event: React.MouseEvent) => event.preventDefault(),
  });
  useEffect(() => () => { bridge.current.lift = 0; }, [bridge]);
  return (
    <div className={styles.flyPad}>
      <button type="button" aria-label="Fly up" {...hold(1)}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M6 15l6-6 6 6" /></svg></button>
      <button type="button" aria-label="Fly down" {...hold(-1)}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M6 9l6 6 6-6" /></svg></button>
    </div>
  );
}
