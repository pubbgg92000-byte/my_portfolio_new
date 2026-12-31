"use client";

import { useLayoutEffect, useMemo, useRef } from "react";
import { BoxGeometry, BufferGeometry, Color, CylinderGeometry, Float32BufferAttribute, type InstancedMesh, MeshStandardMaterial, Object3D, RepeatWrapping, Vector3 } from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { entrance, type Entrance, HEDGE, STEM } from "./entrance-avenue";
import { NOISE } from "./env-glsl";
import { envUniforms } from "./env-state";
import type { Box } from "./layout";
import { mulberry32 } from "./people-crowd";
import { isPhone } from "./quality";
import { canvasTexture, releaseCanvas } from "./textures";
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

/** How much of a clipped surface one copy of the leaf drawing covers (m). */
const LEAF_TILE = 1.7;
/**
 * Lays the leaf drawing flat on every face of a clipped shape, at one scale everywhere: a level face takes x and z, an
 * upright one the distance along itself and the height. The geometry must not be indexed.
 */
function leafUv(g: BufferGeometry) {
  const p = g.attributes.position, uv = new Float32Array(p.count * 2), v = [new Vector3(), new Vector3(), new Vector3()], n = new Vector3(), e = new Vector3();
  for (let i = 0; i < p.count; i += 3) {
    for (let k = 0; k < 3; k++) v[k].fromBufferAttribute(p, i + k);
    n.subVectors(v[1], v[0]).cross(e.subVectors(v[2], v[0])).normalize();
    const level = Math.abs(n.y) > .9, along = Math.hypot(n.x, n.z) || 1, tx = -n.z / along, tz = n.x / along;
    for (let k = 0; k < 3; k++) {
      uv[(i + k) * 2] = (level ? v[k].x : v[k].x * tx + v[k].z * tz) / LEAF_TILE;
      uv[(i + k) * 2 + 1] = (level ? v[k].z : v[k].y) / LEAF_TILE;
    }
  }
  g.setAttribute("uv", new Float32BufferAttribute(uv, 2));
  return g;
}
/**
 * Leaves for clipped foliage, drawn as light on dark: the vertex colours give the green, this gives the leaves and, as a
 * bump map, their relief. Broad lighter and darker patches lie under them, so a crown far away is still not one flat
 * colour. It tiles in both directions and is the same on every visit.
 */
function leafTexture() {
  const size = 256, rng = mulberry32(73), wrap = [-size, 0, size];
  const texture = canvasTexture({
    width: size, height: size, background: "#5a5a5a",
    draw: (c) => {
      for (let i = 0; i < 30; i++) {
        const x = rng() * size, y = rng() * size, r = 24 + rng() * 36, tone = rng() < .5 ? "255,255,255,.2" : "0,0,0,.26";
        for (const ox of wrap) for (const oy of wrap) {
          const g = c.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, r);
          g.addColorStop(0, `rgba(${tone})`); g.addColorStop(1, "rgba(0,0,0,0)");
          c.fillStyle = g; c.fillRect(x + ox - r, y + oy - r, r * 2, r * 2);
        }
      }
      const leaves = 1700;
      for (let i = 0; i < leaves; i++) {
        // Later leaves lie on top and are lighter; a little yellow or blue in each keeps the green from being one green.
        const x = rng() * size, y = rng() * size, turn = rng() * Math.PI, wide = 2.6 + rng() * 2.6, long = wide * (1.5 + rng() * .6);
        const light = 150 + (i / leaves) * 80 + rng() * 25, warm = (rng() - .5) * 26;
        c.fillStyle = `rgb(${Math.round(Math.min(255, light + warm))},${Math.round(Math.min(255, light + 6))},${Math.round(Math.max(0, light - warm - 10))})`;
        for (const ox of wrap) for (const oy of wrap) { c.beginPath(); c.ellipse(x + ox, y + oy, long, wide, turn, 0, Math.PI * 2); c.fill(); }
      }
    },
  });
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.anisotropy = 8;
  releaseCanvas(texture);
  return texture;
}

