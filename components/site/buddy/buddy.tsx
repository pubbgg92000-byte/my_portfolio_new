"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef, useSyncExternalStore } from "react";

const KEY = "stickman", EVENT = "stickman-change", STILL = "(prefers-reduced-motion: reduce)";
let chosen: string | null = null;
const read = () => { try { return localStorage.getItem(KEY) ?? chosen; } catch { return chosen; } };
const listen = (run: () => void) => {
  const still = matchMedia(STILL);
  addEventListener(EVENT, run); addEventListener("storage", run); still.addEventListener("change", run);
  return () => { removeEventListener(EVENT, run); removeEventListener("storage", run); still.removeEventListener("change", run); };
};
const state = () => matchMedia(STILL).matches ? "none" : read() === "off" ? "off" : "on";
/** "none" when the visitor asked for less motion: then he never comes and his button is not shown. */
const useStickman = () => useSyncExternalStore(listen, state, () => "none" as const);

/** The stickman who lives on the 2D pages. Decoration only: hidden from assistive technology, never takes a click, loads after the page is ready. */
export function Buddy() {
  const layer = useRef<HTMLDivElement>(null), path = usePathname(), on = useStickman() === "on";
  useEffect(() => {
    if (!on) return;
    let stop = () => {}, gone = false, idle = 0;
    const load = () => void import("./life").then(({ start }) => { if (!gone && layer.current) stop = start(layer.current); }).catch(() => {});
    const timer = setTimeout(() => { if ("requestIdleCallback" in window) idle = requestIdleCallback(load, { timeout: 3000 }); else load(); }, 900);
    return () => { gone = true; clearTimeout(timer); if (idle) cancelIdleCallback(idle); stop(); };
  }, [on, path]);
  return <div className="buddy" ref={layer} aria-hidden="true" />;
}

export function BuddySwitch() {
  const now = useStickman();
  if (now === "none") return null;
  const toggle = () => { chosen = now === "on" ? "off" : "on"; try { localStorage.setItem(KEY, chosen); } catch { /* Lasts until the page is closed. */ } dispatchEvent(new Event(EVENT)); };
  return <p><button type="button" onClick={toggle}>{now === "on" ? "Hide the stickman" : "Show the stickman"}</button></p>;
}
