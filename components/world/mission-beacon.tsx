"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import { AdditiveBlending, BufferAttribute, BufferGeometry, CanvasTexture, Color, DoubleSide, type Group, type Mesh, type Points, PointsMaterial, Vector3 } from "three";
import { insideHall } from "./layout";
import { CELEBRATE_EVENT, mission, targetOf, waypoint } from "./mission";
import { findRoute } from "./mission-route";
import { playerState } from "./player-state";
import { useDispose } from "./use-dispose";

const GOLD = "#ffc247";

/** Marks the next door, stair or exhibit on the way: a light shaft outdoors, a floating pointer indoors. */
export function MissionBeacon({ paused }: { paused: boolean }) {
  const root = useRef<Group>(null), shaft = useRef<Mesh>(null), pointer = useRef<Mesh>(null), ring = useRef<Mesh>(null);
  const wait = useRef(0);
  const fade = useMemo(() => {
    const c = document.createElement("canvas"); c.width = 4; c.height = 128;
    const g = c.getContext("2d")!, ramp = g.createLinearGradient(0, 0, 0, 128);
    ramp.addColorStop(0, "rgba(255,255,255,0)"); ramp.addColorStop(1, "rgba(255,255,255,.85)");
    g.fillStyle = ramp; g.fillRect(0, 0, 4, 128);
    return new CanvasTexture(c);
  }, []);
  useDispose(() => fade.dispose(), [fade]);
  useEffect(() => () => { waypoint.on = false; }, []);
  useFrame(({ clock }, delta) => {
    const group = root.current;
    if (!group) return;
    if ((wait.current -= delta) <= 0) {
      wait.current = 0.25;
      if (!paused) mission.at(playerState.x, playerState.y, playerState.z);
      const step = paused ? null : mission.current();
      waypoint.on = !!step;
      if (step) {
        const target = targetOf(step), [x, z] = target.position;
        const route = findRoute(playerState, { x, y: target.floor ?? 0, z });
        Object.assign(waypoint, route.next, { distance: route.distance });
      }
    }
    // On the spot the marker would fill the view, and the prompt takes over.
    group.visible = waypoint.on && waypoint.distance > 3;
    if (!group.visible) return;
    const t = clock.elapsedTime;
    group.position.set(waypoint.x, waypoint.y, waypoint.z);
    const outdoors = !insideHall(playerState.x, playerState.z, playerState.y);
    if (shaft.current) shaft.current.visible = outdoors && Math.hypot(waypoint.x - playerState.x, waypoint.z - playerState.z) > 9;
    // From indoors, a marker far off outside would only be a dot in the doorway.
    const close = outdoors || Math.hypot(waypoint.x - playerState.x, waypoint.z - playerState.z) < 60;
    if (ring.current) ring.current.visible = close;
    if (pointer.current) { pointer.current.visible = close; pointer.current.position.y = 2.75 + Math.sin(t * 2.4) * 0.14; pointer.current.rotation.y = t * 1.6; }
    if (ring.current) ring.current.scale.setScalar(1 + Math.sin(t * 2.4) * 0.08);
  });
  return (
    <group ref={root} visible={false}>
      <mesh ref={shaft} position-y={22} renderOrder={3}><cylinderGeometry args={[0.55, 0.55, 44, 16, 1, true]} /><meshBasicMaterial map={fade} color={GOLD} transparent opacity={0.7} depthWrite={false} side={DoubleSide} forceSinglePass toneMapped={false} fog={false} /></mesh>
      <mesh ref={pointer} rotation-x={Math.PI}><coneGeometry args={[0.2, 0.42, 4]} /><meshBasicMaterial color={GOLD} toneMapped={false} /></mesh>
      <mesh ref={ring} rotation-x={-Math.PI / 2} position-y={0.07}><ringGeometry args={[0.62, 0.78, 40]} /><meshBasicMaterial color={GOLD} transparent opacity={0.85} depthWrite={false} toneMapped={false} /></mesh>
    </group>
  );
}

