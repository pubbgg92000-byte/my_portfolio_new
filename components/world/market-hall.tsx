"use client";

import { useFrame } from "@react-three/fiber";
import { useMemo } from "react";
import { BoxGeometry, BufferGeometry, Color, CylinderGeometry, DoubleSide, Float32BufferAttribute, Matrix4, MeshStandardMaterial, RepeatWrapping, SphereGeometry } from "three";
import { boxAt, cylAt, merge, painted } from "./env-geom";
import { envUniforms } from "./env-state";
import { glowing } from "./glow";
import { LANDMARKS } from "./layout";
import { isPhone } from "./quality";
import { bodyFont, canvasTexture, displayFont } from "./textures";
import { useDispose } from "./use-dispose";

// An original building for this site: no download, no real shop names. Local axes: the front faces +z, ground is y = 0.
const BAYS = 5, BAY = 8.8, HALF = (BAYS * BAY) / 2, FRONT = 10, BACK = -14;
const EAVE = 5.2, RISE = 3.1;
const MIDDLE = 2;
const eaveOf = (bay: number) => (bay === MIDDLE ? EAVE + 1.1 : EAVE);
const centreOf = (bay: number) => (bay - (BAYS - 1) / 2) * BAY;

const BRICK = "#b5614a", STONE = "#cfc6b4", PAVING = "#a9a49a", STEEL = "#23292d", ZINC = "#59646b", OAK = "#94663f", DARK_OAK = "#5f4029";
const AWNINGS = ["#2f6b52", "#a8402f", "#2f6b52", "#c58a2c", "#33597a"];
const FRUIT = ["#d8402a", "#f0a11f", "#8fb83a", "#f4c530", "#7a2f55", "#e4672b"];
/** One row of the sign atlas each; the bay in the middle carries the name of the hall. */
const SIGNS = ["BAKERY", "FRUIT & VEG", "MARKET HALL", "FLOWERS", "CHEESE & DELI"];

/** Brick size stays the same on every wall: one texture tile is 2.4 m wide and 1.2 m high. */
function brickUv(g: BufferGeometry) {
  const p = g.attributes.position, n = g.attributes.normal, uv: number[] = [];
  for (let i = 0; i < p.count; i++) {
    const x = Math.abs(n.getX(i)), y = Math.abs(n.getY(i)), flat = y > .7;
    uv.push((x > .7 ? p.getZ(i) : p.getX(i)) / 2.4, (flat ? p.getZ(i) : p.getY(i)) / 1.2);
  }
  g.setAttribute("uv", new Float32BufferAttribute(uv, 2));
  return g;
}

/** Flat polygon facing +z. `uv` maps local x and y to texture space. */
function polygon(points: [number, number][], z: number, uv: (x: number, y: number) => [number, number]) {
  const g = new BufferGeometry(), idx: number[] = [];
  for (let i = 1; i < points.length - 1; i++) idx.push(0, i, i + 1);
  g.setAttribute("position", new Float32BufferAttribute(points.flatMap(([x, y]) => [x, y, z]), 3));
  g.setAttribute("normal", new Float32BufferAttribute(points.flatMap(() => [0, 0, 1]), 3));
  g.setAttribute("uv", new Float32BufferAttribute(points.flatMap(([x, y]) => uv(x, y)), 2));
  g.setIndex(idx);
  return g;
}

/** A beam between two points in the plane z, `w` wide and `d` deep. */
function beam(x0: number, y0: number, x1: number, y1: number, z: number, w: number, d: number) {
  const g = new BoxGeometry(Math.hypot(x1 - x0, y1 - y0), w, d);
  g.applyMatrix4(new Matrix4().makeRotationZ(Math.atan2(y1 - y0, x1 - x0)).setPosition((x0 + x1) / 2, (y0 + y1) / 2, z));
  return g;
}

