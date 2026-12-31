"use client";

import { useFrame, useThree } from "@react-three/fiber";
import { Suspense, useEffect, useRef, useState } from "react";
import { MathUtils, type PerspectiveCamera, Plane, Raycaster, Vector2, Vector3, type Group, type Mesh } from "three";
import { OrbitControls } from "@react-three/drei";
import { chord, SHIFT_DOWN, syncHeld } from "./chord";
import { BOAT, boat, BOAT_EVENT, BOAT_TOGGLE, getOut, mustSwim, stepBoat, stepSwim, swim, SWIM, SWIM_Y } from "./afloat";
import { ride as waves } from "./boat-view";
import { Swimmer } from "./swimmer";
import { aria } from "./mission";
import { inView } from "./mansion-sight";
import { cameraBlocked } from "./camera-walls";
import { Patch } from "./contact-shadow";
import { currentCar, inParkedCar, outsideCar } from "./beauty-car-clearance";
import { exitView } from "./car-walk";
import { AutoMove } from "./auto-move";
import { driveState } from "./drive-state";
import { FLY, type Glide, glideAt, glideSeconds, landingSpot, loadMove, MOVE_EVENT, MOVE_REQUEST, type MoveMode, type MoveRequest, newFly, saveMove, smooth, stepFly, takeOffSpot, vantageSpot } from "./fly";
import { blockedAt, type Flight, flightAt, flying, planFlight, restingCamera, type View, viewTrack } from "./fly-in";
import { giveWay, hero, photo, relax, standSpot, zoomPhoto } from "./hero-actions";
import { EYE_HEIGHT, PLACES, type Place, groundHeight, insideHall, resolvePosition, SEA_LEVEL, SEA_REACH, soleHeight, vaultAhead } from "./layout";
import { ROOF } from "./mansion-derive";
import { movementDelta } from "./motion";
import { HERO_ID } from "./people-assets";
import { Human, type HumanControl, newControl } from "./people-human";
import { type Env, MOVE, castArm, clearPivot, shoulderRoom, damp, dampAngle, newBody, stepBody } from "./people-player";
import { playerState } from "./player-state";
import { isPhone } from "./quality";
import { lensFor } from "./view-cone";
import { pointAhead, ZOOM, zoomPush, zoomStep, zoomTurn } from "./zoom-point";

export type CameraMode = "first" | "third" | "aerial";

export type MoveInput = { forward: number; strafe: number; turn: number };
/** Shared between the HUD (touch pad, quick travel) and the in-canvas player. */
export type PlayerBridge = { move: MoveInput; travel: Place | null; enabled: boolean; reducedMotion?: boolean; inputRevision?: number; /** Up (1) or down (-1) from the phone buttons while flying. */ lift?: number };

const KEYS: Record<string, keyof MoveInput | "run" | "jump"> = {
  KeyW: "forward", ArrowUp: "forward", KeyS: "forward", ArrowDown: "forward",
  KeyA: "strafe", KeyD: "strafe", ArrowLeft: "turn", ArrowRight: "turn",
  ShiftLeft: "run", ShiftRight: "run", Space: "jump",
};
const SIGN: Record<string, number> = { KeyW: 1, ArrowUp: 1, KeyS: -1, ArrowDown: -1, KeyA: -1, KeyD: 1, ArrowLeft: 1, ArrowRight: -1 };
const env: Env = { ground: groundHeight, resolve: (x, z, radius, previous, _reach, feet) => outsideCar(resolvePosition(x, z, radius, previous, SEA_REACH, feet), radius, previous), vault: vaultAhead, indoor: insideHall, blocked: (x, y, z, radius, floor) => cameraBlocked(x, y, z, radius, floor) || inParkedCar(x, y, z, radius) };
/** Someone sitting is inside the bench's collision box, so the camera must look past it. */
const seatedEnv: Env = { ...env, blocked: (x, y, z, radius, floor) => !(hero.seat && Math.hypot(x - hero.seat.x, z - hero.seat.z) < 2.4) && cameraBlocked(x, y, z, radius, floor) };

/** Third-person spring arm. */
const ARM = { pivot: 1.55, shoulder: .35, outdoor: 5, indoor: 3, min: 2.2, max: 7, radius: .28, margin: .2, fov: 57, sprintFov: 62, pitchLo: -35 * Math.PI / 180, pitchHi: 55 * Math.PI / 180 };
/** Photo mode sees further up and down, and looks at the chest instead of over the shoulder. */
const PHOTO = { pivot: 1.32, fov: 42, pitchLo: -1.1, pitchHi: .75 };
const ground = new Plane(new Vector3(0, 1, 0), 0);
const ray = new Raycaster();
const hit = new Vector3();
const ndc = new Vector2();

