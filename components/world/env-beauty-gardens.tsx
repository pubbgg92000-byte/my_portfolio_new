"use client";

import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import { Box3, BufferGeometry, type Camera, CanvasTexture, Color, DoubleSide, DynamicDrawUsage, Float32BufferAttribute, Frustum, Matrix4, Mesh, MeshBasicMaterial, SRGBColorSpace, Vector3 } from "three";
import type { Season } from "./climate";
import { envState } from "./env-state";
import { pondIce } from "./env-water";
import { PLINTH, POND, random, SKILLS, STEPS } from "./layout";
import { isPhone } from "./quality";
import { useDispose } from "./use-dispose";
import { glade, Woodland } from "./env-beauty-woodland";
import { Koi } from "./env-beauty-koi";

const tau = Math.PI * 2;

// A single mipmapped sheet for sedges, flowering spires and floating rosettes.
function gardenMap(season: Season) {
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 256;
  const g = canvas.getContext("2d")!, rand = random(174);
  const winter = season === "winter";
  function oval(x: number, y: number, w: number, h: number, angle: number, color: string) {
    g.fillStyle = color;
    g.beginPath();
    g.ellipse(x, y, w, h, angle, 0, tau);
    g.fill();
  }
  for (let tile = 0; tile < 3; tile++) {
    g.save();
    g.translate(tile * 256, 0);
    const reeds = tile === 0;
    const tips = winter ? "#c5b884" : season === "autumn" ? "#c4ac56" : reeds ? "#b0c860" : "#92bd65";
    for (let i = 0; i < 68; i++) {
      const x = 84 + rand() * 88, dx = (rand() - .5) * 146;
      const y = 250 - (reeds ? 188 : 114) * (.4 + rand() * .8) + Math.abs(dx) * .6;
      const shade = g.createLinearGradient(x, 250, x + dx, y);
      shade.addColorStop(0, winter ? "#55482c" : "#123d2a");
      shade.addColorStop(.65, winter ? "#957644" : i % 2 ? "#537e35" : "#376841");
      shade.addColorStop(1, tips);
      g.fillStyle = shade;
      const w = reeds ? 2.5 : 6;
      g.beginPath();
      g.moveTo(x - w * .35, 255);
      g.quadraticCurveTo(x + dx * .3 - w, y + 5, x + dx, y);
      g.quadraticCurveTo(x + dx * .3 + w, y + 20, x + w * .35, 255);
      g.fill();
    }
    for (let j = 0; j < (reeds ? 4 : 11); j++) {
      const x = 41 + (j + rand()) * (reeds ? 43 : 16), y = 28 + rand() * 82;
      const lean = (128 - x) * .18;
      g.strokeStyle = "#687b38";
      g.lineWidth = 2.5;
      g.beginPath(); g.moveTo(x + lean, 250); g.lineTo(x, y); g.stroke();
      if (reeds || winter) {
        oval(x, y, 4, 19, -lean / 200, "#784628");
        oval(x - 1, y, 1, 15, -lean / 200, "#bb8350");
      } else {
        for (let k = 0; k < 18; k++) {
          const side = k % 2 ? 1 : -1;
          const tint = tile === 1 ? ["#7854ad", "#ba91eb", "#e5caff"] : ["#ce624e", "#ffb18a", "#fff3cb"];
          oval(x + side * (8 - k * .34) + lean * (14 - k) / 90, y + 28 - k * 2.6,
            7 - k * .22, 4, -side * .55, tint[Math.floor(k / 6)]);
        }
        for (let k = 0; k < 5; k++) {
          const side = k % 2 ? 1 : -1;
          oval(x + side * 11 + lean * .5, y + 53 + k * 13, 17, 5, -side * .6, k % 2 ? "#67934c" : "#477d45");
        }
      }
    }
    g.restore();
  }
  g.translate(896, 128);
  const green = g.createRadialGradient(0, 0, 2, 0, 0, 114);
  green.addColorStop(0, "#849943"); green.addColorStop(.85, "#347853"); green.addColorStop(1, "#9abc66");
  g.fillStyle = green;
  g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, 114, .2, tau - .2); g.fill();
  for (let i = 0; i < 22; i++) {
    const a = .25 + i * .27;
    oval(55 * Math.cos(a), 55 * Math.sin(a), 54, 1.2, a, "#acd89666");
  }
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  map.anisotropy = 2;
  return map;
}

