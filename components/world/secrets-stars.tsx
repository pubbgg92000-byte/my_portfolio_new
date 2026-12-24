"use client";

import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import { ExtrudeGeometry, type Mesh, MeshStandardMaterial, Shape } from "three";
import { insideHall } from "./layout";
import { playerState } from "./player-state";
import { type Star, STARS, stars } from "./secrets";
import { useDispose } from "./use-dispose";
import { glowing } from "./glow";

/** The hidden star closest to the visitor. Only one is ever drawn, and only from nearby. */
export function HiddenStars({ paused }: { paused: boolean }) {
  const mesh = useRef<Mesh>(null);
  const near = useRef<Star | null>(null);
  const wait = useRef(0);
  const kit = useMemo(() => {
    const shape = new Shape();
    for (let i = 0; i < 10; i++) {
      const a = Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 0.115 : 0.26;
      if (i) shape.lineTo(Math.cos(a) * r, Math.sin(a) * r); else shape.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    const geometry = new ExtrudeGeometry(shape, { depth: 0.035, bevelEnabled: true, bevelThickness: 0.035, bevelSize: 0.03, bevelSegments: 3 }).center();
    const material = glowing(new MeshStandardMaterial({ color: "#d9a441", metalness: 1, roughness: 0.24, emissive: "#6b4408", emissiveIntensity: 0.9 }), 0.5);
    return { geometry, material };
  }, []);
  useDispose(() => { kit.geometry.dispose(); kit.material.dispose(); }, [kit]);
  useFrame(({ clock }, delta) => {
    const m = mesh.current;
    if (!m) return;
    if ((wait.current -= delta) <= 0) {
      wait.current = 0.12;
      const indoors = insideHall(playerState.x, playerState.z);
      let best = 26;
      near.current = null;
      for (const s of STARS) {
        if (stars.found().includes(s.id) || Math.abs(s.floor - playerState.y) > 2.5 || insideHall(s.x, s.z) !== indoors) continue;
        const d = Math.hypot(s.x - playerState.x, s.z - playerState.z);
        if (d < best) { best = d; near.current = s; }
      }
      if (near.current && best < 1.7 && !paused) { stars.collect(near.current); near.current = null; }
    }
    const s = near.current;
    m.visible = !!s;
    if (!s) return;
    m.position.set(s.x, s.floor + 1.25 + Math.sin(clock.elapsedTime * 2) * 0.07, s.z);
    m.rotation.y = clock.elapsedTime * 1.5;
  });
  return <mesh ref={mesh} visible={false} geometry={kit.geometry} material={kit.material} />;
}
