"use client";

// A small readout of how fast the picture is drawn: frames a second, draw calls and triangles. Plain HTML, so it costs the
// picture nothing. Switched on in the settings, or with ?stats in the address.
import { useEffect, useState, useSyncExternalStore } from "react";
import styles from "./world.module.css";

/** What the renderer drew in the last frame, set by <Lighting> once the canvas is there. */
export const frameInfo: { render: { calls: number; triangles: number } | null } = { render: null };

let shown: boolean | null = null;
const listeners = new Set<() => void>();
const read = () => (shown ??= new URLSearchParams(window.location.search).has("stats"));
export const setFrameStats = (on: boolean) => { shown = on; listeners.forEach((f) => f()); };
export const useFrameStats = () => useSyncExternalStore((f) => { listeners.add(f); return () => { listeners.delete(f); }; }, read, () => false);

export function FrameStats() {
  const [text, setText] = useState("Measuring…");
  useEffect(() => {
    let id = 0, frames = 0, from = performance.now(), calls = 0, triangles = 0;
    const frame = (now: number) => {
      id = requestAnimationFrame(frame);
      frames++;
      // The largest in half a second: a frame that is still being drawn reads low.
      if (frameInfo.render) { calls = Math.max(calls, frameInfo.render.calls); triangles = Math.max(triangles, frameInfo.render.triangles); }
      if (now - from < 500) return;
      setText(`${Math.round(frames * 1000 / (now - from))} FPS · ${calls} draws · ${Math.round(triangles / 1000)}k triangles`);
      frames = calls = triangles = 0; from = now;
    };
    id = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(id);
  }, []);
  return <output className={styles.frameStats} aria-live="off" aria-label="Drawing speed">{text}</output>;
}
