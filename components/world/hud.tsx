"use client";

import { chord } from "./chord";
import { BOAT_EVENT } from "./afloat";
import { CAR_SIGNAL_EVENT } from "./car-events";
import { useFrame, useThree } from "@react-three/fiber";
import { type MouseEvent, type PointerEvent, type RefObject, useEffect, useRef, useState } from "react";
import { AVENUE, HALL, insideHall, ISLAND_RADIUS, MAKER_STREET, MANSION_ROOMS, MEDIAN, PIER, PLACES, POND, RING, U_TURNS } from "./layout";
import { FLOOR_NAMES, type Whereabouts, whereabouts } from "./mansion-guide";
import { floorY, STOREY } from "./mansion-rooms";
import { DRIVE_EVENT, driveState } from "./drive-state";
import { CAR_SKIP_EVENT, CAR_WHEEL_EVENT, trip, tripProgress, useTrip } from "./car-trip";
import { COAST, coastLine } from "./coast-road";
import { HILL_ROAD, HILL_ROAD_WIDTH } from "./hill-road";
import { HILLTOPS, SUMMIT, TRAIL } from "./hills";
import { draws } from "./draw-budget";
import { aria, waypoint } from "./mission";
import { playerState } from "./player-state";
import { ride } from "./ride";
import { HOUSES, LANES } from "./quarter";
import type { PlayerBridge } from "./player";
import { DRIVE_PROMPT_EVENT, DRIVE_TOGGLE_EVENT, driveInput } from "./traffic-drive-physics";
import { setSound, useSound } from "./sound";
import { town } from "./townsfolk-view";
import styles from "./world.module.css";

/** Where the visitor is and which way they look, written by the canvas and read by the map. */
export const viewer = { x: 0, z: 88, yaw: 0 };

export function ViewerProbe() {
  const get = useThree((state) => state.get);
  useEffect(() => {
    // Lets the profiling and checking scripts read the scene: always in development, and in a production build when the address says ?probe.
    if (process.env.NODE_ENV !== "production" || new URLSearchParams(window.location.search).has("probe")) (window as unknown as { __world?: unknown }).__world = Object.assign(() => get(), { player: playerState, drive: driveState, ride, aria, town, draws });
  }, [get]);
  useFrame(({ camera }) => {
    const m = camera.matrixWorld.elements;
    viewer.x = driveState.active ? driveState.x : playerState.x;
    viewer.z = driveState.active ? driveState.z : playerState.z;
    viewer.yaw = Math.atan2(m[8], m[10]);
  });
  return null;
}

/** One thumb walks and turns: up and down to walk, sideways to turn. */
export function Joystick({ bridge }: { bridge: RefObject<PlayerBridge> }) {
  const knob = useRef<HTMLSpanElement>(null);
  const move = (event: PointerEvent<HTMLDivElement>) => {
    if (!event.currentTarget.hasPointerCapture(event.pointerId) || !bridge.current.enabled) return;
    const box = event.currentTarget.getBoundingClientRect();
    const reach = box.width / 2 - (knob.current?.offsetWidth ?? 52) / 2;
    let x = event.clientX - box.left - box.width / 2;
    let y = event.clientY - box.top - box.height / 2;
    const length = Math.hypot(x, y);
    if (length > reach) { x *= reach / length; y *= reach / length; }
    if (knob.current) knob.current.style.transform = `translate(${x}px, ${y}px)`;
    // A small dead zone, then a gentle curve so slow movements stay precise.
    const shape = (value: number) => { const v = value / reach; return Math.abs(v) < .14 ? 0 : v * Math.abs(v); };
    bridge.current.move = { forward: -shape(y), strafe: 0, turn: -shape(x) };
  };
  const release = () => {
    bridge.current.move = { forward: 0, strafe: 0, turn: 0 };
    if (knob.current) knob.current.style.transform = "";
  };
  return (
    <div className={styles.joystick} role="application" aria-label="Movement joystick: drag up to walk, sideways to turn"
      onPointerDown={(event) => { event.currentTarget.setPointerCapture(event.pointerId); move(event); }}
      onPointerMove={move} onPointerUp={release} onPointerCancel={release} onLostPointerCapture={release}>
      <span ref={knob} />
    </div>
  );
}

