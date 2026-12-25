"use client";

import { useEffect } from "react";
import { ariaVoice, canSpeak, useCaption } from "./aria-voice";
import { openWorldPanel } from "./places";
import { useVisits, visits } from "./visit";
import styles from "./world.module.css";

const SPEAKER = "M4 9v6h4l5 4V5L8 9H4zM16.5 8.5a5 5 0 0 1 0 7", MUTED = "M4 9v6h4l5 4V5L8 9H4zM17 9.5l5 5M22 9.5l-5 5";
/** ARIA's words, whether she is heard as well, and sending her off or calling her back. */
export function AriaCard({ quiet }: { /** Something else needs the space. */ quiet: boolean }) {
  const line = useCaption(), { guide, speaker } = useVisits();
  useEffect(() => {
    // Nobody talks to an empty room.
    const hide = () => { if (document.hidden) ariaVoice.quiet(); };
    document.addEventListener("visibilitychange", hide);
    return () => { document.removeEventListener("visibilitychange", hide); ariaVoice.quiet(); };
  }, []);
  useEffect(() => {
    const key = (event: KeyboardEvent) => {
      if (event.code !== "KeyG" || event.repeat || event.metaKey || event.ctrlKey || event.altKey || (event.target as HTMLElement | null)?.closest?.("input,textarea,select")) return;
      visits.set({ guide: !visits.get().guide });
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);
  if (quiet) return null;
  if (!guide) return <button type="button" className={styles.ariaCall} title="Walk with ARIA (G)" onClick={() => visits.set({ guide: true })}>Call ARIA</button>;
  return (
    <section className={styles.ariaCard} aria-label="ARIA, your guide" data-idle={!line || undefined}>
      <div role="status">{line ? <p key={line.id}><small>ARIA</small><strong>{line.title}</strong><span>{line.text}</span></p> : <p><small>ARIA</small><span>is with you</span></p>}</div>
      <div className={styles.ariaActions}>
        {line?.go ? <button type="button" onClick={() => { const { go } = line; ariaVoice.say(null); window.dispatchEvent(new CustomEvent("world:go", { detail: go })); }}>Take me there</button> : null}
        {line?.panel ? <button type="button" onClick={() => openWorldPanel(line.panel!)}>Details</button> : null}
        {canSpeak() ? <button type="button" className={styles.ariaIcon} aria-pressed={speaker} aria-label={speaker ? "ARIA’s voice is on" : "ARIA’s voice is off"} title={speaker ? "Voice on" : "Voice off"} onClick={() => ariaVoice.speaker(!speaker)}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d={speaker ? SPEAKER : MUTED} /></svg>
        </button> : null}
        <button type="button" className={styles.ariaIcon} aria-label="Ask ARIA to wait here" title="Walk alone (G)" onClick={() => { ariaVoice.say(null); ariaVoice.quiet(); visits.set({ guide: false }); }}>✕</button>
      </div>
    </section>
  );
}