function buildHall(phone: boolean) {
  const brick: BufferGeometry[] = [], solid: BufferGeometry[] = [], glass: BufferGeometry[] = [], signs: BufferGeometry[] = [];
  const wall = (g: BufferGeometry, color: string) => brick.push(painted(brickUv(g), color));
  const put = (g: BufferGeometry, color: string) => solid.push(painted(g, color));
  const depth = FRONT - BACK, midZ = (FRONT + BACK) / 2;
  const inside = (bay: number) => (x: number, y: number): [number, number] => [(bay + (x - centreOf(bay)) / BAY + .5) / BAYS, y / 9.6];

  wall(boxAt(HALF * 2 + 1.6, .12, 9, 0, .06, FRONT + 3.7), PAVING);
  wall(boxAt(HALF * 2, EAVE, .4, 0, EAVE / 2, BACK), BRICK);
  for (const side of [-1, 1]) {
    wall(boxAt(.4, EAVE, depth, side * (HALF - .2), EAVE / 2, midZ), BRICK);
    put(boxAt(.5, .22, depth + .3, side * (HALF - .2), EAVE + .05, midZ), STONE);
    // High windows along the side walls.
    for (let k = 0; k < 5; k++) put(boxAt(.46, 1.3, 2.6, side * (HALF - .2), 3.5, BACK + 3 + k * 4.5), STEEL);
  }

  for (let bay = 0; bay < BAYS; bay++) {
    const x = centreOf(bay), eave = eaveOf(bay), ridge = eave + RISE, half = BAY / 2, middle = bay === MIDDLE;
    // Zinc roof with standing seams, its timber edge and the gable behind it.
    const slope = Math.hypot(half, RISE), angle = Math.atan2(RISE, half);
    for (const side of [-1, 1]) {
      const place = (g: BufferGeometry, along: number, lift: number, z: number) => g.applyMatrix4(new Matrix4().makeRotationZ(-side * angle)
        .setPosition(x + side * (half - Math.cos(angle) * along) + side * Math.sin(angle) * lift, eave + Math.sin(angle) * along + Math.cos(angle) * lift, z));
      put(place(new BoxGeometry(slope + .1, .14, depth + 1.8), slope / 2, .07, midZ + .3), ZINC);
      for (let z = BACK + .4; z < FRONT + 1.1; z += phone ? 1.9 : .95) put(place(new BoxGeometry(slope, .07, .05), slope / 2, .17, z), "#6c777e");
      put(beam(x + side * half, eave - .02, x, ridge - .02, FRONT + 1.1, .3, .14), OAK);
    }
    put(boxAt(.36, .16, depth + 1.8, x, ridge + .13, midZ + .3), "#6c777e");
    wall(polygon([[x - half, 0], [x + half, 0], [x + half, eave], [x, ridge], [x - half, eave]], 0, () => [0, 0]).rotateY(Math.PI).translate(x * 2, 0, BACK - .21), BRICK);
    if (middle) for (const side of [-1, 1]) wall(boxAt(.3, eave - EAVE + .3, depth, x + side * (half - .1), (eave + EAVE) / 2, midZ), BRICK);

    // Glazed front from floor to ridge, set back behind its posts.
    const open = half - .45;
    glass.push(polygon([[x - open, .12], [x + open, .12], [x + open, eave], [x, ridge - .2], [x - open, eave]], FRONT - .35, inside(bay)));
    const sill = middle ? .12 : .7;
    if (!middle) { wall(boxAt(open * 2, sill, .4, x, sill / 2, FRONT - .1), BRICK); put(boxAt(open * 2, .09, .56, x, sill + .04, FRONT - .06), STONE); }
    const posts = middle ? 6 : 5;
    for (let k = 1; k < posts; k++) put(boxAt(.08, 3.55 - sill, .14, x - open + (k / posts) * open * 2, (3.55 + sill) / 2, FRONT - .2), STEEL);
    put(boxAt(open * 2, .1, .14, x, 2.65, FRONT - .2), STEEL);
    // Name board and the tie beam above it.
    put(boxAt(open * 2, .85, .3, x, 4, FRONT - .05), middle ? "#1f3b33" : DARK_OAK);
    put(boxAt(BAY - .2, .3, .34, x, eave, FRONT + .02), OAK);
    // Timber fins and a truss in the gable.
    for (let k = -4; k <= 4; k++) if (k) {
      const fx = (k / 5) * open, top = eave + RISE * (1 - Math.abs(fx) / half) - .15;
      put(boxAt(.1, top - eave, .24, x + fx, (top + eave) / 2, FRONT - .1), OAK);
    }
    put(boxAt(.24, RISE - .1, .3, x, eave + RISE / 2, FRONT), OAK);
    for (const side of [-1, 1]) put(beam(x, eave + .2, x + side * half * .5, eave + RISE * .5, FRONT, .2, .28), OAK);

    // Sign: one row of the atlas on a thin board.
    const sw = middle ? 6.6 : 5, sh = middle ? .74 : .56, v = (y: number) => 1 - (bay + 1 - (y - (4 - sh / 2)) / sh) / (SIGNS.length + 1);
    signs.push(polygon([[x - sw / 2, 4 - sh / 2], [x + sw / 2, 4 - sh / 2], [x + sw / 2, 4 + sh / 2], [x - sw / 2, 4 + sh / 2]], FRONT + .115, (px, py) => [(px - x) / sw + .5, v(py)]));

    // Striped fabric awning with a hanging edge.
    const stripes = 12, out = middle ? 2.9 : 2.3, y0 = 3.5, y1 = middle ? 3 : 2.75, aw = open * 2 + .3;
    const tilt = Math.atan2(y0 - y1, out), len = Math.hypot(out, y0 - y1);
    for (let k = 0; k < stripes; k++) {
      const sx = x - aw / 2 + (k + .5) * (aw / stripes), color = k % 2 ? "#f1eadb" : AWNINGS[bay];
      const cloth = new BoxGeometry(aw / stripes, .03, len);
      put(cloth.applyMatrix4(new Matrix4().makeRotationX(tilt).setPosition(sx, (y0 + y1) / 2, FRONT + .1 + out / 2)), color);
      put(boxAt(aw / stripes, .26, .03, sx, y1 - .12, FRONT + .1 + out), color);
    }
    for (const side of [-1, 1]) {
      const g = new CylinderGeometry(.025, .025, Math.hypot(out, .9), 5);
      put(g.applyMatrix4(new Matrix4().makeRotationX(Math.PI / 2 - Math.atan2(.9, out)).setPosition(x + side * (aw / 2 - .1), y1 - .3, FRONT + .1 + out / 2)), STEEL);
    }

    // Stalls: sloping crates of fruit, or buckets of flowers, on timber trestles.
    if (!middle) for (const side of [-1, 1]) {
      const tx = x + side * 1.95, tz = FRONT + 1.35;
      put(boxAt(3, .07, 1.25, tx, .78, tz), OAK);
      for (const lx of [-1.35, 1.35]) for (const lz of [-.5, .5]) put(boxAt(.09, .78, .09, tx + lx, .39, tz + lz), DARK_OAK);
      for (let c = 0; c < 3; c++) {
        const cx = tx - 1 + c, kind = FRUIT[(bay * 2 + c + (side > 0 ? 3 : 0)) % FRUIT.length];
        if (bay === 3) {
          put(cylAt(.24, .18, .42, cx, 1.02, tz, 10), "#8c979c");
          for (let f = 0; f < (phone ? 7 : 14); f++) {
            const a = f * 2.4, r = .05 + .055 * Math.sqrt(f) * 1.5, h = 1.5 - r * .5 + (f % 3) * .06;
            put(new CylinderGeometry(.01, .01, h - 1.1, 3).translate(cx + Math.cos(a) * r * .8, (h + 1.1) / 2, tz + Math.sin(a) * r * .8), "#4b7a3a");
            put(new SphereGeometry(.07, 6, 4).scale(1, .7, 1).translate(cx + Math.cos(a) * r, h, tz + Math.sin(a) * r), [kind, "#f3e9ee", "#e58fb0"][f % 3]);
          }
          continue;
        }
        const turn = new Matrix4().makeRotationX(.28).setPosition(cx, .98, tz);
        const crate = [[.9, .05, 1, 0, -.12, 0], [.9, .22, .04, 0, 0, .5], [.9, .22, .04, 0, 0, -.5], [.04, .22, 1, .45, 0, 0], [.04, .22, 1, -.45, 0, 0]] as const;
        for (const [w, h, d, px, py, pz] of crate) put(boxAt(w, h, d, px, py, pz).applyMatrix4(turn), "#b98a57");
        const nx = phone ? 3 : 5, nz = phone ? 4 : 6, r = phone ? .15 : .1;
        for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
          const jitter = Math.sin(i * 12.9 + j * 78.2 + c * 3) * .02;
          const tone = new Color(kind).offsetHSL(jitter * .6, 0, jitter * 3);
          put(new SphereGeometry(r, 7, 5).translate((i / (nx - 1) - .5) * (.84 - r * 2), .02 + Math.abs(jitter), (j / (nz - 1) - .5) * (.94 - r * 2)).applyMatrix4(turn), `#${tone.getHexString()}`);
        }
      }
    }
  }

  // Brick piers between the bays, each with a stone cap and a lantern.
  for (let k = 0; k <= BAYS; k++) {
    const px = -HALF + k * BAY + (k === 0 ? .45 : k === BAYS ? -.45 : 0), tall = k === MIDDLE || k === MIDDLE + 1 ? EAVE + .9 : EAVE;
    wall(boxAt(.9, tall, .9, px, tall / 2, FRONT), BRICK);
    put(boxAt(1.06, .2, 1.06, px, tall + .1, FRONT), STONE);
    put(boxAt(1.06, .5, 1.06, px, .37, FRONT), STONE);
    put(boxAt(.05, .05, .4, px, 2.95, FRONT + .6), STEEL);
    put(boxAt(.26, .05, .26, px, 2.86, FRONT + .72), STEEL); put(boxAt(.2, .04, .2, px, 2.44, FRONT + .72), STEEL);
    const lamp = boxAt(.17, .38, .17, px, 2.65, FRONT + .72), uv = lamp.attributes.uv;
    // The last row of the atlas is plain lamp light.
    for (let i = 0; i < uv.count; i++) uv.setXY(i, .5, .5 / (SIGNS.length + 1));
    signs.push(lamp);
  }
  return { brick: merge(brick), solid: merge(solid.map((g) => { g.deleteAttribute("uv"); return g; })), glass: merge(glass), signs: merge(signs) };
}

