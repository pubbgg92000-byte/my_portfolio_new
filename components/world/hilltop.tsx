"use client";

// The hills north of the mansion, and the observatory, telescope and campfire on the highest one.
import { useGLTF } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useLayoutEffect, useMemo, useRef } from "react";
import { AdditiveBlending, BoxGeometry, BufferGeometry, CanvasTexture, CylinderGeometry, DoubleSide, Float32BufferAttribute, type Group, type InstancedMesh, type Mesh, MeshBasicMaterial, type MeshStandardMaterial, Object3D, PlaneGeometry, SphereGeometry, SRGBColorSpace } from "three";
import { merge } from "./env-geom";
import { useWorldMaterial } from "./env-materials";
import { envState } from "./env-state";
import { glowing } from "./glow";
import { BOULDERS, GRID, HILLS, HILLTOP, hillSlope, LANTERNS, SUMMIT, TRAIL, TRAIL_WIDTH, trailAt } from "./hills";
import { Builder } from "./mansion-build";
import { getMansionMaterials } from "./mansion-materials";
import { Model, MODEL_URLS, Near } from "./model";
import { clickToOpen, openWorldPanel } from "./places";
import { isPhone } from "./quality";
import { textTexture } from "./textures";
import { useDispose } from "./use-dispose";

const clamp01 = (t: number) => Math.max(0, Math.min(1, t));

/** The ground mesh: only the squares that rise above the lawn. `hill` holds how rocky and how trodden each point is. */
function groundGeometry() {
  const { nx, nz, y } = GRID, position: number[] = [], hill: number[] = [], index: number[] = [];
  const id = new Int32Array(nx * nz).fill(-1);
  const point = (i: number, j: number) => {
    const k = j * nx + i;
    if (id[k] < 0) {
      id[k] = position.length / 3;
      const x = HILLS.minX + i * HILLS.cell, z = HILLS.minZ + j * HILLS.cell, path = trailAt(x, z).d, top = Math.hypot(x - SUMMIT.x, z - SUMMIT.z);
      position.push(x, y[k], z);
      hill.push(clamp01((hillSlope(x, z) - .4) / .4), Math.max(clamp01(1.6 - path / (TRAIL_WIDTH + .3)), clamp01((SUMMIT.flat - 1 - top) / 3) * .55));
    }
    return id[k];
  };
  for (let j = 0; j < nz - 1; j++) for (let i = 0; i < nx - 1; i++) {
    if (Math.max(y[j * nx + i], y[j * nx + i + 1], y[(j + 1) * nx + i], y[(j + 1) * nx + i + 1]) <= 0) continue;
    const a = point(i, j), b = point(i + 1, j), c = point(i, j + 1), d = point(i + 1, j + 1);
    index.push(a, c, b, b, c, d);
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute(position, 3));
  g.setAttribute("hill", new Float32BufferAttribute(hill, 2));
  g.setIndex(index); g.computeVertexNormals();
  return g;
}

export function HillGround() {
  const material = useWorldMaterial("grass", { scale: .16, detile: true, grass: true, hill: true, vary: .55, wet: .3, normalScale: .7 });
  const geometry = useMemo(groundGeometry, []);
  useDispose(() => geometry.dispose(), [geometry]);
  // In front of the mansion a phone's narrow view shows none of the hills behind it.
  const mesh = useRef<Mesh>(null), phone = useMemo(isPhone, []);
  useFrame(({ camera, size }) => {
    const { x, y, z } = camera.position;
    if (phone && mesh.current) mesh.current.visible = !(size.height > size.width && z > 15 && Math.abs(x) < 20 && y < 14);
  });
  return <mesh ref={mesh} geometry={geometry} material={material} receiveShadow matrixAutoUpdate={false} />;
}

