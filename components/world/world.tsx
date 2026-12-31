"use client";

import "./air";
import { PerformanceMonitor, useGLTF, useProgress } from "@react-three/drei";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import Link from "next/link";
import dynamic from "next/dynamic";
import { Settings, Compass, Route } from "lucide-react";
import { type CSSProperties, type ReactNode, Suspense, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { profile } from "@/content/profile";
import { experiments, projects } from "@/content/projects/projects";
import { chord } from "./chord";
import { City } from "./city";
import { Climate, calendarSeason, skyColor, type Season, type Weather } from "./climate";
import { Directory } from "./directory";
import { Bloom } from "./bloom";
import { GlbCats } from "./people-cats";
import { Outdoors } from "./outdoors";
import { preloadGround } from "./env-materials";
import { ANIMATION_URL, HERO_ANIMATION_URL, PEOPLE } from "./people-assets";
import { Guide } from "./guide";
import { mission } from "./mission";
import { Fireworks, MissionBeacon } from "./mission-beacon";
import { MissionHud } from "./mission-hud";
import { Hosts } from "./people-hosts";
import { Shades } from "./people";
import { IndoorPeople } from "./people-indoor-view";
import { Townsfolk } from "./townsfolk-view";
import { AriaCard } from "./aria-card";
import { EntranceAvenue } from "./entrance-avenue-view";
import { Near } from "./model";
import { setHillNotes } from "./aria-ride";
import { OBSERVATORY_NOTES } from "./observatory";
import { driveState } from "./drive-state";
import { FlyButtons, FlyToggle, JumpButton, requestMove, useMoveMode } from "./fly-hud";
import { DriveHud, Joystick, leaveCar, MiniMap, RoomLabel, useBoat, useDriving, viewer, ViewerProbe } from "./hud";
import { Lighting } from "./lighting";
import { MARKET_HUTS, HALL, insideHall, PLACES, type Place } from "./layout";
import { TripCard } from "./car-hud";
import { callCar, rideTo, trip, useTrip } from "./car-trip";
import { STOREY } from "./mansion-rooms";
import { Museum } from "./museum";
import { DetailPanel } from "./detail-panel";
import { framedStop, isPortrait, TOUR, setTourStep } from "./tour";
import { Festive } from "./festive";
import { SeasonDecor } from "./season-decor";
import { envState } from "./env-state";
import { HOME_PLACE, windOf } from "./live-weather";
import { useLiveWeather } from "./use-live-weather";
import { EVEN_DAY, skyHour, sunDay } from "./sun";
import { greeting, isFestive, LOOKS, type Theme, themeFor, type ThemeChoice } from "./themes";
import { ChristmasMarket } from "./festive-market";
import { Carolers } from "./people-outside-view";
import { ROOF, roomAt } from "./mansion-derive";
import { floorY } from "./mansion-rooms";
import { INTERACTABLES, openWorldPanel, type WorldPanel } from "./places";
import { playerState } from "./player-state";
import { ActionBar, doAction, PhotoCapture, PhotoMode } from "./photo";
import { ACTIONS, hero, nearestSeat } from "./hero-actions";
import { Player, type PlayerBridge, type CameraMode } from "./player";
import { detectTier, dprCap, savedQuality, saveQuality, setQuality, stepDown, type QualityChoice, type QualityTier, worldQuality } from "./quality";
import { STARS, stars, useStars } from "./secrets";
import { WorkRings } from "./highlight";
import { HiddenStars } from "./secrets-stars";
import { SecretToast } from "./secrets-toast";
import { Ambience } from "./sound";
import { SettingsPanel } from "./settings-panel";
import { HINTS } from "./controls";
import { useScreenText } from "./screen-text";
import { SoundListener } from "./sound-listener";
import { Terrain } from "./terrain";
import { SkyLife, Traffic } from "./traffic";
import { WorldCursor } from "./cursor";
import { BOAT_TOGGLE } from "./afloat";
import { ATTIRES, wardrobe } from "./wardrobe";
import { WardrobePanel } from "./wardrobe-panel";
import { FrameStats, useFrameStats } from "./frame-stats";
import { VisitorCounter } from "./visitor-counter";
import { VisitorSign } from "./visitor-sign";
import { DRIVE_TOGGLE_EVENT } from "./traffic-drive-physics";
import styles from "./world.module.css";

/** The site was updated while the visitor was in the world, so this part's file is gone. Without this the whole world would close. */
function ModelsMissing() {
  return <p role="alert" style={{ padding: 32 }}>The model collection could not load. The site may have been updated. <button type="button" onClick={() => location.reload()}>Reload the page</button></p>;
}

const ModelLibrary = dynamic(() => import("./model-library").then(module => module.ModelLibrary, () => ModelsMissing), {
  loading: () => <p style={{ padding: 32 }}>Opening your model collection…</p>,
});

/** Mounts children only after `delay` ms so the first view renders before the rest of the world streams in. */
function Stage({ delay, children }: { delay: number; children: ReactNode }) {
  const [ready, setReady] = useState(delay === 0);
  useEffect(() => {
    if (ready) return;
    const timer = window.setTimeout(() => setReady(true), delay);
    return () => window.clearTimeout(timer);
  }, [delay, ready]);
  return ready ? <Suspense fallback={null}>{children}</Suspense> : null;
}

/** Device time, or a fixed hour and day from `/3d?hour=18.5&date=2027-10-29` for checking the light and the festivals. */
function worldTime() {
  const now = new Date(), query = new URLSearchParams(window.location.search);
  const date = /^(\d{4})-(\d\d)-(\d\d)$/.exec(query.get("date") ?? "");
  if (date) now.setFullYear(Number(date[1]), Number(date[2]) - 1, Number(date[3]));
  const hour = Number(query.get("hour") ?? NaN);
  if (hour >= 0 && hour < 24) now.setHours(Math.floor(hour), (hour % 1) * 60);
  return now;
}

type Panel = "directory" | "credits" | "ticket" | "places" | "models" | "detail" | null;
type Credit = { file: string; title: string; author: string; source: string; license: string };

/** With an hour, a day or a weather in the address (`&weather=rain`) the world stands still in it, for checking; else it follows the real sky. */
const asked = () => {
  const query = new URLSearchParams(window.location.search), weather = query.get("weather");
  return { fixed: ["hour", "date", "weather"].some((key) => query.has(key)), weather: (["clear", "cloudy", "rain", "snow"] as Weather[]).find((w) => w === weather) ?? null };
};

/** The glass of the phone controls is clear by day and smoked after dark. */
const hudTone = (time: Date) => { const h = time.getHours() + time.getMinutes() / 60; return h >= 6.75 && h < 17.25 ? "day" : "night"; };

function Scene({ touring, shooting, bridge, onTicket, entered, onReady, time, sky: skyTime, season, weather, wind, theme, cameraMode, tier, onSlow }: { /** The time with the sun where it really is: 6 at sunrise, 18 at sunset. */ sky: Date; theme: Theme | null; touring: boolean; shooting: boolean; tier: QualityTier; onSlow: () => void; bridge: React.RefObject<PlayerBridge>; onTicket: () => void; entered: boolean; onReady: () => void; time: Date; season: Season; weather: Weather; wind: number; cameraMode: CameraMode }) {
  const clock = (t: Date) => t.getHours() + t.getMinutes() / 60 + t.getSeconds() / 3600, hour = clock(skyTime);
  const sky = skyColor(hour), look = theme && LOOKS[theme], festive = look?.winter ?? false;
  const [dpr, setDpr] = useState(() => dprCap(tier, matchMedia("(pointer: coarse)").matches));
  const cap = dprCap(tier, matchMedia("(pointer: coarse)").matches);
  useEffect(() => { setDpr(cap); }, [cap]);
  const setDprValue = useThree(state => state.setDpr);
  // Touch devices keep their frame time for the world itself.
  const [bloom] = useState(() => !matchMedia("(pointer: coarse)").matches);
  const signaled = useRef(false);
  useEffect(() => { setDprValue(dpr); }, [dpr, setDprValue]);
  useFrame(() => { if (!signaled.current) { signaled.current = true; onReady(); } });
  return (
    <>
      {/* Resolution drops first; if that is not enough, the whole quality tier does. */}
      {entered && <PerformanceMonitor flipflops={3} bounds={() => [45, 57]} onDecline={() => { if (dpr > 1) setDpr(Math.max(1, dpr - .25)); else onSlow(); }} onIncline={() => setDpr(Math.min(cap, dpr + .25))} onFallback={() => setDpr(1)} />}
      <color attach="background" args={[sky]} />
      <fog attach="fog" args={[sky, weather === "rain" ? 80 : 160, weather === "rain" ? 400 : 820]} />
      <Lighting hour={hour} weather={weather} shadows={tier !== "low"} />
      <Outdoors windows>
        <Terrain night season={season} frozen={festive && weather === "snow"} />
        <Climate time={skyTime} season={season} weather={weather} wind={wind} falling={look?.falling} />
        <Festive look={look} />
        {theme ? <SeasonDecor key={theme} theme={theme} text={greeting(theme, time)} /> : null}
        {festive ? <><Carolers /><Near x={MARKET_HUTS[1].x} z={MARKET_HUTS[1].z} radius={66}><ChristmasMarket /></Near></> : null}
        <Near x={0} z={55} radius={130}><EntranceAvenue /></Near>
      </Outdoors>
      <Museum onTicket={onTicket} />
      <Guide entered={entered} />
      {entered && <Stage delay={2200}><GlbCats festive={festive} /></Stage>}
      <SoundListener />
      {entered && <VisitorSign />}
      <Player bridge={bridge} mode={cameraMode} touring={touring} />
      <NearbyPrompt />
      {bloom && tier === "high" && <Bloom />}
      <ViewerProbe />
      <PhotoCapture />
      {entered && <><Hosts /><Townsfolk hour={clock(time)} /><IndoorPeople /><Shades /><MissionBeacon paused={touring || shooting} /><HiddenStars paused={touring || shooting} /><WorkRings paused={touring || shooting} /><Fireworks /></>}
      {entered && <Outdoors>
        <Stage delay={300}><City /></Stage>
        <Stage delay={1400}><Traffic entered={entered} /></Stage>
        <Stage delay={2400}><SkyLife /></Stage>
      </Outdoors>}
    </>
  );
}

const BEST_WORK = projects.filter((p) => p.studio?.featured).sort((a, b) => a.studio!.order - b.studio!.order).slice(0, 3);
const PLACE_GROUPS = [
  { title: "Around the island", places: PLACES.filter((p) => p.floor === undefined) },
  ...["Ground floor", "First floor", "Second floor", "Roof"].map((title, floor) => ({ title, places: PLACES.filter((p) => p.floor !== undefined && Math.round((p.floor - HALL.floor) / STOREY) === floor) })),
];

function Loading({ onEnter, onSkip, onContact, onTour, ready }: { onEnter: () => void; onSkip: () => void; onContact: () => void; onTour: () => void; ready: boolean }) {
  const { progress, active, total } = useProgress();
  const attire = useSyncExternalStore(wardrobe.subscribe, wardrobe.wearing, wardrobe.wearing).attire, worn = ATTIRES.find((a) => a.id === attire)!;
  return (
    <div className={styles.welcome} role="dialog" aria-labelledby="welcome-title">
      <p>Arvind M · Frontend developer</p>
      <h2 id="welcome-title">Explore the island</h2>
      {!ready && <>
        <span className={styles.progressLabel} role="status">Loading {Math.round(active && total ? progress : 0)}%</span>
        <div className={styles.progress}><i style={{ width: `${Math.max(6, active ? progress : 0)}%` }} /></div>
      </>}
      <div className={styles.welcomeActions}>
        <button type="button" onClick={onEnter} disabled={!ready}><Compass aria-hidden size={18} />Explore freely</button>
        <button type="button" className={styles.ghost} onClick={onTour} disabled={!ready}><Route aria-hidden size={18} />Guided tour</button>
      </div>
      <button type="button" className={styles.today} onClick={() => wardrobe.next()} aria-label={`Today’s outfit: ${worn.name}. Change it`}>
        <span aria-hidden="true" style={{ backgroundPosition: `${worn.pic / (ATTIRES.length - 1) * 100}% 0` }} />
        <span aria-hidden="true"><small>Today’s outfit</small>{worn.name}</span><b aria-hidden="true">Change</b>
      </button>
      <div className={styles.welcomeLinks}>
        <button type="button" onClick={onSkip}>Projects</button>
        <a href={profile.resumeUrl} download>Résumé</a>
        <button type="button" onClick={onContact}>Contact</button>
        <a href="/3d?fallback=1" aria-label="2D version">2D</a>
        <a href="/3d/walk" aria-label="Lightweight walk">Walk</a>
      </div>
    </div>
  );
}

/** What a screen reader calls each window. */
const PANEL_NAMES: Record<string, string> = { directory: "Projects and contact", credits: "Credits", ticket: "Art ticket", models: "Models", detail: "Details" };
const detailName = (detail: WorldPanel) =>
  "slug" in detail ? [...projects, ...experiments].find((item) => item.slug === detail.slug)?.title ?? "Details"
    : ({ skill: "Skills", journey: "Journey", object: "About this object", contact: "Contact", guestbook: "Guestbook" } as Record<string, string>)[detail.kind] ?? "Details";

function Credits() {
  const [credits, setCredits] = useState<Credit[]>([]);
  useEffect(() => {
    fetch("/models/world/credits.json").then((r) => r.json()).then((data: Record<string, Credit>) => setCredits(Object.values(data))).catch(() => setCredits([]));
  }, []);
  return (
    <div className={styles.credits}>
      <h2>Credits</h2>
      <p>3D models used with thanks to their creators.</p>
      <ul>
        {credits.map((c) => (
          <li key={c.file}><a href={c.source} target="_blank" rel="noreferrer">{c.title}</a> by {c.author.replace(/ \(.*\)/, "")} · <small>{c.license.replace(/ \(.*\)/, "")}</small></li>
        ))}
        <li>People and their movement: <a href="https://github.com/microsoft/Microsoft-Rocketbox" target="_blank" rel="noreferrer">Microsoft Rocketbox</a> · <small>MIT</small></li>
        <li>Mansion furniture, ground and wall textures: <a href="https://polyhaven.com" target="_blank" rel="noreferrer">Poly Haven</a> artists · <small>CC0</small></li>
      </ul>
    </div>
  );
}

function Ticket({ onTravel }: { onTravel: () => void }) {
  return (
    <div className={styles.ticket}>
      <div>
        <small>ADMIT ONE · FREE ENTRY</small>
        <h2>Portfolio Mansion</h2>
        <p>{profile.name}<br />{profile.role}</p>
        <span>Featured exhibits: Staffly · Meals SDK · Apex Admin Panels</span>
      </div>
      <aside><b>No. {String(new Date().getDate()).padStart(2, "0")}{new Date().getMonth() + 1}26</b><button type="button" onClick={onTravel}>Go to entrance</button></aside>
    </div>
  );
}

/** Announces the nearest thing with details so the HUD can offer "Press E". */
type Nearby = { label: string; panel?: WorldPanel; go?: string };
/** What E does without a panel: sit down. */
const SEAT_PROMPT: Nearby = { label: "Sit down" };
/** The spiral stair between the sky lounge and the roof. */
const ROOF_STAIR = [
  { y: floorY(2), prompt: { label: "Go up to the roof", go: "rooftop" } as Nearby },
  { y: ROOF.y, prompt: { label: "Go down to the sky lounge", go: "sky-lounge" } as Nearby },
];
const activate = (item: Nearby) => { if (item.go) window.dispatchEvent(new CustomEvent("world:go", { detail: item.go })); else if (item.panel) openWorldPanel(item.panel); else doAction("sit"); };

function NearbyPrompt() {
  const elapsed = useRef(0);
  const current = useRef<string | null>(null);
  useFrame(({ camera }, delta) => {
    if ((elapsed.current += delta) < 0.25) return;
    elapsed.current = 0;
    let best: Nearby | null = null;
    let bestScore = Infinity;
    // Between two shops, offer the one the visitor is looking at.
    const m = camera.matrixWorld.elements, facing = Math.hypot(m[8], m[10]) || 1;
    const here = roomAt(playerState.x, playerState.z, playerState.y)?.id;
    // In flight the height that counts is the ground below, and nothing can be opened from the air: the hint says to land.
    const air = playerState.fly, level = air ? playerState.ground : playerState.y;
    for (const item of INTERACTABLES) {
      if (Math.abs((item.floor ?? 0) - level) > 2.5) continue;
      if (item.room && here && here !== item.room) continue;
      const distance = Math.hypot(playerState.x - item.x, playerState.z - item.z);
      if (distance > (item.reach ?? 9)) continue;
      const ahead = distance > .8 ? -((item.x - playerState.x) * m[8] + (item.z - playerState.z) * m[10]) / (distance * facing) : 1;
      const score = distance + (1 - ahead) * 3;
      if (score < bestScore) { best = item; bestScore = score; }
    }
    // A free seat within arm's reach, when no exhibit is closer.
    if (!air && !hero.seat && playerState.speed < 2) {
      const found = nearestSeat(playerState.x, playerState.z, playerState.y);
      const d = found ? Math.hypot(found.seat.x - playerState.x, found.seat.z - playerState.z) : Infinity;
      if (d < 1.7 && d < bestScore) best = SEAT_PROMPT;
    }
    if (air && playerState.y - playerState.ground > 4) best = null;
    else if (!air && Math.hypot(playerState.x - ROOF.door.x, playerState.z - ROOF.door.z) < 2.4) best = ROOF_STAIR.find((s) => Math.abs(s.y - playerState.y) < 1)?.prompt ?? best;
    const key = best?.label ?? null;
    if (key === current.current) return;
    current.current = key;
    window.dispatchEvent(new CustomEvent("world:near", { detail: best }));
  });
  return null;
}

const NavIcon = ({ d }: { d: string }) => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={d} /></svg>;

export function PortfolioWorld() {
  /** How the visitor asked to get about; until they choose, a walker is driven and a flier flies on. */
  const [carChoice, setByCar] = useState<boolean | null>(null);
  const tripMode = useTrip().mode;
  const [cameraMode, setCameraMode] = useState<CameraMode>("third");
  const [time, setTime] = useState(worldTime);
  const [seasonChoice, setSeasonChoice] = useState<Season | "auto">("auto");
  const [check] = useState(asked), live = useLiveWeather(check.fixed);
  const [weatherChoice, setWeatherChoice] = useState<Weather | "auto">(check.weather ?? "auto");
  /** The real weather where the visitor is; without it a clear sky, or on a day looked up by its date the snow of its festival. */
  const weather = weatherChoice !== "auto" ? weatherChoice : live?.weather ?? (check.fixed && isFestive(time) ? "snow" : "clear");
  const [themeChoice, setThemeChoice] = useState<ThemeChoice>("auto");
  const today = themeFor(time), theme = themeChoice === "auto" ? today : themeChoice === "none" ? null : themeChoice;
  /** Christmas and New Year bring their snow when somebody asks for them, and take it with them again. */
  const chooseTheme = (choice: ThemeChoice) => {
    const next = choice === "auto" ? today : choice === "none" ? null : choice, winter = next !== null && LOOKS[next].winter;
    setThemeChoice(choice);
    if (winter && choice !== "auto") setWeatherChoice("snow"); else if (theme !== null && LOOKS[theme].winter) setWeatherChoice((now) => now === "snow" ? "auto" : now);
  };
  const [windChoice, setWind] = useState<number | null>(null), wind = windChoice ?? (live ? windOf(live.wind) : 1);
  const place = live ?? HOME_PLACE, season = seasonChoice === "auto" ? calendarSeason(time, place.lat < 0) : seasonChoice;
  // Sunrise, sunset and the height of the sun are those of the day and the place.
  const day = time.toDateString(), sun = useMemo(() => check.fixed ? EVEN_DAY : sunDay(new Date(day), place), [day, place, check]);
  const skyTime = useMemo(() => {
    const h = skyHour(time.getHours() + time.getMinutes() / 60 + time.getSeconds() / 3600, sun), t = new Date(time);
    t.setHours(Math.floor(h), Math.floor(h * 60 % 60), Math.floor(h * 3600 % 60)); return t;
  }, [time, sun]);
  envState.noon = sun.noon;
  envState.cloud = weatherChoice === "auto" && live ? live.cloud : null;
  envState.rainfall = weatherChoice === "auto" && live ? Math.max(.35, Math.min(1, live.rain / 4)) : 1;
  useEffect(() => { const timer = window.setInterval(() => setTime(worldTime()), 1000); return () => window.clearInterval(timer); }, []);
  const stats = useFrameStats();
  const [qualityChoice, setQualityChoice] = useState<QualityChoice>(savedQuality);
  const [autoTier, setAutoTier] = useState<QualityTier>(() => {
    const detected = detectTier();
    const saved = savedQuality();
    // Scenery reads this while it mounts, so set it before the first render.
    worldQuality.tier = saved === "auto" ? detected : saved;
    return detected;
  });
  const tier = qualityChoice === "auto" ? autoTier : qualityChoice;
  useEffect(() => { setQuality(tier); }, [tier]);
  // What ARIA says on the drive up the hill, by the metres driven along its road.
  useEffect(() => { setHillNotes(OBSERVATORY_NOTES); }, []);
  const bridge = useRef<PlayerBridge>({ move: { forward: 0, strafe: 0, turn: 0 }, travel: null, enabled: false });
  const [entered, setEntered] = useState(false);
  const [panel, setPanel] = useState<Panel>(null);
  /** The settings, or null when closed; "controls" opens them at the list of keys. */
  const [settings, setSettings] = useState<"all" | "controls" | null>(null);
  const settingsButton = useRef<HTMLButtonElement>(null);
  const screenText = useScreenText();
  const openSettings = (at: "all" | "controls") => { setPanel(null); setSettings(at); };
  // The welcome card is gone after entering: start the keyboard at the top of the controls again.
  const main = useRef<HTMLElement>(null), sheet = useRef<HTMLDivElement>(null);
  useEffect(() => { if (entered) main.current?.focus({ preventScroll: true }); }, [entered]);
  const openPanel = (next: Panel) => { setSettings(null); setPanel(next); };
  const openDetail = (next: WorldPanel) => { setDetail(next); openPanel("detail"); };
  const openContact = () => openDetail({ kind: "contact" });
  const [failed, setFailed] = useState(false);
  const [ready, setReady] = useState(false);
  // What the first view needs, side by side: people ask for their low version and their movements only once their body is there.
  useState(() => { preloadGround(); useGLTF.preload([PEOPLE.aria.lodUrl, ANIMATION_URL.f, ANIMATION_URL.m, HERO_ANIMATION_URL]); });
  const [hidden, setHidden] = useState(false);
  const [reduced, setReduced] = useState(false);
  const [detail, setDetail] = useState<WorldPanel | null>(null);
  const [nearby, setNearby] = useState<Nearby | null>(null);
  useEffect(() => {
    const near = (event: Event) => setNearby((event as CustomEvent<Nearby | null>).detail);
    window.addEventListener("world:near", near);
    return () => window.removeEventListener("world:near", near);
  }, []);
  useEffect(() => { if (panel === "detail" && detail) mission.opened(detail.kind); }, [panel, detail]);
  const found = useStars();
  const { near: nearCar, driving, label: carLabel } = useDriving();
  // Beside the car or inside it, E belongs to the car.
  const [shooting, setShooting] = useState(false);
  const move = useMoveMode();
  const byCar = carChoice ?? !move.fly;
  const flyingNow = move.fly && cameraMode !== "aerial" && !driving;
  const boat = useBoat();
  const nearExhibit = nearCar || driving || boat.near || boat.aboard || shooting || flyingNow ? null : nearby;
  useEffect(() => {
    const key = (event: KeyboardEvent) => {
      if (event.code !== "KeyE" || chord(event) || !nearExhibit || !bridge.current.enabled) return;
      activate(nearExhibit);
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [nearExhibit]);
  useEffect(() => {
    const open = (event: Event) => {
      const next = (event as CustomEvent<WorldPanel>).detail;
      setSettings(null);
      if (next.kind === "guide") { setPanel("places"); return; }
      if (next.kind === "wardrobe") { setPanel(null); shortcuts.current.openWardrobe(); return; }
      if (next.kind === "directory") { setPanel("directory"); return; }
      if (next.kind === "flight") { setCameraMode((mode) => mode === "aerial" ? "third" : "aerial"); return; }
      setDetail(next); setPanel("detail");
    };
    window.addEventListener("world:panel", open);
    return () => window.removeEventListener("world:panel", open);
  }, []);
  useEffect(() => {
    const media = matchMedia("(prefers-reduced-motion: reduce)");
    // Whoever has less motion switched on before the visit chose the world on the plain page; switching it on here leaves it.
    const calm = () => { bridge.current.reducedMotion = media.matches; };
    const motion = () => { setReduced(media.matches); calm(); };
    const visibility = () => setHidden(document.hidden);
    calm(); visibility();
    media.addEventListener("change", motion); document.addEventListener("visibilitychange", visibility);
    return () => { media.removeEventListener("change", motion); document.removeEventListener("visibilitychange", visibility); };
  }, []);

  useEffect(() => {
    bridge.current.enabled = entered && panel === null && !hidden;
    if (!bridge.current.enabled) {
      bridge.current.move = { forward: 0, strafe: 0, turn: 0 };
      bridge.current.inputRevision = (bridge.current.inputRevision ?? 0) + 1;
    }
    window.dispatchEvent(new CustomEvent("world:drive-pause", { detail: { paused: !bridge.current.enabled } }));
  }, [entered, panel, hidden]);
  useEffect(() => {
    const view = (event: KeyboardEvent) => {
      if (event.code !== "KeyV" || event.repeat || chord(event) || !bridge.current.enabled || (event.target as HTMLElement | null)?.closest?.("input,textarea,select")) return;
      // In the car, V switches between the seat and the view from behind; the dash does the switching.
      if (!driveState.active) setCameraMode((mode) => mode === "first" ? "third" : "first");
    };
    window.addEventListener("keydown", view);
    return () => window.removeEventListener("keydown", view);
  }, []);
  useEffect(() => {
    // A window takes the keyboard with it, and hands it back to what opened it.
    if (!panel || panel === "places") return;
    const before = document.activeElement as HTMLElement | null, home = main.current;
    if (!sheet.current?.contains(before)) sheet.current?.focus({ preventScroll: true });
    return () => { (before?.isConnected && before !== document.body ? before : home)?.focus({ preventScroll: true }); };
  }, [panel]);
  useEffect(() => {
    const close = (event: KeyboardEvent) => { if (event.key === "Escape") { setPanel(null); setSettings(null); } };
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, []);

  const [tourStep, setStep] = useState<number | null>(null);
  useEffect(() => {
    if (!entered || shooting) return;
    const key = (event: KeyboardEvent) => {
      if (event.code !== "KeyK" || event.repeat || event.metaKey || event.ctrlKey || event.altKey || !bridge.current.enabled || (event.target as HTMLElement | null)?.closest?.("input,textarea,select")) return;
      setSettings((now) => now ? null : "all");
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [entered, shooting]);
  const modeBefore = useRef<CameraMode>("third");
  const openPhoto = () => {
    if (tourStep !== null) goToStep(null);
    modeBefore.current = cameraMode;
    if (!driving) setCameraMode("third");
    setSettings(null); setShooting(true);
  };
  const [dressing, setDressing] = useState(false);
  const mayDress = !driving && !flyingNow && !boat.aboard;
  // Photo mode with the wardrobe instead of the viewfinder: the character stands still and faces the camera.
  const openWardrobe = () => { if (mayDress) { setDressing(true); openPhoto(); } };
  const refocusCamera = useRef(false);
  const closePhoto = useCallback(() => { refocusCamera.current = true; setShooting(false); setDressing(false); setCameraMode(modeBefore.current); }, []);
  // Actions are only worth doing where the visitor can see them.
  const showSelf = () => { if (tourStep === null) setCameraMode((mode) => mode === "first" ? "third" : mode); };
  const shortcuts = useRef({ openPhoto, showSelf, openWardrobe });
  shortcuts.current = { openPhoto, showSelf, openWardrobe };
  useEffect(() => {
    if (shooting || tourStep !== null) return;
    const key = (event: KeyboardEvent) => {
      if (event.repeat || event.metaKey || event.ctrlKey || event.altKey || !bridge.current.enabled || (event.target as HTMLElement | null)?.closest?.("input,textarea,select")) return;
      if (boat.aboard && event.code !== "KeyP") return;
      if (event.code === "KeyC" && !driving) { callCar(); return; }
      if (event.code === "KeyP") { shortcuts.current.openPhoto(); return; }
      const action = ACTIONS.find((a) => a.code === event.code);
      if (action && !driving) { shortcuts.current.showSelf(); doAction(action.id); }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [shooting, tourStep, driving, boat.aboard]);
  // The tour goes on foot: F does not lift off in the middle of it. Capturing here puts this before the player's own key handler.
  useEffect(() => {
    if (tourStep === null) return;
    const block = (event: KeyboardEvent) => { if (event.code === "KeyF" && !event.metaKey && !event.ctrlKey && !event.altKey) event.stopImmediatePropagation(); };
    window.addEventListener("keydown", block, true);
    return () => window.removeEventListener("keydown", block, true);
  }, [tourStep]);
  const goToStep = (step: number | null) => {
    if (step !== null) { leaveCar(); requestMove({ fly: false, persist: false, note: "Walking: the tour goes on foot" }); }
    setCameraMode(step === null ? "third" : "first");
    setStep(step);
    setTourStep(step);
    setPanel(null); setSettings(null);
    setEntered(true);
    if (step !== null) bridge.current.travel = framedStop(step, isPortrait()).view;
  };
  const goToStepRef = useRef(goToStep);
  goToStepRef.current = goToStep;
  useEffect(() => {
    const start = () => goToStepRef.current(0);
    window.addEventListener("world:tour-start", start);
    return () => window.removeEventListener("world:tour-start", start);
  }, []);

  const goRef = useRef<(to: string) => void>(() => {});
  useEffect(() => {
    const go = (event: Event) => goRef.current((event as CustomEvent<string>).detail);
    window.addEventListener("world:go", go);
    return () => window.removeEventListener("world:go", go);
  }, []);

  if (failed || reduced) return <main className={styles.fallback}><Directory standalone /></main>;

  const travel = (to: string | Place) => {
    leaveCar();
    if (trip.get().mode === "there") trip.clear();
    setStep(null); setTourStep(null);
    setCameraMode((mode) => mode === "aerial" ? "third" : mode);
    bridge.current.travel = typeof to === "string" ? PLACES.find((p) => p.id === to) ?? null : to;
    setEntered(true);
    setPanel(null);
  };

  /** A place picked from the list or the map: the car drives there, unless it is indoors or close by, or the visitor is flying and has not asked for the car. */
  const go = (id: string) => {
    const place = PLACES.find((p) => p.id === id);
    const far = place && Math.hypot(place.position[0] - viewer.x, place.position[1] - viewer.z) > 60;
    if (!byCar || !entered || !far || insideHall(place.position[0], place.position[1], place.floor)) { travel(id); return; }
    setStep(null); setTourStep(null); setPanel(null);
    rideTo(id);
  };
  goRef.current = travel;
  return (
    <main ref={main} tabIndex={-1} className={styles.world} data-touring={tourStep !== null || undefined} data-driving={driving || undefined} data-riding={tripMode === "riding" || undefined} data-photo={shooting || undefined} data-plain={tier === "low" || undefined}
      data-tone={hudTone(skyTime)} style={{ "--accent": theme ? LOOKS[theme].strings[0] : "#ffc97f" } as CSSProperties}>
      <Canvas
        className={styles.canvas} onPointerDown={() => setSettings(null)} shadows="percentage" dpr={1} gl={{ antialias: true, powerPreference: "high-performance" }}
        frameloop={hidden || panel !== null ? "never" : "always"}
        camera={{ fov: 62, near: 0.3, far: 3000, position: [0, 1.7, 60] }}
        onCreated={({ gl }) => gl.domElement.addEventListener("webglcontextlost", () => setFailed(true), { once: true })}
        role="img" aria-label="Interactive 3D island city with Arvind's portfolio mansion"
      >
        <Suspense fallback={null}><Scene touring={tourStep !== null} shooting={shooting} tier={tier} onSlow={() => setAutoTier(stepDown)} cameraMode={cameraMode} time={time} sky={skyTime} season={season} weather={weather} wind={wind} theme={theme} bridge={bridge} entered={entered} onReady={() => setReady(true)} onTicket={() => setPanel("ticket")} /></Suspense>
      </Canvas>

      <Ambience active={entered && panel === null && !hidden} />
      {entered && <header className={styles.hud}>
        <span className={styles.brand}>ARVIND M <small>{profile.role.split(" & ")[0].toUpperCase()} · <time suppressHydrationWarning>{time.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</time></small></span>
        <nav aria-label="World menu">
          <button type="button" onClick={() => goToStep(tourStep === null ? 0 : null)}><NavIcon d={tourStep === null ? "M5 4v16M5 5h12l-3 4 3 4H5" : "M6 6l12 12M18 6L6 18"} />{tourStep === null ? "Tour" : "End tour"}</button>
          <button type="button" aria-expanded={panel === "places"} onClick={() => openPanel(panel === "places" ? null : "places")}><NavIcon d="M12 21s7-6.2 7-11.5a7 7 0 0 0-14 0C5 14.8 12 21 12 21zM12 12a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z" />Places</button>
          <button ref={settingsButton} className={styles.gear} aria-label="Settings" title="Settings (K)" type="button" aria-keyshortcuts="K"
            aria-expanded={!!settings} aria-controls={settings ? "world-settings" : undefined}
            onClick={() => settings ? setSettings(null) : openSettings("all")}><Settings aria-hidden /></button>
        </nav>
      </header>}

      {settings && panel === null && !shooting ? (
        <SettingsPanel key={settings} atControls={settings === "controls"} home={settingsButton} onClose={() => setSettings(null)}
          fly={driving || boat.aboard || tourStep !== null || cameraMode === "aerial" ? null : move.fly} byCar={byCar} setByCar={setByCar}
          camera={cameraMode} setCamera={(mode) => { setCameraMode(mode); setEntered(true); bridge.current.inputRevision = (bridge.current.inputRevision ?? 0) + 1; }}
          quality={qualityChoice} autoTier={autoTier} setQuality={(choice) => { saveQuality(choice); setQualityChoice(choice); }}
          season={seasonChoice} setSeason={setSeasonChoice} weather={weatherChoice} setWeather={setWeatherChoice} live={live}
          theme={themeChoice} today={today} setTheme={chooseTheme} wind={wind} setWind={setWind}>
          <button type="button" onClick={() => openPanel("directory")}>Projects</button>
          <a href={profile.resumeUrl} download>Résumé</a>
          <button type="button" onClick={openContact}>Contact</button>
          <Link href="/">Classic site</Link>
          {mayDress ? <button type="button" onClick={openWardrobe}>Wardrobe</button> : null}
          <button type="button" onClick={() => openPanel("models")}>Models</button>
          <button type="button" onClick={() => openPanel("ticket")}>Art ticket</button>
          <button type="button" onClick={() => openPanel("credits")}>Credits</button>
          {found.length ? <button type="button" onClick={() => { setSettings(null); stars.hint(); }}>Stars {found.length}/{STARS.length}</button> : null}
        </SettingsPanel>
      ) : null}

      {panel === "places" ? (
        <ul className={styles.places}>
          <li><div className={styles.byCar} role="group" aria-label="How to get around the island">
            <button type="button" aria-pressed={byCar} onClick={() => setByCar(true)}>By car</button>
            <button type="button" aria-pressed={!byCar} onClick={() => setByCar(false)}>Straight there</button>
          </div></li>
          <li><h3>Featured projects</h3></li>
          {BEST_WORK.map((project) => <li key={project.slug}><button type="button" onClick={() => openDetail({ kind: "project", slug: project.slug })}>{project.title}</button></li>)}
          {PLACE_GROUPS.map(({ title, places }) => (
            <li key={title}><details>
              <summary>{title}</summary>
              {places.map((place) => <button key={place.id} type="button" title={place.description} onClick={() => go(place.id)}>{place.label}</button>)}
            </details></li>
          ))}
        </ul>
      ) : null}

      {panel && panel !== "places" ? (
        <div className={styles.overlay} onClick={() => setPanel(null)}>
          <div ref={sheet} tabIndex={-1} className={styles.sheet} role="dialog" aria-modal="true" aria-label={panel === "detail" && detail ? detailName(detail) : PANEL_NAMES[panel]} onClick={(event) => event.stopPropagation()}>
            <button type="button" className={styles.close} onClick={() => setPanel(null)} aria-label="Close">✕</button>
            {panel === "directory" ? <Directory /> : null}
            {panel === "credits" ? <Credits /> : null}
            {panel === "ticket" ? <Ticket onTravel={() => travel("entrance")} /> : null}
            {panel === "models" ? <ModelLibrary onTravel={travel} onClose={() => setPanel(null)} /> : null}
            {panel === "detail" && detail ? <DetailPanel detail={detail} /> : null}
          </div>
        </div>
      ) : null}

      {!entered && panel === null ? <Loading ready={ready} onEnter={() => setEntered(true)} onSkip={() => { setEntered(true); setPanel("directory"); }} onContact={() => { setEntered(true); openContact(); }} onTour={() => goToStep(0)} /> : null}

      {entered && tourStep !== null && panel === null ? (
        <section className={styles.tour} aria-live="polite" aria-label="Guided tour">
          <small>ARIA · STOP {tourStep + 1} OF {TOUR.length}</small>
          <h2>{TOUR[tourStep].title}</h2>
          <details key={tourStep}><summary>About this stop</summary><p>{TOUR[tourStep].text}</p></details>
          <div>
            {tourStep > 0 && <button type="button" className={styles.ghost} onClick={() => goToStep(tourStep - 1)}>Back</button>}
            {TOUR[tourStep].panel ? <button type="button" className={styles.ghost} onClick={() => { setDetail(TOUR[tourStep].panel!); setPanel("detail"); }}>Open details</button> : null}
            {tourStep < TOUR.length - 1
              ? <button type="button" onClick={() => goToStep(tourStep + 1)}>Next stop →</button>
              : <button type="button" onClick={() => goToStep(null)}>Finish tour</button>}
          </div>
        </section>
      ) : null}

      {entered && flyingNow && nearby && !nearCar && panel === null && !shooting && tourStep === null ? <div className={styles.landHint} role="status"><kbd>F</kbd>to land</div> : null}
      {entered && cameraMode !== "aerial" && panel === null && !driving && !shooting ? <FlyToggle fly={move.fly} note={move.note} /> : null}
      {entered && flyingNow && panel === null && !shooting ? <FlyButtons bridge={bridge} /> : null}
      {entered && !flyingNow && !driving && !boat.aboard && panel === null && !shooting ? <JumpButton /> : null}
      {entered && nearCar && !driving && !flyingNow && panel === null ? (
        <button type="button" className={styles.prompt} onClick={() => window.dispatchEvent(new CustomEvent(DRIVE_TOGGLE_EVENT))}><kbd>E</kbd>{carLabel}</button>
      ) : null}
      {entered && (boat.near || boat.aboard) && !driving && !flyingNow && !shooting && panel === null && tourStep === null ? (
        <button type="button" className={styles.prompt} disabled={boat.aboard && !boat.slow} onClick={() => window.dispatchEvent(new CustomEvent(BOAT_TOGGLE))}>
          <kbd>E</kbd>{!boat.aboard ? "Take the motorboat" : !boat.slow ? "Slow down to get out" : boat.to === "pier" ? "Step onto the pier" : boat.to === "beach" ? "Wade ashore" : "Jump into the sea"}
        </button>
      ) : null}
      {entered && driving && panel === null ? <DriveHud /> : null}
      {entered && stats && !shooting ? <FrameStats /> : null}
      {entered && tourStep === null && !driving && screenText.visitors && !settings ? <div className={styles.visitorSlot}><VisitorCounter hidden={shooting || panel !== null} /></div> : null}
      {entered ? <WorldCursor /> : null}

      {entered && nearExhibit && panel === null && !(tourStep !== null && TOUR[tourStep].panel) ? (
        <button type="button" className={`${styles.prompt} ${tourStep !== null ? styles.promptHigh : ""}`} onClick={() => activate(nearExhibit)}>
          <kbd>E</kbd>{cameraMode === "aerial" && nearExhibit.panel?.kind === "flight" ? "Back to the ground" : nearExhibit.label}
        </button>
      ) : null}

      {entered && panel === null && tourStep === null && tripMode !== "off" ? <TripCard /> : null}
      {entered && panel === null && tourStep === null && tripMode === "off" && !shooting && !settings ? <MissionHud onTravel={travel} onProjects={() => openPanel("directory")} /> : null}

      {entered && panel === null && tourStep === null && !driving && !boat.aboard && !shooting && !settings ? <ActionBar onPhoto={openPhoto} onDress={mayDress ? openWardrobe : null} onAct={showSelf} refocus={refocusCamera} /> : null}
      {entered && shooting && dressing && panel === null ? <WardrobePanel onClose={closePhoto} /> : null}
      {entered && shooting && !dressing && panel === null ? <PhotoMode driving={driving} onClose={closePhoto} /> : null}

      {entered ? <SecretToast active={panel === null && tourStep === null} /> : null}
      {entered && panel === null && tourStep === null && !shooting ? <AriaCard quiet={!!settings} /> : null}
      {entered && panel === null && !driving ? <RoomLabel /> : null}
      {entered && panel === null ? <MiniMap onTravel={go} /> : null}

      {entered && screenText.hints && !settings && !panel && tourStep === null && !shooting && (
        <footer className={styles.footer}>
          <span><button type="button" title={HINTS[tripMode === "riding" ? "ride" : driving ? "drive" : boat.aboard ? "boat" : flyingNow ? "fly" : "walk"]} onClick={() => openSettings("controls")}>Controls</button></span>
        </footer>
      )}
      {entered && panel === null && !driving && !shooting ? <Joystick bridge={bridge} /> : null}
    </main>
  );
}
