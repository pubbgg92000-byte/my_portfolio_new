"use client";

import { useFrame } from "@react-three/fiber";
import { type ReactNode, Suspense, useMemo, useRef, useState } from "react";
import { BoxGeometry, type BufferGeometry, CylinderGeometry, Matrix4, MeshStandardMaterial, Quaternion, Vector3 } from "three";
import { fresh } from "./dice";
import { navNow } from "./nav";
import { mulberry32 } from "./people-crowd";
import { driveState } from "./drive-state";
import { merge, painted } from "./env-geom";
import { CrowdShades, useSharedCrowd, Visitor } from "./people";
import { Dog } from "./people-dog";
import { carWatch } from "./people-cars";
import { createCrowd, type Hazard, type PlayerInfo, stepCrowd } from "./people-crowd";
import { CAROLERS, createWalk, MARKET_SELLERS, setFree, type Outing, OUTINGS, type OutsideSite, OUTSIDE_SITES, POSED_SITES, posedBody, type PosedSite, stepPosed, stepWalk } from "./people-outside";
import { groundHeight } from "./layout";
import { playerState } from "./player-state";
import { isPhone } from "./quality";
import { driveObstacles } from "./traffic-drive-physics";
import { useDispose } from "./use-dispose";

const groundAt = (x: number, z: number) => groundHeight(x, z, 0);
/** The visitor and their car, read once a frame by whoever has to give way to them. */
const player: { x: number; z: number; y: number; height?: number } = { x: 0, z: 0, y: 1.6 };
let cars: readonly Hazard[] = [];
function look(time: number): PlayerInfo {
  // In flight `playerState.y` is already the camera, and `height` says so: nobody makes room for it.
  const fly = playerState.fly && !driveState.active;
  player.x = playerState.x; player.z = playerState.z; player.y = fly ? playerState.y : playerState.y + 1.6;
  player.height = fly ? Math.max(0, playerState.y - playerState.ground) : undefined;
  cars = carWatch.update(driveObstacles, time, driveState);
  return player;
}

function Strollers({ site, phone }: { site: OutsideSite; phone: boolean }) {
  const crowd = useMemo(() => createCrowd(phone ? site.phone : site.people, fresh(site.seed), [], site), [site, phone]);
  useSharedCrowd(crowd.agents);
  useFrame(({ clock }, delta) => {
    stepCrowd(crowd, Math.min(delta, .1), look(clock.elapsedTime), cars as Hazard[]);
    for (const a of crowd.agents) a.floor = groundAt(a.x, a.z);
  });
  return <><CrowdShades agents={crowd.agents} />{crowd.agents.map((a) => <Visitor key={a.id} agent={a} ground />)}</>;
}

/** What people hold or lean on, as one mesh per group. */
function props(site: PosedSite): BufferGeometry | null {
  const parts: BufferGeometry[] = [], up = new Vector3(0, 1, 0), v = new Vector3(), q = new Quaternion();
  for (const p of site.people) {
    const y = groundAt(p.x, p.z), at = new Matrix4().makeRotationY(p.facing).setPosition(p.x, y, p.z);
    const add = (g: BufferGeometry, colour: string) => { g.applyMatrix4(at); parts.push(painted(g.index ? g.toNonIndexed() : g, colour)); };
    if (p.prop === "rod") {
      // The rod rests on the rail: butt on the planks, tip far out over the water, and a line down to it.
      const from = new Vector3(.42, .12, .02), to = new Vector3(.62, 2.35, 2.9), rod = new CylinderGeometry(.006, .02, from.distanceTo(to), 6);
      v.copy(to).sub(from).normalize(); q.setFromUnitVectors(up, v); rod.applyQuaternion(q).translate((from.x + to.x) / 2, (from.y + to.y) / 2, (from.z + to.z) / 2);
      add(rod, "#3b2c22");
      add(new CylinderGeometry(.004, .004, 3, 3).translate(to.x, to.y - 1.5, to.z), "#e8edf0");
      add(new CylinderGeometry(.05, .05, .06, 10).rotateZ(Math.PI / 2).translate(.46, .52, .52), "#8d9aa3");
      add(new CylinderGeometry(.17, .14, .3, 14).translate(-.5, .15, -.1), "#3d7ea6");
      add(new BoxGeometry(.42, .24, .24).translate(-.5, .12, -.55), "#b3402f");
    }
    if (p.prop === "book") {
      const child = p.person === "mia" || p.person === "sam", h = child ? .88 : 1.14;
      for (const k of [-1, 1]) add(new BoxGeometry(.15, .012, .21).rotateZ(k * .28).rotateX(-.75).translate(k * .072, h, child ? .24 : .31), k < 0 ? "#b3202e" : "#c22937");
    }
  }
  return parts.length ? merge(parts) : null;
}

