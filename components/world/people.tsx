"use client";

import { useFrame } from "@react-three/fiber";
import { Suspense, useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { DynamicDrawUsage, type Group, type InstancedMesh, Matrix4 } from "three";
import { fresh } from "./dice";
import { Human, type HumanControl, newControl } from "./people-human";
import { Batch } from "./batch";
import { count, openDraws, PERSON, sharpFits, take } from "./draw-budget";
import { contactShade, patches } from "./contact-shadow";
import type { Body } from "./people-outside";
import { inPicture } from "./people-view";
import { type Agent, BENCHES, corridorsFor, createCrowd, type Hazard, MAKER_SITE, stepCrowd } from "./people-crowd";
import { crowdNow, hero, seatsTaken } from "./hero-actions";
import { tourViews } from "./tour";
import { isPhone } from "./quality";
import { playerState } from "./player-state";
import { driveState } from "./drive-state";
import { driveObstacles } from "./traffic-drive-physics";

let phone: boolean | undefined;
const PHONE = () => (phone ??= isPhone());
/** About 12 visitors on desktop, fewer on small screens. */
const countForScreen = () => typeof window === "undefined" ? 0 : window.innerWidth < 700 ? 5 : 12;

/** Anybody out of doors, drawn where their `body` says. They stand on the ground and rest while out of the picture. */
export function Visitor({ agent, ground = false }: { agent: Body; ground?: boolean }) {
  const root = useRef<Group>(null);
  const control = useRef<HumanControl>(newControl());
  useFrame(({ camera, gl }, delta) => {
    const g = root.current;
    if (!g) return;
    const y = ground ? agent.floor : 0;
    const dx = camera.position.x - agent.x, dz = camera.position.z - agent.z, d2 = dx * dx + dz * dz;
    const c = control.current;
    c.hidden = d2 > 90 * 90 || (d2 > 16 && !inPicture(camera, agent.x, y, agent.z));
    // Low-detail mesh (15 m) and shadows (8 m) switch with a margin so nobody flickers at the border.
    const sharp = PHONE() ? 6 : 15;
    c.lod = d2 > (c.lod ? sharp - 2 : sharp) ** 2;
    c.shadow = !PHONE() && d2 < (c.shadow ? 8.5 : 7) ** 2; // a phone has the soft patch only, as for the residents
    c.far = d2 > 30 * 30;
    // Beyond 30 m a visitor is optional and asks for a place in the frame; nearer ones are counted, so that the
    // budget does not take them for part of the place (draw-budget.ts). The residents ask first: they are mounted first.
    if (!c.hidden) {
      openDraws(gl.info.render, delta, PHONE());
      const cost = c.lod ? PERSON.plain : PERSON.sharp;
      if (c.far) c.hidden = !take(1, cost);
      else if (PHONE() && !c.lod) c.lod = !sharpFits();
      else count(c.shadow ? 2 : 1, c.shadow ? cost * 2 : cost);
    }
    agent.gone = c.far && c.hidden;
    g.visible = !c.hidden;
    g.position.set(agent.x, y, agent.z);
    g.rotation.y = agent.heading;
    c.speed = agent.stride; c.gesture = agent.gesture; c.sit = agent.sit; c.look = agent.look; c.holding = agent.holding; c.pour = agent.pour; c.grounded = ground;
  });
  return <group ref={root}><Suspense fallback={null}><Human person={agent.person} outfit={agent.outfit} control={control} shadows /></Suspense></group>;
}

/** Park benches the visitors sit on. */
function Benches() {
  return <Batch>
    {BENCHES.map((b, i) => (
      <group key={i} position={[b.x, 0, b.z]} rotation-y={b.facing}>
        <mesh position={[0, .45, 0]} castShadow><boxGeometry args={[1.7, .07, .5]} /><meshStandardMaterial color="#8a5a35" roughness={.7} /></mesh>
        <mesh position={[0, .78, -.24]} rotation-x={-.12} castShadow><boxGeometry args={[1.7, .38, .05]} /><meshStandardMaterial color="#8a5a35" roughness={.7} /></mesh>
        {[-.6, .6].map((x) => <mesh key={`back${x}`} position={[x, .68, -.25]} rotation-x={-.12} castShadow><boxGeometry args={[.07, .54, .05]} /><meshStandardMaterial color="#2c3238" roughness={.7} /></mesh>)}
        {[-.75, .75].map((x) => <mesh key={x} position={[x, .22, 0]} castShadow><boxGeometry args={[.07, .44, .46]} /><meshStandardMaterial color="#2c3238" roughness={.7} /></mesh>)}
      </group>
    ))}
  </Batch>;
}

const shade = contactShade();
const matrix = new Matrix4();
/** Everybody whose patch is drawn: each group of people hands in its list, and where it sits in the scene. */
type Shaded = Pick<Agent, "x" | "z" | "floor"> & { /** Not drawn just now, so no shade either. */ gone?: boolean; /** Metres across, for something smaller than a person. */ size?: number };
const shaded = new Set<{ agents: readonly Shaded[]; anchor: { current: Group | null } }>();
/** Most patches at once: the crowds, the people outside, the residents, the pigeons. */
const SHADES = 216;
/** A soft patch under every one of these people. Real shadows stop 8 m from the camera. */
export function CrowdShades({ agents }: { agents: readonly Shaded[] }) {
  const anchor = useRef<Group>(null);
  useEffect(() => { const entry = { agents, anchor }; shaded.add(entry); return () => { shaded.delete(entry); }; }, [agents]);
  // Drawn by `Shades`; this only marks the place in the scene, so a hidden group hides its patches too.
  return <group ref={anchor} />;
}
/** The patches of all the groups, in one draw call for the whole world. Mounted once. */
export function Shades() {
  const mesh = useRef<InstancedMesh>(null);
  useLayoutEffect(() => { const m = mesh.current; m?.instanceMatrix.setUsage(DynamicDrawUsage); return () => { m?.dispose(); }; }, []);
  useFrame(() => {
    const m = mesh.current;
    if (!m) return;
    let n = 0;
    for (const { agents, anchor } of shaded) {
      let seen = !!anchor.current;
      for (let o = anchor.current as Group["parent"]; o && seen; o = o.parent) seen = o.visible;
      if (seen) for (const a of agents) if (!a.gone && n < SHADES) m.setMatrixAt(n++, matrix.makeScale(a.size ?? .8, 1, a.size ?? .8).setPosition(a.x, a.floor + .035, a.z));
    }
    for (const patch of patches) {
      let seen = n < SHADES;
      for (let o: Group["parent"] = patch; o && seen; o = o.parent) seen = o.visible;
      if (seen) { patch.updateWorldMatrix(true, false); m.setMatrixAt(n++, patch.matrixWorld); }
    }
    m.count = n; m.instanceMatrix.needsUpdate = true;
  });
  // `dispose={null}` protects the shared shadow, so the positions are freed above.
  return <instancedMesh ref={mesh} args={[shade.geometry, shade.material, SHADES]} frustumCulled={false} dispose={null} />;
}

type Standing = { x: number; z: number; floor?: number };
const crowds = new Set<readonly Standing[]>();
/** Tells the visitor's avatar who is about, so it does not run through them. */
export function useSharedCrowd(agents: readonly Standing[] | undefined) {
  useEffect(() => {
    if (!agents) return;
    const share = () => { crowdNow.people = [...crowds].flat(); };
    crowds.add(agents); share();
    return () => { crowds.delete(agents); share(); };
  }, [agents]);
}

/** Shoppers on Maker Street. Mounted with the street, and only moving while someone is close enough to see them. */
export function Shoppers() {
  const crowd = useMemo(() => createCrowd(PHONE() ? 3 : 7, fresh(41), [], MAKER_SITE), []);
  useSharedCrowd(crowd.agents);
  const info = useRef({ x: 0, z: 0, y: 1.6 });
  const cars = useRef<Hazard[]>([]);
  useFrame((_, delta) => {
    if (Math.hypot(playerState.x - 55, playerState.z - 192) > 130) return;
    info.current.x = playerState.x; info.current.z = playerState.z; info.current.y = playerState.y + 1.6;
    cars.current.length = 0;
    if (driveState.moving) for (const o of driveObstacles) cars.current.push({ x: o.x, z: o.z, radius: o.radius, speed: Math.abs(driveState.speed) });
    stepCrowd(crowd, Math.min(delta, .1), info.current, cars.current);
  });
  return <>
    <CrowdShades agents={crowd.agents} />
    {crowd.agents.map((a) => <Visitor key={a.id} agent={a} />)}
  </>;
}

/** Realistic human visitors strolling, chatting, looking at exhibits and sitting. They greet the player and step aside. */
export function Visitors() {
  const crowd = useMemo(() => {
    const n = countForScreen();
    return n ? createCrowd(n, fresh(2026), corridorsFor(tourViews())) : null;
  }, []);
  useSharedCrowd(crowd?.agents);
  const info = useRef({ x: 0, z: 0, y: 1.6 });
  const cars = useRef<Hazard[]>([]);
  useFrame((_, delta) => {
    if (!crowd) return;
    info.current.x = playerState.x; info.current.z = playerState.z; info.current.y = playerState.y + 1.6;
    // The visitor's own car: its two body circles (empty while parked).
    cars.current.length = 0;
    if (driveState.moving) for (const o of driveObstacles) cars.current.push({ x: o.x, z: o.z, radius: o.radius, speed: Math.abs(driveState.speed) });
    crowd.reserved = hero.seatIndex;
    stepCrowd(crowd, Math.min(delta, .1), info.current, cars.current);
    seatsTaken.clear();
    for (const a of crowd.agents) if (a.arrival.kind === "sit" || a.sit || a.seating) seatsTaken.add(a.arrival.bench);
  });
  if (!crowd) return null;
  return <>
    <Benches />
    <CrowdShades agents={crowd.agents} />
    {crowd.agents.map((a) => <Visitor key={a.id} agent={a} />)}
  </>;
}
