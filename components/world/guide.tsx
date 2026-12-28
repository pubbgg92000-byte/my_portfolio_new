"use client";

import { Html } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { type Camera, MathUtils, type Group } from "three";
import { Aria, type Company, greeting, placeFor } from "./aria-mind";
import { ariaVoice } from "./aria-voice";
import { Patch } from "./contact-shadow";
import { count, openDraws, PERSON, take } from "./draw-budget";
import { driveState } from "./drive-state";
import { ride } from "./ride";
import { currentCar } from "./beauty-car-clearance";
import { crowdNow, photo } from "./hero-actions";
import { loadNav, navNow } from "./nav";
import { useSharedCrowd } from "./people";
import type { WorldPanel } from "./places";
import { playerState } from "./player-state";
import { useVisits, visits } from "./visit";
import type { Round } from "./walker";
import { isPhone } from "./quality";
import { groundHeight, insideHall } from "./layout";
import { aria } from "./mission";
import { canSee } from "./people-view";
import { SeatedRider } from "./car-cabin";
import { type HumanControl, newControl } from "./people-human";
import { framedStop, isPortrait, TOUR, type TourEvent, robotRoute } from "./tour";
import styles from "./world.module.css";

/** Top ground speed of a walking leg between tour stops (the captured run cycle is about 3.2 m/s). */
const SPEED = 3;
const ACCEL = 3.2;
/** ARIA walks only the last few metres of each leg, so she is in view when the visitor arrives. */
const APPROACH = 6;
/** The visitor, whom she walks round. */
const around: Round[] = [{ x: 0, z: 0, radius: .4, reach: 1.25 }];
/** Metres from the visitor when she walks up to them at the start. */
const MEET = 13;