const BURSTS = 7, SPARKS = 70, LIFE = 2.4;
/** A few fireworks when the mission is finished or a secret is found. They wait until the visitor is outdoors. */
export function Fireworks() {
  const points = useRef<Points>(null);
  const began = useRef(-1), start = useRef(false);
  const kit = useMemo(() => {
    const n = BURSTS * SPARKS, geometry = new BufferGeometry();
    geometry.setAttribute("position", new BufferAttribute(new Float32Array(n * 3), 3));
    geometry.setAttribute("color", new BufferAttribute(new Float32Array(n * 3), 3));
    const directions = Array.from({ length: n }, (_, i) => {
      const u = ((i % SPARKS + 0.5) / SPARKS) * 2 - 1, a = i * 2.399963, r = Math.sqrt(1 - u * u);
      return new Vector3(Math.cos(a) * r, u, Math.sin(a) * r).multiplyScalar(9 + (i % 7) * 0.6);
    });
    const dot = document.createElement("canvas"); dot.width = dot.height = 32;
    const g = dot.getContext("2d")!, glow = g.createRadialGradient(16, 16, 0, 16, 16, 16);
    glow.addColorStop(0, "#fff"); glow.addColorStop(0.35, "rgba(255,255,255,.75)"); glow.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = glow; g.fillRect(0, 0, 32, 32);
    const material = new PointsMaterial({ map: new CanvasTexture(dot), size: 1.5, vertexColors: true, transparent: true, depthWrite: false, blending: AdditiveBlending, toneMapped: false, fog: false });
    const hues = ["#ffd166", "#ff6b5e", "#6fd3ff", "#9ef07f", "#ff9ee5", "#fff1c9", "#ffb347"].map((c) => new Color(c));
    const centres = Array.from({ length: BURSTS }, () => new Vector3());
    return { geometry, material, directions, hues, centres };
  }, []);
  useDispose(() => { kit.geometry.dispose(); kit.material.map?.dispose(); kit.material.dispose(); }, [kit]);
  useEffect(() => {
    const go = () => { start.current = true; };
    window.addEventListener(CELEBRATE_EVENT, go);
    return () => window.removeEventListener(CELEBRATE_EVENT, go);
  }, []);
  useFrame(({ clock, camera }) => {
    const mesh = points.current;
    if (!mesh) return;
    const now = clock.elapsedTime;
    if (start.current && !insideHall(playerState.x, playerState.z, playerState.y)) {
      start.current = false; began.current = now;
      const ahead = camera.getWorldDirection(new Vector3()).setY(0).normalize();
      kit.centres.forEach((c, i) => c.copy(camera.position).addScaledVector(ahead, 62 + (i % 3) * 10)
        .add(new Vector3(-ahead.z, 0, ahead.x).multiplyScalar((i - (BURSTS - 1) / 2) * 11)).setY(24 + (i * 7 % 12)));
    }
    const age = now - began.current;
    mesh.visible = began.current >= 0 && age < BURSTS * 0.55 + LIFE;
    if (!mesh.visible) return;
    const position = kit.geometry.attributes.position as BufferAttribute, colour = kit.geometry.attributes.color as BufferAttribute;
    for (let b = 0; b < BURSTS; b++) {
      const t = age - b * 0.55, on = t > 0 && t < LIFE, spread = on ? 1 - Math.exp(-2.6 * t) : 0, glow = on ? (1 - t / LIFE) ** 1.5 : 0;
      for (let i = b * SPARKS; i < (b + 1) * SPARKS; i++) {
        const d = kit.directions[i], c = kit.centres[b], h = kit.hues[b];
        position.setXYZ(i, c.x + d.x * spread, c.y + d.y * spread - (on ? 1.6 * t * t : 0), c.z + d.z * spread);
        colour.setXYZ(i, h.r * glow, h.g * glow, h.b * glow);
      }
    }
    position.needsUpdate = true; colour.needsUpdate = true;
  });
  return <points ref={points} visible={false} frustumCulled={false} geometry={kit.geometry} material={kit.material} />;
}
