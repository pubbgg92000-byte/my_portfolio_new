"use client";

import { useFrame } from "@react-three/fiber";
import { useLayoutEffect, useMemo, useRef } from "react";
import { AdditiveBlending, CanvasTexture, Color, type BufferGeometry, type InstancedMesh, MeshBasicMaterial, MeshStandardMaterial, Object3D } from "three";
import { glowing } from "./glow";
import { boxAt, cylAt, merge, ringPoints } from "./env-geom";
import { envUniforms } from "./env-state";
import { AVENUE, AVENUE_LAMPS, MAKER_LAMPS, PLAZA_LAMPS, RING } from "./layout";
import { QUARTER_LAMPS } from "./quarter";
import { isPhone } from "./quality";
import { useDispose } from "./use-dispose";

type Lamp = { x: number; z: number; yaw: number; y?: number };
const ARM = 1.45, TOP = 5.9;

function poleGeometry(double: boolean): BufferGeometry {
  const parts = [cylAt(.1, .06, TOP, 0, TOP / 2, 0, 8), cylAt(.16, .16, .35, 0, .18, 0, 8), boxAt(ARM, .07, .07, ARM / 2, TOP, 0), boxAt(.62, .14, .26, ARM, TOP - .02, 0)];
  if (double) parts.push(boxAt(ARM, .07, .07, -ARM / 2, TOP, 0), boxAt(.62, .14, .26, -ARM, TOP - .02, 0));
  return merge(parts);
}
function lensGeometry(double: boolean): BufferGeometry {
  const parts = [boxAt(.5, .03, .18, ARM, TOP - .1, 0)];
  if (double) parts.push(boxAt(.5, .03, .18, -ARM, TOP - .1, 0));
  return merge(parts);
}
function poolTexture() {
  const c = document.createElement("canvas"); c.width = c.height = 128;
  const g = c.getContext("2d")!, gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, "rgba(255,170,90,.8)"); gr.addColorStop(.4, "rgba(255,150,70,.35)"); gr.addColorStop(1, "rgba(255,130,50,0)");
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128); return new CanvasTexture(c);
}

function LampSet({ lamps, double }: { lamps: Lamp[]; double: boolean }) {
  const pole = useMemo(() => poleGeometry(double), [double]);
  const lens = useMemo(() => lensGeometry(double), [double]);
  const pool = useMemo(poolTexture, []);
  const mats = useMemo(() => ({
    pole: new MeshStandardMaterial({ color: "#2f383d", roughness: .5, metalness: .55 }),
    lens: glowing(new MeshBasicMaterial({ color: "#fff1cf", toneMapped: false })),
    pool: new MeshBasicMaterial({ map: pool, blending: AdditiveBlending, transparent: true, depthWrite: false, opacity: 0, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6, fog: false }),
  }), [pool]);
  const poles = useRef<InstancedMesh>(null), lenses = useRef<InstancedMesh>(null), pools = useRef<InstancedMesh>(null);
  const count = lamps.length * (double ? 2 : 1);
  useLayoutEffect(() => {
    const d = new Object3D(); let k = 0;
    lamps.forEach((l, i) => {
      d.position.set(l.x, l.y ?? 0, l.z); d.rotation.set(0, l.yaw, 0); d.scale.setScalar(1); d.updateMatrix();
      poles.current!.setMatrixAt(i, d.matrix); lenses.current!.setMatrixAt(i, d.matrix);
      for (const side of double ? [1, -1] : [1]) {
        d.position.set(l.x + Math.cos(l.yaw) * ARM * side, .16 + (l.y ?? 0), l.z - Math.sin(l.yaw) * ARM * side);
        d.rotation.set(-Math.PI / 2, 0, 0); d.scale.setScalar(13); d.updateMatrix(); pools.current!.setMatrixAt(k++, d.matrix);
      }
    });
    for (const m of [poles, lenses, pools]) { m.current!.instanceMatrix.needsUpdate = true; m.current!.computeBoundingSphere(); }
  }, [lamps, double]);
  const base = useMemo(() => new Color("#fff1cf"), []);
  useFrame(() => {
    const n = envUniforms.uNight.value;
    mats.lens.color.copy(base).multiplyScalar(.45 + n * 2.2);
    mats.pool.opacity = Math.min(1, n * 1.1) * .55;
    if (pools.current) pools.current.visible = n > .02;
  });
  useDispose(() => { pole.dispose(); lens.dispose(); pool.dispose(); Object.values(mats).forEach(m => m.dispose()); }, [pole, lens, pool, mats]);
  return <>
    <instancedMesh ref={poles} args={[pole, mats.pole, lamps.length]} castShadow={!isPhone()} />
    <instancedMesh ref={lenses} args={[lens, mats.lens, lamps.length]} />
    <instancedMesh ref={pools} args={[undefined, mats.pool, count]} frustumCulled={false}><planeGeometry args={[1, 1]} /></instancedMesh>
  </>;
}

/** Real street lamps (pole, arm, housing, lens) with warm light pools at night: avenue, plaza and the ring-road median. */
export function StreetLamps() {
  const single = useMemo(() => {
    const list: Lamp[] = [];
    for (const z of AVENUE_LAMPS) { list.push({ x: -7.5, z, yaw: 0 }); list.push({ x: 7.5, z, yaw: Math.PI }); }
    for (const { x, z, angle: a } of PLAZA_LAMPS) list.push({ x, z, yaw: Math.atan2(-Math.sin(a), Math.cos(a)) + Math.PI });
    for (const { x, z, north } of [...MAKER_LAMPS, ...QUARTER_LAMPS]) list.push({ x, z, yaw: north ? -Math.PI / 2 : Math.PI / 2 });
    return list;
  }, []);
  const median = useMemo(() => {
    const out: Lamp[] = [];
    ringPoints().forEach((p, i) => {
      if (i % 12 !== 0 || (Math.abs(p.x) < AVENUE.width / 2 + 6 && p.z > 0)) return;
      out.push({ x: p.x, z: p.z, yaw: Math.atan2(p.tz, -p.tx) + 0, y: .4 });
    });
    void RING;
    return out;
  }, []);
  return <><LampSet lamps={single} double={false} /><LampSet lamps={median} double /></>;
}
