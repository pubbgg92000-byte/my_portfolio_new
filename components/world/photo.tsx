"use client";

import { addAfterEffect, useThree } from "@react-three/fiber";
import { type RefObject, useCallback, useEffect, useRef, useState } from "react";
import { ACTIONS, act, type ActionId, hero, nearestSeat, photo, relax, zoomPhoto } from "./hero-actions";
import { whereabouts } from "./mansion-guide";
import { playerState } from "./player-state";
import { TOAST_EVENT } from "./secrets";
import { callCar } from "./car-trip";
import styles from "./world.module.css";

const say = (title: string, text: string) => window.dispatchEvent(new CustomEvent(TOAST_EVENT, { detail: { title, text } }));
const isField = (target: EventTarget | null) => (target as HTMLElement | null)?.closest?.("input,textarea,select,[contenteditable]");

/** Lives in the canvas: copies one finished frame, straight after it is drawn. */
export function PhotoCapture() {
  const gl = useThree((s) => s.gl);
  useEffect(() => {
    photo.capture = () => new Promise((resolve) => {
      const stop = addAfterEffect(() => {
        stop();
        const source = gl.domElement, copy = document.createElement("canvas");
        copy.width = source.width; copy.height = source.height;
        copy.getContext("2d")!.drawImage(source, 0, 0);
        resolve(copy);
      });
    });
    return () => { photo.capture = null; };
  }, [gl]);
  return null;
}

/** Name and place in the corner, so a shared picture says where it was taken. */
function caption(canvas: HTMLCanvasElement) {
  const c = canvas.getContext("2d")!, { width: w, height: h } = canvas, unit = Math.max(12, Math.min(w, h) * .026);
  const shade = c.createLinearGradient(0, h - unit * 5, 0, h);
  shade.addColorStop(0, "rgba(15,28,35,0)"); shade.addColorStop(1, "rgba(15,28,35,.62)");
  c.fillStyle = shade; c.fillRect(0, h - unit * 5, w, unit * 5);
  c.fillStyle = "#fffaf0"; c.textBaseline = "alphabetic";
  c.font = `700 ${unit}px system-ui, sans-serif`; c.fillText("Arvind M · Portfolio World", unit * 1.3, h - unit * 1.3);
  const place = whereabouts(playerState.x, playerState.y, playerState.z)?.name ?? "Portfolio Island";
  c.font = `500 ${unit * .85}px system-ui, sans-serif`; c.textAlign = "right"; c.fillText(place, w - unit * 1.3, h - unit * 1.3);
}

const Icon = ({ d }: { d: string }) => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={d} /></svg>;
const CAMERA = "M4 8h3l1.6-2.5h6.8L17 8h3a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1zM12 16.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z";
const CAR = "M4 16v-3l2-5.2A2 2 0 0 1 7.9 6.5h8.2A2 2 0 0 1 18 7.8l2 5.2v5h-3v-2H7v2H4zM4.5 13h15M7.5 13.2v.01M16.5 13.2v.01";

function useNearSeat(active: boolean) {
  const [near, setNear] = useState(false);
  useEffect(() => {
    if (!active) return;
    const check = () => setNear(!!nearestSeat(playerState.x, playerState.z, playerState.y));
    check();
    const timer = window.setInterval(check, 300);
    return () => window.clearInterval(timer);
  }, [active]);
  return near;
}

/** Runs an action and explains it when it is not possible here. */
export function doAction(id: ActionId) {
  if (act(id, playerState)) return;
  say("No free seat nearby", "Walk up to a bench, sofa or armchair, then sit.");
}

/** The plus button beside the map opens car, gesture and camera actions. */
export function ActionBar({ onPhoto, onDress, onAct, refocus }: { onPhoto: () => void; /** Null where one cannot change, in the air. */ onDress: (() => void) | null; onAct: () => void; /** Set when photo mode closes, so the keyboard returns to the action button. */ refocus: RefObject<boolean> }) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null), trigger = useRef<HTMLButtonElement>(null);
  useEffect(() => { if (refocus.current) { refocus.current = false; trigger.current?.focus({ preventScroll: true }); } }, [refocus]);
  const near = useNearSeat(open);
  useEffect(() => {
    if (!open) return;
    const close = (event: Event) => {
      if (event instanceof KeyboardEvent) {
        if (event.key !== "Escape") return;
        trigger.current?.focus({ preventScroll: true });
      } else if (root.current?.contains(event.target as Node)) return;
      setOpen(false);
    };
    window.addEventListener("keydown", close); window.addEventListener("pointerdown", close);
    return () => { window.removeEventListener("keydown", close); window.removeEventListener("pointerdown", close); };
  }, [open]);
  const run = (id: ActionId) => { onAct(); doAction(id); setOpen(false); };
  return (
    <div ref={root} className={styles.actionBar}>
      <button ref={trigger} type="button" aria-label="Actions, car and photo" title="Actions, car and photo" aria-expanded={open} aria-controls={open ? "hero-actions" : undefined} onClick={() => setOpen(!open)}><Icon d={open ? "M6 6l12 12M18 6L6 18" : "M5 12h14M12 5v14"} /></button>
      {open ? (
        <ul id="hero-actions" className={styles.actionList} aria-label="Actions">
          <li><button type="button" onClick={() => { setOpen(false); callCar(); }}>Bring my car here<Icon d={CAR} /></button></li>
          <li><button type="button" onClick={onPhoto}>Take a photo<Icon d={CAMERA} /></button></li>
          {onDress ? <li><button type="button" onClick={onDress}>Change clothes</button></li> : null}
          {ACTIONS.map((a) => <li key={a.id}><button type="button" aria-disabled={a.id === "sit" && !near || undefined} onClick={() => run(a.id)}>{a.label}<kbd>{a.hint}</kbd></button></li>)}
        </ul>
      ) : null}
    </div>
  );
}

