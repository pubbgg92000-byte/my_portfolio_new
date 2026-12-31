"use client";

import { type ReactNode, type RefObject, useEffect, useRef } from "react";
import { ariaVoice, canSpeak } from "./aria-voice";
import type { Season, Weather } from "./climate";
import type { LiveWeather } from "./live-weather";
import { CONTROLS, type Control, TOUCH } from "./controls";
import { requestMove } from "./fly-hud";
import { setFrameStats, useFrameStats } from "./frame-stats";
import { MISSION, mission, useMission } from "./mission";
import type { CameraMode } from "./player";
import type { QualityChoice, QualityTier } from "./quality";
import { setScreenText, useScreenText } from "./screen-text";
import { SoundControls } from "./sound-controls";
import { LOOKS, type Theme, type ThemeChoice, THEMES } from "./themes";
import { useVisits, visits } from "./visit";
import styles from "./settings-panel.module.css";

type Props = {
  children: ReactNode;
  /** Open at the list of controls. */ atControls: boolean;
  onClose: () => void;
  /** Gets the focus back when the button that opened the panel is gone. */ home: RefObject<HTMLElement | null>;
  /** Null while walking and flying cannot be chosen: in the car or the boat, on the tour, in the aerial view. */ fly: boolean | null;
  byCar: boolean; setByCar: (byCar: boolean) => void;
  camera: CameraMode; setCamera: (mode: CameraMode) => void;
  quality: QualityChoice; autoTier: QualityTier; setQuality: (choice: QualityChoice) => void;
  season: Season | "auto"; setSeason: (season: Season | "auto") => void;
  weather: Weather | "auto"; setWeather: (weather: Weather | "auto") => void;
  /** The real weather, once it is known. */ live: LiveWeather | null;
  /** `today` is what the date brings. */ theme: ThemeChoice; today: Theme | null; setTheme: (choice: ThemeChoice) => void;
  wind: number; setWind: (wind: number) => void;
};

function Section({ title, children }: { title: string; children: ReactNode }) {
  return <section aria-label={title}><h3>{title}</h3>{children}</section>;
}
/** A button, not a checkbox: the walking keys go on working after it was pressed. */
function Switch({ label, on, onChange }: { label: string; on: boolean; onChange: (on: boolean) => void }) {
  return <button type="button" role="switch" aria-checked={on} className={styles.switch} onClick={() => onChange(!on)}><span>{label}</span><i aria-hidden="true" /></button>;
}
function Pair({ label, options, value, onChange }: { label: string; options: [string, string]; value: boolean; onChange: (first: boolean) => void }) {
  return (
    <div className={styles.pair} role="group" aria-label={label}>
      <span>{label}</span>
      {options.map((name, i) => <button key={name} type="button" aria-pressed={value === (i === 0)} onClick={() => onChange(i === 0)}>{name}</button>)}
    </div>
  );
}
function Pick<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: [T, string][]; onChange: (value: T) => void }) {
  return <label className={styles.pick}><span>{label}</span><select aria-label={label} value={value} onChange={(event) => onChange(event.target.value as T)}>{options.map(([id, name]) => <option key={id} value={id}>{name}</option>)}</select></label>;
}
const Keys = ({ title, rows }: { title: string; rows: Control[] }) => <>
  <h4>{title}</h4>
  <dl>{rows.map(([keys, does]) => <div key={keys}><dt>{keys}</dt><dd>{does}</dd></div>)}</dl>
</>;

