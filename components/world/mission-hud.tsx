"use client";

import { useEffect, useRef } from "react";
import { profile, profileEmailUrl } from "@/content/profile";
import { viewer } from "./hud";
import type { Place } from "./layout";
import { MISSION, mission, targetOf, useMission, waypoint } from "./mission";
import { useScreenText } from "./screen-text";
import styles from "./world.module.css";

const MARKS = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
/** Half of the angle the strip shows. */
const SPAN = Math.PI * 0.55;
const turn = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/** Heading strip with the mission target, plus the current step. */
export function MissionHud({ onTravel, onProjects }: { onTravel: (place: Place) => void; onProjects: () => void }) {
  const { compass } = useScreenText();
  const { step, hidden } = useMission();
  const strip = useRef<HTMLDivElement>(null), pip = useRef<HTMLElement>(null), far = useRef<HTMLElement>(null);
  const active = !hidden && step < MISSION.length;
  useEffect(() => {
    if (!compass && !active) return;
    const set = (el: HTMLElement, angle: number, clamp: boolean) => {
      const shown = clamp ? Math.max(-SPAN * 0.94, Math.min(SPAN * 0.94, angle)) : angle;
      el.style.left = `${50 + shown / SPAN * 50}%`;
      el.style.opacity = !clamp && Math.abs(angle) > SPAN ? "0" : "1";
    };
    const draw = () => {
      strip.current?.querySelectorAll<HTMLElement>("[data-mark]").forEach((el, i) => set(el, turn(i * Math.PI / 4 + viewer.yaw), false));
      if (pip.current) {
        pip.current.hidden = !waypoint.on || waypoint.distance <= 3;
        set(pip.current, turn(Math.atan2(waypoint.x - viewer.x, -(waypoint.z - viewer.z)) + viewer.yaw), true);
      }
      if (far.current) far.current.textContent = !waypoint.on ? "" : waypoint.distance <= 3 ? "Here" : `${Math.round(waypoint.distance)} m`;
    };
    draw();
    const timer = window.setInterval(draw, 66);
    return () => window.clearInterval(timer);
  }, [active, compass]);
  if (!compass && hidden) return null;
  const now = MISSION[step];
  return (
    <div className={styles.mission}>
      {compass && <div ref={strip} className={styles.compass} aria-hidden="true">
        {MARKS.map((mark) => <span key={mark} data-mark className={mark.length === 1 ? styles.compassMain : undefined}>{mark}</span>)}
        <i ref={pip} hidden />
      </div>}
      {active ? (
        <details key={step} className={styles.objective}>
          <summary>{now.title}<em ref={far} aria-label="Distance" /></summary>
          <div className={styles.missionCard}>
            <p>{now.hint}</p>
            <button type="button" onClick={() => onTravel(targetOf(now))}>Take me</button>
            <button type="button" className={styles.missionHide} aria-label="Hide mission" onClick={() => mission.hide(true)}>✕</button>
          </div>
        </details>
      ) : null}
      {!hidden && step >= MISSION.length ? (
        <section aria-label="Mission complete" className={styles.missionDone} role="status">
          <small>VISITOR PASS · STAMPED</small>
          <h2>You’ve seen the island!</h2>
          <p>Thanks for exploring. {profile.shortName} is {profile.availability.toLowerCase()}.</p>
          <div>
            <a href={profileEmailUrl}>Say hello</a>
            <a href={profile.resumeUrl} download>Résumé</a>
            <button type="button" onClick={onProjects}>All projects</button>
            <button type="button" onClick={() => mission.hide(true)}>Keep exploring</button>
          </div>
        </section>
      ) : null}
    </div>
  );
}
