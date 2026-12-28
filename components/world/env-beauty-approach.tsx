"use client";

import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import { BufferGeometry, CanvasTexture, Color, DoubleSide, Float32BufferAttribute, Mesh, MeshBasicMaterial, SRGBColorSpace } from "three";
import type { Season } from "./climate";
import { entrance, STEM } from "./entrance-avenue";
import { envState } from "./env-state";
import { pondIce } from "./env-water";
import { AVENUE_WALL, HALL, PLANTERS, PLINTH, random, STEPS } from "./layout";
import { isPhone } from "./quality";
import { useDispose } from "./use-dispose";

const tau = Math.PI * 2;

/** Four sprays on a shared sheet. The last is turned down over the lips of the urns. */
function foliage(season: Season) {
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 256;
  const g = canvas.getContext("2d")!, rand = random(441);
  // Outer, middle and inner petals for the two flowering sprays.
  const petals = {
    spring: [["#bb7799", "#f7bfd3", "#fff1ed"], ["#735498", "#b398e1", "#ebdeff"]],
    summer: [["#d8aa73", "#fff0c4", "#fffced"], ["#a12443", "#eb5160", "#ff9c87"]],
    autumn: [["#b95216", "#f7a426", "#ffe78d"], ["#782136", "#ba3831", "#f78149"]],
    winter: null,
  }[season];
  const winter = season === "winter";
  const greens = winter ? ["#163837", "#29604b", "#729776"] :
    season === "autumn" ? ["#374022", "#817a32", "#c6a84a"] : ["#123d28", "#38723a", "#88ab4c"];
  function oval(x: number, y: number, w: number, h: number, a: number, color: string) {
    g.beginPath(); g.ellipse(x, y, w, h, a, 0, tau); g.fillStyle = color; g.fill();
  }
  for (let tile = 0; tile < 4; tile++) {
    g.save();
    g.translate(256 * tile, 0);
    g.beginPath(); g.rect(4, 4, 248, 252); g.clip();
    for (let j = 0; j < 17; j++) {
      const x = 69 + rand() * 118, dx = (x - 128) * 1.35 + rand() * 36 - 18;
      const length = (1 - Math.abs(dx) / 215) * (215 - rand() * 90);
      const base = 128 + (x - 128) * .38;
      g.beginPath(); g.moveTo(base, 256);
      g.quadraticCurveTo(base + dx * .22, 256 - length * .7, base + dx, 256 - length);
      g.lineWidth = 2.4; g.strokeStyle = greens[1]; g.stroke();
      for (let k = 0; k < 13; k++) {
        const t = k / 14, side = k % 2 ? 1 : -1;
        const px = base + dx * t * (.44 + .56 * t), py = 256 - length * t * (1.4 - .4 * t);
        const a = -Math.PI / 2 + side * (.68 + rand() * .5) + dx * .006;
        const l = 20 - t * 9, w = 6 + rand() * 4;
        g.save(); g.translate(px, py); g.rotate(a);
        oval(l, 0, l, w, 0, greens[t < .25 ? 0 : rand() < t * .55 ? 2 : 1]);
        oval(l, -1, l * .9, .8, 0, "#d6ed9b77");
        g.restore();
      }
    }
    if (tile === 1 || tile === 2) for (let j = 0; j < 9; j++) {
      const x = 40 + (j + rand()) * 19, y = 27 + Math.abs(x - 128) * .65 + rand() * 69;
      g.beginPath(); g.moveTo(128 + (x - 128) * .55, 222); g.lineTo(x, y);
      g.lineWidth = 2.4; g.strokeStyle = greens[1]; g.stroke();
      if (!petals) {
        for (let k = 0; k < 6; k++) oval(x + Math.cos(k * 2.4) * k * 2, y + k * 3, 5, 5, 0, k % 2 ? "#a51f2e" : "#e65437");
      } else {
        const petal = petals[tile - 1];
        for (let k = 0; k < 14; k++) {
          const a = k * 2.4 + j, r = 11 - k * .56;
          oval(x + r * Math.cos(a), y + r * Math.sin(a), r * .88, r * .7, a, petal[Math.floor(k / 5)]);
        }
        oval(x, y, 3, 3, 0, "#f9b543");
      }
    }
    g.restore();
  }
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  map.anisotropy = 2;
  return map;
}

type Spray = { x: number; y: number; z: number; tile: number; size: number; angle: number; pot: boolean; width: number };