const SCALE = 100 / (ISLAND_RADIUS + 70);
const at = (value: number) => value * SCALE;
const COAST_LINE = coastLine(4).map(([x, z]) => `${at(x).toFixed(1)},${at(z).toFixed(1)}`).join(" ");
/** Map windows in world metres: the island, or one storey of the mansion. */
const ISLAND = { x: 0, z: 0, halfX: ISLAND_RADIUS + 70, halfZ: ISLAND_RADIUS + 70 };
const PLAN = { x: 0, z: (HALL.minZ + HALL.maxZ) / 2, halfX: 52, halfZ: 27 };
const indoors = ({ position: [x, z], floor }: (typeof PLACES)[number]) => insideHall(x, z, floor);

/** Names written on the large island map, and the side of the dot they stand on. Rooms are named by the floor plan. */
const MAP_NAMES: Record<string, [name: string, side: "left" | "right" | "above" | "below" | "upper-left"]> = {
  entrance: ["Mansion", "right"], projects: ["Project Avenue", "upper-left"], makers: ["Maker Street", "right"], skills: ["Skills Garden", "above"],
  journey: ["Journey Walk", "left"], contact: ["Contact Pier", "right"], observatory: ["Observatory", "right"], lighthouse: ["Lighthouse", "right"],
  quarter: ["Lantern Quarter", "left"], aviation: ["Aircraft", "right"], pavilion: ["Pavilion", "right"], park: ["Pond park", "left"], sculpture: ["Sculptures", "below"], city: ["City", "below"],
  architecture: ["Architecture", "right"], coast: ["Coast", "left"],
};

/** The room the visitor is standing in, or null outdoors. */
function useRoom() {
  const [room, setRoom] = useState<Whereabouts | null>(null);
  useEffect(() => {
    const check = () => {
      const next = driveState.active ? null : whereabouts(playerState.x, playerState.y, playerState.z);
      setRoom((now) => (now?.id === next?.id && now?.floor === next?.floor ? now : next));
    };
    check();
    const timer = window.setInterval(check, 200);
    return () => window.clearInterval(timer);
  }, []);
  return room;
}

/** Name of the current room, its floor and what it holds. */
export function RoomLabel() {
  const room = useRoom();
  return (
    <div className={styles.roomLabel} role="status" hidden={!room}>
      {room ? <p key={`${room.id}${room.floor}`}><small>{FLOOR_NAMES[room.floor]}</small><strong>{room.name}</strong>{room.summary ? <span>{room.summary}</span> : null}</p> : null}
    </div>
  );
}

/** Colours of the moving marks, shared by the map and its legend. */
const MARKS = { you: "#c4492f", stop: "#ffc247", aria: "#1f8a7d", way: "#2f6df0" };

/** The hill road on the map, from the middle of the ring road up to the car park. */
const HILL_LINE = [{ x: HILL_ROAD[0].x, z: -RING.halfDepth }, ...HILL_ROAD.filter((_, i) => i % 3 === 0 || i === HILL_ROAD.length - 1)].map((p) => `${at(p.x).toFixed(1)},${at(p.z).toFixed(1)}`).join(" ");
/** Where a car can turn back through the divider: the sign drivers know, about 14 units across. */
const UTurnMark = () => <><rect x="-7" y="-7" width="14" height="14" rx="3.5" fill="#1d5fae" stroke="#fff" strokeWidth="1.2" /><path d="M-3 4.6 V-.8 a2.9 2.9 0 0 1 5.8 0 V1.4" fill="none" stroke="#fff" strokeWidth="1.9" /><path d="M-.2 .8 H5.8 L2.8 4.8 Z" fill="#fff" /></>;

