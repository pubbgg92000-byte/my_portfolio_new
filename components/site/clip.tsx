"use client";

import { useEffect, useRef, useState } from "react";
import { Pause, Play } from "lucide-react";
import type { Asset } from "@/content/projects/catalog-types";
import { Shot } from "./shot";

/** A project picture with a short silent recording behind a button. Nothing is downloaded or moves until it is asked for. */
export function Clip({ slug, asset, title, kind, sizes }: { slug: string; asset?: Asset; title: string; kind: string; sizes: string }) {
  const film = useRef<HTMLVideoElement>(null);
  const [state, setState] = useState<"still" | "playing" | "paused" | "failed">("still");

  useEffect(() => {
    if (state === "still") return;
    const video = film.current;
    if (!video) return;
    const seen = new IntersectionObserver(([entry]) => { if (!entry.isIntersecting) video.pause(); });
    seen.observe(video);
    return () => seen.disconnect();
  }, [state]);

  const toggle = () => {
    const video = film.current;
    if (!video) return;
    if (state === "playing") return video.pause();
    if (!video.src) video.src = `/videos/demos/${slug}-v1.mp4`;
    video.play().catch(() => setState("failed"));
  };

  return (
    <div className="clip" data-state={state}>
      <Shot asset={asset} title={title} kind={kind} sizes={sizes} />
      <video ref={film} muted loop playsInline preload="none" aria-label={`Silent recording of ${title}`} onPlay={() => setState("playing")} onPause={() => setState((now) => now === "failed" ? now : "paused")} />
      <button type="button" onClick={toggle} disabled={state === "failed"}>
        {state === "playing" ? <Pause aria-hidden="true" /> : <Play aria-hidden="true" />}
        {state === "failed" ? "Clip unavailable" : state === "playing" ? "Pause clip" : "Play clip"}<span className="sr-only">: {title}</span>
      </button>
    </div>
  );
}
