"use client";

import { Html } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import type { Group } from "three";
import { fresh } from "./dice";
import { DOG, openDraws, PERSON, take } from "./draw-budget";
import { CAR_HORN_EVENT, type CarEventDetail } from "./car-events";
import { driveState } from "./drive-state";
import { crowdNow } from "./hero-actions";
import { insideHall } from "./layout";
import { loadNav, navNow } from "./nav";
import { CrowdShades, useSharedCrowd } from "./people";
import { carWatch } from "./people-cars";
import { Dog } from "./people-dog";
import { Human, type HumanControl, newControl } from "./people-human";
import { canSee, inPicture } from "./people-view";
import { playerState } from "./player-state";
import { isPhone } from "./quality";
import { toast } from "./secrets";
import { type Person, RESIDENTS, Town } from "./townsfolk";
import { census } from "./visitor-count";
import { driveObstacles } from "./traffic-drive-physics";
import styles from "./world.module.css";

/** The town once its people are up, for the counter and the tests. */
export const town: { now: Town | null } = { now: null };
/** Residents have ids from here on, so they can tell each other from the crowds. */
const OWN = 1000;
/** How each resident is drawn this frame. `Townsfolk` decides for all of them at once, so the nearest are served first. */
type View = { hidden: boolean; lod: boolean; far: boolean; near: boolean; shadow: boolean; d: number };
const views = new WeakMap<Person, View>();
function viewOf(p: Person) {
  let v = views.get(p);
  if (!v) views.set(p, v = { hidden: true, lod: true, far: true, near: false, shadow: false, d: 99 });
  return v;
}

function One({ person }: { person: Person }) {
  const root = useRef<Group>(null), control = useRef<HumanControl>(newControl());
  const [words, setWords] = useState("");
  useFrame(() => {
    const g = root.current, b = person.body, c = control.current, v = viewOf(person);
    if (!g) return;
    c.hidden = v.hidden; c.lod = v.lod; c.far = v.far; c.shadow = v.shadow;
    g.visible = !c.hidden;
    g.position.set(b.x, b.floor, b.z); g.rotation.y = b.heading;
    c.speed = b.stride; c.gesture = b.gesture; c.sit = b.sit; c.look = b.look; c.grounded = true;
    const now = !c.hidden && v.d < 13 && person.line ? person.line.text : "";
    if (now !== words) setWords(now);
  });
  return (
    <group ref={root} scale={person.who.size}>
      <Suspense fallback={null}><Human person={person.who.person} outfit={person.who.outfit} control={control} shadows /></Suspense>
      {/* Taps land on this box, which is never drawn: testing a pointer against a moving skeleton is slow. */}
      <mesh position-y={.9} onClick={(event) => { event.stopPropagation(); person.town.greet(person); toast({ title: person.who.name, text: `${person.who.role}.` }); }}
        onPointerOver={() => { document.body.style.cursor = "pointer"; }} onPointerOut={() => { document.body.style.cursor = ""; }}>
        <boxGeometry args={[.62, 1.8, .5]} /><meshBasicMaterial visible={false} />
      </mesh>
      {words ? <Html position={[0, 2.04, 0]} center zIndexRange={[5, 0]}><span className={styles.hostLine}>{words}</span></Html> : null}
    </group>
  );
}