/** The visitor: WASD / arrows to walk, Shift to run, Space to jump, drag to look, click the ground to walk there (third person). */
export function Player({ bridge, mode = "first", touring = false }: { touring?: boolean; bridge: React.RefObject<PlayerBridge>; mode?: CameraMode }) {
  const { camera, gl } = useThree();
  const avatar = useRef<Group>(null);
  const control = useRef<HumanControl>(newControl());
  useEffect(() => { if (mode === "aerial") { camera.position.set(170, 220, 260); camera.lookAt(0, 0, 0); } }, [mode, camera]);
  // `/3d?place=coast` opens the world at that spot (shareable links).
  const [start] = useState(() => {
    const id = typeof window === "undefined" ? null : new URLSearchParams(window.location.search).get("place");
    return PLACES.find((place) => place.id === id) ?? PLACES[0];
  });
  // Development only: `/3d?at=x,y,z,yaw,pitch` pins the camera for checking a view.
  const [inspect] = useState(() => {
    if (process.env.NODE_ENV === "production" || typeof window === "undefined") return null;
    const at = new URLSearchParams(window.location.search).get("at")?.split(",").map(Number);
    return at?.length === 5 && at.every(Number.isFinite) ? at : null;
  });
  const body = useRef(inspect
    // Three metres behind the pinned camera, so what is around that spot loads.
    ? newBody(inspect[0] + Math.sin(inspect[3]) * 3, groundHeight(inspect[0] + Math.sin(inspect[3]) * 3, inspect[2] + Math.cos(inspect[3]) * 3, 0), inspect[2] + Math.cos(inspect[3]) * 3, inspect[3] + Math.PI)
    : newBody(start.position[0], groundHeight(...start.position, start.floor), start.position[1], start.yaw + Math.PI));
  // Free flight is the way in; the last choice is kept. A link to a room starts on foot.
  const moveMode = useRef<MoveMode>(typeof window === "undefined" || start.floor !== undefined || insideHall(start.position[0], start.position[1], start.floor) ? "walk" : loadMove());
  const fly = useRef(newFly(start.position[0] - Math.sin(start.yaw) * FLY.ahead, groundHeight(start.position[0], start.position[1], 0) + FLY.hover, start.position[1] - Math.cos(start.yaw) * FLY.ahead));
  const glide = useRef<Glide | null>(null);
  const ask = useRef<MoveRequest | null>(null);
  const yaw = useRef(start.yaw);
  const pitch = useRef(moveMode.current === "fly" ? -.12 : -0.04);
  const pressed = useRef(new Set<string>());
  const jumpQueued = useRef(false);
  const flight = useRef<{ from: Vector3; to: Vector3; fromYaw: number; toYaw: number; fromPitch: number; toPitch: number; t: number; floor: number; path?: Flight; view?: (t: number) => View; arm?: number; hover?: boolean } | null>(null);
  const bob = useRef(0);
  const auto = useRef(new AutoMove());
  const mouseMove = useRef({ forward: 0, strafe: 0 });
  const revision = useRef(bridge.current.inputRevision);
  const walkTo = useRef<{ x: number; z: number; stuck: number } | null>(null);
  const rig = useRef({ yaw: start.yaw, pitch: -.12, pivot: new Vector3(), arm: .8, shoulder: 0, zoom: ARM.outdoor, snap: true, fov: 60, baseFov: (camera as PerspectiveCamera).fov || 60 });
  const lastMode = useRef<string>(mode);
  const blob = useRef<Group>(null);
  const seated = useRef<typeof hero.seat>(null);
  const boatAsked = useRef(false), shiftAt = useRef(0);
  const lookedAt = useRef(-10);
  const told = useRef("");

  useEffect(() => {
    const cruise = auto.current;
    const canStart = () => !touring && !boat.aboard && !swim.on && !photo.on && !flight.current && !glide.current && !bridge.current.travel;
    const isField = (target: EventTarget | null) => (target as HTMLElement | null)?.closest?.("input,textarea,select,[contenteditable]");
    const sync = (event: KeyboardEvent | PointerEvent) => syncHeld(pressed.current, event);
    const down = (event: KeyboardEvent) => {
      sync(event);
      if (chord(event)) return;
      if (event.key === "Shift" && !event.repeat) shiftAt.current = performance.now();
      if (mode === "aerial" || driveState.active || !bridge.current.enabled || isField(event.target)) return;
      if (!event.repeat) {
        const code = event.code;
        if ((code === "KeyW" || code === "ArrowUp") && canStart()) {
          cruise.press(code, event.timeStamp);
        } else if (code in KEYS || ["Escape", "KeyK", "KeyM", "KeyE", "KeyF", "KeyP", "KeyC", "KeyV"].includes(code)) cruise.reset();
      }
      // F lifts off or lands. It belongs to the world only without a modifier, so browser shortcuts keep working.
      if (event.code === "KeyF") { if (!event.repeat) ask.current = {}; return; }
      if (event.code === "KeyE" && (boat.near || boat.aboard)) { if (!event.repeat) boatAsked.current = true; return; }
      if (!(event.code in KEYS)) return;
      // Space presses the control the keyboard is on. After a mouse click it still means jump.
      if (event.code === "Space" && (event.target as HTMLElement | null)?.closest?.("button,a,summary")?.matches(":focus-visible")) return;
      if (event.code.startsWith("Arrow") || event.code === "Space") event.preventDefault();
      // Space is a jump on foot and up in flight, which holds it.
      if (event.code === "Space") { if (!event.repeat) jumpQueued.current = true; pressed.current.add(event.code); }
      else pressed.current.add(event.code);
      walkTo.current = null;
    };
    const up = (event: KeyboardEvent) => { pressed.current.delete(event.code); sync(event); };
    const clear = () => { cruise.reset(); pressed.current.clear(); jumpQueued.current = false; bridge.current.move = { forward: 0, strafe: 0, turn: 0 }; mouseMove.current = { forward: 0, strafe: 0 }; letGo(); };
    let dragging = false;
    let panning = false;
    // The finger that looks around. It need not be the first on the glass: a thumb may already hold the joystick.
    let looker = -1;
    /** Fingers on the view itself. Two of them pinch. */
    const fingers = new Map<number, [x: number, y: number]>();
    let spread = 0;
    const gap = () => { const [a, b] = [...fingers.values()]; return Math.max(20, Math.hypot(a[0] - b[0], a[1] - b[1])); };
    const letGo = () => { dragging = false; looker = -1; fingers.clear(); spread = 0; };
    let last = [0, 0];
    let travelled = 0;
    let downAt = 0;
    const element = gl.domElement;
    // A control tap interrupts travel. Keep drags on the view available for steering.
    const interrupt = (event: PointerEvent) => {
      if (event.target !== element || !event.isPrimary || event.button !== 0) cruise.reset();
    };
    const pointerDown = (event: PointerEvent) => {
      if (mode === "aerial" || driveState.active || !bridge.current.enabled) { letGo(); return; }
      if (event.pointerType === "touch") {
        fingers.set(event.pointerId, [event.clientX, event.clientY]);
        if (fingers.size > 1) { dragging = false; spread = fingers.size === 2 ? gap() : 0; return; }
      } else if (!event.isPrimary) return;
      looker = event.pointerId;
      dragging = true; panning = mode === "first" && moveMode.current === "walk" && (event.button === 1 || event.button === 2 || event.shiftKey);
      last = [event.clientX, event.clientY]; travelled = 0; downAt = performance.now();
      element.setPointerCapture(event.pointerId);
      if (panning) event.preventDefault();
    };
    const pointerMove = (event: PointerEvent) => {
      if (fingers.has(event.pointerId)) fingers.set(event.pointerId, [event.clientX, event.clientY]);
      if (spread && fingers.size === 2 && fingers.has(event.pointerId)) {
        const now = gap(), closer = now / spread;
        spread = now;
        if (!bridge.current.enabled || driveState.active) return;
        if (photo.on) zoomPhoto(Math.log(closer) / -Math.log(.85));
        else if (mode === "third" && moveMode.current === "walk") rig.current.zoom = MathUtils.clamp(rig.current.zoom / closer, ARM.min, ARM.max);
        return;
      }
      const hover = !dragging && cruise.active && event.pointerType === "mouse" && event.target === element;
      if ((!dragging && !hover) || (!hover && event.pointerId !== looker) || !bridge.current.enabled || driveState.active) return;
      const dx = hover ? event.movementX : event.clientX - last[0];
      const dy = hover ? event.movementY : event.clientY - last[1];
      travelled += Math.abs(dx) + Math.abs(dy);
      if (panning && !hover) {
        mouseMove.current.strafe -= dx * .025;
        mouseMove.current.forward += dy * .025;
      } else {
        // Drag right looks right, drag down looks down.
        // A long lens turns more slowly.
        lookedAt.current = performance.now() / 1000;
        const pace = photo.on && !photo.me ? photo.fov / 60 : 1;
        yaw.current -= dx * 0.0042 * pace;
        const air = moveMode.current === "fly";
        const lo = photo.on ? PHOTO.pitchLo : air ? -1.4 : mode === "third" ? ARM.pitchLo : -0.6, hi = photo.on ? PHOTO.pitchHi : air ? 1.4 : mode === "third" ? ARM.pitchHi : 0.5;
        pitch.current = MathUtils.clamp(pitch.current - dy * 0.003 * pace, lo, hi);
      }
      last = [event.clientX, event.clientY];
    };
    /** Points `ray` from the camera through the cursor. */
    const aim = (event: MouseEvent) => {
      const rect = element.getBoundingClientRect();
      ndc.set((event.clientX - rect.left) / rect.width * 2 - 1, -((event.clientY - rect.top) / rect.height) * 2 + 1);
      ray.setFromCamera(ndc, camera);
      return ray.ray;
    };
    // The point the wheel is going to, kept while the cursor rests: the view turns under it, and the same pixel would soon mean another point.
    const goal = { x: 0, y: 0, at: -1e9, point: new Vector3() };
    const pointerUp = (event: PointerEvent) => {
      fingers.delete(event.pointerId);
      if (fingers.size < 2) spread = 0;
      if (event.pointerId !== looker || !dragging) return;
      // A tap while the other thumb walks is a slip, not a place to go to.
      const { forward, strafe, turn } = bridge.current.move, steering = !!(forward || strafe || turn);
      const wasClick = !steering && travelled < (event.pointerType === "touch" ? 12 : 6) && performance.now() - downAt < 350;
      dragging = false;
      if (!wasClick || event.button !== 0 || panning || photo.on || !bridge.current.enabled || driveState.active || event.target !== element) {
        if (!cruise.active) cruise.reset();
        return;
      }
      if (canStart() && cruise.press(event.pointerType === "touch" ? "touch" : "mouse", event.timeStamp, event.clientX, event.clientY)) {
        walkTo.current = null;
        mouseMove.current = { forward: 0, strafe: 0 };
        return;
      }
      if (mode !== "third" || moveMode.current === "fly") return;
      // Click open ground to walk there.
      aim(event);
      ground.constant = -body.current.y;
      if (ray.ray.intersectPlane(ground, hit) && Math.hypot(hit.x - body.current.x, hit.z - body.current.z) < 90 && Math.hypot(hit.x - body.current.x, hit.z - body.current.z) > 1) {
        // A click on the guide or an indoor wall is not a floor destination.
        const feet = new Vector3(aria.x, aria.y, aria.z);
        if (ray.ray.distanceSqToSegment(feet, feet.clone().setY(aria.y + 1.65)) < .36 ** 2) return;
        if (insideHall(body.current.x, body.current.z, body.current.y) && !inView(camera.position, hit, 0)) return;
        walkTo.current = { x: hit.x, z: hit.z, stuck: 0 };
      }
    };
    const wheel = (event: WheelEvent) => {
      if (mode === "aerial" || driveState.active || !bridge.current.enabled) return;
      event.preventDefault();
      const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? element.clientHeight : 1;
      if (photo.on) { zoomPhoto(-MathUtils.clamp(event.deltaY * unit, -120, 120) * .008); return; }
      const clicks = -MathUtils.clamp(event.deltaY * unit / ZOOM.click, -3, 3), b = body.current;
      if (!clicks) return;
      // Flying, the wheel pushes towards the point under the cursor, or back from it, and eases off again.
      if (moveMode.current === "fly") {
        if (flight.current || glide.current) return;
        const { origin, direction } = aim(event);
        zoomPush(fly.current, direction, pointAhead(origin, direction), clicks);
        return;
      }
      const inside = insideHall(b.x, b.z, b.y), wall = inside ? (x: number, y: number, z: number) => cameraBlocked(x, y, z, .05, b.floor) : undefined;
      if (mode === "third") {
        const r = rig.current, from = r.zoom;
        r.zoom = MathUtils.clamp(from - MathUtils.clamp(clicks, -1.2, 1.2) * .6, ARM.min, ARM.max);
        if (r.zoom >= from) return;
        // Closer, and turning to the point under the cursor on the way.
        const now = performance.now();
        if (now - goal.at > 900 || Math.hypot(event.clientX - goal.x, event.clientY - goal.y) > 6) {
          const { origin, direction } = aim(event);
          goal.point.copy(origin).addScaledVector(direction, pointAhead(origin, direction, wall) ?? ZOOM.reach);
          goal.x = event.clientX; goal.y = event.clientY;
        }
        goal.at = now; lookedAt.current = now / 1000;
        const view = zoomTurn({ yaw: yaw.current, pitch: pitch.current }, { x: b.x, y: b.y + ARM.pivot, z: b.z }, goal.point, from, r.zoom, ARM.min);
        yaw.current = view.yaw; pitch.current = MathUtils.clamp(view.pitch, ARM.pitchLo, ARM.pitchHi);
        return;
      }
      // First person: a few steps along the ground towards the point, and not through it.
      const { origin, direction } = aim(event), ahead = pointAhead(origin, direction, wall), m = mouseMove.current;
      const step = zoomStep(direction, yaw.current, clicks * 1.2);
      m.forward += step.forward; m.strafe += step.strafe;
      const most = clicks > 0 && ahead !== null ? MathUtils.clamp(ahead * Math.hypot(direction.x, direction.z) - .6, 0, 6) : 6, length = Math.hypot(m.forward, m.strafe);
      if (length > most) { m.forward *= most / length; m.strafe *= most / length; }
    };
    // The system took one finger away. The other thumb may still be walking.
    const cancel = (event: PointerEvent) => { if (event.pointerId === looker || fingers.has(event.pointerId)) letGo(); else clear(); };
    const context = (event: MouseEvent) => { if (bridge.current.enabled) event.preventDefault(); };
    window.addEventListener("pointermove", sync, { passive: true });
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", clear);
    document.addEventListener("visibilitychange", clear);
    window.addEventListener("pointerdown", interrupt, true);
    element.addEventListener("pointerdown", pointerDown);
    element.addEventListener("wheel", wheel, { passive: false });
    element.addEventListener("contextmenu", context);
    window.addEventListener("pointermove", pointerMove);
    window.addEventListener("pointerup", pointerUp);
    window.addEventListener("pointercancel", cancel);
    return () => {
      window.removeEventListener("pointermove", sync);
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", clear);
      document.removeEventListener("visibilitychange", clear);
      cruise.reset();
      window.removeEventListener("pointerdown", interrupt, true);
      element.removeEventListener("pointerdown", pointerDown);
      element.removeEventListener("wheel", wheel);
      element.removeEventListener("contextmenu", context);
      window.removeEventListener("pointermove", pointerMove);
      window.removeEventListener("pointerup", pointerUp);
      window.removeEventListener("pointercancel", cancel);
    };
  }, [bridge, gl, mode, camera, touring]);

  /** Changes the way of moving and tells the page; only what the visitor chose is kept for the next visit. */
  const setMove = (to: MoveMode, persist: boolean, note?: string) => {
    moveMode.current = to;
    if (persist) saveMove(to);
    window.dispatchEvent(new CustomEvent(MOVE_EVENT, { detail: { fly: to === "fly", note } }));
  };
  /** The camera as flight leaves it: one place for the pose, for the flight itself and for a pause. */
  const flyPose = (camera_: PerspectiveCamera, pitchNow: number) => {
    const f = fly.current;
    camera_.position.set(f.x, f.y, f.z);
    camera_.rotation.set(pitchNow, yaw.current, 0, "YXZ");
    if (avatar.current) avatar.current.visible = false;
    playerState.x = f.x; playerState.y = f.y; playerState.z = f.z; playerState.yaw = yaw.current; playerState.speed = Math.hypot(f.vx, f.vy, f.vz); playerState.fly = true; playerState.ground = groundHeight(f.x, f.z, 0);
  };

  // Asked for by the Fly button, or by the tour and the car, which want the visitor on foot.
  useEffect(() => {
    const request = (event: Event) => { ask.current = (event as CustomEvent<MoveRequest>).detail ?? {}; };
    window.addEventListener(MOVE_REQUEST, request);
    // Tell the page where the visitor starts.
    window.dispatchEvent(new CustomEvent(MOVE_EVENT, { detail: { fly: moveMode.current === "fly", note: "" } }));
    return () => window.removeEventListener(MOVE_REQUEST, request);
  }, []);

  // The page offers the boat from the visitor's place: near it, or in it.
  const tell = (near: boolean) => {
    boat.near = near;
    const slow = boat.speed < 2.6, to = boat.aboard ? getOut(boat).to : "", key = `${near}${boat.aboard}${slow}${to}`;
    if (told.current === key) return;
    told.current = key;
    window.dispatchEvent(new CustomEvent(BOAT_EVENT, { detail: { near, aboard: boat.aboard, slow, to } }));
  };
  /** Dry again, wherever the visitor goes next: a flight, a car, another place. */
  const leaveWater = () => { boat.aboard = false; swim.on = false; swim.climb = -1; swim.lie = 0; boatAsked.current = false; tell(false); };
  useEffect(() => {
    const toggle = () => { boatAsked.current = true; };
    window.addEventListener(BOAT_TOGGLE, toggle);
    return () => { window.removeEventListener(BOAT_TOGGLE, toggle); boat.aboard = boat.near = false; swim.on = false; swim.climb = -1; };
  }, []);

  useFrame((_, rawDelta) => {
    const b = body.current;
    const r = rig.current;
    const input = bridge.current;
    if (driveState.active || boat.aboard || swim.on || photo.on || input.travel || !input.enabled ||
        revision.current !== input.inputRevision || ask.current || input.move.forward || input.move.strafe || input.move.turn) auto.current.reset();
    if (mode === "aerial") {
      // Hero's last spot, for the map and prompts.
      playerState.x = b.x; playerState.y = b.y; playerState.z = b.z; playerState.yaw = yaw.current; playerState.speed = 0; playerState.fly = false; playerState.ground = b.y;
      if (avatar.current) avatar.current.visible = false;
      return;
    }
    if (driveState.active) {
      if (boat.aboard || swim.on || boat.near) leaveWater();
      // Getting into a car ends the flight; after getting out the visitor walks.
      if (moveMode.current === "fly" || glide.current) { glide.current = null; setMove("walk", false); }
      ask.current = null; playerState.fly = false;
      // The car owns the camera: no walking, no input, no camera work. The traffic code writes playerState.
      pressed.current.clear(); jumpQueued.current = false; mouseMove.current = { forward: 0, strafe: 0 }; flight.current = null; walkTo.current = null;
      bridge.current.move = { forward: 0, strafe: 0, turn: 0 };
      if (avatar.current) avatar.current.visible = false;
      return;
    }
    const delta = Math.min(rawDelta, 0.05);
    const state = bridge.current;
    const shooting = photo.on;
    const third = mode === "third" && !(shooting && !photo.me);
    const view = `${mode}${shooting}${third}`;
    if (lastMode.current !== view) {
      lastMode.current = view;
      if (shooting && third && hero.seat) yaw.current = r.yaw = hero.seat.facing; // open on the face, not the back of the bench

      if (moveMode.current === "walk") pitch.current = MathUtils.clamp(pitch.current, third ? ARM.pitchLo : -.6, third ? ARM.pitchHi : .5);
      r.snap = true; r.arm = shooting ? photo.arm : .8;
    }
    if (driveState.exit) {
      // Getting out: stand beside the door, facing as the car did. A travel request below still wins.
      const { x, z, yaw: exitYaw } = driveState.exit;
      driveState.exit = null;
      const g = groundHeight(x, z, b.floor);
      Object.assign(b, newBody(x, g, z, exitYaw + Math.PI));
      yaw.current = currentCar.width ? exitView(currentCar, x, z) : exitYaw; flight.current = null; walkTo.current = null; r.snap = true; r.arm = .8;
      pressed.current.clear(); mouseMove.current = { forward: 0, strafe: 0 };
    }
    if (revision.current !== state.inputRevision) {
      pressed.current.clear(); mouseMove.current = { forward: 0, strafe: 0 }; walkTo.current = null;
      revision.current = state.inputRevision;
    }
    if (!state.enabled) {
      pressed.current.clear(); jumpQueued.current = false;
      state.move = { forward: 0, strafe: 0, turn: 0 };
      mouseMove.current = { forward: 0, strafe: 0 };
      state.lift = 0;
      // Paused (the welcome card, a panel): the view stays where flight left it.
      if (moveMode.current === "fly" && !flight.current && !glide.current && !state.travel) flyPose(camera as PerspectiveCamera, pitch.current);
      return;
    }
    const wasFlying = moveMode.current === "fly";
    const req = ask.current;
    // Keep the latest button or keyboard request until the current landing or take-off finishes.
    if (req && !glide.current) {
      ask.current = null;
      const wantFly = req.fly ?? !wasFlying, persist = req.persist ?? true;
      /** A flight to a place stops here, so that the change of mode starts from where it has led and the two never run at once. */
      const endFlight = () => {
        const f = flight.current;
        if (!f) return;
        flight.current = null;
        if (f.hover) { fly.current = newFly(camera.position.x, camera.position.y, camera.position.z); return; }
        // On foot the body of a long flight already waits at the place; a short one puts it there as it ends.
        if (!f.path) Object.assign(b, newBody(f.to.x, f.floor, f.to.z, f.toYaw + Math.PI));
        yaw.current = f.toYaw; pitch.current = f.toPitch; r.snap = true; r.arm = f.arm ?? .8;
      };
      if (wantFly === wasFlying) { if (req.note) setMove(moveMode.current, false, req.note); }
      else if (wantFly) {
        endFlight();
        // Up from where the visitor stands, a few metres, same heading. Not from inside the mansion.
        if (insideHall(b.x, b.z, b.y)) setMove("walk", false, "Fly from outside the mansion");
        else {
          leaveWater(); relax(); seated.current = null; walkTo.current = null; pressed.current.clear();
          const from = camera.position.clone(), to = takeOffSpot(b.x, b.y, b.z);
          const seconds = state.reducedMotion ? 0 : glideSeconds(from.distanceTo(to));
          glide.current = { from, to, t: seconds ? 0 : 1, seconds: seconds || 1, fromPitch: pitch.current, toPitch: MathUtils.clamp(pitch.current, -.5, .35), land: false };
          setMove("fly", persist, req.note ?? "Flying: F to land");
        }
      } else {
        // Down to the ground below the camera, or to the nearest ground that can be stood on.
        endFlight();
        const f = fly.current, spot = landingSpot(f.x, f.z), from = camera.position.clone();
        const to = new Vector3(spot.x, spot.y + EYE_HEIGHT, spot.z);
        const seconds = !persist || state.reducedMotion ? 0 : glideSeconds(from.distanceTo(to));
        // Over the mansion or the sea the way down bends: along the sky first, then down.
        const via = Math.hypot(spot.x - f.x, spot.z - f.z) > 1.5 ? new Vector3(spot.x, Math.max(from.y, to.y), spot.z) : undefined;
        glide.current = { from, to, via, t: seconds ? 0 : 1, seconds: seconds || 1, fromPitch: pitch.current, toPitch: -.04, land: true };
        pressed.current.clear(); jumpQueued.current = false;
        setMove("walk", persist, req.note ?? "Walking: F to fly");
        // Walking from here on: the body takes over at the end of the glide, and the flight state is not used again until take-off.
      }
    }
    const g = glide.current;
    if (g) {
      g.t = Math.min(1, g.t + delta / g.seconds);
      const k = smooth(g.t);
      glideAt(g, k, camera.position);
      pitch.current = MathUtils.lerp(g.fromPitch, g.toPitch, k);
      camera.rotation.set(pitch.current, yaw.current, 0, "YXZ");
      if (avatar.current) avatar.current.visible = false;
      playerState.x = camera.position.x; playerState.y = camera.position.y; playerState.z = camera.position.z; playerState.yaw = yaw.current; playerState.speed = 0;
      playerState.fly = true; playerState.ground = groundHeight(camera.position.x, camera.position.z, 0);
      if (g.t >= 1) {
        glide.current = null;
        if (g.land) {
          Object.assign(b, newBody(g.to.x, g.to.y - EYE_HEIGHT, g.to.z, yaw.current + Math.PI));
          pitch.current = MathUtils.clamp(pitch.current, -.6, .5); r.snap = true; r.arm = .8;
        } else fly.current = newFly(g.to.x, g.to.y, g.to.z);
      }
      return;
    }
    // Flying to a place hovers above and behind it, where the visitor then looks at it. Rooms and floors are for walking.
    let hover = false;
    if (state.travel && moveMode.current === "fly") {
      const place = state.travel, [x, z] = place.position, floorY = groundHeight(x, z, place.floor);
      if (place.floor !== undefined || insideHall(x, z, floorY)) setMove("walk", false, "Walking: this place is on foot");
      else {
        hover = true;
        const v = vantageSpot(place, floorY, blockedAt), to = new Vector3(...v.spot), from = camera.position.clone();
        const turn = MathUtils.euclideanModulo(v.yaw - yaw.current + Math.PI, Math.PI * 2) - Math.PI, toYaw = yaw.current + turn, toPitch = v.pitch;
        const far = Math.hypot(from.x - to.x, from.z - to.z);
        const path = far > 35 && !state.reducedMotion ? planFlight([from.x, from.y, from.z], v.spot, toYaw, true, isPhone()) : null;
        flight.current = { from, to, fromYaw: yaw.current, toYaw, fromPitch: pitch.current, toPitch, t: state.reducedMotion ? 1 : 0, floor: floorY, hover: true, path: path ?? undefined, view: path ? viewTrack(path, { yaw: camera.rotation.y, pitch: camera.rotation.x }, v.look, { yaw: toYaw, pitch: toPitch }) : undefined };
        state.travel = null; walkTo.current = null;
        pressed.current.clear(); jumpQueued.current = false;
        state.move = { forward: 0, strafe: 0, turn: 0 };
        mouseMove.current = { forward: 0, strafe: 0 };
      }
    }
    if (state.travel && !hover) {
      leaveWater();
      const [x, z] = state.travel.position;
      const turn = MathUtils.euclideanModulo(state.travel.yaw - yaw.current + Math.PI, Math.PI * 2) - Math.PI;
      const floorY = groundHeight(x, z, state.travel.floor);
      const eye = third ? ARM.pivot : EYE_HEIGHT;
      const from = third ? new Vector3(camera.position.x, camera.position.y, camera.position.z) : new Vector3(b.x, b.y + EYE_HEIGHT, b.z);
      flight.current = { from, to: new Vector3(x, floorY + eye, z), fromYaw: yaw.current, toYaw: yaw.current + turn, fromPitch: pitch.current, toPitch: state.travel.pitch ?? -0.04, t: 0, floor: floorY };
      // A place further off, out in the open: the camera flies there and comes down behind the visitor, who is already waiting.
      if (third && !state.reducedMotion && !insideHall(x, z, floorY)) {
        const outside = !insideHall(b.x, b.z, b.y) && b.y < ROOF.y - 1, far = Math.hypot(from.x - x, from.z - z);
        const rest = restingCamera(env, { ...ARM, reach: Math.min(r.zoom, ARM.outdoor) }, x, z, floorY, flight.current.toYaw, flight.current.toPitch);
        const path = floorY < 40 && (far > 35 || !outside) ? planFlight([from.x, from.y, from.z], rest.spot, flight.current.toYaw, outside, isPhone()) : null;
        if (path) {
          Object.assign(flight.current, { path, arm: rest.length, view: viewTrack(path, { yaw: camera.rotation.y, pitch: camera.rotation.x }, [x, floorY + ARM.pivot, z], { yaw: flight.current.toYaw, pitch: flight.current.toPitch }) });
          Object.assign(b, newBody(x, floorY, z, flight.current.toYaw + Math.PI));
        }
      }
      state.travel = null; walkTo.current = null; relax(); seated.current = null;
      pressed.current.clear(); jumpQueued.current = false;
      state.move = { forward: 0, strafe: 0, turn: 0 };
      mouseMove.current = { forward: 0, strafe: 0 };
    }
    let moving = false;
    let sprint = false;
    const going = flight.current;
    // A flight that begins with a cut is at its highest at once, so small things can stay out from its first frame.
    flying.pace = !going?.path ? 0 : going.path.cut ? Math.cos(going.t * Math.PI / 2) : Math.sin(going.t * Math.PI);
    if (flight.current) {
      const f = flight.current;
      if (f.path && f.view) {
        // Any key for walking, a jump or the stick ends the flight early.
        const skip = pressed.current.size > 0 || jumpQueued.current || Math.hypot(state.move.forward, state.move.strafe) > .1;
        jumpQueued.current = false;
        f.t = skip ? 1 : Math.min(1, f.t + delta / f.path.seconds);
        const view = f.view(f.t);
        camera.position.set(...flightAt(f.path, f.t));
        camera.rotation.set(view.pitch, view.yaw, 0, "YXZ");
        yaw.current = r.yaw = f.toYaw; pitch.current = r.pitch = f.toPitch;
        if (f.hover) {
          // Flying: no body on screen, and the visitor is where the camera is.
          if (avatar.current) avatar.current.visible = false;
          playerState.x = camera.position.x; playerState.y = camera.position.y; playerState.z = camera.position.z; playerState.yaw = f.toYaw; playerState.speed = 0;
          playerState.fly = true; playerState.ground = groundHeight(camera.position.x, camera.position.z, 0);
          if (f.t >= 1) { flight.current = null; fly.current = newFly(camera.position.x, camera.position.y, camera.position.z); }
          return;
        }
        if (avatar.current) {
          avatar.current.visible = camera.position.distanceTo(b) < 60; avatar.current.position.set(b.x, b.y, b.z); avatar.current.rotation.y = b.heading;
          Object.assign(control.current, { speed: 0, air: false, sit: false, gesture: "none", look: null, opacity: 1 });
          if (blob.current) blob.current.visible = false;
        }
        playerState.x = b.x; playerState.y = b.y; playerState.z = b.z; playerState.yaw = f.toYaw; playerState.speed = 0; playerState.fly = false; playerState.ground = b.y;
        if (f.t >= 1) { flight.current = null; r.snap = true; r.arm = f.arm ?? .8; }
        return;
      }
      const indoor = insideHall(f.from.x, f.from.z) || insideHall(f.to.x, f.to.z);
      f.t = state.reducedMotion || indoor ? 1 : Math.min(1, f.t + delta / 1.2);
      const ease = f.t < 0.5 ? 4 * f.t ** 3 : 1 - (-2 * f.t + 2) ** 3 / 2;
      camera.position.lerpVectors(f.from, f.to, ease);
      // Stay low indoors so the camera never pops through the roof.
      camera.position.y += Math.sin(f.t * Math.PI) * (indoor ? 0 : Math.min(26, f.from.distanceTo(f.to) * 0.2));
      yaw.current = MathUtils.lerp(f.fromYaw, f.toYaw, ease);
      pitch.current = MathUtils.lerp(f.fromPitch, f.toPitch, ease);
      camera.rotation.set(pitch.current, yaw.current, 0, "YXZ");
      if (avatar.current) avatar.current.visible = false;
      playerState.x = camera.position.x; playerState.z = camera.position.z; playerState.yaw = yaw.current; playerState.speed = 0;
      if (f.hover) { playerState.y = camera.position.y; playerState.fly = true; playerState.ground = groundHeight(camera.position.x, camera.position.z, 0); }
      else { playerState.y = camera.position.y - EYE_HEIGHT; playerState.fly = false; playerState.ground = playerState.y; }
      if (f.t >= 1 && f.hover) { flight.current = null; fly.current = newFly(camera.position.x, camera.position.y, camera.position.z); return; }
      if (f.t >= 1) {
        Object.assign(b, newBody(f.to.x, f.floor, f.to.z, yaw.current + Math.PI));
        flight.current = null; r.snap = true; r.arm = .8;
      }
      return;
    }
    // ---- flying ----
    if (moveMode.current === "fly") {
      if (boat.near) tell(false);
      const f = fly.current, keys = pressed.current;
      let forward = auto.current.active ? 1 : state.move.forward, strafe = 0, turn = state.move.turn, lift = state.lift ?? 0;
      for (const code of keys) {
        const kind = KEYS[code];
        if (kind === "forward") forward += SIGN[code];
        if (kind === "strafe") strafe += SIGN[code];
        if (kind === "turn") turn += SIGN[code];
      }
      if (keys.has("Space")) lift += 1;
      if ((keys.has("ShiftLeft") || keys.has("ShiftRight")) && performance.now() - shiftAt.current > SHIFT_DOWN) lift -= 1;
      jumpQueued.current = false; hero.jump = false;
      // A photo is taken from where the camera hangs.
      if (shooting) { forward = strafe = turn = lift = 0; }
      yaw.current += turn * delta * 1.8;
      pitch.current = MathUtils.clamp(pitch.current, -1.4, 1.4);
      stepFly(f, { forward: MathUtils.clamp(forward, -1, 1), strafe: MathUtils.clamp(strafe, -1, 1), lift: MathUtils.clamp(lift, -1, 1), yaw: yaw.current, pitch: pitch.current }, delta);
      flyPose(camera as PerspectiveCamera, pitch.current);
      const cam = camera as PerspectiveCamera, lens = shooting ? photo.fov : lensFor(r.baseFov, cam.aspect);
      if (Math.abs(cam.fov - lens) > .02) { cam.fov = damp(cam.fov, lens, 8, delta); cam.updateProjectionMatrix(); }
      r.fov = ARM.fov; r.snap = true;
      if (inspect) { camera.position.set(inspect[0], inspect[1], inspect[2]); camera.rotation.set(inspect[4], inspect[3], 0, "YXZ"); }
      return;
    }
    // ---- walking ----
    const keys = pressed.current;
    let forward = auto.current.active ? 1 : state.move.forward;
    let strafe = state.move.strafe;
    let turn = state.move.turn;
    let keyed = false;
    for (const code of keys) {
      const kind = KEYS[code];
      if (kind === "forward") { forward += SIGN[code]; keyed = true; }
      if (kind === "strafe") { strafe += SIGN[code]; keyed = true; }
      if (kind === "turn") turn += SIGN[code];
    }
    // Into the boat, or out of it: onto the pier, into the shallows or into the sea.
    if (boatAsked.current) {
      boatAsked.current = false;
      if (boat.aboard) {
        if (boat.speed < 2.6) {
          const to = getOut(boat);
          boat.aboard = false; boat.vx = boat.vz = boat.speed = boat.throttle = 0;
          Object.assign(b, newBody(to.x, to.to === "water" ? SWIM_Y : groundHeight(to.x, to.z, .4), to.z, b.heading));
          swim.on = to.to === "water"; swim.lie = 0; swim.climb = -1; r.snap = true;
        }
      } else if (boat.near && swim.climb < 0) {
        relax(); hero.seat = null; walkTo.current = null; pressed.current.clear(); keyed = false; forward = strafe = turn = 0;
        boat.aboard = true; swim.on = false; swim.lie = 0; yaw.current = boat.heading + Math.PI; pitch.current = -.16; r.snap = true;
      }
    }
    if (!boat.aboard) yaw.current += turn * delta * (third ? 2.2 : 1.8);
    sprint = keys.has("ShiftLeft") || keys.has("ShiftRight");
    let dir = movementDelta(yaw.current, forward, strafe, 1);
    let top: number | undefined;
    const stick = Math.min(1, Math.hypot(state.move.forward, state.move.strafe));
    if (!keyed && stick > 0.02 && !third) top = MOVE.first.walk + (MOVE.first.run - MOVE.first.walk) * Math.max(0, (stick - .75) / .25);
    else if (!keyed && stick > 0.02) {
      const s = insideHall(b.x, b.z, b.y) ? MOVE.indoor : MOVE.outdoor;
      top = stick < .75 ? s.walk * stick / .75 : s.walk + (s.run - s.walk) * (stick - .75) / .25;
      sprint = stick > .9;
    }
    // Water slows the visitor down, more with every step in.
    const depth = Math.hypot(b.x, b.z) > 250 ? Math.max(0, SEA_LEVEL - b.y) : 0;
    if (depth > .05 && !swim.on) { top = Math.min(top ?? Infinity, MathUtils.lerp(2.6, 1, Math.min(1, depth / .8))); sprint = false; }
    if (top !== undefined && stick > 0) { const l = Math.hypot(dir.x, dir.z) || 1; dir = { x: dir.x / l, z: dir.z / l }; }
    // Click-to-walk target (third person), cancelled by any key.
    if (boat.aboard || swim.on) { walkTo.current = null; mouseMove.current = { forward: 0, strafe: 0 }; jumpQueued.current = false; hero.jump = false; hero.seat = null; }
    const target = walkTo.current;
    if (target) {
      if (keyed || stick > .05) walkTo.current = null;
      else {
        const dx = target.x - b.x, dz = target.z - b.z, d = Math.hypot(dx, dz);
        if (d < .35) walkTo.current = null;
        else {
          dir = { x: dx / d * Math.min(1, d / 1.5), z: dz / d * Math.min(1, d / 1.5) };
          target.stuck = b.speed < .2 ? target.stuck + delta : 0;
          if (target.stuck > 1.2) walkTo.current = null;
        }
      }
    }
    // Wheel / pan nudges (first person): consume a bounded amount each frame to avoid tunnelling.
    const mouse = mouseMove.current;
    const pending = Math.hypot(mouse.forward, mouse.strafe);
    if (pending > .001) {
      const amount = Math.min(pending, 12 * delta);
      const pan = movementDelta(yaw.current, mouse.forward / pending, mouse.strafe / pending, amount);
      const [px, pz] = resolvePosition(b.x + pan.x, b.z + pan.z, MOVE.outdoor.radius, b.floor);
      b.x = px; b.z = pz;
      mouse.forward *= (pending - amount) / pending; mouse.strafe *= (pending - amount) / pending;
    }
    const jump = (jumpQueued.current || hero.jump) && !shooting;
    jumpQueued.current = false; hero.jump = false;
    if (shooting) dir = { x: 0, z: 0 };
    // Any movement ends a gesture and stands the visitor up.
    if (jump || Math.hypot(dir.x, dir.z) > .05) {
      relax();
    }
    if (hero.left > 0 && !shooting && (hero.left -= delta) <= 0) relax();
    // However the sitting ended, step clear of the bench.
    if (seated.current && !hero.seat) { [b.x, b.z] = standSpot(seated.current); b.floor = b.y = groundHeight(b.x, b.z, b.floor); }
    // Sitting down indoors turns the view the way the seat faces: to the screen or the work.
    if (!seated.current && hero.seat?.floor !== undefined) { yaw.current = hero.seat.facing + Math.PI; pitch.current = .06; }
    seated.current = hero.seat;
    if (hero.seat) { b.x = damp(b.x, hero.seat.x, 9, delta); b.z = damp(b.z, hero.seat.z, 9, delta); b.heading = dampAngle(b.heading, hero.seat.facing, 9, delta); b.vx = b.vz = b.speed = 0; }
    else if (shooting && third) b.heading = dampAngle(b.heading, photo.dressing ? (photo.facing ??= r.yaw) : r.yaw, 7, delta); // face the camera
    const afloat = boat.aboard || swim.on;
    if (boat.aboard) {
      const wheel = MathUtils.clamp(strafe - turn, -1, 1), before = boat.heading;
      stepBoat(boat, shooting ? 0 : MathUtils.clamp(forward, -1, 1), shooting ? 0 : wheel, delta);
      // The view turns with the boat, and comes back behind it once the visitor stops looking round.
      yaw.current += boat.heading - before;
      if (boat.speed > 1 && performance.now() / 1000 - lookedAt.current > 1.5) yaw.current = dampAngle(yaw.current, boat.heading + Math.PI, 1.6, delta);
      const s = Math.sin(boat.heading), c = Math.cos(boat.heading);
      b.x = boat.x + s * BOAT.seat.z; b.z = boat.z + c * BOAT.seat.z; b.y = b.floor = waves.y + BOAT.seat.y; b.heading = boat.heading;
      b.vx = b.vz = b.vy = 0; b.speed = boat.speed; b.grounded = true;
    } else if (swim.on) {
      const push = Math.min(1, Math.hypot(dir.x, dir.z)), len = Math.hypot(dir.x, dir.z) || 1;
      if (stepSwim(b, dir.x / len * push, dir.z / len * push, sprint, delta, state.reducedMotion) === "out") { swim.on = false; swim.lie = 0; b.vx = b.vz = 0; }
    } else swim.lie = 0;
    tell(!boat.aboard && !shooting && swim.climb < 0 && Math.abs(b.y) < 2.5 && Math.hypot(b.x - boat.x, b.z - boat.z) < BOAT.reach);
    if (!hero.seat && !afloat) stepBody(b, { dx: dir.x, dz: dir.z, top, run: sprint, jump }, delta, env, !third);
    if (!afloat && !boat.aboard && mustSwim(b)) { swim.on = true; swim.lie = 0; swim.climb = -1; }
    if (!hero.seat && !afloat) {
      const [x, z] = giveWay(b.x, b.z, b.y);
      // Outdoors the rooms' own collision does not apply, so it is always checked there.
      if (b.y < .5 || !b.grounded && b.floor < .5) [b.x, b.z] = env.resolve(x, z, MOVE.outdoor.radius, b.floor, SEA_REACH, b.grounded ? 0 : b.y);
      else if (x !== b.x || z !== b.z) [b.x, b.z] = env.resolve(x, z, MOVE.indoor.radius, b.floor);
    }
    moving = b.speed > .15 || pending > .01;
    // Footstep-synced bob in first person (stride about 0.75 m); none for reduced motion.
    bob.current += b.speed * delta * (Math.PI * 2 / 0.75) * .5;
    const bobY = afloat || state.reducedMotion || third || !b.grounded ? 0 : Math.sin(bob.current * 2) * .035 * Math.min(1, b.speed / 3);
    const head = b.y + EYE_HEIGHT + bobY + (boat.aboard ? -.28 : swim.on ? .1 : 0);

    if (third) {
      r.yaw = r.snap ? yaw.current : dampAngle(r.yaw, yaw.current, 14, delta);
      r.pitch = r.snap ? pitch.current : damp(r.pitch, pitch.current, 14, delta);
      const ty = b.y + (shooting ? PHOTO.pivot - (hero.seat ? .3 : 0) - photo.lift : ARM.pivot) + (swim.on ? .75 : 0);
      const [px, pz] = hero.seat || afloat ? [b.x, b.z] : clearPivot(env, b.x, ty, b.z, ARM.radius, b.floor);
      if (r.snap) r.pivot.set(px, ty, pz);
      else r.pivot.set(damp(r.pivot.x, px, 10, delta), damp(r.pivot.y, ty, 10, delta), damp(r.pivot.z, pz, 10, delta));
      const cp = Math.cos(r.pitch);
      const fx = -Math.sin(r.yaw) * cp, fy = Math.sin(r.pitch), fz = -Math.cos(r.yaw) * cp;
      const room = shooting ? 0 : shoulderRoom(env, r.pivot.x, r.pivot.z, r.yaw, ARM.shoulder, ARM.radius, b.floor);
      const shoulder = r.shoulder = r.snap || room < r.shoulder ? room : damp(r.shoulder, room, 5, delta);
      const p0: [number, number, number] = [r.pivot.x + Math.cos(r.yaw) * shoulder, r.pivot.y, r.pivot.z - Math.sin(r.yaw) * shoulder];
      const inside = insideHall(b.x, b.z, b.y);
      const want = shooting ? photo.arm : inside ? Math.min(r.zoom, ARM.indoor) : r.zoom + (boat.aboard ? 2.4 : 0);
      const safe = castArm(hero.seat ? seatedEnv : env, p0, [-fx, -fy, -fz], want, ARM.radius, ARM.margin, b.floor, Infinity);
      // Pull in at once, return slowly.
      r.arm = safe < r.arm ? (r.arm - safe > .4 ? safe : damp(r.arm, safe, 40, delta)) : damp(r.arm, safe, shooting ? 9 : 2.5, delta);
      r.arm = Math.min(r.arm, safe + .02);
      r.snap = false;
      camera.position.set(p0[0] - fx * r.arm, p0[1] - fy * r.arm, p0[2] - fz * r.arm);
      if (afloat) camera.position.y = Math.max(camera.position.y, SEA_LEVEL + .45);
      camera.rotation.set(r.pitch, r.yaw, 0, "YXZ");
      const wantFov = shooting ? PHOTO.fov : !state.reducedMotion && sprint && b.speed > 3 ? ARM.sprintFov : ARM.fov;
      r.fov = damp(r.fov || ARM.fov, wantFov, 6, delta);
      const cam = camera as PerspectiveCamera;
      const lens = shooting ? r.fov : lensFor(r.fov, cam.aspect);
      if (Math.abs(cam.fov - lens) > .02) { cam.fov = lens; cam.updateProjectionMatrix(); }
      if (avatar.current) {
        avatar.current.visible = true;
        // In the water the body lies forward about its shoulders, which stay at the surface.
        const tilt = swim.on ? .16 + swim.lie * 1.14 : 0, arm = SWIM.shoulders;
        avatar.current.position.set(b.x, b.y, b.z);
        avatar.current.rotation.set(tilt, b.heading, 0, "YXZ");
        if (swim.on) { const s = Math.sin(tilt) * arm; avatar.current.position.set(b.x - Math.sin(b.heading) * s, b.y + arm * (1 - Math.cos(tilt)) + swim.lie * .03, b.z - Math.cos(b.heading) * s); }
        else if (boat.aboard) avatar.current.rotation.set(waves.pitch, b.heading, waves.roll, "YXZ");
        const dist = Math.hypot(camera.position.x - b.x, camera.position.y - (b.y + 1.5), camera.position.z - b.z);
        const c = control.current;
        c.speed = afloat ? 0 : b.speed; c.air = !b.grounded; c.grounded = !afloat && !boat.aboard; c.opacity = MathUtils.clamp((dist - .9) / .35, 0, 1);
        c.sit = !!hero.seat || boat.aboard; c.gesture = hero.gesture;
        c.look = shooting && hero.gesture !== "phone" ? camera.position : null;
        // The sun does not reach indoors, so a soft patch keeps the feet on the floor there. It stays down during a jump.
        if (blob.current) { blob.current.visible = inside; blob.current.position.y = (b.grounded ? soleHeight(b.x, b.z, b.floor) : b.floor) - b.y + .035; }
      }
    } else {
      camera.position.set(b.x, head, b.z);
      camera.rotation.set(pitch.current, yaw.current, 0, "YXZ");
      const cam = camera as PerspectiveCamera;
      const lens = shooting ? photo.fov : lensFor(r.baseFov, cam.aspect);
      if (Math.abs(cam.fov - lens) > .02) { cam.fov = damp(cam.fov, lens, 8, delta); cam.updateProjectionMatrix(); }
      r.fov = ARM.fov;
      if (avatar.current) avatar.current.visible = false;
    }
    playerState.x = b.x; playerState.y = b.y; playerState.z = b.z; playerState.yaw = yaw.current; playerState.speed = b.speed; playerState.fly = false; playerState.ground = b.y;
    void moving;
    if (inspect) { camera.position.set(inspect[0], inspect[1], inspect[2]); camera.rotation.set(inspect[4], inspect[3], 0, "YXZ"); }
  });

  return <>
    {mode === "aerial" && <OrbitControls makeDefault zoomToCursor enabled={bridge.current.enabled} target={[0, 0, 0]} minDistance={30} maxDistance={650} maxPolarAngle={Math.PI / 2 - .05} />}
    <group ref={avatar} visible={false}>
      {mode === "third" && <Suspense fallback={null}><Human person={HERO_ID} control={control} unique shadows hero /><Swimmer body={avatar} /></Suspense>}
      <Patch ref={blob} visible={false} scale={[.85, 1, .85]} />
    </group>
  </>;
}