/** What the marks on the large map mean. It sits under the map, so it never covers a place. */
function MapLegend() {
  const riding = useTrip().route !== null;
  return (
    <ul className={styles.mapLegend} aria-label="What the map shows">
      <li><svg viewBox="-9 -9 18 18" aria-hidden="true"><path d="M0 -8 L5.5 6 L0 3 L-5.5 6 Z" fill={MARKS.you} stroke="#fff" strokeWidth="1.2" /></svg>You</li>
      <li><svg viewBox="-9 -9 18 18" aria-hidden="true"><circle r="7" fill="#fff" /><circle r="5" fill="#17232b" /></svg>Place: choose it to go there</li>
      <li><svg viewBox="-9 -9 18 18" aria-hidden="true"><circle r="6.5" fill={MARKS.stop} stroke="#17232b" strokeWidth="1.8" /></svg>{riding ? "Where the car is going" : "Next stop"}</li>
      <li><svg viewBox="-9 -9 18 18" aria-hidden="true"><circle r="5.5" fill={MARKS.aria} stroke="#fff" strokeWidth="1.8" /></svg>ARIA, your guide</li>
      <li><svg viewBox="-9 -9 18 18" aria-hidden="true"><UTurnMark /></svg>U-turn through the divider</li>
      {riding ? <li><svg viewBox="-9 -9 18 18" aria-hidden="true"><path d="M-7 0 H7" stroke={MARKS.way} strokeWidth="4" strokeLinecap="round" /></svg>Route</li> : null}
    </ul>
  );
}