/** Snow settles on the foliage: a cap on whatever faces up, broken where the leaves are dark, and a dusting on the sides. */
function snowyLeaves(leaf: MeshStandardMaterial) {
  leaf.onBeforeCompile = (s) => {
    s.uniforms.uSnow = envUniforms.uSnow; s.uniforms.uNight = envUniforms.uNight;
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vLie;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvLie = vec3(position.xz, normal.y);");
    s.fragmentShader = s.fragmentShader.replace("#include <common>", `#include <common>\nvarying vec3 vLie; uniform float uSnow, uNight;\n${NOISE}`).replace("#include <color_fragment>", `float leafLight = diffuseColor.r;
      #include <color_fragment>
      float lies = mix(smoothstep(.62, .8, leafLight * .5 + eNoise(vLie.xy * 7.) * .5) * .22, smoothstep(.12, .42, leafLight * .6 + eNoise(vLie.xy * 5.) * .35), smoothstep(.3, .8, vLie.z));
      diffuseColor.rgb *= 1. - .45 * uSnow; // the deep green of winter
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.82, .86, .92), lies * uSnow * step(-.3, vLie.z));`)
      // A net of small warm lights on the winter crowns, one in each square of the leaf drawing's grid.
      .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
      vec2 net = vMapUv * 4.2; net.x += mod(floor(net.y), 2.) * .5; vec2 bulb = fract(net) - .5 + (vec2(eHash(floor(net)), eHash(floor(net) + 5.)) - .5) * .4;
      float spread = max(.1, length(fwidth(net)) * .7); totalEmissiveRadiance += vec3(1., .66, .28) * (1. - smoothstep(0., spread, length(bulb))) * min(1., .012 / (spread * spread)) * 5. * uSnow * uNight;`);
  };
  return leaf;
}
/** One clipped, flat-topped head: a tapered octagon with a smaller cap, centred on the origin at height 0. */
function crownGeometry(sides: number) {
  const h = STEM.to - STEM.from, r = STEM.crown;
  const body = new CylinderGeometry(r * .92, r, h * .78, sides, 1).rotateY(Math.PI / sides).translate(0, h * .39, 0);
  const cap = new CylinderGeometry(r * .62, r * .88, h * .22, sides, 1).rotateY(Math.PI / sides).translate(0, h * .78 + h * .11, 0);
  return mergeGeometries([leafUv(paint(strip(body), "#3d7a3a", .35)), leafUv(paint(strip(cap), "#4a8a42", .35))])!;
}

/** The foliage that is not repeated identically: the screens between the crowns and the hedge behind the fence. */
function fixedGeometry(screens: { x: number; z0: number; z1: number }[], hedges: Box[]) {
  const parts: BufferGeometry[] = [];
  const put = (g: BufferGeometry, hex: string, shade = 0) => parts.push(leafUv(paint(strip(g), hex, shade)));
  const box = (w: number, h: number, d: number, x: number, y: number, z: number) => new BoxGeometry(w, h, d).translate(x, y, z);
  // Screens run crown to crown, so they take the crowns' lower edge and a little less depth.
  for (const s of screens) put(box(1.15, 2, s.z1 - s.z0, s.x, STEM.from + 1.1, (s.z0 + s.z1) / 2), "#438040", .3);
  // The hedge is a square-cut block with a slightly narrower top course.
  for (const h of hedges) {
    const w = h.maxX - h.minX, d = h.maxZ - h.minZ, cx = (h.minX + h.maxX) / 2, cz = (h.minZ + h.maxZ) / 2;
    put(box(w, HEDGE.height * .8, d, cx, HEDGE.height * .4, cz), "#356b33", .3);
    put(box(w - .1, HEDGE.height * .2, d - .14, cx, HEDGE.height * .9, cz), "#3f7b3b", .3);
  }
  return parts.length ? mergeGeometries(parts)! : new BufferGeometry();
}

/**
 * The three geometries: the stem with the stone ring and iron grate at its foot and the crown, each drawn once per tree,
 * and the merged foliage of the screens and hedges. Fewer sides on phones.
 */
export function entranceGeometry(phone: boolean, { screens, hedges }: Entrance) {
  const sides = phone ? 6 : 8;
  const stem = mergeGeometries([
    paint(strip(new CylinderGeometry(STEM.radius * .8, STEM.radius, STEM.from + .5, phone ? 5 : 7).translate(0, (STEM.from + .5) / 2, 0)), "#5b4636"),
    paint(strip(new CylinderGeometry(.62, .66, .06, sides + 4).translate(0, .03, 0)), "#cfc4a8"),
    paint(strip(new CylinderGeometry(.46, .46, .07, sides + 4).translate(0, .035, 0)), "#26302c"),
  ])!;
  return { stem, crown: crownGeometry(sides), fixed: fixedGeometry(screens, hedges) };
}
/**
 * The royal approach: two rows of pleached limes outside the gate with green screens between them and a
 * clipped hedge behind the fence, and two rows beside the walk to the steps. Three draw calls (stems with their
 * grates, crowns and the merged screens and hedges), about a thousand triangles; the foliage carries a leaf drawing made in code. Mount it behind `Near` around (0, 55), radius about 130.
 * They are evergreen: in winter snow lies on the clipped crowns, and small warm lights come on in them after dark.
 * `clear` is the list of boxes to leave bare (the driveway); pass the same list to `entranceTrunks` for collision.
 */
export function EntranceAvenue({ clear }: { clear?: Box[] }) {
  const phone = useMemo(() => isPhone(), []);
  const { trees, screens, hedges } = useMemo(() => entrance(clear), [clear]);
  const assets = useMemo(() => {
    const leaves = leafTexture();
    // The drawing darkens what it covers, so the green is lifted to where it stood before. On a phone the leaves have no relief.
    const leaf = snowyLeaves(new MeshStandardMaterial({ vertexColors: true, map: leaves, bumpMap: phone ? null : leaves, bumpScale: 1.4, roughness: .95, metalness: 0 }));
    leaf.color.setScalar(1.75);
    return { ...entranceGeometry(phone, { trees, screens, hedges }), leaves, leaf, mat: new MeshStandardMaterial({ vertexColors: true, roughness: .95, metalness: 0 }) };
  }, [phone, trees, screens, hedges]);
  useDispose(() => { assets.stem.dispose(); assets.crown.dispose(); assets.fixed.dispose(); assets.mat.dispose(); assets.leaf.dispose(); assets.leaves.dispose(); }, [assets]);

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
      {trees.length > 0 && <instancedMesh key={`c${trees.length}`} ref={crowns} args={[assets.crown, assets.leaf, trees.length]} frustumCulled />}
      {(screens.length > 0 || hedges.length > 0) && <mesh geometry={assets.fixed} material={assets.leaf} />}
    </group>
  );
}
