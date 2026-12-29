"use client";

import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import { AdditiveBlending, CanvasTexture, Color, CylinderGeometry, DoubleSide, type InstancedMesh, Matrix4, MeshBasicMaterial, RingGeometry } from "three";
import { INTERACTABLES } from "./places";
import { playerState } from "./player-state";
import { useDispose } from "./use-dispose";

/** How many rings are drawn at once, and how far away they start to show (metres). */
const COUNT = 6, REACH = 26;
/** Work that can be opened from a spot on the floor. Objects on pedestals and floor guides stand out by themselves. */
const SPOTS = INTERACTABLES.filter((item) => item.panel.kind !== "object" && item.panel.kind !== "guide" && item.panel.kind !== "directory" && item.panel.kind !== "flight");

function shaftTexture() {
  const c = document.createElement("canvas"); c.width = 4; c.height = 64;
  const g = c.getContext("2d")!, fade = g.createLinearGradient(0, 0, 0, 64);
  fade.addColorStop(0, "rgb(0,0,0)"); fade.addColorStop(1, "rgb(150,150,150)");
  g.fillStyle = fade; g.fillRect(0, 0, 4, 64);
  return new CanvasTexture(c);
}

/** Blue rings of light on the floor in front of nearby work: "stand here and press E". Two draw calls. */
export function WorkRings({ paused }: { paused: boolean }) {
  const rings = useRef<InstancedMesh>(null), shafts = useRef<InstancedMesh>(null);
  const rig = useMemo(() => {
    const map = shaftTexture();
    const glow = { color: "#6fd8ff", transparent: true, depthWrite: false, blending: AdditiveBlending, toneMapped: false, fog: false };
    return {
      map, ring: new RingGeometry(.78, .92, 40).rotateX(-Math.PI / 2), shaft: new CylinderGeometry(.85, .85, 1.1, 28, 1, true).translate(0, .55, 0),
      ringMat: new MeshBasicMaterial({ ...glow, opacity: .95 }), shaftMat: new MeshBasicMaterial({ ...glow, map, opacity: .5, side: DoubleSide, forceSinglePass: true }),
    };
  }, []);
  useDispose(() => { rig.map.dispose(); rig.ring.dispose(); rig.shaft.dispose(); rig.ringMat.dispose(); rig.shaftMat.dispose(); }, [rig]);
  const near = useRef<typeof SPOTS>([]), wait = useRef(0), matrix = useMemo(() => new Matrix4(), []), tone = useMemo(() => new Color(), []);
  useFrame(({ clock }, delta) => {
    if (!rings.current || !shafts.current) return;
    if ((wait.current -= delta) <= 0) {
      wait.current = .25;
      const gap = (s: (typeof SPOTS)[number]) => Math.hypot(s.x - playerState.x, s.z - playerState.z);
      near.current = paused ? [] : SPOTS.filter((s) => Math.abs((s.floor ?? 0) - playerState.y) < 2.5 && gap(s) < REACH).sort((a, b) => gap(a) - gap(b)).slice(0, COUNT);
    }
    near.current.forEach((s, i) => {
      const d = Math.hypot(s.x - playerState.x, s.z - playerState.z);
      // Rings grow in as the visitor comes closer; the nearest one breathes.
      const size = Math.min(1, (REACH - d) / 6) * (1 + (i === 0 ? Math.sin(clock.elapsedTime * 3) * .06 : 0)) * (s.ring ?? 1);
      matrix.makeScale(Math.max(.01, size), 1, Math.max(.01, size)).setPosition(s.x, (s.floor ?? 0) + .13, s.z);
      rings.current!.setMatrixAt(i, matrix); shafts.current!.setMatrixAt(i, matrix);
      // The shaft marks work from afar and thins out before it can cover it.
      shafts.current!.setColorAt(i, tone.setScalar(Math.min(1, Math.max(.12, (d - 2) / 9))));
    });
    for (const m of [rings.current, shafts.current]) { m.count = near.current.length; m.visible = m.count > 0; m.instanceMatrix.needsUpdate = true; }
    if (shafts.current.instanceColor) shafts.current.instanceColor.needsUpdate = true;
  });
  return <>
    <instancedMesh ref={rings} args={[rig.ring, rig.ringMat, COUNT]} frustumCulled={false} renderOrder={4} />
    <instancedMesh ref={shafts} args={[rig.shaft, rig.shaftMat, COUNT]} frustumCulled={false} renderOrder={4} />
  </>;
}
