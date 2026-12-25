"use client";

// The wardrobe: whole outfits and single pieces, tried on by the character who stands beside the panel (photo mode holds him still).
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { photo } from "./hero-actions";
import { COLOURS, LOOKS, PATTERNS, PIECES, type Piece, same, wardrobe } from "./wardrobe";
import styles from "./world.module.css";

const title = (word: string) => word[0].toUpperCase() + word.slice(1);
export function WardrobePanel({ onClose }: { onClose: () => void }) {
  const now = useSyncExternalStore(wardrobe.subscribe, wardrobe.get, wardrobe.get);
  const [piece, setPiece] = useState<Piece>("jacket");
  const close = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const before = { me: photo.me, arm: photo.arm }, tall = window.innerHeight > window.innerWidth;
    // On a phone the panel covers the lower half: step back and keep the character above it.
    Object.assign(photo, { on: true, me: true, dressing: true, facing: null, arm: tall ? 5 : 3.9, lift: tall ? 1.05 : 0 });
    close.current?.focus({ preventScroll: true });
    return () => { Object.assign(photo, { on: false, dressing: false, facing: null, lift: 0 }, before); };
  }, []);
  useEffect(() => {
    const key = (event: KeyboardEvent) => { if (event.key === "Escape") { event.stopImmediatePropagation(); onClose(); } };
    window.addEventListener("keydown", key, true);
    return () => window.removeEventListener("keydown", key, true);
  }, [onClose]);
  const surprise = () => {
    const any = <T,>(list: readonly T[]) => list[Math.floor(Math.random() * list.length)];
    wardrobe.put({ ...Object.fromEntries(PIECES.map((p) => [p, any(COLOURS[p])[1]])), pattern: any(PATTERNS) });
  };
  return (
    <aside className={styles.wardrobe} role="dialog" aria-label="Wardrobe">
      <header><h2>Wardrobe</h2><button ref={close} type="button" onClick={onClose}>Done</button></header>
      <h3 id="wardrobe-looks">Outfits</h3>
      <div className={styles.looks} role="group" aria-labelledby="wardrobe-looks">
        {LOOKS.map((look) => (
          <button key={look.id} type="button" aria-pressed={same(look.clothes, now)} onClick={() => wardrobe.put(look.clothes)}>
            <span aria-hidden="true">{PIECES.map((p) => <i key={p} style={{ background: look.clothes[p] }} />)}</span>{look.name}
          </button>
        ))}
      </div>
      <h3 id="wardrobe-pieces">Mix your own</h3>
      <div className={styles.pieces} role="group" aria-labelledby="wardrobe-pieces">
        {PIECES.map((p) => <button key={p} type="button" aria-pressed={p === piece} onClick={() => setPiece(p)}>{title(p)}</button>)}
      </div>
      <div className={styles.swatches} role="group" aria-label={`${title(piece)} colour`}>
        {COLOURS[piece].map(([name, colour]) => <button key={colour} type="button" aria-label={name} title={name} aria-pressed={now[piece] === colour} style={{ background: colour }} onClick={() => wardrobe.put({ [piece]: colour })} />)}
      </div>
      <div className={styles.pieces} role="group" aria-label="Cloth pattern">
        {PATTERNS.map((p) => <button key={p} type="button" aria-pressed={p === now.pattern} onClick={() => wardrobe.put({ pattern: p })}>{title(p)}</button>)}
      </div>
      <footer><button type="button" onClick={surprise}>Surprise me</button><small>Drag beside him to see all sides</small></footer>
    </aside>
  );
}
