"use client";

import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import type { Group, Mesh } from "three";
import { Builder } from "./mansion-build";
import { FRONT_DOORS } from "./mansion-derive";
import { getMansionMaterials } from "./mansion-materials";
import { playerState } from "./player-state";
import { useDispose } from "./use-dispose";

const GREEN = "#1f5a4d", PANEL = "#2b7362", GOLD = "#d9b46a";
/** Doors swing open once the visitor is this close, in metres, and close again a little further out. */
const OPEN_AT = 9, CLOSE_AT = 11;
const SWING = (95 * Math.PI) / 180;

/** One leaf, hinged at x = 0. It looks the same from both sides, so the other leaf is this one turned round. */
function leaf(width: number, height: number) {
  const B = new Builder(), w = width, h = height;
  B.box("green", w / 2, h / 2, 0, w, h, .08, GREEN);
  const inner = w - .36, rows = [[.2, h * .36], [h * .36 + .32, h - .2]] as const;
  for (const [lo, hi] of rows) {
    B.box("green", w / 2, (lo + hi) / 2, 0, inner, hi - lo, .1, GOLD);
    B.box("green", w / 2, (lo + hi) / 2, 0, inner - .07, hi - lo - .07, .112, PANEL);
  }
  B.box("green", w / 2, .07, 0, w - .02, .14, .1, GOLD);
  B.box("green", w - .11, 1.12, 0, .05, .5, .24, GOLD);
  return B.build().green;
}

/** The front doors: closed from afar, they open inwards as the visitor walks up from either side. */
export function EntranceDoors() {
  const mats = getMansionMaterials();
  const group = useRef<Group>(null);
  const swing = useRef(FRONT_DOORS.map(() => ({ open: false, at: 0 })));
  const leaves = useMemo(() => FRONT_DOORS.map((d) => leaf(d.leaf, d.height)), []);
  useDispose(() => leaves.forEach((g) => g.dispose()), [leaves]);
  useFrame((_, delta) => {
    FRONT_DOORS.forEach((d, i) => {
      const s = swing.current[i], far = Math.hypot(playerState.x - d.x, playerState.z - d.z);
      s.open = far < (s.open ? CLOSE_AT : OPEN_AT);
      s.at += ((s.open ? 1 : 0) - s.at) * (1 - Math.exp(-5 * Math.min(delta, .1)));
      const pair = group.current?.children[i].children as Mesh[] | undefined;
      if (!pair) return;
      pair[0].rotation.y = s.at * SWING;
      pair[1].rotation.y = Math.PI - s.at * SWING;
    });
  });
  return <group ref={group}>{FRONT_DOORS.map((d, i) => (
    <group key={i} position={[d.x, d.y, d.z]}>
      <mesh geometry={leaves[i]} material={mats.green} position-x={-d.hinge} />
      <mesh geometry={leaves[i]} material={mats.green} position-x={d.hinge} rotation-y={Math.PI} />
    </group>
  ))}</group>;
}
