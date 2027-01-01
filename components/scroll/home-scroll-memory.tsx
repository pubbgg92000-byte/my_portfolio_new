"use client";

import { useLayoutEffect } from "react";

const SCROLL_KEY = "portfolioHomeScroll";
/** When the visitor last went Back or Forward without a page load. */
let historyMoveAt = -Infinity;
let leftHome = false;
if (typeof window !== "undefined") window.addEventListener("popstate", () => { historyMoveAt = performance.now(); });

const USER_INPUT_EVENTS = ["wheel", "touchstart", "keydown", "pointerdown"] as const;

export function HomeScrollMemory() {
  useLayoutEffect(() => {
    if (window.location.pathname !== "/") return;

    if ("scrollRestoration" in window.history) {
      window.history.scrollRestoration = "manual";
    }

    const navigation = window.performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined;
    // `navigation` describes how the document was loaded, so it only counts for the first page shown in it.
    const firstPage = !leftHome && navigation?.name.split("#")[0] === window.location.href.split("#")[0];
    const returning = (firstPage && navigation?.type !== "navigate") || performance.now() - historyMoveAt < 5000;
    historyMoveAt = -Infinity;
    const restoreTimers: number[] = [];
    let savedScrollY: number | null = null;
    let userTookOver = false;

    try {
      const stored = window.sessionStorage.getItem(SCROLL_KEY);
      const position = stored ? JSON.parse(stored) as { scrollY?: number } : null;
      if (typeof position?.scrollY === "number" && position.scrollY > 4) {
        savedScrollY = position.scrollY;
      }
    } catch {
      window.sessionStorage.removeItem(SCROLL_KEY);
    }

    const restorePosition = () => {
      // Never fight the user: once they scroll or type, stop re-snapping.
      if (userTookOver) return;

      if (returning && savedScrollY !== null) {
        window.scrollTo({ top: savedScrollY, behavior: "instant" });
        return;
      }

      if (window.location.hash) {
        const target = document.getElementById(decodeURIComponent(window.location.hash.slice(1)));
        target?.scrollIntoView({ block: "start", behavior: "instant" });
      }
    };

    const stopRestoring = () => {
      userTookOver = true;
      restoreTimers.forEach(window.clearTimeout);
    };

    restorePosition();
    // Layout can shift while fonts and pictures load; re-apply a few times
    // unless the user has already taken control.
    restoreTimers.push(
      window.setTimeout(restorePosition, 100),
      window.setTimeout(restorePosition, 300),
      window.setTimeout(restorePosition, 700),
      window.setTimeout(restorePosition, 1200),
    );

    // Back and Forward between sections of this page: with manual restoration the browser leaves the scroll to us.
    const onHop = () => {
      if (window.location.pathname !== "/") return;
      const target = document.getElementById(decodeURIComponent(window.location.hash.slice(1)));
      if (target) target.scrollIntoView({ block: "start", behavior: "instant" });
      else window.scrollTo({ top: 0, behavior: "instant" });
    };
    window.addEventListener("popstate", onHop);
    USER_INPUT_EVENTS.forEach((event) =>
      window.addEventListener(event, stopRestoring, { passive: true, once: true }),
    );

    const save = () => {
      window.sessionStorage.setItem(
        SCROLL_KEY,
        JSON.stringify({
          scrollY: window.scrollY,
          savedAt: Date.now(),
        }),
      );
    };

    window.addEventListener("scroll", save, { passive: true });
    window.addEventListener("pagehide", save);

    return () => {
      // The address changes a moment later.
      window.setTimeout(() => {
        leftHome = window.location.pathname !== "/";
        // Other pages leave their scroll position to the browser, or Forward opens them as far down as this one was.
        if (leftHome && "scrollRestoration" in window.history) window.history.scrollRestoration = "auto";
      });
      restoreTimers.forEach(window.clearTimeout);
      window.removeEventListener("popstate", onHop);
      USER_INPUT_EVENTS.forEach((event) => window.removeEventListener(event, stopRestoring));
      window.removeEventListener("scroll", save);
      window.removeEventListener("pagehide", save);
      save();
    };
  }, []);

  return null;
}