/** Near-white bricks, so the vertex colour decides whether they are red walls or grey paving. */
const brickTexture = () => canvasTexture({
  width: 512, height: 256, background: "#a79f95",
  draw: (g, w, h) => {
    const rows = 16, cols = 10, bw = w / cols, bh = h / rows;
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const n = Math.abs(Math.sin(r * 91.7 + c * 47.3) * 43758.5) % 1, light = 196 + n * 59;
      g.fillStyle = `rgb(${light},${light - 5 - n * 8},${light - 8 - n * 12})`;
      const x = c * bw + (r % 2 ? bw / 2 : 0);
      for (const shift of [0, -w]) g.fillRect(x + shift + 1.5, r * bh + 1.5, bw - 3, bh - 3);
    }
  },
});

const signTexture = () => canvasTexture({
  width: 1024, height: 128 * (SIGNS.length + 1), background: "#ffd9a0",
  draw: (g, w) => {
    g.textAlign = "center"; g.textBaseline = "middle";
    SIGNS.forEach((text, i) => {
      g.fillStyle = i === MIDDLE ? "#1f3b33" : "#5f4029"; g.fillRect(0, i * 128, w, 128);
      g.strokeStyle = "#c9a76a"; g.lineWidth = 5; g.strokeRect(9, i * 128 + 9, w - 18, 110);
      g.fillStyle = "#f7e7c4"; g.letterSpacing = i === MIDDLE ? "18px" : "10px";
      g.font = `700 ${i === MIDDLE ? 98 : 88}px ${displayFont() || bodyFont()}`; g.fillText(text, w / 2, i * 128 + 70, w * .94);
    });
  },
});

