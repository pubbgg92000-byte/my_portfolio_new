"use client";

import { Html } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { Suspense, useEffect, useRef, useState } from "react";
import { MathUtils, type Group } from "three";
import { isPhone } from "./quality";
import { groundHeight, insideHall } from "./layout";
import { aria } from "./mission";
import { canSee } from "./people-view";
import { Human, type HumanControl, newControl } from "./people-human";
import { framedStop, isPortrait, TOUR, type TourEvent, robotRoute } from "./tour";
import styles from "./world.module.css";

/** Top ground speed of a walking leg between tour stops (the captured run cycle is about 3.2 m/s). */
const SPEED = 3;
const ACCEL = 3.2;
/** ARIA walks only the last few metres of each leg, so she is in view when the visitor arrives. */
const APPROACH = 6;
/** Rough storey heights used only to place her on the right floor after an indoor transfer. */

/** ARIA, the human guide: waits at the plaza, then walks each tour stop (using instant transfers indoors). */
export function Guide() {
  const elevation = useRef<number>(0);
  const body = useRef<Group>(null);
  const position = useRef<[number, number]>([...TOUR[0].robot]);
  const route = useRef<[number, number][]>([]);
  const waveUntil = useRef(0);
  const speed = useRef(0);
  const heading = useRef(Math.PI);
  const control = useRef<HumanControl>(newControl());
  const phone = useRef(isPhone());
  const [nearby, setNearby] = useState(true);
  const [touring, setTouring] = useState(false);
  const touringRef = useRef(false);

  useEffect(() => {
    const onTour = (event: Event) => {
      const { step } = (event as CustomEvent<TourEvent>).detail;
      setTouring(step !== null);
      touringRef.current = step !== null;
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

  useFrame(({ camera, clock }, rawDelta) => {
    const delta = Math.min(rawDelta, 0.05);
    const group = body.current;
    if (!group) return;
    const c = control.current;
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
    group.rotation.y = heading.current;
    elevation.current = MathUtils.damp(elevation.current, groundHeight(...position.current, elevation.current), 14, delta);
    group.position.set(position.current[0], elevation.current, position.current[1]);
    aria.x = position.current[0]; aria.y = elevation.current; aria.z = position.current[1];
    const d2 = camera.position.distanceToSquared(group.position);
    c.lod = d2 > (phone.current ? 5 * 5 : 15 * 15);
    const close = d2 < 17 * 17;
    c.hidden = !close && !canSee(camera, group.position.x, group.position.y, group.position.z);
    group.visible = !c.hidden;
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

  return (
    <group ref={body} position={[TOUR[0].robot[0], 0, TOUR[0].robot[1]]}
      onClick={(event) => { event.stopPropagation(); if (!touring) window.dispatchEvent(new CustomEvent("world:tour-start")); }}
      onPointerOver={() => { document.body.style.cursor = "pointer"; }}
      onPointerOut={() => { document.body.style.cursor = ""; }}>
      <Suspense fallback={null}><Human person="aria" control={control} shadows /></Suspense>
      {nearby && <Html position={[0, 2.0, 0]} occlude center zIndexRange={[5, 0]}>
        <span className={styles.guideTag}>{touring ? "ARIA" : "ARIA · TAP FOR A TOUR"}</span>
      </Html>}
    </group>
  );
}
