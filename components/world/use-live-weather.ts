"use client";

// Asks for the weather outside the visitor's window, and again every quarter of an hour.
import { useEffect, useState } from "react";
import type { LiveWeather } from "./live-weather";

const EVERY = 15 * 60_000, KEPT = "world-weather";
const kept = (): LiveWeather | null => { try { const k = JSON.parse(sessionStorage.getItem(KEPT) ?? "null"); return k && Date.now() - k.at < EVERY * 2 ? k.live : null; } catch { return null; } };

/** `null` until it is known. With `off` nothing is asked. */
export function useLiveWeather(off: boolean) {
  const [live, setLive] = useState<LiveWeather | null>(() => (off ? null : kept()));
  useEffect(() => {
    if (off) return;
    let gone = false;
    const ask = async () => {
      if (document.hidden) return;
      try {
        const r = await fetch("/api/live-weather"); if (!r.ok) return;
        const next = await r.json() as LiveWeather; if (gone) return;
        setLive(next); try { sessionStorage.setItem(KEPT, JSON.stringify({ at: Date.now(), live: next })); } catch { /* private window */ }
      } catch { /* offline: the last weather stays */ }
    };
    void ask(); const timer = window.setInterval(ask, EVERY);
    return () => { gone = true; window.clearInterval(timer); };
  }, [off]);
  return live;
}