/** ARIA, the human guide. On her own she walks beside the visitor (aria-mind.ts); on the tour she goes from stop to stop. */
export function Guide({ entered }: { entered: boolean }) {
  const mind = useRef<Aria>(null!);
  mind.current ??= new Aria(TOUR[0].robot[0], 0, TOUR[0].robot[1], Math.PI);
  const met = useRef(false), hailed = useRef(false);
  const following = useVisits().guide;
  const followingRef = useRef(following);
  followingRef.current = following;
  /** Where she stands, for everybody who has to walk round her. */
  const self = useMemo(() => [{ x: TOUR[0].robot[0], z: TOUR[0].robot[1], floor: 0 }], []);
  useSharedCrowd(self);
  useEffect(() => { if (entered) { visits.open(); void loadNav(); } }, [entered]);
  useEffect(() => { if (!following) { mind.current.halt(); mind.current.hush(); } else if (met.current) mind.current.hail({ id: "again", title: "Here I am", text: "Lead the way." }, 3); }, [following]);
  useEffect(() => {
    const opened = (event: Event) => { const d = (event as CustomEvent<WorldPanel>).detail; if ("slug" in d) visits.saw(`${d.kind}:${d.slug}`); ariaVoice.quiet(); };
    window.addEventListener("world:panel", opened);
    return () => window.removeEventListener("world:panel", opened);
  }, []);
  const elevation = useRef<number>(0);
  const body = useRef<Group>(null);
  const position = useRef<[number, number]>([...TOUR[0].robot]);
  const route = useRef<[number, number][]>([]);
  const waveUntil = useRef(0);
  const speed = useRef(0);
  const heading = useRef(Math.PI);
  const control = useRef<HumanControl>({ ...newControl(), grounded: true });
  const phone = useRef(isPhone());
  const shadeMesh = useRef<Group>(null);
  const calm = useRef(false);
  useEffect(() => {
    const q = matchMedia("(prefers-reduced-motion: reduce)"), set = () => { calm.current = q.matches; };
    set(); q.addEventListener("change", set);
    return () => q.removeEventListener("change", set);
  }, []);
  const company = useRef<Company>({ x: 0, y: 0, z: 0, yaw: 0, speed: 0, away: false, cx: 0, cz: 0 });
  /** What her seat in the car needs to know, as it stands now. */
  const rideIo = (quiet = false) => ({ ride, nav: navNow(), reduced: calm.current, speed: Math.abs(driveState.speed), visitor: company.current, quiet });
  /** Back on her own feet and upright: out of the seat, or stopped on her way to the car. */
  const standUp = () => {
    const m = mind.current;
    if (m.passenger.active) m.passenger.drop(rideIo());
    control.current.sit = false;
    body.current?.rotation.set(0, heading.current = m.heading, 0);
    if (shadeMesh.current) shadeMesh.current.visible = true;
  };
  // The car moves after her own frame has run: it calls back once it has, and she sits where the seat now is.
  useEffect(() => {
    ride.moved = () => {
      const pas = mind.current.passenger, group = body.current;
      if (!group || touringRef.current || !pas.held) return;
      if (pas.update(0, rideIo(!followingRef.current)) && pas.pose) {
        const o = pas.pose, p = mind.current.position;
        group.position.set(o.x, o.y, o.z); group.quaternion.set(...o.q);
        // What the map, the residents and the camera read of her moves with her.
        aria.x = self[0].x = p.x; aria.y = self[0].floor = p.y; aria.z = self[0].z = p.z;
      }
    };
    return () => { ride.moved = null; ride.boarding = null; };
  }, [self]);
  const standUpNow = useRef(standUp);
  standUpNow.current = standUp;
  const [nearby, setNearby] = useState(true);
  const [touring, setTouring] = useState(false);
  const touringRef = useRef(false);

  useEffect(() => {
    const onTour = (event: Event) => {
      const { step } = (event as CustomEvent<TourEvent>).detail;
      setTouring(step !== null);
      const was = touringRef.current;
      touringRef.current = step !== null;
      const m = mind.current;
      if (step === null) { if (was) m.place(position.current[0], elevation.current, position.current[1]); }
      else {
        // The tour goes on foot: out of the car first, and upright (the seat's tilt would otherwise stay on her).
        standUpNow.current();
        position.current = [m.position.x, m.position.z]; elevation.current = m.position.y; met.current = true; ariaVoice.say(null); m.hush();
      }
      if (step === null) { route.current = []; return; }
      const stop = framedStop(step, isPortrait());
      if (insideHall(...position.current) || insideHall(...stop.robot)) {
        position.current = [...stop.robot];
        elevation.current = stop.view.floor ?? 0;
        route.current = [];
        speed.current = 0;
        waveUntil.current = Infinity;
        return;
      }
      const legs = robotRoute(position.current, stop.robot);
      const [x, z] = stop.robot;
      const [fromX, fromZ] = legs.length > 1 ? legs[legs.length - 2] : position.current;
      const leg = Math.hypot(x - fromX, z - fromZ);
      const back = Math.min(leg, APPROACH) / (leg || 1);
      position.current = [x + (fromX - x) * back, z + (fromZ - z) * back];
      route.current = [stop.robot];
    };
    window.addEventListener("world:tour", onTour);
    return () => window.removeEventListener("world:tour", onTour);
  }, []);

  useFrame(({ camera, clock, size, gl }, rawDelta) => {
    openDraws(gl.info.render, rawDelta, phone.current);
    company.current.narrow = size.width < size.height * .8;
    const delta = Math.min(rawDelta, 0.05);
    const group = body.current;
    if (!group) return;
    const c = control.current;
    // Her mouth goes with what she says; on the tour with her hands.
    c.speaking = touringRef.current ? undefined : ariaVoice.speaking();
    ride.boarding = null;
    if (!touringRef.current) { alone(group, c, camera, delta); ride.boarding = mind.current.passenger.boarding; return; }
    const [x, z] = position.current;
    const next = route.current[0];
    let wantYaw = heading.current;
    if (next) {
      const dx = next[0] - x, dz = next[1] - z;
      const distance = Math.hypot(dx, dz);
      // Brake smoothly so she stops on the mark instead of skidding.
      const target = Math.min(SPEED, Math.sqrt(2 * ACCEL * Math.max(distance - .05, 0)) + .2);
      speed.current += MathUtils.clamp(target - speed.current, -ACCEL * 1.4 * delta, ACCEL * delta);
      const step = Math.min(distance, speed.current * delta);
      position.current = distance < 0.06 ? [...next] : [x + (dx / distance) * step, z + (dz / distance) * step];
      if (distance < 0.06) {
        route.current.shift();
        if (!route.current.length) { waveUntil.current = clock.elapsedTime + 2.5; speed.current = 0; }
      }
      wantYaw = Math.atan2(dx, dz);
    } else {
      speed.current = Math.max(0, speed.current - ACCEL * 2 * delta);
      // Face the visitor while waiting.
      wantYaw = Math.atan2(camera.position.x - x, camera.position.z - z);
    }
    heading.current += (MathUtils.euclideanModulo(wantYaw - heading.current + Math.PI, Math.PI * 2) - Math.PI) * (1 - Math.exp(-(next ? 9 : 4) * delta));
    group.rotation.set(0, heading.current, 0);
    c.sit = false;
    elevation.current = MathUtils.damp(elevation.current, groundHeight(...position.current, elevation.current), 14, delta);
    group.position.set(position.current[0], elevation.current, position.current[1]);
    aria.x = self[0].x = position.current[0]; aria.y = self[0].floor = elevation.current; aria.z = self[0].z = position.current[1];
    const d2 = camera.position.distanceToSquared(group.position);
    c.lod = d2 > (phone.current ? 5 * 5 : 15 * 15);
    const close = d2 < 17 * 17;
    c.hidden = !close && !canSee(camera, group.position.x, group.position.y, group.position.z);
    group.visible = !c.hidden;
    drawn(c);
    if (close !== nearby) setNearby(close);
    // Behaviour: wave hello, then explain; look at the visitor throughout.
    c.speed = speed.current;
    const t = clock.elapsedTime;
    if (next) c.gesture = "none";
    else if (!touringRef.current) c.gesture = d2 < 26 * 26 ? "wave" : "none";
    else if (t < waveUntil.current) c.gesture = "wave";
    else c.gesture = Math.floor(t / 7) % 2 ? "present" : "talk";
    c.look = !next && d2 < 22 * 22 ? { x: camera.position.x, y: camera.position.y, z: camera.position.z } : null;
  });

  /** Off the tour: beside the visitor, or waiting where she was left. */
  /** She is always in the picture, and counted there; her cast shadow only when the frame has room for it (draw-budget.ts). */
  function drawn(c: HumanControl) {
    const cost = c.lod ? PERSON.plain : PERSON.sharp;
    if (!c.hidden) count(phone.current ? 2 : 1, cost);
    c.shadow = !c.hidden && !phone.current && take(1, cost);
  }
  /** What she says is remembered between visits, except the passing remarks of a drive or a flight. */
  function remember(id: string) { if (id !== "hello" && id !== "again" && !/^(in|ride:|hill:|fly:)/.test(id)) visits.saw(id); }
  /** On foot towards the car: drawn like any walker. */
  function walkToCar(group: Group, c: HumanControl, camera: Camera, m: Aria) {
    const p = m.position;
    group.position.set(p.x, p.y, p.z); group.rotation.set(0, heading.current = m.heading, 0);
    aria.x = self[0].x = p.x; aria.y = self[0].floor = p.y; aria.z = self[0].z = p.z;
    c.hidden = false; group.visible = true; c.speed = m.stride; c.gesture = "none"; c.look = m.look; c.sit = false;
    c.lod = camera.position.distanceToSquared(group.position) > (phone.current ? 1.7 ** 2 : 15 * 15);
    drawn(c);
    if (m.say) { ariaVoice.say(m.say); remember(m.say.id); } else ariaVoice.say(null);
  }
  function alone(group: Group, c: HumanControl, camera: Camera, dt: number) {
    const m = mind.current, nav = navNow(), v = company.current, p = m.position;
    v.x = playerState.x; v.y = playerState.y; v.z = playerState.z; v.yaw = playerState.yaw; v.speed = playerState.speed;
    m.car = currentCar.width ? currentCar : null;
    v.cx = camera.position.x; v.cz = camera.position.z; v.away = driveState.active;
    // Flying: she works from the land below, and keeps off the camera (aria-mind.ts).
    v.fly = playerState.fly; v.lift = v.fly ? playerState.y - playerState.ground : undefined; v.ey = v.fly ? playerState.y : undefined;
    if (v.fly) v.y = playerState.ground;
    // Sent away (G), she does not come to the car; already in her seat she keeps it, silent, until the visitor gets out.
    if (!following && m.passenger.active && !m.passenger.held) standUp();
    if ((following && ride.on) || m.passenger.active) {
      const pas = m.passenger, held = pas.update(dt, rideIo(!following));
      if (shadeMesh.current) shadeMesh.current.visible = !pas.held;
      if (pas.hidden) { aria.x = self[0].x = p.x; aria.y = self[0].floor = p.y; aria.z = self[0].z = p.z; c.hidden = true; group.visible = false; return; }
      if (held && pas.pose) {
        const o = pas.pose;
        group.position.set(o.x, o.y, o.z); group.quaternion.set(...o.q);
        heading.current = m.heading; aria.x = self[0].x = p.x; aria.y = self[0].floor = p.y; aria.z = self[0].z = p.z;
        c.hidden = false; group.visible = true; c.sit = o.sit; c.speed = 0; c.gesture = pas.gesture; c.look = pas.look; c.shadow = false;
        c.lod = camera.position.distanceToSquared(group.position) > (phone.current ? 3 * 3 : 15 * 15);
        count(phone.current ? 2 : 1, c.lod ? PERSON.plain : PERSON.sharp);
        if (m.say && following) { ariaVoice.say(m.say); remember(m.say.id); } else ariaVoice.say(null);
        return;
      }
      // Walking to the car, or just out of it: on her own feet.
      m.gesture = "none"; m.look = pas.look; m.rounds = []; m.others = crowdNow.people; m.own = self[0];
      if (pas.active) { m.before(); m.update(dt); m.after(dt, nav); walkToCar(group, c, camera, m); return; }
    }
    c.sit = false;
    if (shadeMesh.current) shadeMesh.current.visible = true;
    if (entered && !met.current && nav && following) {
      // She comes to meet the visitor, from the front.
      met.current = true;
      const at = nav.nearest([v.x - Math.sin(v.yaw) * MEET + 1.5, v.y, v.z - Math.cos(v.yaw) * MEET], 3);
      if (at && Math.hypot(p.x - v.x, p.z - v.z) > MEET) m.place(...at);
    }
    m.others = crowdNow.people; m.own = self[0]; around[0].x = v.x; around[0].z = v.z; m.rounds = v.away ? [] : around;
    if (entered && following && met.current) {
      if (!hailed.current && Math.hypot(p.x - v.x, p.z - v.z) < 7) {
        hailed.current = true;
        const was = visits.before(), last = [...was.exhibits, ...was.places].map((id) => ({ id, place: placeFor(id) })).find((l) => l.place);
        m.hail(greeting(visits.get().count, last?.place ? { title: last.place.label, go: last.place.id } : undefined), 9);
      }
      m.keepUp(dt, nav, v, (x, y, z) => Math.hypot(camera.position.x - x, camera.position.z - z) < 70 && canSee(camera, x, y, z));
      if (!hailed.current) { m.hush(); m.told.clear(); }
    } else { m.gesture = "none"; m.look = null; if (Math.hypot(p.x - v.x, p.z - v.z) < 9) { m.faceTo = Math.atan2(v.x - p.x, v.z - p.z); m.gesture = "wave"; m.look = { x: v.x, y: v.y + 1.6, z: v.z }; } }
    m.before(); m.update(dt); m.after(dt, nav);
    if (m.say) { ariaVoice.say(m.say); remember(m.say.id); } else ariaVoice.say(null);
    group.position.set(p.x, p.y, p.z); group.rotation.set(0, heading.current = m.heading, 0);
    aria.x = self[0].x = p.x; aria.y = self[0].floor = p.y; aria.z = self[0].z = p.z;
    const d2 = camera.position.distanceToSquared(group.position), close = d2 < 17 * 17;
    // She is in every picture now, so on a phone she is drawn in full only right in front of the camera.
    c.lod = d2 > (phone.current ? 1.7 ** 2 : 15 * 15);
    // While the visitor dresses she stands behind the wardrobe panel: half of her beside it is only in the way.
    c.hidden = photo.dressing || d2 > 9 && !canSee(camera, p.x, p.y, p.z);
    group.visible = !c.hidden;
    drawn(c);
    if (close !== nearby) setNearby(close);
    c.speed = m.stride; c.gesture = m.gesture; c.look = m.look;
  }

  return (
    <group ref={body} name="aria" position={[TOUR[0].robot[0], 0, TOUR[0].robot[1]]}>
      <Suspense fallback={null}><SeatedRider person="aria" control={control} seated={() => (mind.current.passenger.held ? mind.current.passenger.b : 0)} /></Suspense>
      {phone.current ? <Patch ref={shadeMesh} scale={[.8, 1, .8]} /> : null}
      {nearby && (touring || !following) && <Html position={[0, 2.0, 0]} occlude center zIndexRange={[5, 0]}>
        {touring ? <span className={styles.guideTag}>ARIA</span> :
          <button type="button" className={styles.guideTag} onClick={() => window.dispatchEvent(new CustomEvent("world:tour-start"))}>ARIA · Start tour</button>}
      </Html>}
    </group>
  );
}
