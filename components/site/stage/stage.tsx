"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { clamp, screenAt } from "./timeline";
import type { StageScene } from "./scene";

/** Same condition as in site.css: enough room, and motion is welcome. */
const LIVE = "(min-width: 861px) and (min-height: 560px) and (prefers-reduced-motion: no-preference) and (scripting: enabled)";

/**
 * The object behind the first part of the home page.
 *
 * It starts as a still picture. On larger screens Three.js arrives after the page has finished loading, draws the same
 * object in the same place and takes over. Its state depends only on the scroll position, so it can be scrolled both ways.
 * `data-stage` is `none` where that is not possible; the styles then show rendered pictures next to each step.
 */
export function Stage({ screens, children }: { screens: readonly string[]; children: ReactNode }) {
  const root = useRef<HTMLDivElement>(null), canvas = useRef<HTMLCanvasElement>(null), still = useRef<HTMLImageElement>(null);

  useEffect(() => {
    const stage = root.current!, surface = canvas.current!, picture = still.current!;
    const wanted = matchMedia(LIVE);
    const copy = [...stage.querySelectorAll<HTMLElement>("[data-layer] > div")];
    /** Without the live object every word is simply there. */
    const plain = () => copy.forEach((text) => { text.style.opacity = ""; });
    const off = () => { stage.dataset.stage = "none"; plain(); };
    if ((navigator as { connection?: { saveData?: boolean } }).connection?.saveData) return off();

    let scene: StageScene | null = null, starting = false, gone = false;
    let frame = 0, last = 0, seen = true, at = 0, goal = 0, slow = 0, cap = 2, screen = -1, held = -1;
    const pointer = { x: 0, y: 0 }, lean = { x: 0, y: 0 };
    let press = 0, pressed = 0;
    let stops: [top: number, at: number][] = [];
    let place = { x: 0, y: 0, w: 1 };

    const measure = () => {
      const view = surface.getBoundingClientRect(), box = picture.getBoundingClientRect();
      if (!view.width) return;
      place = { x: box.left - view.left + box.width / 2, y: box.top - view.top + box.height / 2, w: box.width };
      const base = stage.getBoundingClientRect().top + scrollY - surface.offsetTop, bar = document.querySelector<HTMLElement>(".site-header")?.offsetHeight ?? 0;
      stops = [...stage.querySelectorAll<HTMLElement>("[data-stop]")].flatMap((item, i, all): [number, number][] => {
        const { top, height } = item.getBoundingClientRect(), start = top + scrollY;
        if (i === 0) return [[base - bar, 0]];
        if (i < all.length - 1) return [[start + height / 2 - bar - view.height / 2, i]];
        return [[start - bar, i], [start + height - bar - view.height, i + 2]];
      });
      scene?.size(view.width, view.height, Math.min(devicePixelRatio, cap));
    };
    const target = () => {
      const y = scrollY;
      const next = stops.findIndex(([top]) => top > y);
      if (next === 0) return 0;
      if (next < 0) return stops.at(-1)?.[1] ?? 0;
      const [a, from] = stops[next - 1], [b, to] = stops[next];
      return from + (y - a) / (b - a) * (to - from);
    };

    const draw = (now: number) => {
      frame = 0;
      if (!scene || !seen || document.hidden || !wanted.matches) return;
      const gap = last ? now - last : 16, step = Math.min(gap, 50) / 1000;
      last = now;
      goal = target();
      const ease = (rate: number) => 1 - Math.exp(-step * rate);
      // A jump from a link should not play the whole build in fast motion.
      at = Math.abs(goal - at) > 2.5 ? goal : at + (goal - at) * ease(9);
      lean.x += (pointer.x - lean.x) * ease(4); lean.y += (pointer.y - lean.y) * ease(4);
      press += (pressed - press) * ease(16);
      scene.draw({ at, still: place, pointer: lean, press, held });
      const showing = held < 0 ? screenAt(at, screens.length).showing : held;
      if (showing !== screen) { screen = showing; stage.querySelectorAll<HTMLElement>("[data-screen]").forEach((item, i) => item.toggleAttribute("data-on", i === screen)); }
      // Slow machines get fewer pixels, not fewer frames.
      if (gap > 26 && gap < 200) slow++; else if (slow) slow -= .5;
      if (slow > 24 && Math.min(devicePixelRatio, cap) > 1) { cap = Math.max(1, Math.min(devicePixelRatio, cap) - .35); slow = 0; measure(); }
      // The words fade while the object changes, so nothing is read half cut off at the edge.
      copy.forEach((text, i) => {
        const far = Math.max(0, (i + 1 < copy.length || at < i + 1 ? Math.abs(at - i - 1) : 0) - .24) / .22;
        text.style.opacity = far > 0 ? String(clamp(1 - far)) : "";
      });
      const moving = Math.abs(goal - at) > .0005 || Math.abs(pointer.x - lean.x) + Math.abs(pointer.y - lean.y) > .002 || Math.abs(pressed - press) > .004;
      if (moving) frame = requestAnimationFrame(draw); else last = 0;
    };
    const wake = () => { if (!frame && scene && wanted.matches) frame = requestAnimationFrame(draw); };

    const start = async () => {
      if (starting || !wanted.matches) return;
      starting = true;
      try {
        const { createScene } = await import("./scene");
        if (gone) return;
        const made = await createScene(surface, screens);
        if (gone) return made.dispose();
        scene = made;
        measure();
        at = goal = target();
        await made.warm();
        if (gone) return;
        made.draw({ at, still: place, pointer: lean, press, held });
        made.loadScreens(wake).then((some) => { if (!some && !gone) off(); });
        surface.role = "img"; surface.ariaLabel = picture.alt;
        stage.dataset.stage = "live";
        wake();
      } catch { if (!gone) off(); }
    };

    let timer = 0;
    const ready = () => { timer = window.setTimeout(start, 200); };
    if (document.readyState === "complete") ready(); else addEventListener("load", ready, { once: true });
    const lost = () => { scene?.dispose(); scene = null; off(); };
    const onPointer = (event: PointerEvent) => {
      if (event.pointerType !== "mouse") return;
      pointer.x = clamp(event.clientX / innerWidth * 2 - 1, -1, 1); pointer.y = clamp(event.clientY / innerHeight * 2 - 1, -1, 1);
      wake();
    };
    const down = () => { pressed = 1; wake(); }, up = () => { pressed = 0; wake(); };
    const button = stage.querySelector("[data-press]");
    // Focus can land on a link whose step is still fading in: bring that step to its resting place.
    const onFocus = (event: FocusEvent) => {
      const link = event.target as HTMLElement, layer = link.closest<HTMLElement>("[data-layer]");
      hold(event);
      if (!scene || !wanted.matches || !layer || !link.matches(":focus-visible")) return;
      const i = [...stage.querySelectorAll("[data-stop]")].indexOf(layer), stop = stops.find(([, step]) => step === i);
      if (stop && (scrollY < stop[0] - 80 || (i < copy.length && scrollY > stop[0] + 80))) scrollTo({ top: stop[0] + 2 });
    };
    const hold = (event: Event) => { const item = (event.target as HTMLElement).closest<HTMLElement>("[data-screen]"); const next = item ? Number(item.dataset.screen) : -1; if (next !== held) { held = next; wake(); } };
    const letGo = () => { if (held >= 0) { held = -1; wake(); } };
    const inView = new IntersectionObserver(([entry]) => { seen = entry.isIntersecting; if (seen) { last = 0; wake(); } });
    const resized = new ResizeObserver(() => { measure(); wake(); });
    inView.observe(stage); resized.observe(stage); resized.observe(surface);
    const changed = () => { if (wanted.matches) { ready(); measure(); wake(); } else plain(); };
    wanted.addEventListener("change", changed);
    stage.addEventListener("focusin", onFocus); stage.addEventListener("focusout", letGo);
    stage.addEventListener("pointerover", hold); stage.addEventListener("pointerleave", letGo);
    surface.addEventListener("webglcontextlost", lost);
    addEventListener("scroll", wake, { passive: true });
    addEventListener("pointermove", onPointer, { passive: true });
    document.addEventListener("visibilitychange", wake);
    for (const name of ["pointerenter", "focus"]) button?.addEventListener(name, down);
    for (const name of ["pointerleave", "blur"]) button?.addEventListener(name, up);
    return () => {
      gone = true;
      clearTimeout(timer); cancelAnimationFrame(frame);
      removeEventListener("load", ready);
      inView.disconnect(); resized.disconnect();
      wanted.removeEventListener("change", changed);
      stage.removeEventListener("focusin", onFocus); stage.removeEventListener("focusout", letGo);
      stage.removeEventListener("pointerover", hold); stage.removeEventListener("pointerleave", letGo);
      surface.removeEventListener("webglcontextlost", lost);
      removeEventListener("scroll", wake); removeEventListener("pointermove", onPointer);
      document.removeEventListener("visibilitychange", wake);
      for (const name of ["pointerenter", "focus"]) button?.removeEventListener(name, down);
      for (const name of ["pointerleave", "blur"]) button?.removeEventListener(name, up);
      scene?.dispose();
      plain();
      delete stage.dataset.stage;
    };
  }, [screens]);

  return (
    <div ref={root} className="stage">
      <div className="stage-view">
        <canvas ref={canvas} aria-hidden="true" />
        <img
          ref={still} className="stage-still" src="/images/site/assembly-v2-1200.webp" width={1700} height={1530} fetchPriority="high" decoding="async"
          srcSet="/images/site/assembly-v2-700.webp 700w, /images/site/assembly-v2-1200.webp 1200w, /images/site/assembly-v2.webp 1700w"
          sizes="(max-width: 860px) 92vw, 56vw"
          alt="A web page built as machined parts, seen slightly apart: a graphite frame, a sheet of glass, white content blocks, an aluminium layout plate, a chassis, and one orange key with an arrow."
        />
      </div>
      {children}
    </div>
  );
}