/** Residents of the island. They live on wherever the visitor is; only the ones nearby are drawn. */
export function Townsfolk({ hour }: { hour: number }) {
  const clock = useRef(hour);
  clock.current = hour;
  const phone = useMemo(isPhone, []);
  const [live, setLive] = useState<Town | null>(null), [near, setNear] = useState("");
  const wait = useRef(0);
  useEffect(() => {
    let on = true;
    void loadNav().then(() => {
      const nav = navNow();
      if (!on || !nav) return;
      const made = new Town(nav, phone ? RESIDENTS.filter((r) => r.phone) : RESIDENTS, fresh(7));
      made.settle(clock.current);
      town.now = made; setLive(made);
    });
    return () => { on = false; town.now = null; };
  }, [phone]);
  // Nearest first: a picture that is already full keeps the first ones only (draw-budget.ts).
  const dogSeen = useRef(false);
  const shown = useMemo(() => live ? near.split(",").flatMap((id) => live.people.find((p) => p.who.id === id) ?? []) : [], [live, near]);
  const bodies = useMemo(() => shown.map((p) => p.body), [shown]);
  useSharedCrowd(bodies);
  // The counter in the HUD: the residents who are not drawn just now live on in the city all the same (the ones drawn are counted with the crowd).
  const drawn = useRef(shown);
  useEffect(() => { drawn.current = shown; }, [shown]);
  useEffect(() => {
    if (!live) return;
    census.watch("residents:auto", () => live.people.filter((p) => !drawn.current.includes(p)).map((p) => p.position));
    return () => census.clear("residents:auto");
  }, [live]);
  // A horn: people turn their heads, and those in front of the car hurry off the road.
  useEffect(() => {
    if (!live) return;
    const onHorn = (e: Event) => { const d = (e as CustomEvent<CarEventDetail>).detail; live.horn(d.x, d.z, d.own && driveState.active ? driveState.heading : null); };
    window.addEventListener(CAR_HORN_EVENT, onHorn);
    return () => window.removeEventListener(CAR_HORN_EVENT, onHorn);
  }, [live]);
  useFrame(({ gl, camera, clock: time }, delta) => {
    openDraws(gl.info.render, delta, phone);
    if (!live) return;
    const cars = carWatch.update(driveObstacles, time.elapsedTime, driveState);
    live.others = crowdNow.people.filter((p) => !((p as { id?: number }).id! >= OWN));
    live.step(Math.min(delta, .1), clock.current, {
      x: playerState.x, y: playerState.y, z: playerState.z, away: driveState.active || playerState.fly, height: playerState.fly && !driveState.active ? Math.max(0, playerState.y - playerState.ground) : undefined,
    }, cars);
    // Everyone's body before anyone's shadow, and the dog last: whoever no longer fits in the frame is left out of it.
    const sharp = phone ? 5 : 11;
    for (const p of shown) {
      const b = p.body, v = viewOf(p);
      v.d = Math.hypot(camera.position.x - b.x, camera.position.z - b.z);
      v.lod = v.d > (v.lod ? sharp - 2 : sharp); v.far = v.d > 26; v.near = !phone && v.d < (v.near ? 7 : 6); v.shadow = false;
      const seen = !p.indoors && (insideHall(b.x, b.z, b.floor) ? canSee : inPicture)(camera, b.x, b.floor, b.z);
      // Low detail is better than nobody when the full model does not fit.
      v.hidden = !seen || !(take(1, v.lod ? PERSON.plain : PERSON.sharp) || (!v.lod && (v.lod = take(1, PERSON.plain))));
      b.gone = v.hidden;
    }
    for (const p of shown) { const v = viewOf(p); v.shadow = v.near && !v.hidden && take(1, v.lod ? PERSON.plain : PERSON.sharp); }
    const owner = shown.find((p) => p.who.dog);
    dogSeen.current = !!owner && !viewOf(owner).hidden && take(DOG.calls, DOG.triangles);
    if ((wait.current -= delta) > 0) return;
    wait.current = .5;
    const was = near.split(","), indoors = insideHall(playerState.x, playerState.z, playerState.y), reach = phone ? 20 : 36;
    const most = phone ? 1 : 5;
    const next = live.people.filter((p) => !p.indoors && insideHall(p.position.x, p.position.z, p.position.y) === indoors && Math.abs(p.position.y - playerState.y) < 5)
      .map((p) => ({ id: p.who.id, d: Math.hypot(p.position.x - playerState.x, p.position.z - playerState.z) - (was.includes(p.who.id) ? 4 : 0) }))
      .filter((p) => p.d < reach).sort((a, b) => a.d - b.d).slice(0, most).map((p) => p.id).join(",");
    if (next !== near) setNear(next);
  });
  if (!live) return null;
  const owner = shown.find((p) => p.who.dog);
  return <>
    {bodies.length ? <CrowdShades agents={bodies} /> : null}
    {shown.map((p) => <One key={p.who.id} person={p} />)}
    {owner && live.dog ? <Suspense fallback={null}><Dog walk={{ bodies: [owner.body], dog: live.dog }} shown={dogSeen} /></Suspense> : null}
  </>;
}
