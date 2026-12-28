"use client";

import { useLayoutEffect, useMemo, useRef } from "react";
import { BoxGeometry, BufferGeometry, Color, CylinderGeometry, DoubleSide, Float32BufferAttribute, type InstancedMesh, MeshStandardMaterial, Object3D, PlaneGeometry, RepeatWrapping, type Texture, Vector3 } from "three";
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

/** Heights above the lower edge of the crown at which the limbs of a pleached lime are tied out (m). */
const TIERS = [.2, .8, 1.4, 2] as const;
/**
 * Bare wood for the winter crowns, clear between the twigs: limbs along the ties, and the year's shoots standing up from them. Snow
 * lies white along the upper side of the limbs, and the shader turns it to bark while there is none. It tiles both ways.
 */
function twigTexture() {
  const size = 512, rng = mulberry32(29), wrap = [-size, 0, size], ties = 3;
  const texture = canvasTexture({
    width: size, height: size, background: "#000",
    draw: (c) => {
      c.clearRect(0, 0, size, size); c.lineCap = "round";
      const line = (points: [number, number][], width: number, color: string) => {
        c.strokeStyle = color; c.lineWidth = width;
        for (const ox of wrap) for (const oy of wrap) { c.beginPath(); points.forEach(([x, y], i) => i ? c.lineTo(x + ox, y + oy) : c.moveTo(x + ox, y + oy)); c.stroke(); }
      };
      for (let t = 0; t < ties; t++) {
        const y = (t + .5) * size / ties;
        for (let i = 0; i < 26; i++) {
          // A shoot leans, bends towards the light and forks once or twice.
          const x = (i + rng()) * size / 26, tall = size / ties * (.7 + rng() * .65), lean = (rng() - .5) * 46, tone = 84 + Math.round(rng() * 44), bark = `rgb(${tone + 16},${tone},${tone - 12})`;
          const at = (k: number): [number, number] => [x + lean * k * (1.5 - k * .5), y - tall * k];
          line([at(0), at(.35), at(.7), at(1)], 3.4, bark);
          for (let f = 0; f < 3; f++) { const k = .25 + rng() * .5, [fx, fy] = at(k), way = rng() < .5 ? -1 : 1, long = 20 + rng() * 34; line([[fx, fy], [fx + way * long * .5, fy - long * .55], [fx + way * long * .72, fy - long * 1.15]], 2.2, bark); }
          if (rng() < .6) { const [sx, sy] = at(.3 + rng() * .4); line([[sx, sy], [sx + lean * .12, sy - 13]], 3.2, "#fff"); }
        }
        const limb: [number, number][] = Array.from({ length: 9 }, (_, i) => [i * size / 8, y + (i % 8 ? Math.sin(i * 2.1 + t) * 5 : 0)]);
        line(limb, 13, "rgb(92,76,62)"); line(limb.map(([x, v]) => [x, v - 5]), 5.5, "#fff");
      }
    },
  });
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.anisotropy = 8;
  releaseCanvas(texture);
  return texture;
}

/** All the bare crowns and the screens between them, as one shape: twigs on the clipped outline and on planes through the middle. */
export function bareGeometry({ trees, screens }: Entrance) {
  const parts: BufferGeometry[] = [], h = STEM.to - STEM.from, r = STEM.crown;
  const put = (g: BufferGeometry, x: number, y: number, z: number) => parts.push(leafUv(strip(g).translate(x, y, z)));
  for (const t of trees) {
    put(new CylinderGeometry(r * .8, r * .96, h, 8, 1, true).rotateY(Math.PI / 8), t.x, STEM.from + h / 2, t.z);
    for (const turn of [0, Math.PI / 2]) put(new PlaneGeometry(r * 1.8, h).rotateY(turn), t.x, STEM.from + h / 2, t.z);
  }
  for (const s of screens) for (const side of [-.42, 0, .42]) put(new PlaneGeometry(s.z1 - s.z0, 2).rotateY(Math.PI / 2), s.x + side, STEM.from + 1.1, (s.z0 + s.z1) / 2);
  return parts.length ? mergeGeometries(parts)! : new BufferGeometry();
}

