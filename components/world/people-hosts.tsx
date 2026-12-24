"use client";

import { Html } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { Suspense, useRef, useState } from "react";
import { MathUtils, type Group } from "three";
import { contactShade } from "./contact-shadow";
import { HOSTS, type Host } from "./hosts";
import { useSharedCrowd } from "./people";
import type { PersonId } from "./people-assets";
import { Human, type HumanControl, newControl } from "./people-human";
import { canSee } from "./people-view";
import { playerState } from "./player-state";
import styles from "./world.module.css";

const shade = contactShade();

function HostPerson({ host, person }: { host: Host; person: PersonId }) {
  const [state, setState] = useState<"away" | "near" | "talking">("away");
  const root = useRef<Group>(null), control = useRef<HumanControl>(newControl()), greeted = useRef(-1);
  useFrame(({ camera, clock }, delta) => {
    const dx = playerState.x - host.x, dz = playerState.z - host.z, d = Math.hypot(dx, dz);
    const here = Math.abs(playerState.y - host.y) < 2.5;
    // Loaded only on the visitor's own floor, with a margin so nobody pops in and out at the edge.
    const next = !here || d > (state === "away" ? 24 : 28) ? "away" : d < (state === "talking" ? 6.5 : 5.5) ? "talking" : "near";
    if (next !== state) { setState(next); if (next === "talking") greeted.current = clock.elapsedTime; }
    const g = root.current;
    if (!g) return;
    const want = d < 9 ? Math.atan2(dx, dz) : host.yaw;
    g.rotation.y += (MathUtils.euclideanModulo(want - g.rotation.y + Math.PI, Math.PI * 2) - Math.PI) * (1 - Math.exp(-3 * delta));
    const c = control.current;
    c.gesture = state !== "talking" ? "none" : clock.elapsedTime - greeted.current < 2.4 ? "wave" : Math.floor(clock.elapsedTime / 6) % 2 ? "present" : "talk";
    c.look = d < 12 ? { x: playerState.x, y: playerState.y + 1.6, z: playerState.z } : null;
    c.lod = d > 12;
    c.hidden = !canSee(camera, host.x, host.y, host.z);
    g.visible = !c.hidden;
  });
  if (state === "away") return <group ref={root} />;
  return (
    <group ref={root} position={[host.x, host.y, host.z]} rotation-y={host.yaw}>
      <Suspense fallback={null}><Human person={person} control={control} /></Suspense>
      <mesh geometry={shade.geometry} material={shade.material} position-y={.03} scale={[.85, 1, .85]} dispose={null} />
      {state === "talking" ? <Html position={[0, 2.02, 0]} center zIndexRange={[5, 0]}><span className={styles.hostLine}>{host.line}</span></Html> : null}
    </group>
  );
}

const STANDING = HOSTS.map(({ x, y, z }) => ({ x, z, floor: y }));
/** People who work in the mansion and at the pier. They greet visitors and say what to do there. */
export function Hosts() {
  useSharedCrowd(STANDING);
  return HOSTS.map((host) => <HostPerson key={host.id} host={host} person={host.person} />);
}