function beds(pond: boolean, woodland = false) {
  const pos: number[] = [], uv: number[] = [], colors: number[] = [], indices: number[] = [];
  const rand = random(pond ? 456 : 81);
  const thin = pond && isPhone();
  let tuft = 0;
  const patches: { bounds: Box3; start: number; end: number }[] = [];
  let startIndex = 0;
  // Bounds include the entire spray, plus a margin for camera movement.
  function finishPatch() {
    if (!thin) return;
    const bounds = new Box3(), point = new Vector3();
    for (let i = startIndex; i < indices.length; i++) bounds.expandByPoint(point.fromArray(pos, indices[i] * 3));
    bounds.translate(new Vector3(POND.x, 0, POND.z)).expandByScalar(1.5);
    patches.push({ bounds, start: startIndex, end: indices.length });
    startIndex = indices.length;
  }
  // Horizontal pads and two intersecting sprays per tuft share one indexed mesh.
  function plant(x: number, z: number, tile: number, size: number) {
    const pad = tile === 3, angle = rand() * tau, shade = .72 + rand() * .42;
    const y = pad ? .093 + rand() * .012 : pond ? 0 : .01;
    // Overlapping neighbours supply the second angle on alternate bank tufts.
    // Keep every root and random sample so the shoreline layout stays identical.
    const planes = pad || (thin && tuft++ % 2 === 1) ? 1 : 2;
    for (let i = 0; i < planes; i++) {
      const a = angle + i * Math.PI / 2, c = Math.cos(a), s = Math.sin(a);
      const start = pos.length / 3;
      for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
        const dx = (u - .5) * size, dz = pad ? (v - .5) * size : v * size * .16;
        pos.push(x + dx * c - dz * s, y + (pad ? 0 : v * size), z + dx * s + dz * c);
        uv.push((tile + .01 + .98 * u) / 4, .006 + v * .988);
        colors.push(shade, shade, shade);
      }
      indices.push(start, start + 1, start + 2, start, start + 2, start + 3);
    }
  }
  if (woodland) {
    // Drifts of lupines and sedges around a winding grassy clearing.
    for (const side of [-1, 1]) for (let i = 0; i < 23; i++) {
      if (i === 8 || i === 9) continue;
      const center = 14 + i * 1.6;
      for (let j = 0; j < (isPhone() ? 9 : 16); j++) {
        const x = center + rand() * 2 - 1;
        const depth = rand(), z = glade(x) + side * (2 + depth * 1.9);
        if (z < 209 || Math.hypot(x, z) > 223) continue;
        plant(x, z, depth > .74 ? 0 : (i % 6 < 3 ? 1 : 2), .48 + depth * .64 + rand() * .28);
      }
    }
  } else if (pond) {
    for (const a of [.15, .66, 1.16, 1.8, 2.42, 3.55, 4.14, 4.93, 5.68]) {
      for (let j = 0; j < 32; j++) {
        const offset = rand() - .5;
        const t = a + offset * (.34 + .13 * Math.cos(5 * a));
        const r = POND.radius - .1 + rand() * 1.35;
        plant(Math.cos(t) * r, Math.sin(t) * r, 0, (.64 + rand() * .8) * (1 - 2.4 * offset * offset));
      }
      for (let j = 0; j < 15; j++) {
        const t = a + (rand() - .5) * .28, r = POND.radius + 1.5 + rand() * 1.7;
        plant(Math.cos(t) * r, Math.sin(t) * r, a < 2 ? 1 : 2, .45 + rand() * .6);
      }
      finishPatch();
    }
    // Low banks of flowers flank the park approach, leaving the centre open.
    for (const [x, z, tile] of [[12, 23, 1], [14, 26, 2], [19, 18, 2], [20, 21, 1], [-8, 25, 1], [-14, 24, 2]]) {
      for (let i = 0; i < 38; i++) {
        const a = i * 2.4, r = Math.sqrt(rand());
        plant(x + Math.sin(a) * r * 2.1, z + Math.cos(a) * r, tile, .35 + (1 - r) * .45 + rand() * .24);
      }
      finishPatch();
    }
  } else {
    // Outside the circular paving, with a clear approach from the south.
    for (const side of [-1, 1]) for (let i = 0; i < 9; i++) {
      for (let j = 0; j < 32; j++) {
        const a = side * (.12 + .215 * i + (rand() - .5) * .24);
        const r = SKILLS.radius + 5.4 + rand() * 1.55;
        plant(Math.sin(a) * r, -Math.cos(a) * r, i % 3 ? 1 : 2, .65 + rand() * .75);
      }
    }
  }
  // Twin scalloped borders flank the west stairs. Keep the full flight
  // and a clear strip between the outer flowers and the deer loop.
  if (pond) for (const side of [-1, 1]) {
    const west = STEPS.west;
    for (let bed = 0; bed < 5; bed++) {
      const count = thin ? 16 : 36;
      for (let j = 0; j < count; j++) {
        const t = (j + rand()) / count, d = rand();
        const edge = 2.85 + .7 * Math.sin(Math.PI * t) + .35 * Math.cos(bed);
        const x = PLINTH.minX - .72 - d * edge;
        const z = west.at + side * (west.half + .65 + 2.25 * (bed + t));
        const tile = d < .17 ? 0 : d > .75 ? 2 : bed % 2 ? 2 : 1;
        plant(x - POND.x, z - POND.z, tile, (.54 + (1 - d) * .93) * (.87 + .24 * rand()));
      }
    }
    finishPatch();
  }
  const land = indices.length;
  if (pond) for (const a of [.53, 1.23, 2.25, 3.73, 5.13]) {
    for (let j = 0; j < 27; j++) {
      const t = a + (rand() - .5) * .27, r = POND.radius - 1 - rand() * 3;
      plant(Math.cos(t) * r, Math.sin(t) * r, 3, .32 + rand() * .45);
    }
    finishPatch();
  }
  const geo = new BufferGeometry();
  geo.setAttribute("position", new Float32BufferAttribute(pos, 3));
  geo.setAttribute("uv", new Float32BufferAttribute(uv, 2));
  geo.setAttribute("color", new Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  if (!thin) return { geo, land, total: indices.length, cull: null };
  // The patches fit in a bit mask. Compact only when visibility changes,
  // keeping the shoreline in one draw even when looking across the pond.
  const index = geo.getIndex()!.setUsage(DynamicDrawUsage);
  const frustum = new Frustum(), vp = new Matrix4();
  let last = -1;
  function cull(camera: Camera, frozen: boolean) {
    frustum.setFromProjectionMatrix(vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    let mask = 0;
    for (let i = 0; i < patches.length; i++) {
      const p = patches[i];
      if ((!frozen || p.start < land) && frustum.intersectsBox(p.bounds)) mask |= 1 << i;
    }
    if (mask !== last) {
      last = mask;
      let n = 0;
      for (let i = 0; i < patches.length; i++) if (mask & (1 << i)) {
        const p = patches[i];
        for (let j = p.start; j < p.end; j++) index.array[n++] = indices[j];
      }
      geo.setDrawRange(0, n);
      index.needsUpdate = true;
    }
    return mask !== 0;
  }
  return { geo, land, total: indices.length, cull };
}

export function GardenBeds({ season }: { season: Season }) {
  const pond = useRef<Mesh>(null), garden = useRef<Mesh>(null);
  const meadow = useMemo(() => beds(false, true), []), flowers = useRef<Mesh>(null);
  const banks = useMemo(() => beds(true), []), border = useMemo(() => beds(false), []);
  const mat = useMemo(() => new MeshBasicMaterial({
    map: gardenMap(season), alphaTest: .38, vertexColors: true, side: DoubleSide,
  }), [season]);
  useDispose(() => { mat.map?.dispose(); mat.dispose(); }, [mat]);
  useDispose(() => { banks.geo.dispose(); border.geo.dispose(); meadow.geo.dispose(); }, [banks, border, meadow]);
  const moon = useMemo(() => new Color("#8198bb"), []);
  useFrame(({ camera }) => {
    const near = (p: typeof POND | typeof SKILLS) => Math.hypot(camera.position.x - p.x, camera.position.z - p.z) < 64;
    if (pond.current) pond.current.visible = near(POND) && (!banks.cull || banks.cull(camera, pondIce.value > .4));
    if (flowers.current) flowers.current.visible = Math.hypot(camera.position.x - 31, camera.position.z - 216) < 68;
    if (garden.current) garden.current.visible = near(SKILLS);
    if (!banks.cull) banks.geo.setDrawRange(0, pondIce.value > .4 ? banks.land : banks.total);
    mat.color.setScalar(1 - envState.overcast * .23).lerp(moon, envState.night);
  });
  return <group dispose={null}>
    <Woodland season={season} />
    <Koi />
    <mesh ref={flowers} geometry={meadow.geo} material={mat} />
    <mesh ref={pond} geometry={banks.geo} material={mat} position={[POND.x, 0, POND.z]} />
    <mesh ref={garden} geometry={border.geo} material={mat} position={[SKILLS.x, 0, SKILLS.z]} />
  </group>;
}