/** Snow settles on the foliage: a cap on whatever faces up, broken where the leaves are dark, and a dusting on the sides. */
function snowyLeaves(leaf: MeshStandardMaterial) {
  leaf.onBeforeCompile = (s) => {
    s.uniforms.uSnow = envUniforms.uSnow;
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vLie;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvLie = vec3(position.xz, normal.y);");
    s.fragmentShader = s.fragmentShader.replace("#include <common>", `#include <common>\nvarying vec3 vLie; uniform float uSnow;\n${NOISE}`).replace("#include <color_fragment>", `float leafLight = diffuseColor.r;
      #include <color_fragment>
      float lies = mix(smoothstep(.62, .8, leafLight * .5 + eNoise(vLie.xy * 7.) * .5) * .5, smoothstep(.12, .42, leafLight * .6 + eNoise(vLie.xy * 5.) * .35), smoothstep(.3, .8, vLie.z));
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.82, .86, .92), lies * uSnow * step(-.3, vLie.z));`);
  };
  return leaf;
}
/** The bare wood. White in the drawing is where snow lies; without snow it is bark like the rest. */
function twigMaterial(map: Texture) {
  const mat = new MeshStandardMaterial({ map, alphaTest: .3, alphaToCoverage: true, side: DoubleSide, roughness: .9, metalness: 0 });
  mat.onBeforeCompile = (s) => {
    s.uniforms.uSnow = envUniforms.uSnow;
    s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nuniform float uSnow;").replace("#include <map_fragment>", `#include <map_fragment>
      // Twigs are thinner than a dot from a few metres on, and would thin out to nothing in the smaller copies of the picture.
      diffuseColor.a *= 1. + .8 * clamp(log2(max(length(dFdx(vMapUv)), length(dFdy(vMapUv))) * 512.), 0., 4.);
      diffuseColor.rgb = mix(min(diffuseColor.rgb, vec3(.13, .1, .075)), vec3(.82, .86, .92), smoothstep(.3, .8, diffuseColor.b) * uSnow);`)
      .replace("#include <normal_fragment_begin>", "#include <normal_fragment_begin>\nnormal = normalize(mix(normal, (viewMatrix * vec4(0., 1., 0., 0.)).xyz, .5)); // round twigs, not a board");
  };
  return mat;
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
export function entranceGeometry(phone: boolean, { screens, hedges }: Entrance, bare = false) {
  const sides = phone ? 6 : 8;
  const stem = mergeGeometries([
    paint(strip(new CylinderGeometry(STEM.radius * .8, STEM.radius, STEM.from + .5, phone ? 5 : 7).translate(0, (STEM.from + .5) / 2, 0)), "#5b4636"),
    ...(bare ? limbs() : []),
    paint(strip(new CylinderGeometry(.62, .66, .06, sides + 4).translate(0, .03, 0)), "#cfc4a8"),
    paint(strip(new CylinderGeometry(.46, .46, .07, sides + 4).translate(0, .035, 0)), "#26302c"),
  ])!;
  return { stem, crown: crownGeometry(sides), fixed: fixedGeometry(bare ? [] : screens, hedges) };
}
/** The leader of a bare crown and the limbs tied out from it. */
function limbs() {
  const top = STEM.to - .25, foot = STEM.from + .4, wood = (g: BufferGeometry) => paint(strip(g), "#5b4636");
  return [wood(new CylinderGeometry(.05, STEM.radius * .78, top - foot, 5, 1, true).translate(0, (top + foot) / 2, 0)),
    ...TIERS.flatMap((y, i) => [0, 1, 2, 3].map((k) => { const long = k % 2 ? .6 : .7; return wood(new CylinderGeometry(.022, .055 - i * .006, long, 3, 1, true).translate(0, long / 2, 0).rotateZ(-Math.PI / 2 + .12).rotateY(k * Math.PI / 2).translate(0, STEM.from + y, 0)); }))];
}

/**
 * The royal approach: two rows of pleached limes outside the gate with green screens between them and a
 * clipped hedge behind the fence, and two rows beside the walk to the steps. Three draw calls (stems with their
 * grates, crowns and the merged screens and hedges), about a thousand triangles; the foliage carries a leaf drawing made in code. Mount it behind `Near` around (0, 55), radius about 130.
 * `bare`: in winter the limes stand without leaves, and the crowns and screens become one mesh of twigs; the hedge is evergreen.
 * `clear` is the list of boxes to leave bare (the driveway); pass the same list to `entranceTrunks` for collision.
 */
export function EntranceAvenue({ clear, bare = false }: { clear?: Box[]; bare?: boolean }) {
  const phone = useMemo(() => isPhone(), []);
  const { trees, screens, hedges } = useMemo(() => entrance(clear), [clear]);
  const assets = useMemo(() => {
    const leaves = leafTexture();
    // The drawing darkens what it covers, so the green is lifted to where it stood before. On a phone the leaves have no relief.
    const leaf = snowyLeaves(new MeshStandardMaterial({ vertexColors: true, map: leaves, bumpMap: phone ? null : leaves, bumpScale: 1.4, roughness: .95, metalness: 0 }));
    leaf.color.setScalar(1.75);
    return { ...entranceGeometry(phone, { trees, screens, hedges }, bare), leaves, leaf, mat: new MeshStandardMaterial({ vertexColors: true, roughness: .95, metalness: 0 }) };
  }, [phone, trees, screens, hedges, bare]);
  // Drawn the first time a winter asks for it.
  const winter = useMemo(() => { if (!bare) return null; const map = twigTexture(); return { map, geometry: bareGeometry({ trees, screens, hedges }), material: twigMaterial(map) }; }, [bare, trees, screens, hedges]);
  useDispose(() => { winter?.geometry.dispose(); winter?.material.dispose(); winter?.map.dispose(); }, [winter]);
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
      {winter && <mesh geometry={winter.geometry} material={winter.material} />}
      {trees.length > 0 && !bare && <instancedMesh key={`c${trees.length}`} ref={crowns} args={[assets.crown, assets.leaf, trees.length]} frustumCulled />}
      {(!bare && screens.length > 0 || hedges.length > 0) && <mesh geometry={assets.fixed} material={assets.leaf} />}
    </group>
  );
}
