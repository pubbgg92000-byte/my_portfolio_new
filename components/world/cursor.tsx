"use client";

import { useEffect, useRef } from "react";
import { lost, ringOver } from "./cursor-state";
import styles from "./world.module.css";

/**
 * A ring that follows the mouse in the world. Browsers hide the system pointer while keys are held, which is all the time when
 * driving or flying, so this one is drawn by the page and stays; it beats while only the keyboard is in use, so the eye finds it.
 * Nothing here hides or locks the real pointer, and Escape gives it back should anything else have taken it.
 */
export function WorldCursor() {
  const ring = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ring.current;
    if (!el || !matchMedia("(hover: hover) and (pointer: fine)").matches) return;
    let moved = 0, timer = 0;
    const move = (event: PointerEvent) => {
      if (event.pointerType !== "mouse") return;
      el.style.transform = `translate3d(${event.clientX}px, ${event.clientY}px, 0)`;
      el.dataset.on = "true"; el.dataset.over = ringOver(event.target as Element | null); el.dataset.find = "false";
      moved = performance.now();
    };
    const down = (event: PointerEvent) => { if (event.pointerType === "mouse") el.dataset.down = "true"; };
    const up = () => { el.dataset.down = "false"; };
    const leave = (event: MouseEvent) => { if (!event.relatedTarget) el.dataset.on = "false"; };
    const key = (event: KeyboardEvent) => {
      if (event.key === "Escape") { if (document.pointerLockElement) document.exitPointerLock(); document.body.style.cursor = ""; }
      if (!moved || !lost(event.code, performance.now() - moved)) return;
      el.dataset.find = "true";
      window.clearTimeout(timer);
      timer = window.setTimeout(() => { el.dataset.find = "false"; }, 1600);
    };
    window.addEventListener("pointermove", move, { passive: true });
    window.addEventListener("pointerdown", down, { passive: true });
    window.addEventListener("pointerup", up); window.addEventListener("pointercancel", up); window.addEventListener("blur", up);
    document.addEventListener("mouseout", leave);
    // In the capture phase: the car takes its keys there and lets them go no further.
    window.addEventListener("keydown", key, true);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("pointermove", move); window.removeEventListener("pointerdown", down);
      window.removeEventListener("pointerup", up); window.removeEventListener("pointercancel", up); window.removeEventListener("blur", up);
      document.removeEventListener("mouseout", leave);
      window.removeEventListener("keydown", key, true);
    };
  }, []);
  return <div ref={ring} className={styles.cursor} aria-hidden="true" />;
}