function Posed({ site, phone }: { site: PosedSite; phone: boolean }) {
  const shown = useMemo(() => (phone ? { ...site, people: site.people.filter((p) => p.phone) } : site), [site, phone]);
  const bodies = useMemo(() => shown.people.map(posedBody), [shown]);
  useSharedCrowd(bodies);
  const held = useMemo(() => { const geometry = props(shown); return geometry && { geometry, material: new MeshStandardMaterial({ vertexColors: true, roughness: .6 }) }; }, [shown]);
  useDispose(() => { held?.geometry.dispose(); held?.material.dispose(); }, [held]);
  useFrame(({ clock }) => stepPosed(shown, bodies, clock.elapsedTime, look(clock.elapsedTime)));
  const standing = useMemo(() => bodies.filter((b) => !b.sit), [bodies]);
  return <>
    {held ? <mesh geometry={held.geometry} material={held.material} /> : null}
    {standing.length ? <CrowdShades agents={standing} /> : null}
    {bodies.map((b) => <Visitor key={b.id} agent={b} ground />)}
  </>;
}

function Outing({ outing }: { outing: Outing }) {
  const rand = useMemo(() => mulberry32(fresh(outing.path.length * 31 + Math.floor(performance.now()))), [outing]), walk = useMemo(() => createWalk(outing, rand()), [outing, rand]), tried = useRef(0);
  useSharedCrowd(walk.bodies);
  useFrame(({ clock }, delta) => {
    // As soon as the navmesh is in they leave the fixed path for ways of their own.
    const nav = walk.trail ? null : navNow();
    if (nav && clock.elapsedTime > tried.current) { tried.current = clock.elapsedTime + 2; setFree(walk, nav, rand); }
    stepWalk(walk, Math.min(delta, .1), look(clock.elapsedTime), cars as Hazard[]);
  });
  return <><CrowdShades agents={walk.bodies} />{walk.bodies.map((b) => <Visitor key={b.id} agent={b} ground />)}{walk.dog ? <Suspense fallback={null}><Dog walk={walk} /></Suspense> : null}</>;
}

type Entry = { id: string; box: readonly number[]; phone: boolean; reach?: number; draw: (phone: boolean) => ReactNode };
const ENTRIES: Entry[] = [
  ...OUTSIDE_SITES.map((s): Entry => ({ id: s.id, box: s.bounds, phone: s.phone > 0, draw: (phone) => <Strollers site={s} phone={phone} /> })),
  ...POSED_SITES.map((s): Entry => ({ id: s.id, box: [...s.at, ...s.at], reach: s.reach, phone: s.people.some((p) => p.phone), draw: (phone) => <Posed site={s} phone={phone} /> })),
  ...OUTINGS.map((o): Entry => ({ id: o.id, box: [0, 1].flatMap((f) => [0, 1].map((k) => Math[f ? "max" : "min"](...o.path.map((p) => p[k])) + (f ? 10 : -10))), phone: !!o.phone, draw: () => <Outing outing={o} /> })),
];
const away = ([x0, z0, x1, z1]: readonly number[]) => Math.hypot(Math.max(x0 - playerState.x, 0, playerState.x - x1), Math.max(z0 - playerState.z, 0, playerState.z - z1));

/** Everybody beyond the plaza. Only the places near the visitor are there at all. */
export function OutsidePeople() {
  const phone = useMemo(isPhone, []);
  const [on, setOn] = useState("");
  const wait = useRef(0);
  useFrame((_, delta) => {
    if ((wait.current -= delta) > 0) return;
    wait.current = .4;
    const was = on.split(","), reach = phone ? 32 : 58;
    const next = ENTRIES.filter((e) => (!phone || e.phone) && away(e.box) < Math.min(reach, e.reach ?? reach) + (was.includes(e.id) ? e.reach ? 4 : 10 : 0)).map((e) => e.id).join(",");
    if (next !== on) setOn(next);
  });
  const ids = on.split(",");
  return <>{ENTRIES.filter((e) => ids.includes(e.id)).map((e) => <group key={e.id}>{e.draw(phone)}</group>)}</>;
}

/** People of the Christmas season. They are there once the visitor is close enough to make them out. */
function Seasonal({ site }: { site: PosedSite }) {
  const phone = useMemo(isPhone, []);
  const [near, setNear] = useState(false);
  useFrame(() => { const reach = (phone ? 30 : 38) + (near ? 3 : 0), here = Math.hypot(playerState.x - site.at[0], playerState.z - site.at[1]) < reach; if (here !== near) setNear(here); });
  return near ? <Suspense fallback={null}><Posed site={site} phone={phone} /></Suspense> : null;
}
/** Singers beside the plaza. */
export const Carolers = () => <Seasonal site={CAROLERS} />;
/** A seller behind each counter of the market huts. */
export const Sellers = () => <Seasonal site={MARKET_SELLERS} />;
