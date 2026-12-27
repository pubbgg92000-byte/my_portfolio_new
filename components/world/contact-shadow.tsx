"use client";

import { type Ref, useImperativeHandle, useLayoutEffect, useMemo, useRef } from "react";
import { DataTexture, Euler, type Group, type InstancedMesh, LinearFilter, Matrix4, MeshBasicMaterial, PlaneGeometry, Quaternion, RGBAFormat, Vector3 } from "three";

const SIZE = 64;
let shared: { geometry: PlaneGeometry; material: MeshBasicMaterial } | null = null;
/** A soft dark patch, drawn flat on the floor. Things look as if they hover without one. */
export function contactShade() {
  if (shared) return shared;
  const data = new Uint8Array(SIZE * SIZE * 4);
  for (let j = 0; j < SIZE; j++) for (let i = 0; i < SIZE; i++) {
    // Rounded rectangle falloff: solid under the piece, gone at the edge.
    const fall = (v: number) => { const t = Math.min(1, Math.max(0, (1 - Math.abs(v)) / .5)); return t * t * (3 - 2 * t); };
    data[(j * SIZE + i) * 4 + 3] = Math.round(255 * fall((i + .5) / SIZE * 2 - 1) * fall((j + .5) / SIZE * 2 - 1));
  }
  const map = new DataTexture(data, SIZE, SIZE, RGBAFormat);
  map.minFilter = map.magFilter = LinearFilter; map.needsUpdate = true;
  const geometry = new PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const material = new MeshBasicMaterial({ color: "#1c130c", map, transparent: true, opacity: .5, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
  return (shared = { geometry, material });
}

/** Patches that move with one person: marks in the scene, all drawn together by `Shades` in people.tsx. */
export const patches = new Set<Group>();
/** The patch under one person or animal. Costs no draw call of its own; hidden with the group it stands in. */
export function Patch({ ref, visible = true, position = [0, .035, 0], scale }: { ref?: Ref<Group | null>; visible?: boolean; position?: [number, number, number]; scale: [number, number, number] }) {
  const mark = useRef<Group>(null);
  useImperativeHandle(ref, () => mark.current!, []);
  useLayoutEffect(() => { const m = mark.current!; patches.add(m); return () => { patches.delete(m); }; }, []);
  return <group ref={mark} visible={visible} position={position} scale={scale} />;
}

export type Shade = { x: number; y: number; z: number; w: number; d: number; rotY: number };
/** One draw call for all the shadows of the mounted rooms. */
export function ContactShadows({ items }: { items: Shade[] }) {
  const mesh = useRef<InstancedMesh>(null);
  const { geometry, material } = useMemo(contactShade, []);
  // Layout effects, because the group is hidden and shown again while the next room loads.
  useLayoutEffect(() => {
    const m = mesh.current;
    if (!m) return;
    const matrix = new Matrix4(), turn = new Quaternion(), euler = new Euler();
    items.forEach((s, i) => m.setMatrixAt(i, matrix.compose(new Vector3(s.x, s.y + .045, s.z), turn.setFromEuler(euler.set(0, s.rotY, 0)), new Vector3(s.w * 1.45, 1, s.d * 1.55))));
    m.count = items.length; m.instanceMatrix.needsUpdate = true; m.computeBoundingSphere();
  }, [items]);
  // `dispose={null}` protects the shared shadow, so the positions have to be freed here.
  useLayoutEffect(() => { const m = mesh.current; return () => { m?.dispose(); }; }, [items.length]);
  return items.length ? <instancedMesh key={items.length} ref={mesh} args={[geometry, material, items.length]} dispose={null} /> : null;
}
