"use client";

import { useCallback, useEffect, useId, useState, useSyncExternalStore } from "react";
import { crowdNow } from "./hero-actions";
import { aria } from "./mission";
import { playerState } from "./player-state";
import { useVisits, visits } from "./visit";
import { census, type City, chipText, latest, placesText, publish, subscribe, visitsNote, WORDS } from "./visitor-count";
import styles from "./visitor.module.css";

const server: City = { visits: 0, saved: true, people: 1, museum: 0, city: 1, beach: 0, aria: false };
/** The numbers on screen, at most twice a second and only when they change. */
export function useCity(): City {
  useVisits();
  return useSyncExternalStore(subscribe, () => { publish(Date.now()); return latest(); }, () => server);
}

/** How many things on screen need the counts below: the chip, and the board by the gate. */
let holders = 0;
/**
 * Until the people's owners register their whole groups with `census.set`, count the visitor, ARIA (while she follows)
 * and whoever is drawn near (`crowdNow.people`). Owners' groups replace the drawn ones (see visitor-count.ts). The chip
 * leaves the screen in the car and on the tour while the board stays, so each of them holds the sources while it is there.
 */
export function useFallbackSources() {
  useEffect(() => {
    if (holders++ === 0) {
      const you = [{ x: 0, z: 0 }], her = [{ x: 0, z: 0 }];
      census.watch("you", () => { you[0].x = playerState.x; you[0].z = playerState.z; return you; });
      if (!census.has("aria")) census.watch("aria:auto", () => { if (!visits.get().guide) return null; her[0].x = aria.x; her[0].z = aria.z; return her; });
      census.watch("shown:auto", () => crowdNow.people);
    }
    return () => { if (--holders === 0) { census.clear("you"); census.clear("shown:auto"); census.clear("aria:auto"); } };
  }, []);
}

/** A small glass chip: "Visits 12 · In the city 38", with the breakdown and the honest wording on focus, hover or tap. */
export function VisitorCounter({ hidden = false }: { hidden?: boolean }) {
  const city = useCity(), id = useId();
  const [pinned, setPinned] = useState(false), [peek, setPeek] = useState(false);
  useFallbackSources();
  const open = (pinned || peek) && !hidden;
  const close = useCallback(() => { setPinned(false); setPeek(false); }, []);
  useEffect(() => {
    if (!open) return;
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") close(); };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [open, close]);
  if (hidden) return null;
  return (
    <div className={styles.wrap} onMouseEnter={() => setPeek(true)} onMouseLeave={() => setPeek(false)} onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) close(); }}>
      <button type="button" className={styles.chip} aria-expanded={open} aria-controls={id} aria-describedby={`${id}-note`}
        onClick={() => setPinned(!pinned)} onFocus={(e) => { if (e.currentTarget.matches(":focus-visible")) setPeek(true); }}>
        <span className={styles.long}>{chipText(city)}</span>
        <span className={styles.short}>{city.visits} {city.visits === 1 ? "visit" : "visits"} · {city.people} here</span>
      </button>
      <span id={`${id}-note`} className={styles.sr}>{`${WORDS.visits}: ${visitsNote(city)}. ${WORDS.city}: ${WORDS.cityNote}.`}</span>
      <div id={id} className={styles.panel} hidden={!open}>
        <p><b>{WORDS.visits}</b> <span>{city.visits}</span><small>{visitsNote(city)}</small></p>
        <p><b>{WORDS.city}</b> <span>{city.people}</span><small>{WORDS.cityNote}</small></p>
        <p className={styles.places}>{placesText(city)}</p>
        <small>{WORDS.noOthers}</small>
      </div>
    </div>
  );
}