/** North-up map: the island outdoors, the current storey indoors. Every place doubles as quick travel. */
export function MiniMap({ onTravel }: { onTravel: (place: string) => void }) {
  const [large, setLarge] = useState(false);
  /** Storey the visitor is on, or null outdoors. */
  const [storey, setStorey] = useState<number | null>(null);
  const here = useRoom()?.id;
  const marker = useRef<SVGGElement>(null), goal = useRef<SVGCircleElement>(null), host = useRef<SVGCircleElement>(null), way = useRef<SVGPolylineElement>(null), walk = useRef<SVGLineElement>(null);
  const size = storey === null ? 1 : PLAN.halfX / ISLAND.halfX;
  useEffect(() => {
    const timer = window.setInterval(() => {
      marker.current?.setAttribute("transform", `translate(${at(viewer.x)} ${at(viewer.z)}) rotate(${-viewer.yaw * 180 / Math.PI}) scale(${size})`);
      // The car's destination, or else the next step of the mission.
      const { goal: end, route, mode } = trip.get(), target = end ?? (waypoint.on ? waypoint : null);
      if (goal.current) {
        goal.current.style.display = target ? "" : "none";
        if (target) { goal.current.setAttribute("cx", String(at(target.x))); goal.current.setAttribute("cy", String(at(target.z))); }
      }
      // ARIA, when she is on the plan that is shown and not right beside the visitor.
      const near = Math.hypot(aria.x - viewer.x, aria.z - viewer.z) < 4, away = Math.abs(aria.y - playerState.y) > 2.5;
      host.current?.setAttribute("cx", String(at(aria.x))); host.current?.setAttribute("cy", String(at(aria.z)));
      if (host.current) host.current.style.display = near || away ? "none" : "";
      if (way.current) {
        let line = "";
        if (route) for (let i = Math.round(tripProgress.at); i < route.n; i += 4) line += `${at(route.x[i]).toFixed(1)},${at(route.z[i]).toFixed(1)} `;
        const x = route ? route.x[route.n-1] : viewer.x, z = route ? route.z[route.n-1] : viewer.z;
        if (route) line += `${at(x)},${at(z)}`;
        way.current.setAttribute("points", line);
        if (walk.current) {
          const show = end && (mode === "riding" || mode === "there");
          walk.current.style.display = show ? "" : "none";
          if (show && end) {
            walk.current.setAttribute("x1", String(at(x)));
            walk.current.setAttribute("y1", String(at(z)));
            walk.current.setAttribute("x2", String(at(end.x)));
            walk.current.setAttribute("y2", String(at(end.z)));
          }
        }
      }
      const inside = !driveState.active && insideHall(viewer.x, viewer.z, playerState.y);
      setStorey(inside ? Math.max(0, Math.round((playerState.y - floorY(0)) / STOREY)) : null);
    }, 100);
    return () => window.clearInterval(timer);
  }, [size]);
  useEffect(() => {
    const key = (event: KeyboardEvent) => {
      if ((event.target as HTMLElement | null)?.closest?.("input,textarea,select")) return;
      if (event.code === "KeyM" && !chord(event)) setLarge((value) => !value);
      if (event.key === "Escape") setLarge(false);
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);
  const view = storey === null ? ISLAND : PLAN;
  const rooms = storey === null ? [] : MANSION_ROOMS.filter((room) => room.floor === storey);
  const places = PLACES.filter((place) => storey === null ? !indoors(place) : indoors(place) && Math.abs((place.floor ?? 0) - floorY(storey)) < 1);
  const go = (id: string) => { setLarge(false); onTravel(id); };
  // Places can sit close together, so a tap anywhere goes to the nearest one.
  const tap = (event: MouseEvent<HTMLDivElement>) => {
    if (!large || !places.length || (event.target as Element).closest("ul")) return;
    const box = event.currentTarget.getBoundingClientRect();
    const x = view.x + ((event.clientX - box.left) / box.width * 2 - 1) * view.halfX;
    const z = view.z + ((event.clientY - box.top) / box.height * 2 - 1) * view.halfZ;
    const gap = (place: (typeof places)[number]) => Math.hypot(place.position[0] - x, place.position[1] - z);
    const nearest = places.reduce((best, place) => gap(place) < gap(best) ? place : best);
    if (gap(nearest) < view.halfX * .13) go(nearest.id);
  };
  const left = (x: number) => `${50 + (x - view.x) / view.halfX * 50}%`;
  const top = (z: number) => `${50 + (z - view.z) / view.halfZ * 50}%`;
  return (
    <div className={`${styles.map} ${large ? styles.mapLarge : ""} ${storey === null ? "" : styles.mapIndoor}`} onClick={tap}>
      <svg viewBox={`${at(view.x - view.halfX)} ${at(view.z - view.halfZ)} ${at(view.halfX * 2)} ${at(view.halfZ * 2)}`} aria-hidden="true">
        <circle r={at(ISLAND_RADIUS + 26)} fill="#e6d3a4" />
        <circle r={at(ISLAND_RADIUS)} fill="#a9c48a" />
        {[SUMMIT, ...HILLTOPS].map((hill, i) => <circle key={i} cx={at(hill.x)} cy={at(hill.z)} r={at(i ? 34 : 46)} fill="#8fae72" />)}
        <polyline points={TRAIL.filter((_, i) => i % 6 === 0).map((p) => `${at(p.x).toFixed(1)},${at(p.z).toFixed(1)}`).join(" ")} fill="none" stroke="#e9dcc0" strokeWidth={at(4)} strokeLinecap="round" />
        <circle cx={at(POND.x)} cy={at(POND.z)} r={at(POND.radius)} fill="#5fa9bd" />
        <polygon points={COAST_LINE} fill="none" stroke="#5a6268" strokeWidth={at(COAST.width)} />
        <rect x={at(-RING.halfWidth)} y={at(-RING.halfDepth)} width={at(RING.halfWidth * 2)} height={at(RING.halfDepth * 2)} rx={at(RING.corner)} fill="none" stroke="#5a6268" strokeWidth={at(RING.roadWidth)} />
        <polyline points={HILL_LINE} fill="none" stroke="#5a6268" strokeWidth={at(HILL_ROAD_WIDTH)} strokeLinejoin="round" />
        <rect x={at(-RING.halfWidth)} y={at(-RING.halfDepth)} width={at(RING.halfWidth * 2)} height={at(RING.halfDepth * 2)} rx={at(RING.corner)} fill="none" stroke="#a9c48a" strokeWidth={at(MEDIAN.half * 2)} />
        {[{ x: 0, z: RING.halfDepth, half: MEDIAN.gap }, ...U_TURNS].map((u) => <circle key={`${u.x},${u.z}`} cx={at(u.x)} cy={at(u.z)} r={at(u.half)} fill="#5a6268" />)}
        <line x1="0" x2="0" y1={at(AVENUE.from)} y2={at(AVENUE.to)} stroke="#5a6268" strokeWidth={at(AVENUE.width)} />
        <line x1={at(MAKER_STREET.from)} x2={at(MAKER_STREET.square.x)} y1={at(MAKER_STREET.z)} y2={at(MAKER_STREET.z)} stroke="#e9dcc0" strokeWidth={at(MAKER_STREET.halfWidth * 2)} strokeLinecap="round" />
        {LANES.map((l) => <rect key={l.id} x={at(l.minX)} y={at(l.minZ)} width={at(l.maxX - l.minX)} height={at(l.maxZ - l.minZ)} fill="#e9dcc0" />)}
        {HOUSES.map((h) => <rect key={h.id} x={at(h.minX)} y={at(h.minZ)} width={at(h.maxX - h.minX)} height={at(h.maxZ - h.minZ)} fill={h.room ? "#f0c274" : "#c08d6d"} />)}
        <line x1="0" x2="0" y1={at(PIER.from)} y2={at(PIER.to)} stroke="#a77b52" strokeWidth={at(PIER.width)} />
        <rect x={at(HALL.minX)} y={at(HALL.minZ)} width={at(HALL.maxX - HALL.minX)} height={at(HALL.maxZ - HALL.minZ)} fill="#fffaf0" stroke="#c9973f" strokeWidth={size} />
        {rooms.map(({ id, bounds: [x0, z0, x1, z1] }) => <rect key={id} x={at(x0)} y={at(z0)} width={at(x1 - x0)} height={at(z1 - z0)} fill={id === here ? "#f2cf85" : "#fffaf0"} stroke="#a88a4e" strokeWidth={at(.35)} />)}
        {storey === null ? U_TURNS.map((u) => <g key={u.id} transform={`translate(${at(u.x)} ${at(u.z)}) scale(${large ? .8 : 1.1})`}><UTurnMark /></g>) : null}
        <line ref={walk} stroke={MARKS.way} strokeWidth={2 * size} strokeDasharray={3 * size} />
        <polyline ref={way} fill="none" stroke={MARKS.way} strokeWidth={2.6 * size} strokeLinecap="round" strokeLinejoin="round" />
        <circle ref={goal} r={5.5 * size} fill={MARKS.stop} stroke="#17232b" strokeWidth={1.4 * size} />
        <circle ref={host} r={3.6 * size} fill={MARKS.aria} stroke="#fff" strokeWidth={1.2 * size} />
        <g ref={marker}><path d="M0 -8 L5.5 6 L0 3 L-5.5 6 Z" fill={MARKS.you} stroke="#fff" strokeWidth="1.2" /></g>
      </svg>
      {large && storey !== null ? <strong className={styles.mapTitle}>{FLOOR_NAMES[storey]}</strong> : null}
      {large ? rooms.map(({ id, name, bounds: [x0, z0, x1] }) => (
        <span key={id} className={styles.mapRoom} style={{ left: left((x0 + x1) / 2), top: top(z0), width: `${(x1 - x0) / view.halfX * 50}%` }}>{name}</span>
      )) : null}
      {large ? places.map((place) => (
        <button key={place.id} type="button" className={styles.mapPlace} title={place.label} aria-label={`Go to ${place.label}`}
          style={{ left: left(place.position[0]), top: top(place.position[1]) }}
          onClick={(event) => { if (event.detail === 0) { event.stopPropagation(); go(place.id); } }}>
          {MAP_NAMES[place.id] ? <span data-side={MAP_NAMES[place.id][1]}>{MAP_NAMES[place.id][0]}</span> : null}
        </button>
      )) : null}
      {large ? <MapLegend /> : null}
      <button type="button" className={large ? styles.mapClose : styles.mapOpen} aria-expanded={large} aria-label={large ? "Close map" : "Open map"} onClick={(event) => { event.stopPropagation(); setLarge(!large); }}>{large ? "✕" : <span>M</span>}</button>
    </div>
  );
}

/** Leave the car at any speed, for quick travel and the tour. Does nothing on foot. */
export const leaveCar = () => {
  if (driveState.active) window.dispatchEvent(new CustomEvent(DRIVE_TOGGLE_EVENT, { detail: { force: true } }));
};

/** Whether the visitor is beside the car or driving it. */
export function useDriving() {
  const [state, setState] = useState({ near: false, driving: false, label: "Drive the car" });
  useEffect(() => {
    const prompt = (event: Event) => {
      const { near, driving, label } = (event as CustomEvent<{ near: boolean; driving: boolean; label?: string }>).detail;
      // The car says which one it is ("Drive the Saloon"); the last name stays while the prompt fades.
      setState((current) => ({ near, driving, label: label || current.label }));
    };
    const drive = (event: Event) => {
      const { active } = (event as CustomEvent<{ active: boolean }>).detail;
      setState((current) => ({ ...current, near: active ? false : current.near, driving: active }));
    };
    window.addEventListener(DRIVE_PROMPT_EVENT, prompt);
    window.addEventListener(DRIVE_EVENT, drive);
    return () => {
      window.removeEventListener(DRIVE_PROMPT_EVENT, prompt);
      window.removeEventListener(DRIVE_EVENT, drive);
    };
  }, []);
  return state;
}

/** The motorboat: beside it, in it, and where one would get out just now. */
export function useBoat() {
  const [state, setState] = useState<{ near: boolean; aboard: boolean; slow: boolean; to: "" | "pier" | "beach" | "water" }>({ near: false, aboard: false, slow: true, to: "" });
  useEffect(() => {
    const change = (event: Event) => setState((event as CustomEvent<typeof state>).detail);
    window.addEventListener(BOAT_EVENT, change);
    return () => window.removeEventListener(BOAT_EVENT, change);
  }, []);
  return state;
}

const DIAL = 2 * Math.PI * 42 * .75;

/** Speed, exit, sound and, on touch screens, steering and pedals. */
export function DriveHud() {
  const riding = useTrip().mode === "riding";
  const [seat, setSeat] = useState(driveState.seat);
  const view = () => { driveState.seat = !driveState.seat; setSeat(driveState.seat); };
  useEffect(() => {
    const key = (event: KeyboardEvent) => {
      if (event.code !== "KeyV" || event.repeat || chord(event) || (event.target as HTMLElement | null)?.closest?.("input,textarea,select")) return;
      driveState.seat = !driveState.seat; setSeat(driveState.seat);
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);
  const speed = useRef<HTMLElement>(null);
  const arc = useRef<SVGCircleElement>(null);
  const [slow, setSlow] = useState(true);
  const [signal, setSignal] = useState<-1 | 0 | 1>(0);
  const lever = (side: -1 | 1) => () => window.dispatchEvent(new CustomEvent(CAR_SIGNAL_EVENT, { detail: side }));
  const sound = useSound();
  useEffect(() => {
    const timer = window.setInterval(() => {
      const kmh = Math.round(driveState.speed * 3.6);
      if (speed.current) speed.current.textContent = String(kmh);
      arc.current?.setAttribute("stroke-dasharray", `${Math.min(1, kmh / 105) * DIAL} 999`);
      setSlow(driveState.speed <= 3); setSignal(driveState.signal);
    }, 80);
    return () => {
      window.clearInterval(timer);
      driveInput.throttle = 0; driveInput.steer = 0; driveInput.handbrake = false;
    };
  }, []);
  const hold = (press: () => void, release: () => void) => ({
    onPointerDown: (event: PointerEvent<HTMLButtonElement>) => { event.currentTarget.setPointerCapture(event.pointerId); press(); },
    onPointerUp: release, onPointerCancel: release, onLostPointerCapture: release,
    onContextMenu: (event: MouseEvent) => event.preventDefault(),
  });
  const steer = (event: PointerEvent<HTMLDivElement>) => {
    if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;
    const box = event.currentTarget.getBoundingClientRect();
    const value = Math.max(-1, Math.min(1, (event.clientX - box.left - box.width / 2) / (box.width / 2 - 26)));
    driveInput.steer = Math.abs(value) < .08 ? 0 : value;
    event.currentTarget.style.setProperty("--steer", String(value));
  };
  const straighten = (event: PointerEvent<HTMLDivElement>) => {
    driveInput.steer = 0;
    event.currentTarget.style.setProperty("--steer", "0");
  };
  return (
    <>
      <section className={styles.dash} aria-label="Car">
        <div className={styles.dial}>
          <svg viewBox="0 0 100 100" aria-hidden="true">
            <circle cx="50" cy="50" r="42" strokeDasharray={`${DIAL} 999`} />
            <circle ref={arc} cx="50" cy="50" r="42" strokeDasharray="0 999" />
          </svg>
          <b ref={speed}>0</b><small>km/h</small>
        </div>
        <div className={styles.signals} role="group" aria-label="Indicators">
          <button type="button" disabled={riding} aria-pressed={signal === -1} aria-label="Left indicator" title="Left indicator (Z)" onClick={lever(-1)}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M11 4 3 12l8 8v-5h10V9H11z" /></svg><kbd>Z</kbd></button>
          <button type="button" disabled={riding} aria-pressed={signal === 1} aria-label="Right indicator" title="Right indicator (X)" onClick={lever(1)}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m13 4 8 8-8 8v-5H3V9h10z" /></svg><kbd>X</kbd></button>
        </div>
        <div className={styles.dashActions}>
          {riding ? <>
            <button type="button" onClick={() => window.dispatchEvent(new CustomEvent(CAR_SKIP_EVENT))}>Skip the ride</button>
            <button type="button" onClick={() => window.dispatchEvent(new CustomEvent(CAR_WHEEL_EVENT))}>Take the wheel</button>
          </> : <button type="button" disabled={!slow} onClick={() => window.dispatchEvent(new CustomEvent(DRIVE_TOGGLE_EVENT))}><kbd>E</kbd>{slow ? "Get out" : "Slow down to get out"}</button>}
          <button type="button" aria-pressed={seat} onClick={view}><kbd>V</kbd>{seat ? "Rear view" : "Seat view"}</button>
          <button type="button" aria-pressed={sound} onClick={() => setSound(!sound)}>{sound ? "Sound on" : "Sound off"}</button>
          <p className={styles.pointerHint}>Lost the pointer? Move the mouse: the ring marks it. <kbd>E</kbd> gets out, <kbd>Esc</kbd> closes anything open.</p>
        </div>
      </section>
      {riding ? null : <><div className={styles.wheel} role="application" aria-label="Steering: drag left or right"
        onPointerDown={(event) => { event.currentTarget.setPointerCapture(event.pointerId); steer(event); }}
        onPointerMove={steer} onPointerUp={straighten} onPointerCancel={straighten} onLostPointerCapture={straighten}><span /></div>
      <div className={styles.pedals}>
        <button type="button" {...hold(() => { driveInput.handbrake = true; }, () => { driveInput.handbrake = false; })}>Drift</button>
        <button type="button" {...hold(() => { driveInput.throttle = -1; }, () => { driveInput.throttle = 0; })}>Brake</button>
        <button type="button" className={styles.gas} {...hold(() => { driveInput.throttle = 1; }, () => { driveInput.throttle = 0; })}>Gas</button>
      </div></>}
    </>
  );
}