type Shot = { url: string; file: File };
/** Viewfinder: drag to turn, zoom, pick a pose, take the picture, then save or share it. */
export function PhotoMode({ driving, onClose }: { driving: boolean; onClose: () => void }) {
  const [me, setMe] = useState(photo.me);
  const [shot, setShot] = useState<Shot | null>(null);
  const [flash, setFlash] = useState(0);
  const [shareable, setShareable] = useState(false);
  const root = useRef<HTMLElement>(null);
  const busy = useRef(false), shutter = useRef<HTMLButtonElement>(null), save = useRef<HTMLAnchorElement>(null);
  const take = useCallback(async () => {
    if (busy.current || !photo.capture) return;
    busy.current = true;
    try {
      const canvas = await photo.capture();
      caption(canvas);
      setFlash((n) => n + 1);
      const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/jpeg", .92));
      if (!blob) { say("The photo did not save", "Please try again."); return; }
      const file = new File([blob], `arvind-portfolio-world-${Date.now()}.jpg`, { type: "image/jpeg" });
      setShareable(!!navigator.canShare?.({ files: [file] }));
      setShot({ url: URL.createObjectURL(blob), file });
    } finally { busy.current = false; }
  }, []);
  useEffect(() => { photo.on = true; return () => { photo.on = false; if (!hero.seat) relax(); }; }, []);
  useEffect(() => { photo.me = me; }, [me]);
  useEffect(() => { if (shot) { save.current?.focus(); return () => URL.revokeObjectURL(shot.url); } shutter.current?.focus({ preventScroll: true }); }, [shot]);
  useEffect(() => {
    const key = (event: KeyboardEvent) => {
      if (event.key === "Tab") {
        // Keep the keyboard inside the viewfinder or the photo card.
        const stops = [...root.current!.querySelectorAll<HTMLElement>("button,a")];
        const at = stops.indexOf(document.activeElement as HTMLElement), next = at + (event.shiftKey ? -1 : 1);
        if (at < 0 || next < 0 || next >= stops.length) { event.preventDefault(); stops[event.shiftKey ? stops.length - 1 : 0]?.focus(); }
        return;
      }
      if (event.repeat || isField(event.target)) return;
      if (event.key === "Escape") { if (shot) setShot(null); else onClose(); return; }
      if (shot) return;
      const onButton = (event.target as HTMLElement | null)?.closest?.("button,a");
      if ((event.code === "Enter" || event.code === "Space") && !onButton && !driving) { event.preventDefault(); void take(); }
      if (event.code === "Equal") zoomPhoto(1);
      if (event.code === "Minus") zoomPhoto(-1);
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [shot, take, onClose, driving]);
  const share = async () => { try { await navigator.share({ files: [shot!.file], title: "Arvind's Portfolio World" }); } catch { /* the visitor closed the share sheet */ } };
  return (
    <section ref={root} className={styles.photo} role="dialog" aria-modal="true" aria-label={shot ? "Your photo" : "Photo mode"}>
      {flash ? <i key={flash} className={styles.flash} aria-hidden /> : null}
      {shot ? (
        <div className={styles.photoCard}>
          {/* eslint-disable-next-line @next/next/no-img-element -- a local blob, nothing to optimise */}
          <img src={shot.url} alt="Your photo of the portfolio world" />
          <div>
            <a ref={save} href={shot.url} download={shot.file.name}>Save photo</a>
            {shareable ? <button type="button" onClick={share}>Share</button> : null}
            <button type="button" onClick={() => setShot(null)}>Take another</button>
            <button type="button" onClick={onClose}>Done</button>
          </div>
        </div>
      ) : (
        <>
          <div className={styles.finder} aria-hidden><i /><i /><i /><i /></div>
          <div className={styles.photoBar}>
            {driving ? null : <div className={styles.photoPoses} role="group" aria-label="Shot and pose">
              <button type="button" aria-pressed={me} onClick={() => setMe(!me)}>{me ? "Me in the photo" : "Zoom lens"}</button>
              {me ? ACTIONS.filter((a) => a.id !== "jump" && a.id !== "sit").map((a) => <button key={a.id} type="button" onClick={() => doAction(a.id)}>{a.label}</button>) : null}
            </div>}
            <div className={styles.photoMain}>
              {driving ? null : <button type="button" aria-label="Zoom out" onClick={() => zoomPhoto(-1)}>−</button>}
              <button ref={shutter} type="button" className={styles.shutter} aria-label="Take the photo" onClick={() => void take()} />
              {driving ? null : <button type="button" aria-label="Zoom in" onClick={() => zoomPhoto(1)}>+</button>}
              <button type="button" className={styles.photoClose} onClick={onClose}>Close</button>
            </div>
          </div>
        </>
      )}
      <p className={styles.srOnly} role="status">{shot ? "Photo taken. Save it, share it or take another." : "Photo mode. Drag to turn the camera. Press the shutter to take a photo. Escape closes."}</p>
    </section>
  );
}
