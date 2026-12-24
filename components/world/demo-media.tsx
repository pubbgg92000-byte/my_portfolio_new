"use client";

import { useEffect, useRef } from "react";
import type { Demo } from "@/content/projects/projects";
import { drawLive, type LiveDemo } from "./live-draw";
import styles from "./world.module.css";

const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/** A silent recording of the live site. It waits for the play button when the visitor asked for less motion. */
export function DemoVideo({ demo, title }: { demo: Demo; title: string }) {
  const video = useRef<HTMLVideoElement>(null);
  useEffect(() => { if (!calm()) void video.current?.play().catch(() => {}); }, []);
  return (
    <figure className={styles.demo}>
      <video ref={video} src={demo.video} poster={demo.poster} muted loop playsInline controls preload="none" width={960} height={540} aria-label={`Screen recording of ${title}`} />
      <figcaption>Screen recording of the live site</figcaption>
    </figure>
  );
}

const NOTES: Record<LiveDemo, [string, string]> = {
  "mood-clock": ["Mood Clock showing your current time and date over a scene that follows the hour", "Live: this is your own local time"],
  snowdesk: ["Animated preview of SnowDesk: snow settling on windows, rain, leaves, fireflies and Christmas lights", "Live preview of the effects, drawn in your browser"],
  openflow: ["Animated preview of OpenFlow turning spoken words into a tidy sentence", "Live preview of the workflow, drawn in your browser"],
};
/** The same live picture that hangs in the mansion. */
export function LiveDemoCanvas({ demo, title }: { demo: LiveDemo; title: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const el = canvas.current, c = el?.getContext("2d");
    if (!el || !c) return;
    const start = performance.now(), still = calm();
    let frame = 0, last = -1;
    const draw = (now: number) => {
      // Without motion the scenery stands still and only the clock moves on.
      if (now - last > (still ? 1000 : 33)) { last = now; drawLive(demo, c, el.width, el.height, still ? 6 : 6 + (now - start) / 1000); }
      frame = requestAnimationFrame(draw);
    };
    draw(start);
    return () => cancelAnimationFrame(frame);
  }, [demo]);
  const [alt, note] = NOTES[demo];
  return (
    <figure className={styles.demo}>
      <canvas ref={canvas} width={1280} height={720} role="img" aria-label={`${title}. ${alt}`} />
      <figcaption>{note}</figcaption>
    </figure>
  );
}
