"use client";

import { useFrame } from "@react-three/fiber";
import { Suspense, useMemo, useRef, useState } from "react";
import type { Group } from "three";
import { contactShade } from "./contact-shadow";
import { roomsDrawn } from "./mansion-state";
import { floorY } from "./mansion-rooms";
import { roomAt } from "./mansion-derive";
import { CrowdShades, useSharedCrowd } from "./people";
import { type Agent, corridorsFor, createCrowd, stepCrowd } from "./people-crowd";
import { Human, type HumanControl, newControl } from "./people-human";
import { AUDIENCE, INDOOR_SITES, type IndoorSite, THEATRE_SEATS } from "./people-indoor";
import { canSee } from "./people-view";
import { playerState } from "./player-state";
import { isPhone } from "./quality";
import { tourViews } from "./tour";

const sameFloor = (floor: number) => Math.abs(playerState.y - floor) < 2.5;

function IndoorVisitor({ agent, phone }: { agent: Agent; phone: boolean }) {
  const root = useRef<Group>(null), control = useRef<HumanControl>(newControl());
  useFrame(({ camera }) => {
    const g = root.current;
    if (!g) return;
    const d = Math.hypot(camera.position.x - agent.x, camera.position.z - agent.z), c = control.current;
    const here = roomAt(agent.x, agent.z, agent.floor);
    c.hidden = d > 34 || !here || !roomsDrawn.ids.has(here.id) || !canSee(camera, agent.x, agent.floor, agent.z);
    g.visible = !c.hidden;
    const sharp = phone ? 4 : 9;
    c.lod = d > (c.lod ? sharp - 1 : sharp);
    g.position.set(agent.x, agent.floor, agent.z);
    g.rotation.y = agent.heading;
    c.speed = agent.stride; c.gesture = agent.gesture; c.look = agent.look;
  });
  return <group ref={root}><Suspense fallback={null}><Human person={agent.person} outfit={agent.outfit} control={control} /></Suspense></group>;
}

function Wing({ site, phone }: { site: IndoorSite; phone: boolean }) {
  const crowd = useMemo(() => createCrowd(phone ? site.phone : site.people, site.seed, corridorsFor(tourViews(), site.indoor.floor), site), [site, phone]);
  useSharedCrowd(crowd.agents);
  const info = useRef({ x: 0, z: 0, y: 1.6 });
  useFrame((_, delta) => {
    Object.assign(info.current, { x: playerState.x, z: playerState.z, y: playerState.y + 1.6 });
    stepCrowd(crowd, Math.min(delta, .1), sameFloor(site.indoor.floor) ? info.current : null);
  });
  return <>
    <CrowdShades agents={crowd.agents} />
    {crowd.agents.map((a) => <IndoorVisitor key={a.id} agent={a} phone={phone} />)}
  </>;
}

const shade = contactShade();
function Seated({ index, phone }: { index: number; phone: boolean }) {
  const { seat, person, outfit } = AUDIENCE[index], at = THEATRE_SEATS[seat];
  const root = useRef<Group>(null), control = useRef<HumanControl>({ ...newControl(), sit: true });
  useFrame(({ camera, clock }) => {
    const g = root.current;
    if (!g) return;
    const c = control.current, d = Math.hypot(camera.position.x - at.x, camera.position.z - at.z);
    c.hidden = !roomsDrawn.ids.has("theatre") || !canSee(camera, at.x, at.floor, at.z);
    g.visible = !c.hidden;
    c.lod = d > (phone ? 4 : 9);
    // They watch the screen, and now and then glance at someone nearby or at the visitor passing in front.
    const beat = (clock.elapsedTime + index * 5.3) % 17, near = Math.hypot(playerState.x - at.x, playerState.z - at.z) < 3.5 && playerState.x > at.x;
    c.look = near ? { x: playerState.x, y: playerState.y + 1.6, z: playerState.z }
      : beat < 2.2 ? { x: at.x + 1, y: at.floor + 1.2, z: at.z + (index % 2 ? 2 : -2) }
      : { x: 48, y: at.floor + 3, z: -15 + Math.sin(clock.elapsedTime * .11 + index) * 3 };
  });
  return (
    <group ref={root} position={[at.x, at.floor, at.z]} rotation-y={at.facing}>
      <Suspense fallback={null}><Human person={person} outfit={outfit} control={control} /></Suspense>
      <mesh geometry={shade.geometry} material={shade.material} position={[0, .03, .45]} scale={[.6, 1, .6]} dispose={null} />
    </group>
  );
}

const away = ([x0, z0, x1, z1]: readonly number[]) => Math.hypot(Math.max(x0 - playerState.x, 0, playerState.x - x1), Math.max(z0 - playerState.z, 0, playerState.z - z1));
const THEATRE = [24, -24, 48, -6];
/** People looking round the mansion and watching the theatre screen. Only the wings around the visitor, on the same floor, are there. */
export function IndoorPeople() {
  const phone = useMemo(isPhone, []);
  const [on, setOn] = useState("");
  const wait = useRef(0);
  useFrame((_, delta) => {
    if ((wait.current -= delta) > 0) return;
    wait.current = .3;
    const was = on.split(",");
    const near = (id: string, floor: number, box: readonly number[], rooms: string[]) => sameFloor(floor) && away(box) < (was.includes(id) ? 16 : 12) && rooms.some((r) => roomsDrawn.ids.has(r));
    const next = INDOOR_SITES.filter((s) => near(s.id, s.indoor.floor, s.bounds, s.rooms)).map((s) => s.id);
    if (near("theatre", floorY(0), THEATRE, ["theatre"])) next.push("theatre");
    if (next.join(",") !== on) setOn(next.join(","));
  });
  const ids = on.split(",");
  return <>
    {INDOOR_SITES.filter((s) => ids.includes(s.id)).map((s) => <Wing key={s.id} site={s} phone={phone} />)}
    {ids.includes("theatre") ? AUDIENCE.map((a, i) => (!phone || a.phone) && <Seated key={i} index={i} phone={phone} />) : null}
  </>;
}