const STONE = "#e9dcc1", TRIM = "#d6c7a4", COPPER = "#2f7f70", IRON = "#1d2a27", BRASS = "#d9a64a";
/** The observatory, the telescope and the trail lanterns: one mesh per material. */
function buildStone() {
  const B = new Builder(), { observatory: o, telescope: t } = HILLTOP, y = SUMMIT.y, r = o.radius;
  B.column("stone", o.x, y - .4, o.z, r + .5, .6, TRIM, 28);
  B.column("stone", o.x, y + .2, o.z, r, 3.5, STONE, 28);
  for (const [at, h, out] of [[.2, .35, .1], [3.3, .28, .16], [3.58, .16, .28]] as const) B.column("stone", o.x, y + at, o.z, r + out, h, TRIM, 28);
  // A round window between pilasters on every side but the door's.
  const turn = (a: number, d: number): [number, number] => [o.x + Math.sin(a) * d, o.z + Math.cos(a) * d];
  const door = -.62;
  for (let k = 0; k < 8; k++) {
    const a = door + Math.PI / 4 * (k + .5), [px, pz] = turn(a, r + .02);
    B.geometry("stone", new BoxGeometry(.42, 3.1, .22).rotateY(a).translate(px, y + 1.75, pz), TRIM);
    if (!k) continue;
    const b = door + Math.PI / 4 * k, [wx, wz] = turn(b, r + .01);
    B.geometry("green", new CylinderGeometry(.58, .58, .12, 20).rotateX(Math.PI / 2).rotateY(b).translate(wx, y + 2, wz), COPPER);
    B.geometry("lamp", new CylinderGeometry(.44, .44, .15, 20).rotateX(Math.PI / 2).rotateY(b).translate(wx, y + 2, wz), "#ffd995");
  }
  const [dx, dz] = turn(door, r + .03);
  B.geometry("stone", new BoxGeometry(1.75, 2.7, .3).rotateY(door).translate(dx, y + 1.5, dz), TRIM);
  B.geometry("green", new BoxGeometry(1.3, 2.35, .36).rotateY(door).translate(dx, y + 1.33, dz), COPPER);
  const [kx, kz] = turn(door + .1, r + .26); B.geometry("gold", new SphereGeometry(.07, 8, 6).translate(kx, y + 1.3, kz), BRASS);
  // Copper dome, open towards the south, with the big telescope looking out.
  const dome = new SphereGeometry(r + .1, 30, 10, Math.PI / 2 + .17, Math.PI * 2 - .34, 0, Math.PI / 2);
  B.geometry("green", dome.translate(o.x, y + 3.72, o.z), COPPER);
  for (const s of [-1, 1]) for (let k = 0; k < 9; k++) {
    const a = .06 + k / 8 * 1.42, w = .3;
    B.geometry("stone", new BoxGeometry(.16, w * 2.1, .16).rotateX(-a).translate(o.x + s * .62, y + 3.72 + Math.sin(a) * (r + .14), o.z + Math.cos(a) * (r + .14)), TRIM);
  }
  B.geometry("gold", new CylinderGeometry(.3, .38, 4.6, 16).rotateX(.95).translate(o.x, y + 5.7, o.z + 2.5), BRASS);
  B.geometry("green", new CylinderGeometry(.41, .41, .22, 16).rotateX(.95).translate(o.x, y + 7.03, o.z + 4.36), IRON);
  B.dome("gold", o.x, o.z, y + 3.72 + r, .16, .3, BRASS, 8, 3);
  // Brass telescope on a pillar for the visitor, aimed at the mansion.
  B.column("stone", t.x, y, t.z, .3, .12, TRIM, 14); B.column("green", t.x, y + .1, t.z, .08, 1.1, IRON, 10);
  B.geometry("gold", new CylinderGeometry(.075, .115, 1.15, 14).rotateX(1.67).translate(t.x, y + 1.38, t.z + .12), BRASS);
  B.geometry("green", new CylinderGeometry(.135, .135, .1, 14).rotateX(1.67).translate(t.x, y + 1.32, t.z + .68), IRON);
  for (const l of LANTERNS) {
    B.column("green", l.x, l.y - .3, l.z, .05, 2.1, IRON, 6); B.box("lamp", l.x, l.y + 1.98, l.z, .24, .34, .24, "#ffdf9f"); B.column("green", l.x, l.y + 2.15, l.z, .24, .16, IRON, 4, .03);
  }
  return B.build();
}

function Stonework() {
  const mats = getMansionMaterials();
  const parts = useMemo(() => Object.entries(buildStone()), []);
  useDispose(() => parts.forEach(([, g]) => g.dispose()), [parts]);
  return <>{parts.map(([key, g]) => <mesh key={key} geometry={g} material={mats[key] ?? mats.trim} matrixAutoUpdate={false} />)}</>;
}

function Boulders() {
  const { scene } = useGLTF(isPhone() ? MODEL_URLS.boulder.replace("-v1", "-lod-v1") : MODEL_URLS.boulder);
  const stones = useRef<InstancedMesh>(null);
  const source = useMemo(() => { let found: Mesh | null = null; scene.updateMatrixWorld(true); scene.traverse((o) => { if ((o as Mesh).isMesh) found ??= o as Mesh; }); return found as Mesh | null; }, [scene]);
  // The scanned stone is dark; out in the open it should match the rock around it.
  const material = useMemo(() => { const m = (source?.material as MeshStandardMaterial | undefined)?.clone(); m?.color.setRGB(2.1, 2, 1.9); return m; }, [source]);
  useDispose(() => material?.dispose(), [material]);
  const size = useMemo(() => { if (!source) return 1; source.geometry.computeBoundingBox(); const b = source.geometry.boundingBox!; return Math.max(b.max.x - b.min.x, b.max.z - b.min.z); }, [source]);
  useLayoutEffect(() => {
    const mesh = stones.current; if (!mesh) return;
    const d = new Object3D();
    BOULDERS.forEach((b, i) => { d.position.set(b.x, b.y, b.z); d.rotation.set(.12, b.turn, .1); d.scale.setScalar(b.size / size); d.updateMatrix(); mesh.setMatrixAt(i, d.matrix); });
    mesh.instanceMatrix.needsUpdate = true; mesh.computeBoundingSphere();
  }, [size, source]);
  return source ? <instancedMesh ref={stones} args={[source.geometry, material, BOULDERS.length]} receiveShadow /> : null;
}