/** Everything a visitor can set, and every control, in one place. The world goes on behind it, so a change shows at once. */
export function SettingsPanel(p: Props) {
  const root = useRef<HTMLDivElement>(null), controls = useRef<HTMLDetailsElement>(null);
  const { home, atControls } = p;
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null, panel = root.current, menu = home.current;
    panel?.focus({ preventScroll: true });
    return () => {
      // Something else may have taken the focus on purpose.
      if (document.activeElement !== document.body && !panel?.contains(document.activeElement)) return;
      (opener?.isConnected && opener !== document.body ? opener : menu)?.focus({ preventScroll: true });
    };
  }, [home]);
  useEffect(() => {
    if (!atControls || !controls.current) return;
    controls.current.open = true;
    controls.current.scrollIntoView({ block: "start" });
  }, [atControls]);
  const stats = useFrameStats(), text = useScreenText(), { step, hidden } = useMission(), { guide, speaker } = useVisits();
  return (
    <div id="world-settings" ref={root} tabIndex={-1} className={styles.panel} role="dialog" aria-label="Settings">
      <header><h2>Settings</h2><button type="button" onClick={p.onClose} aria-label="Close settings">✕</button></header>
      <div className={styles.quick}>
        <SoundControls className={styles.sound} />
        {p.fly === null ? null : <Pair label="Move" options={["Walk", "Fly"]} value={!p.fly} onChange={(walk) => requestMove({ fly: !walk })} />}
        <Pick label="Camera" value={p.camera} onChange={p.setCamera} options={[["first", "First person"], ["third", "Third person"], ["aerial", "From the air"]]} />
      </div>
      <details>
        <summary>More settings</summary>
        <Section title="On the screen">
          <Switch label="Compass" on={text.compass} onChange={(compass) => setScreenText({ compass })} />
          {step < MISSION.length ? <Switch label="Mission" on={!hidden} onChange={(on) => mission.hide(!on)} /> : <button type="button" className={styles.plain} onClick={() => mission.restart()}>Start the mission again</button>}
          <div className={styles.keyboard}><Switch label="Controls shortcut" on={text.hints} onChange={(hints) => setScreenText({ hints })} /></div>
          <Switch label="Visitor count" on={text.visitors} onChange={(visitors) => setScreenText({ visitors })} />
          <Switch label="Frames per second" on={stats} onChange={setFrameStats} />
        </Section>
        <Section title="Guide and travel">
          {canSpeak() ? <Switch label="ARIA speaks aloud" on={speaker} onChange={(on) => ariaVoice.speaker(on)} /> : null}
          <Switch label="ARIA walks with me" on={guide} onChange={(on) => { if (!on) { ariaVoice.say(null); ariaVoice.quiet(); } visits.set({ guide: on }); }} />
          <Pair label="Travel" options={["By car", "Straight there"]} value={p.byCar} onChange={p.setByCar} />
        </Section>
        <Section title="Scenery">
          <Pick label="Quality" value={p.quality} onChange={p.setQuality} options={[["auto", `Auto (${p.autoTier})`], ["low", "Low"], ["medium", "Medium"], ["high", "High"]]} />
          <Pick label="Season" value={p.season} onChange={p.setSeason} options={[["auto", "Automatic"], ["spring", "Spring"], ["summer", "Summer"], ["autumn", "Autumn"], ["winter", "Winter"]]} />
          <Pick label="Weather" value={p.weather} onChange={p.setWeather} options={[["auto", p.live ? `Live, ${p.live.temperature} °C` : "Live"], ["clear", "Clear"], ["cloudy", "Cloudy"], ["rain", "Rain"], ["snow", "Snow"]]} />
          <Pick label="Festival" value={p.theme} onChange={p.setTheme} options={[["auto", `By the date (${p.today ? LOOKS[p.today].label : "none today"})`], ["none", "None"], ...THEMES.map((id) => [id, LOOKS[id].label] as [ThemeChoice, string])]} />
          <label className={styles.pick}><span>Wind</span><input aria-label="Wind strength" type="range" min="0" max="3" step=".1" value={p.wind} onChange={(event) => p.setWind(Number(event.target.value))} /></label>
          <p className={styles.note}>The live weather, sunrise and sunset are those {p.live?.name ? `in ${p.live.name}` : "near you"}. <a href="https://open-meteo.com/" target="_blank" rel="noreferrer">Weather data by Open-Meteo.com</a></p>
        </Section>
      </details>
      <details ref={controls}>
        <summary>All controls</summary>
        <div className={styles.touch}><Keys title="Touch" rows={TOUCH} /></div>
        <div className={styles.keyboard}>{CONTROLS.map(({ id, title, rows }) => <Keys key={id} title={title} rows={rows} />)}</div>
      </details>
      <details>
        <summary>Portfolio and extras</summary>
        <div className={styles.links}>{p.children}</div>
      </details>
    </div>
  );
}
