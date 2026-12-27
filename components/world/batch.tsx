"use client";
/**
 * Draws many small plain-coloured parts as one mesh per surface type. Wrap static JSX in it: parts keep
 * their colour as vertex colour. Textured, instanced and see-through parts are left as they are, and
 * anything that moves must stay outside. The original parts are hidden, so put click handlers on a parent.
 */
import { useLayoutEffect, useRef, type ReactNode } from "react";
import { Float32BufferAttribute, Group, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial, type BufferGeometry, type Material } from "three";
import { isPhone } from "./quality";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

const plain = (m: Material | Material[]): m is MeshStandardMaterial | MeshBasicMaterial =>
  !Array.isArray(m) && (m.type === "MeshStandardMaterial" || m.type === "MeshBasicMaterial") && !m.transparent && !m.vertexColors
  && !Object.values(m).some((v) => (v as { isTexture?: boolean } | null)?.isTexture);

export function Batch({ children }: { children: ReactNode }) {
  const root = useRef<Group>(null), parts = useRef<Group>(null);
  useLayoutEffect(() => {
    const group = root.current!, source = parts.current!;
    group.updateWorldMatrix(true, true);
    const inverse = new Matrix4().copy(group.matrixWorld).invert();
    const sets = new Map<string, { material: Material; cast: boolean; receive: boolean; list: BufferGeometry[] }>();
    const hidden: Mesh[] = [], phone = isPhone(); // on a phone these small parts cast no shadow, which also lets more of them share a mesh
    source.traverse((o) => {
      const mesh = o as Mesh;
      if (!mesh.isMesh || "isInstancedMesh" in mesh || "isSkinnedMesh" in mesh || !plain(mesh.material)) return;
      const m = mesh.material, s = m as MeshStandardMaterial, cast = mesh.castShadow && !phone;
      const key = [m.type, m.side, m.toneMapped, s.roughness, s.metalness, s.emissive?.getHex(), s.emissiveIntensity, cast, mesh.receiveShadow].join();
      let set = sets.get(key);
      if (!set) {
        const material = m.clone(); material.color.set("#ffffff"); material.vertexColors = true;
        sets.set(key, (set = { material, cast, receive: mesh.receiveShadow, list: [] }));
      }
      const flat = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone();
      flat.applyMatrix4(new Matrix4().multiplyMatrices(inverse, mesh.matrixWorld));
      for (const name of Object.keys(flat.attributes)) if (name !== "position" && name !== "normal") flat.deleteAttribute(name);
      const n = flat.attributes.position.count, colour = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) m.color.toArray(colour, i * 3);
      flat.setAttribute("color", new Float32BufferAttribute(colour, 3));
      set.list.push(flat); hidden.push(mesh);
    });
    const made: Mesh[] = [];
    for (const { material, cast, receive, list } of sets.values()) {
      const mesh = new Mesh(mergeGeometries(list)!, material);
      list.forEach((g) => g.dispose());
      mesh.castShadow = cast; mesh.receiveShadow = receive; mesh.name = "batch";
      group.add(mesh); made.push(mesh);
    }
    hidden.forEach((m) => { m.visible = false; });
    return () => {
      hidden.forEach((m) => { m.visible = true; });
      made.forEach((m) => { m.removeFromParent(); m.geometry.dispose(); (m.material as Material).dispose(); });
    };
  }, []);
  return <group ref={root}><group ref={parts}>{children}</group></group>;
}