/** What you see through the glass: shelves, counters and hanging lamps, painted once for all five bays. `lit` leaves out the sky in the gables. */
const interiorTexture = (lit: boolean) => canvasTexture({
  width: 2048, height: 446, background: "#2a2019",
  draw: (g, w, h) => {
    const bay = w / BAYS, floor = h * .985, y = (metres: number) => h - (metres / 9.6) * h;
    let seed = 11; const random = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    const wash = g.createLinearGradient(0, 0, 0, h);
    // The gables reflect the sky; the shop below is lit from inside.
    wash.addColorStop(0, lit ? "#2b1d10" : "#a9c0cc"); wash.addColorStop(.34, lit ? "#4a311b" : "#7b8d96"); wash.addColorStop(.5, lit ? "#5a3d22" : "#4d4032"); wash.addColorStop(.56, "#6e4f2e"); wash.addColorStop(.72, "#a97b45"); wash.addColorStop(1, "#6b4c2e");
    g.fillStyle = wash; g.fillRect(0, 0, w, h);
    const goods = [["#c98f4c", "#e0b06a", "#a86a32", "#f0d6a0"], ["#d8402a", "#8fb83a", "#f0a11f", "#4f8a3c"], ["#d9c7a0", "#8a5a3a", "#c6a15b", "#7d8f6a"], ["#e58fb0", "#f3e9ee", "#b05a9a", "#6fa05a"], ["#f1d27a", "#e8c25a", "#b0522f", "#f6ecd0"]];
    for (let b = 0; b < BAYS; b++) {
      const x0 = b * bay;
      for (const shelf of [2.75, 2.15, 1.55]) {
        g.fillStyle = "#4a3321"; g.fillRect(x0 + bay * .08, y(shelf), bay * .84, 5);
        for (let x = x0 + bay * .09; x < x0 + bay * .9;) {
          const bw = 6 + random() * 9, bh = 9 + random() * 11;
          if (random() > .1) { g.fillStyle = goods[b][Math.floor(random() * 4)]; g.fillRect(x, y(shelf) - bh, bw - 1.5, bh); g.fillStyle = "rgba(255,240,210,.25)"; g.fillRect(x, y(shelf) - bh, 2, bh); }
          x += bw;
        }
      }
      g.fillStyle = "#3b281b"; g.fillRect(x0 + bay * .14, y(1.05), bay * .72, floor - y(1.05));
      g.fillStyle = "#d6c3a2"; g.fillRect(x0 + bay * .12, y(1.12), bay * .76, 5);
      for (const k of [.22, .5, .78]) {
        const lx = x0 + bay * k, ly = y(3.2);
        g.strokeStyle = "#17120e"; g.lineWidth = 2; g.beginPath(); g.moveTo(lx, 0); g.lineTo(lx, ly); g.stroke();
        const halo = g.createRadialGradient(lx, ly, 2, lx, ly, 46);
        halo.addColorStop(0, "rgba(255,232,180,.95)"); halo.addColorStop(.2, "rgba(255,205,130,.45)"); halo.addColorStop(1, "rgba(255,190,110,0)");
        g.fillStyle = halo; g.fillRect(lx - 46, ly - 46, 92, 92);
      }
    }
  },
});

