"use client";

import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import { type BufferGeometry, ExtrudeGeometry, type InstancedMesh, Matrix4, Shape, ShapeGeometry, Sphere, Vector2, Vector3 } from "three";
import { Builder } from "./mansion-build";
import { HOUSE_DOOR_EVENT } from "./car-events";
import { FRONT_DOORS } from "./mansion-derive";
import { getMansionMaterials } from "./mansion-materials";
import { playerState } from "./player-state";
import { useDispose } from "./use-dispose";

const GREEN = "#1f5a4d", GOLD = "#d9b46a";
/** Doors swing open once the visitor is this close, in metres, and close again a little further out. */
const OPEN_AT = 9, CLOSE_AT = 11;
const SWING = (95 * Math.PI) / 180;

/** Half an arch, hinged at x = 0, drawn `inset` metres inside its edge. */
function outline(width: number, height: number, inset = 0) {
  const spring = height - width, r = width - inset, points = [new Vector2(width - inset / 2, inset), new Vector2(inset, inset), new Vector2(inset, spring)];
  for (let i = 1; i <= 14; i++) { const a = Math.PI - (i / 14) * (Math.PI / 2); points.push(new Vector2(width + Math.cos(a) * r - (i === 14 ? inset / 2 : 0), spring + Math.sin(a) * r)); }
  return points;
}
/** The top of the leaf at x. */
const topAt = (x: number, width: number, height: number) => height - width + Math.sqrt(Math.max(0, width ** 2 - (width - x) ** 2));

/** One glass leaf in a slim green and brass frame. It looks the same from both sides, so the other leaf is this one turned round. */
function leaf(width: number, height: number): { frame: BufferGeometry; glass: BufferGeometry } {
  const B = new Builder(), w = width, spring = height - width;
  const ring = (inset: number, thick: number, depth: number, color: string) => {
    const shape = new Shape(outline(w, height, inset));
    shape.holes.push(new Shape(outline(w, height, inset + thick)));
    B.geometry("green", new ExtrudeGeometry(shape, { depth, bevelEnabled: false }).translate(0, 0, -depth / 2), color);
  };
  ring(0, .16, .1, GREEN); ring(.16, .045, .12, GOLD);
  // A kick plate, two rails and a transom where the arch begins.
  B.box("green", w / 2, .28, 0, w - .2, .42, .1, GREEN); B.box("green", w / 2, .5, 0, w - .3, .04, .12, GOLD); B.box("green", w / 2, .28, 0, w - .7, .22, .115, "#2b7362");
  for (const y of [1.25, 2.55]) B.box("green", w / 2, y, 0, w - .2, .05, .08, GOLD);
  B.box("green", w / 2, spring, 0, w - .2, .15, .1, GREEN); B.box("green", w / 2, spring, 0, w - .3, .05, .12, GOLD);
  // Upright bars run on into the arch.
  for (const k of [1 / 3, 2 / 3]) { const x = w * k, top = topAt(x, w, height) - .12; B.box("green", x, (top + .5) / 2, 0, .045, top - .5, .07, GOLD); }
  // A long brass handle.
  for (const side of [-1, 1]) { B.column("green", w - .26, .95, side * .15, .028, 1.5, GOLD, 8); for (const y of [1.1, 2.3]) B.box("green", w - .26, y, side * .09, .04, .04, .12, GOLD); }
  return { frame: B.build().green, glass: new ShapeGeometry(new Shape(outline(w, height, .1))) };
}

const TURN = new Matrix4();
/** The front doors: closed from afar, they open inwards as the visitor walks up from either side. */
export function EntranceDoors() {
  const mats = getMansionMaterials();
  const swing = useRef(FRONT_DOORS.map(() => ({ open: false, at: 0 })));
  // Every front door is the same size, so all the leaves share one frame and one pane.
  const parts = useMemo(() => leaf(FRONT_DOORS[0].leaf, FRONT_DOORS[0].height - .03), []);
  const around = useMemo(() => { const { x, y, z, height } = FRONT_DOORS[0]; return new Sphere(new Vector3(x, y + height / 2, z), height); }, []);
  const frame = useRef<InstancedMesh>(null), glass = useRef<InstancedMesh>(null);
  useDispose(() => { parts.frame.dispose(); parts.glass.dispose(); }, [parts]);
  useFrame((_, delta) => {
    const meshes = [frame.current, glass.current];
    FRONT_DOORS.forEach((d, i) => {
      const s = swing.current[i], far = Math.hypot(playerState.x - d.x, playerState.z - d.z);
      const was = s.open;
      s.open = far < (s.open ? CLOSE_AT : OPEN_AT);
      if (was !== s.open) window.dispatchEvent(new CustomEvent(HOUSE_DOOR_EVENT, { detail: { x: d.x, z: d.z, open: s.open } }));
      s.at += ((s.open ? 1 : 0) - s.at) * (1 - Math.exp(-5 * Math.min(delta, .1)));
      for (const side of [0, 1]) {
        TURN.makeRotationY(side ? Math.PI - s.at * SWING : s.at * SWING).setPosition(d.x + (side ? d.hinge : -d.hinge), d.y, d.z);
        for (const m of meshes) m?.setMatrixAt(i * 2 + side, TURN);
      }
    });
    for (const m of meshes) if (m) { m.instanceMatrix.needsUpdate = true; m.boundingSphere = around; }
  });
  const count = FRONT_DOORS.length * 2;
  return <>
    <instancedMesh ref={frame} args={[parts.frame, mats.green, count]} />
    <instancedMesh ref={glass} args={[parts.glass, mats.glass, count]} renderOrder={2} />
  </>;
}
