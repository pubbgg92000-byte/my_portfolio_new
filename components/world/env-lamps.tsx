"use client";

import { useFrame } from "@react-three/fiber";
import { useLayoutEffect, useMemo, useRef } from "react";
import { AdditiveBlending, CanvasTexture, Color, type BufferGeometry, type InstancedMesh, MeshBasicMaterial, MeshStandardMaterial, Object3D } from "three";
import { glowing } from "./glow";
import { boxAt, cylAt, merge, ringPoints } from "./env-geom";
import { envUniforms } from "./env-state";
import { AVENUE_LAMPS, MAKER_LAMPS, MEDIAN_LAMP, medianOpen, PLAZA_LAMPS } from "./layout";
import { QUARTER_LAMPS } from "./quarter";
import { isPhone } from "./quality";
import { batchShapes } from "./traffic-vehicles";
import { useDispose } from "./use-dispose";

type Lamp = { x: number; z: number; yaw: number; y?: number; /** Two arms, on the median of the ring road. */ double?: boolean };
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

/** Both kinds of lamp together: one draw for the poles, one for the lit lenses and, at night, one for the pools of light. */
function LampSet({ lamps }: { lamps: Lamp[] }) {
  const pool = useMemo(poolTexture, []);
  const mats = useMemo(() => ({
    pole: new MeshStandardMaterial({ color: "#2f383d", roughness: .5, metalness: .55 }),
    lens: glowing(new MeshBasicMaterial({ color: "#fff1cf", toneMapped: false })),
    pool: new MeshBasicMaterial({ map: pool, blending: AdditiveBlending, transparent: true, depthWrite: false, opacity: 0, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6, fog: false }),
  }), [pool]);
  const kit = useMemo(() => {
    const one = lamps.filter((l) => !l.double), two = lamps.filter((l) => l.double), copies = [one.length, two.length];
    const shapes = [false, true].flatMap((double) => [poleGeometry(double), lensGeometry(double)]);
    const poles = batchShapes([shapes[0], shapes[2]], mats.pole, copies, !isPhone()), lenses = batchShapes([shapes[1], shapes[3]], mats.lens, copies);
    shapes.forEach((g) => g.dispose());
    const d = new Object3D();
    [one, two].forEach((list, kind) => list.forEach((l, i) => {
      d.position.set(l.x, l.y ?? 0, l.z); d.rotation.set(0, l.yaw, 0); d.updateMatrix();
      poles.mesh.setMatrixAt(poles.ids[kind][i], d.matrix); lenses.mesh.setMatrixAt(lenses.ids[kind][i], d.matrix);
    }));
    return { poles: poles.mesh, lenses: lenses.mesh };
  }, [lamps, mats]);
  const pools = useRef<InstancedMesh>(null);
  const count = lamps.reduce((n, l) => n + (l.double ? 2 : 1), 0);
  useLayoutEffect(() => {
    const d = new Object3D(); let k = 0;
    for (const l of lamps) for (const side of l.double ? [1, -1] : [1]) {
      d.position.set(l.x + Math.cos(l.yaw) * ARM * side, .16 + (l.y ?? 0), l.z - Math.sin(l.yaw) * ARM * side);
      d.rotation.set(-Math.PI / 2, 0, 0); d.scale.setScalar(13); d.updateMatrix(); pools.current!.setMatrixAt(k++, d.matrix);
    }
    pools.current!.instanceMatrix.needsUpdate = true;
  }, [lamps]);
  const base = useMemo(() => new Color("#fff1cf"), []);
  useFrame(() => {
    const n = envUniforms.uNight.value;
    mats.lens.color.copy(base).multiplyScalar(.45 + n * 2.2);
    mats.pool.opacity = Math.min(1, n * 1.1) * .55;
    if (pools.current) pools.current.visible = n > .02;
  });
  useDispose(() => { kit.poles.dispose(); kit.lenses.dispose(); pool.dispose(); Object.values(mats).forEach(m => m.dispose()); }, [kit, pool, mats]);
  return <>
    <primitive object={kit.poles} />
    <primitive object={kit.lenses} />
    <instancedMesh ref={pools} args={[undefined, mats.pool, count]} frustumCulled={false}><planeGeometry args={[1, 1]} /></instancedMesh>
  </>;
}

/** Real street lamps (pole, arm, housing, lens) with warm light pools at night: avenue, plaza and the ring-road median. */
export function StreetLamps() {
  const lamps = useMemo(() => {
    const list: Lamp[] = [];
    for (const z of AVENUE_LAMPS) { list.push({ x: -7.5, z, yaw: 0 }); list.push({ x: 7.5, z, yaw: Math.PI }); }
    for (const { x, z, angle: a } of PLAZA_LAMPS) list.push({ x, z, yaw: Math.atan2(-Math.sin(a), Math.cos(a)) + Math.PI });
    for (const { x, z, north } of [...MAKER_LAMPS, ...QUARTER_LAMPS]) list.push({ x, z, yaw: north ? -Math.PI / 2 : Math.PI / 2 });
    ringPoints().forEach((p, i) => {
      if (i % 12 !== 0 || medianOpen(p.x, p.z, MEDIAN_LAMP)) return;
      list.push({ x: p.x, z: p.z, yaw: Math.atan2(p.tz, -p.tx) + 0, y: .4, double: true });
    });
    return list;
  }, []);
  return <LampSet lamps={lamps} />;
}
