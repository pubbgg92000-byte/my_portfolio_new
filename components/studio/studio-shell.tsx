"use client";

import { Component, lazy, Suspense, useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import styles from "./studio-shell.module.css";

const loadWorld = () => import("@/components/world/world");
const World = lazy(() => loadWorld().then(({ PortfolioWorld }) => ({ default: PortfolioWorld })));

/** Why the plain page is shown in place of the world. */
type Reason = "asked" | "motion" | "slow" | "unsupported" | "failed";
type Phase = "start" | "opening" | "world" | Reason;

const NOTES: Record<Reason, string> = {
  asked: "This is the plain page.",
  motion: "Your device asks for less motion, so this is the plain page.",
  slow: "The 3D world may run slowly on this device, so this is the plain page.",
  unsupported: "This browser cannot show 3D, so this is the plain page.",
  failed: "The 3D world could not start, so this is the plain page.",
};

class WorldBoundary extends Component<{ children: ReactNode; onFail: () => void }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch() { this.props.onFail(); }
  render() { return this.state.failed ? null : this.props.children; }
}

const webgl = (strict: boolean) => document.createElement("canvas").getContext("webgl2", { failIfMajorPerformanceCaveat: strict });

/** Whether this device can draw the world. The list of graphics cards comes from another site, so it never holds up the visit for long. */
async function checkDevice(): Promise<"ready" | "slow" | "unsupported"> {
  const gl = webgl(true);
  if (!gl) return webgl(false) ? "slow" : "unsupported";
  try {
    const known = import("detect-gpu").then(({ getGPUTier }) => getGPUTier({ glContext: gl })).then(({ tier }) => tier, () => 1);
    const tier = await Promise.race([known, new Promise<number>((resolve) => setTimeout(resolve, 1500, 1))]);
    return tier > 0 ? "ready" : "slow";
  } finally {
    gl.getExtension("WEBGL_lose_context")?.loseContext();
  }
}

/** December to February the picture shows the gate in the snow. */
const season = () => new Date().getMonth() % 11 > 1 ? undefined : styles.winter;

function Opening() {
  const [slow, setSlow] = useState(false);
  useEffect(() => { const timer = window.setTimeout(setSlow, 9000, true); return () => window.clearTimeout(timer); }, []);
  return (
    <div className={styles.opening} role="status">
      <div>
        <strong>Opening the 3D world</strong>
        <i aria-hidden="true" />
        <p>{slow ? "Still loading. A slow connection can take a little longer." : "A mansion, a city and an island with all my work inside."}</p>
        <a href="/3d?fallback=1">Open the plain page</a>
      </div>
    </div>
  );
}

/**
 * The server sends the complete plain page. Whoever comes to /3d came for the world, so scrolling or clicking while it
 * loads does not call it off; the plain page is one link away, and from there one button leads back.
 */
export function StudioShell({ children }: { children: ReactNode }) {
  const [phase, setPhase] = useState<Phase>("start");
  const visit = useRef(0);

  const open = useCallback(async (check: boolean) => {
    const mine = ++visit.current, world = loadWorld();
    world.catch(() => {});
    setPhase("opening");
    try {
      const device = check ? await checkDevice() : "ready";
      if (device === "ready") await world;
      if (mine === visit.current) setPhase(device === "ready" ? "world" : device);
    } catch {
      if (mine === visit.current) setPhase("failed");
    }
  }, []);

  useLayoutEffect(() => {
    if (new URLSearchParams(location.search).has("fallback")) setPhase("asked");
    else if (matchMedia("(prefers-reduced-motion: reduce)").matches) setPhase("motion");
    else void open(true);
    const visits = visit;
    return () => { visits.current++; };
  }, [open]);

  // The mark set by the script has done its work once the page can decide for itself.
  useLayoutEffect(() => { if (phase !== "start") delete document.documentElement.dataset.world; }, [phase]);

  if (phase === "world") {
    return <WorldBoundary onFail={() => setPhase("failed")}><Suspense fallback={<div className={season()}><Opening /></div>}><World /></Suspense></WorldBoundary>;
  }
  const plain = phase !== "start" && phase !== "opening";
  return (
    <>
      {!plain && <div className={phase === "start" ? styles.waiting : season()}><Opening /></div>}
      {plain && (
        <aside className={styles.note} aria-label="3D world">
          <p>{NOTES[phase]}</p>
          {phase !== "unsupported" && (
            <button type="button" onClick={() => { history.replaceState(null, "", "/3d"); window.scrollTo(0, 0); void open(false); }}>Open the 3D world</button>
          )}
        </aside>
      )}
      <div className={styles.plain} hidden={phase === "opening"}>{children}</div>
    </>
  );
}
