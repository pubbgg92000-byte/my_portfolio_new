"use client";

import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import { DoubleSide, type Mesh, MeshBasicMaterial, RingGeometry } from "three";
import { SEA_LEVEL } from "./layout";
import { playerState } from "./player-state";
import { useDispose } from "./use-dispose";

/** Rings that spread over the water around a visitor who wades in. */
export function Ripples() {
  const rings = useRef<(Mesh | null)[]>([]);
  const kit = useMemo(() => ({
    geometry: new RingGeometry(.86, 1, 40).rotateX(-Math.PI / 2),
    materials: [0, 1].map(() => new MeshBasicMaterial({ color: "#f3fbff", transparent: true, opacity: 0, depthWrite: false, side: DoubleSide, forceSinglePass: true })),
  }), []);
  useDispose(() => { kit.geometry.dispose(); kit.materials.forEach((m) => m.dispose()); }, [kit]);
  useFrame(({ clock }) => {
    const wet = playerState.y < SEA_LEVEL - .04 && Math.hypot(playerState.x, playerState.z) > 250;
    rings.current.forEach((ring, i) => {
      if (!ring) return;
      ring.visible = wet;
      if (!wet) return;
      const t = (clock.elapsedTime * (playerState.speed > .3 ? .9 : .4) + i / 2) % 1;
      ring.position.set(playerState.x, SEA_LEVEL + .05, playerState.z);
      ring.scale.setScalar(.3 + t * 1.3);
      kit.materials[i].opacity = .5 * (1 - t);
    });
  });
  return <>{kit.materials.map((m, i) => <mesh key={i} ref={(r) => { rings.current[i] = r; }} geometry={kit.geometry} material={m} visible={false} renderOrder={2} />)}</>;
}