/** `bare`: the limes have lost their leaves, so nothing breaks the outline of their crowns. */
function approach(phone: boolean, bare: boolean) {
  const rand = random(913), sprays: Spray[] = [];
  function add(x: number, y: number, z: number, tile: number, size: number, angle = rand() * tau, pot = false, width = 1) {
    sprays.push({ x, y, z, tile, size, angle, pot, width });
  }
  function ring(x: number, y: number, z: number, radius: number, count: number, size: number, pot = false) {
    for (let i = 0; i < count; i++) {
      const a = tau * i / count, r = radius * (.81 + rand() * .19);
      add(x + Math.cos(a) * r, y, z + Math.sin(a) * r, i % 3, size * (.76 + rand() * .45), a + Math.PI / 2, pot);
    }
  }
  // Existing tree grates, including the pairs outside the gate.
  const { trees, screens } = entrance();
  for (const { x, z } of trees) {
    ring(x, .061, z, .45, 12, .61);
    // Break the straight edges of the clipped limes with small leaf sprays.
    const tips = bare ? 0 : phone ? 12 : 20;
    for (let i = 0; i < tips; i++) {
      const a = i * 2.4, t = i / tips;
      const r = STEM.crown * (.88 - .1 * t);
      add(x + Math.cos(a) * r, STEM.from + .05 + t * 2.05,
        z + Math.sin(a) * r, 0, .38 + rand() * .44, a);
    }
  }
  if (!bare) for (const { x, z0, z1 } of screens) {
    for (let z = z0 + .7; z < z1 - .7; z += .36) {
      add(x + (rand() - .5) * .95, STEM.from + 1.99, z, 0, .3 + rand() * .36);
    }
  }
  for (const p of PLANTERS) {
    ring(p.x, .75, p.z, .83, 22, .87, true);
    // Lower foliage sits just outside the existing rounded topiary.
    for (let i = 0; i < 26; i++) {
      const a = i * tau / 26;
      add(p.x + Math.cos(a) * .94, .69, p.z + Math.sin(a) * .94,
        0, .43 + rand() * .21, a + Math.PI / 2, true);
    }
  }

  const step = STEPS.front;
  for (const side of [-1, 1]) {
    // Follow the urn and intermediate parapet heights in mansion-exterior-geo.
    const x = side * (step.half + .7), z = PLINTH.maxZ + step.run * .85;
    const lip = HALL.floor * .4 + .66 + 1.62;
    ring(x, lip - .06, z, .72, 22, .94);
    for (let i = 0; i < 18; i++) {
      const a = i * tau / 18;
      add(x + Math.cos(a) * .91, lip, z + Math.sin(a) * .91, 3, .43 + rand() * .58, a + Math.PI / 2);
    }
    for (let i = 0; i < 16; i++) {
      add(x + (rand() - .5) * .95, HALL.floor * .72 + .65,
        PLINTH.maxZ + step.run * (.39 + .28 * rand()), i % 3, .55 + rand() * .39);
    }
  }
  // The wall stretches already omit crossings and shop entrances.
  for (const [side, from, to] of AVENUE_WALL.stretches) {
    for (let z = from + .45; z < to - .4; z += phone ? .42 : .31) {
      const bloom = Math.sin(z * .85) > .25;
      add(side * AVENUE_WALL.x + (rand() - .5) * .18, .775, z,
        bloom ? (Math.cos(z * .4) > 0 ? 1 : 2) : 0, .48 + rand() * .34, Math.PI / 2 + rand() * .52, false, 1.42);
    }
  }

  // Sort once so the camera can select a contiguous stretch in a single draw.
  sprays.sort((a, b) => Number(b.pot) - Number(a.pot) || a.z - b.z);
  const pos: number[] = [], uv: number[] = [], colors: number[] = [], indices: number[] = [];
  for (const { x, y, z, tile, size, angle, width } of sprays) {
    const shade = .8 + rand() * .35;
    for (const a of [angle, angle + Math.PI * .43]) {
      const c = Math.cos(a), s = Math.sin(a), start = pos.length / 3;
      for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
        const dx = (u - .5) * size * width, dz = v * size * .12;
        pos.push(x + dx * c - dz * s, y + size * v * (tile === 3 ? -1 : 1), z + dx * s + dz * c);
        uv.push((tile + .01 + .98 * u) / 4, .005 + v * .99);
        const light = shade * (.64 + .36 * v);
        colors.push(light, light, light);
      }
      indices.push(start, start + 1, start + 2, start, start + 2, start + 3);
    }
  }
  const geo = new BufferGeometry();
  geo.setAttribute("position", new Float32BufferAttribute(pos, 3));
  geo.setAttribute("uv", new Float32BufferAttribute(uv, 2));
  geo.setAttribute("color", new Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  const fixed = sprays.findIndex(s => !s.pot);
  function lowerBound(z: number) {
    let lo = fixed, hi = sprays.length;
    while (lo < hi) {
      const mid = (lo + hi) >>> 1;
      if (sprays[mid].z < z) lo = mid + 1;
      else hi = mid;
    }
    return lo;
  }
  return { geo, lowerBound };
}

export function ApproachPlanting({ season }: { season: Season }) {
  const ref = useRef<Mesh>(null);
  const phone = useMemo(isPhone, []);
  const bare = season === "winter", { geo, lowerBound } = useMemo(() => approach(phone, bare), [phone, bare]);
  const mat = useMemo(() => new MeshBasicMaterial({
    map: foliage(season), vertexColors: true, side: DoubleSide, alphaTest: .38,
  }), [season]);
  useDispose(() => { mat.map?.dispose(); mat.dispose(); }, [mat]);
  useDispose(() => geo.dispose(), [geo]);
  const moon = useMemo(() => new Color("#9da6bc"), []);
  useFrame(({ camera }) => {
    const { x, y, z } = camera.position, reach = phone ? 44 : 60;
    // The festive display replaces the front planter shrubs with snowmen.
    const pots = pondIce.value < .5 && Math.abs(z - PLANTERS[0].z) < reach;
    const first = pots ? 0 : lowerBound(z - reach), end = lowerBound(z + reach);
    if (ref.current) ref.current.visible = end > first && Math.abs(x) < reach && y < reach;
    geo.setDrawRange(first * 12, (end - first) * 12);
    mat.color.setScalar(1 - envState.overcast * .28).lerp(moon, envState.night);
  });
  return <mesh ref={ref} geometry={geo} material={mat} dispose={null} />;
}
