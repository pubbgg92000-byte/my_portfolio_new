"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { ArrowDown, Pause, Play } from "lucide-react";
import { useRouter } from "next/navigation";
import { hasGraphics } from "./graphics";
import { clamp, FIRST_BOARD, journey, smooth, STOPS } from "./route";
import type { DriveScene, Picture } from "./scene";

/** Same condition as in site.css: motion is welcome and there is room for a picture beside or above the words. */
const LIVE = "((min-height: 600px) or ((min-height: 480px) and (max-aspect-ratio: 95/100))) and (prefers-reduced-motion: no-preference) and (scripting: enabled)";
const PLAY = "drive:play", SEEN = "drive:seen", ENTRY = 4.2;

/** Starts the drive without scrolling. Without the live scene it is a plain link to the work. */
export function DriveButton() {
  return <a className="button button-key" href="#projects" onClick={(event) => { const drive = document.querySelector<HTMLElement>(".drive"); if (drive && drive.dataset.drive !== "none") { event.preventDefault(); dispatchEvent(new Event(PLAY)); } }}><Play aria-hidden="true" /><span className="when-live">Drive me through</span><span className="when-plain">See the work</span></a>;
}

/**
 * The first half of the home page: a road that is driven by scrolling.
 *
 * Every stop is a normal section. Three.js arrives after the page has loaded and draws the city behind them; until then
 * there is a still picture of the same view. `data-drive` is `none` where that is not possible, and the sections then
 * show their own pictures.
 */