/** The market hall on the west side of the ring road. */
export function MarketHall() {
  const { x, z, rotation } = LANDMARKS.store;
  const parts = useMemo(() => {
    const geometry = buildHall(isPhone()), bricks = brickTexture(), names = signTexture(), interior = interiorTexture(false), light = interiorTexture(true);
    bricks.wrapS = bricks.wrapT = RepeatWrapping; bricks.anisotropy = 8;
    return {
      geometry, textures: [bricks, names, interior, light],
      brick: new MeshStandardMaterial({ map: bricks, bumpMap: bricks, bumpScale: 1.2, vertexColors: true, roughness: .9 }),
      solid: new MeshStandardMaterial({ vertexColors: true, roughness: .72, side: DoubleSide }),
      glass: new MeshStandardMaterial({ map: interior, emissiveMap: light, emissive: new Color("#ffffff"), emissiveIntensity: .3, roughness: .08, metalness: .25, envMapIntensity: 1.1 }),
      signs: glowing(new MeshStandardMaterial({ map: names, emissiveMap: names, emissive: new Color("#ffffff"), emissiveIntensity: .3, roughness: .6 }), .35),
    };
  }, []);
  useFrame(() => {
    const night = envUniforms.uNight.value;
    parts.glass.emissiveIntensity = .3 + night * 1.1;
    parts.signs.emissiveIntensity = .2 + night * 1.1;
  });
  useDispose(() => {
    Object.values(parts.geometry).forEach((g) => g.dispose()); parts.textures.forEach((t) => t.dispose());
    [parts.brick, parts.solid, parts.glass, parts.signs].forEach((m) => m.dispose());
  }, [parts]);
  const shadow = !isPhone();
  return (
    <group name="market-hall" position={[x, 0, z]} rotation-y={rotation}>
      <mesh geometry={parts.geometry.brick} material={parts.brick} castShadow={shadow} receiveShadow />
      <mesh geometry={parts.geometry.solid} material={parts.solid} castShadow={shadow} receiveShadow />
      <mesh geometry={parts.geometry.glass} material={parts.glass} />
      <mesh geometry={parts.geometry.signs} material={parts.signs} />
    </group>
  );
}