function flameTexture() {
  const c = document.createElement("canvas"); c.width = 64; c.height = 128;
  const g = c.getContext("2d")!;
  for (const [w, h, colour] of [[26, 112, "rgba(255,96,16,.55)"], [18, 86, "rgba(255,160,40,.7)"], [10, 54, "rgba(255,236,170,.95)"]] as const) {
    g.filter = "blur(3px)"; g.fillStyle = colour; g.beginPath(); g.moveTo(32, 124 - h);
    g.bezierCurveTo(32 + w * .5, 124 - h * .55, 32 + w * 1.15, 124 - h * .25, 32, 124); g.bezierCurveTo(32 - w * 1.15, 124 - h * .25, 32 - w * .5, 124 - h * .55, 32, 124 - h); g.fill();
  }
  const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; return t;
}
function glowDisc() {
  const c = document.createElement("canvas"); c.width = c.height = 64;
  const g = c.getContext("2d")!, r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, "rgba(255,150,60,.9)"); r.addColorStop(.4, "rgba(255,120,40,.3)"); r.addColorStop(1, "rgba(255,110,30,0)");
  g.fillStyle = r; g.fillRect(0, 0, 64, 64); return new CanvasTexture(c);
}
function Campfire() {
  const flames = useRef<Group>(null);
  const kit = useMemo(() => {
    const map = flameTexture(), disc = glowDisc();
    const cards = merge([0, 1, 2].map((k) => new PlaneGeometry(.75, 1.15).translate(0, .56, 0).rotateY(k * Math.PI / 3)));
    const fire = glowing(new MeshBasicMaterial({ map, transparent: true, blending: AdditiveBlending, depthWrite: false, side: DoubleSide, toneMapped: false }), .5);
    const light = new MeshBasicMaterial({ map: disc, transparent: true, blending: AdditiveBlending, depthWrite: false, toneMapped: false, fog: false });
    return { map, disc, cards, fire, light };
  }, []);
  useDispose(() => { kit.map.dispose(); kit.disc.dispose(); kit.cards.dispose(); kit.fire.dispose(); kit.light.dispose(); }, [kit]);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime, beat = Math.sin(t * 9.1) * .5 + Math.sin(t * 14.7 + 1) * .3 + Math.sin(t * 23.3) * .2;
    flames.current?.scale.set(1 - beat * .05, 1 + beat * .13, 1 - beat * .05);
    if (flames.current) flames.current.rotation.y = t * .35;
    kit.light.opacity = (.12 + envState.night * .5) * (1 + beat * .12);
  });
  const { x, z } = HILLTOP.fire;
  return <group position={[x, SUMMIT.y, z]}>
    <Model name="fire-pit" length={1.7} animation={false} />
    <group ref={flames} position-y={.16}><mesh geometry={kit.cards} material={kit.fire} /></group>
    <mesh position-y={.05} rotation-x={-Math.PI / 2} material={kit.light}><planeGeometry args={[9, 9]} /></mesh>
  </group>;
}

function TrailSign() {
  const board = useMemo(() => textTexture(640, 224, "#194b48", [["OBSERVATORY TRAIL", 58, "#fff3d8", 700, 3], ["120 m to the hilltop, with the island below", 26, "#ffe2a6", 500]]), []);
  useDispose(() => board.dispose(), [board]);
  const at = TRAIL[0], x = at.x + 3.4, z = at.z + 1.6;
  return <group position={[x, 0, z]} rotation-y={-.25}>
    <mesh position={[0, 1.72, .06]}><planeGeometry args={[2.3, .8]} /><meshBasicMaterial map={board} toneMapped={false} /></mesh>
    <mesh position={[0, 1.72, 0]}><boxGeometry args={[2.46, .96, .1]} /><meshStandardMaterial color="#6b4c33" roughness={.9} /></mesh>
    <mesh position={[0, .7, -.02]}><boxGeometry args={[.16, 1.5, .1]} /><meshStandardMaterial color="#6b4c33" roughness={.9} /></mesh>
  </group>;
}

export function Hilltop() {
  const { table, telescope } = HILLTOP;
  return <>
    <Stonework />
    <Near x={SUMMIT.x} z={SUMMIT.z} radius={150}><Boulders /></Near>
    <Near x={SUMMIT.x} z={SUMMIT.z} radius={75}>
      <Campfire />
      <Model name="picnic-table" length={2.2} animation={false} position={[table.x, SUMMIT.y, table.z]} rotation-y={table.turn} />
      <TrailSign />
      <mesh position={[telescope.x, SUMMIT.y + 1, telescope.z]} {...clickToOpen(() => openWorldPanel({ kind: "directory" }))}><boxGeometry args={[.8, 2, 1.4]} /><meshBasicMaterial visible={false} /></mesh>
    </Near>
  </>;
}
