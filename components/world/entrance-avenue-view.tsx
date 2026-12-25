"use client";

import { useLayoutEffect, useMemo, useRef } from "react";
import { BoxGeometry, BufferGeometry, Color, CylinderGeometry, Float32BufferAttribute, type InstancedMesh, MeshStandardMaterial, Object3D } from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { entrance, type Entrance, HEDGE, STEM } from "./entrance-avenue";
import type { Box } from "./layout";
import { isPhone } from "./quality";
import { useDispose } from "./use-dispose";

/** Gives a geometry one vertex colour; leaves get a slight shade by height and angle so a crown is not flat. */
function paint(g: BufferGeometry, hex: string, shade = 0) {
  const c = new Color(hex), p = g.attributes.position, data = new Float32Array(p.count * 3), t = new Color();
  for (let i = 0; i < p.count; i++) {
    const k = 1 + shade * (Math.sin(p.getX(i) * 3.1 + p.getZ(i) * 2.3) * .5 + (p.getY(i) % 1 - .5) * .6);
    t.copy(c).multiplyScalar(k).toArray(data, i * 3);
  }
  g.setAttribute("color", new Float32BufferAttribute(data, 3));
  return g;
}
const strip = (g: BufferGeometry) => { g.deleteAttribute("uv"); return g.index ? g.toNonIndexed() : g; };

/** One clipped, flat-topped head: a tapered octagon with a smaller cap, centred on the origin at height 0. */
function crownGeometry(sides: number) {
  const h = STEM.to - STEM.from, r = STEM.crown;
  const body = new CylinderGeometry(r * .92, r, h * .78, sides, 1).rotateY(Math.PI / sides).translate(0, h * .39, 0);
  const cap = new CylinderGeometry(r * .62, r * .88, h * .22, sides, 1).rotateY(Math.PI / sides).translate(0, h * .78 + h * .11, 0);
  return mergeGeometries([paint(strip(body), "#3d7a3a", .35), paint(strip(cap), "#4a8a42", .35)])!;
}

/** Everything that is not repeated identically: screens, the hedge behind the fence and the grates at the feet. */
function fixedGeometry(trees: { x: number; z: number }[], screens: { x: number; z0: number; z1: number }[], hedges: Box[], sides: number) {
  const parts: BufferGeometry[] = [];
  const put = (g: BufferGeometry, hex: string, shade = 0) => parts.push(paint(strip(g), hex, shade));
  const box = (w: number, h: number, d: number, x: number, y: number, z: number) => new BoxGeometry(w, h, d).translate(x, y, z);
  // Screens run crown to crown, so they take the crowns' lower edge and a little less depth.
  for (const s of screens) put(box(1.15, 2, s.z1 - s.z0, s.x, STEM.from + 1.1, (s.z0 + s.z1) / 2), "#438040", .3);
  // The hedge is a square-cut block with a slightly narrower top course.
  for (const h of hedges) {
    const w = h.maxX - h.minX, d = h.maxZ - h.minZ, cx = (h.minX + h.maxX) / 2, cz = (h.minZ + h.maxZ) / 2;
    put(box(w, HEDGE.height * .8, d, cx, HEDGE.height * .4, cz), "#356b33", .3);
    put(box(w - .1, HEDGE.height * .2, d - .14, cx, HEDGE.height * .9, cz), "#3f7b3b", .3);
  }
  for (const t of trees) {
    put(new CylinderGeometry(.62, .66, .06, sides + 4).translate(t.x, .03, t.z), "#cfc4a8");
    put(new CylinderGeometry(.46, .46, .07, sides + 4).translate(t.x, .035, t.z), "#26302c");
  }
  return mergeGeometries(parts)!;
}

/** The three geometries (stem and crown, each drawn once per tree, and the merged rest); fewer sides on phones. */
export function entranceGeometry(phone: boolean, { trees, screens, hedges }: Entrance) {
  const stem = paint(strip(new CylinderGeometry(STEM.radius * .8, STEM.radius, STEM.from + .5, phone ? 5 : 7).translate(0, (STEM.from + .5) / 2, 0)), "#5b4636");
  return { stem, crown: crownGeometry(phone ? 6 : 8), fixed: fixedGeometry(trees, screens, hedges, phone ? 6 : 8) };
}

/**
 * The royal approach: two rows of pleached limes outside the gate with green screens between them and a
 * clipped hedge behind the fence, and two rows beside the walk to the steps. Three draw calls (stems, crowns and
 * one merged mesh), about a thousand triangles. Mount it behind `Near` around (0, 55), radius about 130.
 * `clear` is the list of boxes to leave bare (the driveway); pass the same list to `entranceTrunks` for collision.
 */
export function EntranceAvenue({ clear }: { clear?: Box[] }) {
  const phone = useMemo(() => isPhone(), []);
  const { trees, screens, hedges } = useMemo(() => entrance(clear), [clear]);
  const assets = useMemo(() => ({ ...entranceGeometry(phone, { trees, screens, hedges }), mat: new MeshStandardMaterial({ vertexColors: true, roughness: .95, metalness: 0 }) }), [phone, trees, screens, hedges]);
  useDispose(() => { assets.stem.dispose(); assets.crown.dispose(); assets.fixed.dispose(); assets.mat.dispose(); }, [assets]);

  const stems = useRef<InstancedMesh>(null), crowns = useRef<InstancedMesh>(null);
  useLayoutEffect(() => {
    const o = new Object3D(), tint = new Color();
    trees.forEach((t, i) => {
      o.position.set(t.x, 0, t.z); o.rotation.set(0, (i % 4) * Math.PI / 8, 0); o.updateMatrix();
      stems.current?.setMatrixAt(i, o.matrix);
      o.position.y = STEM.from;
      o.updateMatrix(); crowns.current?.setMatrixAt(i, o.matrix);
      crowns.current?.setColorAt(i, tint.setScalar(.94 + (i * 37 % 11) / 90));
    });
    for (const m of [stems.current, crowns.current]) if (m) { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; m.computeBoundingSphere(); }
  }, [trees, assets]);

  if (!trees.length && !hedges.length) return null;
  return (
    <group>
      {trees.length > 0 && <instancedMesh key={`s${trees.length}`} ref={stems} args={[assets.stem, assets.mat, trees.length]} frustumCulled />}
      {trees.length > 0 && <instancedMesh key={`c${trees.length}`} ref={crowns} args={[assets.crown, assets.mat, trees.length]} frustumCulled />}
      <mesh geometry={assets.fixed} material={assets.mat} />
    </group>
  );
}