export function Drive({ sets, stops, children }: { sets: readonly (readonly Picture[])[]; stops: readonly { chapter: string; label: string }[]; children: ReactNode }) {
  const root = useRef<HTMLDivElement>(null), canvas = useRef<HTMLCanvasElement>(null), given = useRef(sets), router = useRef(useRouter()), names = useRef(stops);

  useEffect(() => {
    const drive = root.current!, surface = canvas.current!, wanted = matchMedia(LIVE), header = document.querySelector<HTMLElement>(".site-header");
    const sections = [...drive.querySelectorAll<HTMLElement>("[data-stop]")], texts = sections.map((item) => item.querySelector<HTMLElement>(".stop-text")!);
    const line = drive.querySelector<HTMLElement>(".route-line")!, marks = [...drive.querySelectorAll<HTMLAnchorElement>(".route li a")], playing = drive.querySelector<HTMLButtonElement>(".route-play")!;
    const chapter = drive.querySelector<HTMLElement>(".chapter")!, wipe = drive.querySelector<HTMLElement>(".wipe")!, now = drive.querySelector<HTMLElement>(".route-now")!;
    const plain = () => { texts.forEach((text) => { text.style.cssText = ""; text.removeAttribute("data-away"); }); };
    /** Lower edge of the drive on screen, as long as it was live. */
    let edge = 0;
    /** The plain page is shorter: whoever is on the drive stays at the same stop. The styles have changed already when this runs. */
    const off = () => {
      const from = drive.dataset.drive === "live" && current > 0 && edge > innerHeight * .4 ? sections[current] : null;
      drive.dataset.drive = "none"; plain();
      const hold = () => scrollTo({ top: from!.getBoundingClientRect().top + scrollY - 70, behavior: "instant" });
      // For half a second, because the sections above settle into their plain height over several frames.
      const until = performance.now() + 500, again = () => { hold(); if (!gone && performance.now() < until) requestAnimationFrame(again); };
      if (from) again();
    };
    let scene: DriveScene | null = null, starting = false, gone = false, seen = true;
    let frame = 0, last = 0, at = 0, goal = 0, z = STOPS[0].z, speed = 0, slow = 0, cap = 1.5, tier: 0 | 1 | 2 = innerWidth < 861 ? 1 : 2, current = -1, auto = 0, autoAt = 0, entry = 1, cutting = 0, legend = -1;
    const into = { board: 0, t: 0, going: "" };
    const pointer = { x: 0, y: 0 }, lean = { x: 0, y: 0 };
    const pictures = given.current.map(() => 0), chosen = given.current.map(() => -1), scrolled = given.current.map(() => 0);
    let pins: { top: number; room: number }[] = [], view = { w: 0, h: 0 };

    const measure = () => {
      const { width, height } = surface.getBoundingClientRect();
      if (!width) return;
      view = { w: width, h: height };
      pins = sections.map((item) => { const box = item.getBoundingClientRect(); return { top: box.top + scrollY, room: Math.max(0, box.height - height) }; });
      scene?.size(width, height, Math.min(devicePixelRatio, cap));
    };
    /** The scroll position at which a stop is squarely in view. */
    const restAt = (i: number) => i === 0 ? 0 : pins[i].top + pins[i].room * .5;
    const target = () => {
      const y = scrollY;
      for (let i = 0; i < pins.length - 1; i++) { const a = restAt(i), b = restAt(i + 1); if (y < b) return i + clamp((y - a) / (b - a)); }
      return pins.length - 1;
    };
    const day = () => {
      const { bottom } = drive.getBoundingClientRect();
      if (wanted.matches) edge = bottom;
      header?.toggleAttribute("data-day", bottom < 70);
      // The route bar leaves before the page in daylight slides over it.
      drive.toggleAttribute("data-leaving", bottom < innerHeight + 50);
    };

    const words = () => {
      const { hold, stop } = journey(at);
      texts.forEach((text, i) => {
        // A card that its section is carrying out of place is gone before it touches the header or the route bar.
        const { top, room } = pins[i], slip = Math.max(i ? top - scrollY : 0, scrollY - top - room, 0) / view.h;
        const near = i === stop, shown = near ? smooth(.25, .85, hold) * (1 - smooth(0, .09, slip)) : 0, way = at - i;
        text.style.opacity = shown > .995 ? "" : String(shown);
        text.style.transform = shown > .995 ? "" : `translate3d(0, ${(1 - shown) * (way < 0 ? 46 : -46)}px, 0)`;
        // Out of sight, but still there for the keyboard and for screen readers: focus drives to its stop.
        text.toggleAttribute("data-away", shown < .5);
      });
      // Between two chapters the name of the next one stands over the city.
      const { from, part } = journey(at), next = names.current[Math.min(from + 1, names.current.length - 1)].chapter, turning = next !== names.current[from].chapter;
      if (turning && legend !== from) { legend = from; chapter.textContent = next; }
      const loud = turning ? smooth(.34, .46, part) * (1 - smooth(.6, .72, part)) : 0;
      chapter.style.opacity = String(loud); chapter.style.transform = `translate3d(${(.53 - part) * 24}vw, 0, 0)`;
      drive.style.setProperty("--start", String(stop === 0 ? hold : 0));
      line.style.transform = `scaleX(${at / (STOPS.length - 1)})`;
      if (stop !== current) {
        current = stop;
        drive.dataset.place = STOPS[stop].kind;
        now.firstElementChild!.textContent = names.current[stop].chapter; now.lastElementChild!.textContent = names.current[stop].label;
        marks.forEach((mark, i) => { if (i === stop) mark.setAttribute("aria-current", "step"); else mark.removeAttribute("aria-current"); });
        chosen.fill(-1);
      }
      const board = stop - FIRST_BOARD;
      if (board >= 0 && board < pictures.length) {
        const { top, room } = pins[stop], many = given.current[board].length, now = Math.min(many - 1, Math.floor(clamp((scrollY - top) / Math.max(1, room), 0, .999) * many));
        if (now !== scrolled[board]) { scrolled[board] = now; chosen[board] = -1; }
        const next = chosen[board] < 0 ? now : chosen[board];
        if (next !== pictures[board] || !sections[stop].dataset.set) { pictures[board] = next; sections[stop].dataset.set = "1"; sections[stop].querySelectorAll("[data-picture]").forEach((button, i) => button.setAttribute("aria-pressed", String(i === next))); }
      }
    };

    const stopAuto = () => { if (!auto) return; auto = 0; playing.setAttribute("aria-pressed", "false"); };
    const startAuto = () => {
      // At the end of the road it starts again from the beginning.
      if (target() > STOPS.length - 1.05) scrollTo({ top: 0, behavior: "instant" });
      auto = 1; autoAt = scrollY; goal = target(); playing.setAttribute("aria-pressed", "true"); wake();
    };
    const draw = (now2: number) => {
      frame = 0;
      // Reading `matches` in a frame can swallow the change event, so the frame acts on it as well.
      if (scene && !wanted.matches) off();
      if (!scene || !seen || document.hidden || !wanted.matches) { last = 0; return; }
      const gap = last ? now2 - last : 16, seconds = Math.min(gap, 400) / 1000; last = now2;
      if (auto) {
        const { hold } = journey(goal), i = Math.round(goal);
        // Slow enough to read a card: about eight seconds at a hoarding, a little less at the shorter stops.
        const many = sections[i].dataset.many !== undefined;
        // On a phone the stops are shorter, and the car is slower there by the same share.
        const rest = (STOPS[i].kind !== "board" ? .15 : many ? .135 : .085) * Math.min(1, (pins[i].room / view.h + 1) / (many ? 2.15 : 1.65)), pace = view.h * (.62 - (.62 - rest) * hold);
        autoAt += pace * seconds; scrollTo({ top: autoAt, behavior: "instant" });
        if (goal >= STOPS.length - 1) stopAuto();
      }
      goal = target();
      const ease = (rate: number) => 1 - Math.exp(-seconds * rate);
      // A jump to a far stop does not rush the whole city past: something passes the camera, and the car is there.
      if (Math.abs(goal - at) > 1.6 && !cutting) { cutting = now2; wipe.classList.remove("on"); void wipe.offsetWidth; wipe.classList.add("on"); }
      if (cutting && now2 - cutting > 300) { cutting = 0; if (Math.abs(goal - at) > .6) { at = goal - Math.sign(goal - at) * .3; z = journey(at).z; } }
      if (!cutting) at += (goal - at) * ease(5.5);
      if (entry < 1) { entry = Math.min(1, entry + seconds / ENTRY * (goal > .02 ? 5 : 1)); if (entry === 1) drive.removeAttribute("data-entry"); }
      if (into.going) { into.t = Math.min(1, into.t + seconds / .8); if (into.t === 1) { router.current.push(into.going); into.going = ""; } }
      const next = journey(at).z; speed += (clamp((next - z) / Math.max(seconds, .001), -34, 34) - speed) * ease(8); z = next;
      lean.x += (pointer.x - lean.x) * ease(3); lean.y += (pointer.y - lean.y) * ease(3);
      words(); day();
      scene.draw({ at, seconds: Math.min(seconds, .1), time: now2 / 1000, speed: speed + (entry < 1 ? 9 * (1 - entry) : 0), pointer: lean, pictures, entry, into });
      // Slow machines first lose pixels, then the reflections, then the glow. Where five frames a second are still too many, the page
      // shows its plain version, with pictures, at the same stop.
      // Very slow frames count more, so that help comes after seconds; a single long pause is only an interruption.
      if (gap > 24 && gap < 1500) slow += gap > 180 ? 12 : gap > 90 ? 5 : 1; else if (slow > 0) slow -= .5;
      if (slow > 40) { slow = 0; if (cap > 1.05 && devicePixelRatio > 1) cap = Math.max(1, cap - .35); else if (tier > 0) { tier = tier === 2 ? 1 : 0; scene.tier(tier); } else if (cap > .7) cap -= .15; else if (gap > 180) { lost(); return; } measure(); }
      frame = requestAnimationFrame(draw);
    };
    const wake = () => { if (!frame && scene && seen && wanted.matches) frame = requestAnimationFrame(draw); };

    const start = async () => {
      if (starting || !wanted.matches || (navigator as { connection?: { saveData?: boolean } }).connection?.saveData) { if (!starting) off(); return; }
      if (!hasGraphics()) { off(); return; }
      starting = true;
      try {
        const { createScene } = await import("./scene");
        if (gone) return;
        const made = await createScene(surface, given.current);
        if (gone) return made.dispose();
        scene = made; made.tier(tier); measure(); at = goal = target(); z = journey(at).z;
        await made.warm();
        if (gone) return;
        // The opening glide belongs to the first visit that starts at the top.
        let first = false; try { first = !sessionStorage.getItem(SEEN); sessionStorage.setItem(SEEN, "1"); } catch {}
        if (first && scrollY < 40) { entry = 0; drive.dataset.entry = ""; }
        words();
        made.draw({ at, seconds: 0, time: performance.now() / 1000, speed: 0, pointer: lean, pictures, entry, into });
        const plainBefore = drive.dataset.drive === "none"; drive.dataset.drive = "live"; if (plainBefore) keep();
        wake();
      } catch (error) { if (process.env.NODE_ENV !== "production") console.error(error); if (!gone) off(); }
    };

    let timer = 0;
    const ready = () => { timer = window.setTimeout(start, 200); };
    if (document.readyState === "complete") ready(); else addEventListener("load", ready, { once: true });
    const lost = () => { scene?.dispose(); scene = null; off(); };
    const onPointer = (event: PointerEvent) => { if (event.pointerType === "mouse") { pointer.x = clamp(event.clientX / innerWidth * 2 - 1, -1, 1); pointer.y = clamp(event.clientY / innerHeight * 2 - 1, -1, 1); } };
    const go = (i: number, behavior: ScrollBehavior = "instant") => scrollTo({ top: restAt(i) + (i && i < pins.length - 1 ? -pins[i].room * .3 : 0), behavior });
    const onClick = (event: MouseEvent) => {
      const item = event.target as HTMLElement, button = item.closest<HTMLButtonElement>("[data-picture]"), mark = item.closest<HTMLAnchorElement>(".route li a");
      if (button) { const i = sections.indexOf(button.closest<HTMLElement>("[data-stop]")!) - FIRST_BOARD; chosen[i] = Number(button.dataset.picture); stopAuto(); }
      if (item.closest('a[href="#index"]')) stopAuto();
      if (mark && drive.dataset.drive === "live") { event.preventDefault(); stopAuto(); go(marks.indexOf(mark)); }
      const study = item.closest<HTMLAnchorElement>('.stop-board a[href^="/projects/"]');
      if (study && drive.dataset.drive === "live" && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey && event.button === 0) {
        event.preventDefault(); stopAuto();
        if (!into.going) { into.board = sections.indexOf(study.closest<HTMLElement>("[data-stop]")!) - FIRST_BOARD; into.going = study.getAttribute("href")!; into.t = .001; drive.dataset.into = ""; }
      }
      if (item.closest(".route-play")) { if (auto) stopAuto(); else startAuto(); }
    };
    // Tabbing reaches words of a stop that is not in view yet: drive there.
    const onFocus = (event: FocusEvent) => { const i = sections.findIndex((item) => item.contains(event.target as Node)); if (drive.dataset.drive === "live" && i >= 0 && Math.abs(target() - i) > .3 && (event.target as HTMLElement).matches(":focus-visible")) go(i); };
    const onKey = (event: KeyboardEvent) => { const pressing = [" ", "Enter"].includes(event.key) && (event.target as HTMLElement).closest?.(".route-play, [data-drive] .button-key"); if (!pressing) stopAuto(); };
    const inView = new IntersectionObserver(([entry]) => { seen = entry.isIntersecting; if (seen) wake(); else stopAuto(); });
    // Turning a phone or tablet, or resizing the window, changes the length of the page by thousands of pixels, and the browser
    // keeps only the number. So the place in view is remembered, and shown again after the change.
    const later = [...drive.parentElement!.children].filter((item): item is HTMLElement => item !== drive && item instanceof HTMLElement);
    type Place = { stop: number; /** Share of the stop's road. */ along?: number } | { item: Element; /** Part of the section above the screen. */ share?: number; /** Distance from the top in screens. */ top: number };
    let fits = wanted.matches, width = innerWidth, place: Place | null = null, keeping = 0, held = -1;
    const note = () => {
      // Between a change and the code that answers it, the position is not the reader's.
      if (wanted.matches !== fits || innerWidth !== width) return;
      // Still where keep() put the page: the reader has not moved, so turning back shows exactly what was there before.
      if (Math.abs(scrollY - held) < 2) return;
      held = -1;
      const line = innerHeight * .4, above = (item: Element) => { const box = item.getBoundingClientRect(); return box.height > 0 && box.top <= line; };
      const item = drive.getBoundingClientRect().bottom > line ? undefined : later.flatMap((one) => [one, ...one.querySelectorAll("h2, h3, h4")]).filter((one) => above(one) && !one.closest(".row-detail, .sr-only")).at(-1);
      if (item) { const box = item.getBoundingClientRect(); place = { item, top: Math.max(-.5, box.top / innerHeight), share: later.includes(item as HTMLElement) ? -box.top / box.height : undefined }; return; }
      const stop = sections.findLastIndex(above);
      if (stop < 0) { place = null; return; }
      if (drive.dataset.drive === "none" || !pins[stop]) { place = { stop }; return; }
      const past = scrollY - pins[stop].top; place = { stop, along: past / (past < 0 ? innerHeight : pins[stop].room || 1) };
    };
    const keep = () => {
      const kept = place; if (!kept || ("stop" in kept && drive.dataset.drive === "none")) return;
      cancelAnimationFrame(keeping);
      const until = performance.now() + 500, again = () => {
        if ("stop" in kept) {
          measure(); const pin = pins[kept.stop];
          if (kept.along === undefined) go(kept.stop); else scrollTo({ top: pin.top + kept.along * (kept.along < 0 ? innerHeight : pin.room), behavior: "instant" });
        } else { const box = kept.item.getBoundingClientRect(); scrollTo({ top: box.top + scrollY + (kept.share === undefined ? -kept.top * innerHeight : box.height * kept.share), behavior: "instant" }); }
        held = scrollY;
        if (!gone && performance.now() < until) keeping = requestAnimationFrame(again);
      };
      again();
    };
    const resized = new ResizeObserver(() => { measure(); wake(); if (innerWidth === width) return; width = innerWidth; if (wanted.matches === fits) keep(); });
    const changed = () => { fits = wanted.matches; if (fits) { if (scene) { drive.dataset.drive = "live"; measure(); wake(); } else ready(); } else off(); keep(); };
    inView.observe(drive); resized.observe(drive); resized.observe(surface);
    wanted.addEventListener("change", changed); surface.addEventListener("webglcontextlost", lost); drive.addEventListener("click", onClick); drive.addEventListener("focusin", onFocus);
    addEventListener("scroll", day, { passive: true }); addEventListener("scroll", note, { passive: true }); note(); addEventListener("pointermove", onPointer, { passive: true }); addEventListener("keydown", onKey);
    addEventListener("wheel", stopAuto, { passive: true }); addEventListener("touchstart", stopAuto, { passive: true }); addEventListener(PLAY, startAuto);
    document.addEventListener("visibilitychange", wake); day();
    return () => {
      gone = true; clearTimeout(timer); cancelAnimationFrame(frame); removeEventListener("load", ready); inView.disconnect(); resized.disconnect();
      wanted.removeEventListener("change", changed); surface.removeEventListener("webglcontextlost", lost); drive.removeEventListener("click", onClick); drive.removeEventListener("focusin", onFocus);
      removeEventListener("scroll", day); removeEventListener("scroll", note); cancelAnimationFrame(keeping); removeEventListener("pointermove", onPointer); removeEventListener("keydown", onKey);
      removeEventListener("wheel", stopAuto); removeEventListener("touchstart", stopAuto); removeEventListener(PLAY, startAuto);
      document.removeEventListener("visibilitychange", wake); scene?.dispose(); plain(); delete drive.dataset.drive; header?.removeAttribute("data-day"); drive.removeAttribute("data-into"); drive.removeAttribute("data-entry"); drive.removeAttribute("data-leaving");
    };
  }, []);

  return (
    <div ref={root} className="drive">
      <div className="drive-track"><div className="drive-view">
        <picture>
          <source media="(max-aspect-ratio: 95/100)" srcSet="/images/site/drive-open-tall-v1.webp" />
          <img src="/images/site/drive-open-v1.webp" srcSet="/images/site/drive-open-v1-1200.webp 1200w, /images/site/drive-open-v1.webp 1920w" sizes="100vw" width={1920} height={1080} alt="" fetchPriority="high" decoding="async" />
        </picture>
        <canvas ref={canvas} aria-hidden="true" />
        <div className="drive-scrim" aria-hidden="true" />
        <p className="chapter" aria-hidden="true" />
        <div className="wipe" aria-hidden="true" />
      </div></div>
      {children}
      {/* After the stops, so the keyboard meets the words first. */}
      <div className="drive-track"><div className="drive-view drive-bar">
        <nav className="route" aria-label="Stops on the drive">
          <button type="button" className="route-play" aria-pressed="false"><Play aria-hidden="true" /><Pause aria-hidden="true" /><span className="sr-only">Drive by itself</span></button>
          <p className="route-now" aria-hidden="true"><span>{stops[0].chapter}</span><strong>{stops[0].label}</strong></p>
          <div><span className="route-line" aria-hidden="true" /><ol>{stops.map(({ label }, i) => <li key={label} style={{ left: `${i / (stops.length - 1) * 100}%` }}><a href={i < FIRST_BOARD ? "#home" : i === stops.length - 1 ? "#index" : "#projects"}><span>{label}</span></a></li>)}</ol></div>
          <a className="route-skip" href="#index">All projects<ArrowDown aria-hidden="true" /></a>
        </nav>
      </div></div>
    </div>
  );
}
