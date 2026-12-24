"use client";

import { Component, lazy, Suspense, useEffect, useState, type ReactNode } from "react";

const World = lazy(() => import("@/components/world/world").then(({ PortfolioWorld }) => ({ default: PortfolioWorld })));

class WorldBoundary extends Component<{ children: ReactNode; fallback: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() { return this.state.failed ? this.props.fallback : this.props.children; }
}

// The server sends the complete directory. Only load the world on eligible devices.
export function StudioShell({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (new URLSearchParams(location.search).has("fallback")) return;
    const motion = matchMedia("(prefers-reduced-motion: reduce)");
    if (motion.matches) return;

    let active = true;
    const stayInDirectory = () => { active = false; setReady(false); };
    const onMotion = () => { if (motion.matches) stayInDirectory(); };
    motion.addEventListener("change", onMotion);
    // Don't replace the page underneath someone who has started reading.
    const intent = new AbortController();
    for (const event of ["pointerdown", "keydown", "wheel", "touchstart"]) {
      window.addEventListener(event, stayInDirectory, { passive: true, signal: intent.signal });
    }

    async function checkDevice() {
      const gl = document.createElement("canvas").getContext("webgl2", { failIfMajorPerformanceCaveat: true });
      if (!gl) return;
      try {
        const { getGPUTier } = await import("detect-gpu");
        const { tier } = await getGPUTier({ glContext: gl });
        if (active && tier > 0) {
          await import("@/components/world/world");
          if (!active) return;
          intent.abort();
          setReady(true);
        }
      } finally {
        gl.getExtension("WEBGL_lose_context")?.loseContext();
      }
    }

    void checkDevice().catch(() => { if (active) stayInDirectory(); }).finally(() => intent.abort());
    return () => {
      active = false;
      intent.abort();
      motion.removeEventListener("change", onMotion);
    };
  }, []);

  if (!ready) return children;
  return (
    <WorldBoundary fallback={children}>
      <Suspense fallback={children}><World /></Suspense>
    </WorldBoundary>
  );
}
