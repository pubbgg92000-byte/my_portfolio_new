"use client";

import { useEffect, useRef } from "react";
import { trip, tripProgress, useTrip } from "./car-trip";
import { viewer } from "./hud";
import styles from "./world.module.css";

/** Where the car is taking the visitor, or how far away the car they called still is. */
export function TripCard() {
  const { mode, label, goal } = useTrip();
  const far = useRef<HTMLElement>(null);
  useEffect(() => {
    if (mode === "off") return;
    const started = performance.now();
    const draw = () => {
      const onFoot = goal ? Math.hypot(goal.x - viewer.x, goal.z - viewer.z) : 0;
      if (far.current) far.current.textContent = `${Math.round(mode === "coming" || mode === "riding" ? tripProgress.left : onFoot)} m`;
      // At the car its own prompt takes over; at the place there is nothing left to say.
      if (mode === "here" && (onFoot < 5.5 || performance.now() - started > 60000) || mode === "there" && onFoot < 6) trip.clear();
    };
    draw();
    const timer = window.setInterval(draw, 150);
    return () => window.clearInterval(timer);
  }, [mode, goal]);
  if (mode === "off") return null;
  const [title, hint] = {
    coming: ["Your car is on its way", "It stops at the nearest kerb"], here: ["Your car is here", "Walk up to it and get in"],
    riding: [label, "Sit back, the car drives itself"], there: [label, "Walk the last bit"],
  }[mode];
  return (
    <div className={styles.mission}>
      <section aria-label="Car" className={`${styles.missionCard} ${styles.tripCard}`}>
        <p aria-live="polite"><b>{title}</b><span>{hint}</span></p>
        <em ref={far} aria-label="Distance" />
        {mode === "there" || mode === "here" ? <button type="button" className={styles.missionHide} aria-label="Close" onClick={trip.clear}>✕</button> : null}
      </section>
    </div>
  );
}
