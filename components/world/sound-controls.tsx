"use client";

// A mute button and a volume slider for the HUD. Both are 44 px targets and work from the keyboard (N also mutes).
import { useId } from "react";
import { setSound, setVolume, useSoundSetting } from "./sound";
import styles from "./sound.module.css";

export function SoundControls({ className }: { className?: string }) {
  const { on, volume } = useSoundSetting();
  const id = useId();
  return (
    <div className={`${styles.controls} ${className ?? ""}`} role="group" aria-label="Sound">
      <button type="button" className={styles.toggle} aria-pressed={on} aria-keyshortcuts="N" onClick={() => setSound(!on)}>
        {on ? "Sound on" : "Sound off"}
      </button>
      <label className={styles.volume} htmlFor={id}>
        <span>Volume</span>
        <input id={id} type="range" min={0} max={100} step={5} value={Math.round(volume * 100)} aria-valuetext={`${Math.round(volume * 100)} percent`}
          onChange={(event) => setVolume(Number(event.target.value) / 100)} />
      </label>
    </div>
  );
}
