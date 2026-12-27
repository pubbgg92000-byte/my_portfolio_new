// What stands on the island, painted once around the camera on a small strip of canvas. The water reads it along the mirrored
// ray (env-water.tsx), so the pond and the sea show the towers, the trees and the mansion without drawing the world a second time.
import { CanvasTexture, Color, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping, SRGBColorSpace, Vector2 } from "three";
import { CITY } from "./city-forms";
import type { Season } from "./climate";
import { envState, envUniforms, sunIntensity } from "./env-state";
import { HILLS, hillHeight } from "./hills";
import { ISLAND_RADIUS, LANDMARKS, LIGHTHOUSE, MUSEUM, POND, SEA_LEVEL } from "./layout";
import { HOUSES } from "./quarter";
import { treeSpots } from "./tree-spots";

export const STRIP = { width: 1024, height: 192 } as const;
/** Read by every water material: the strip, and how much of it to show. */
export const shoreMirror = { uShore: { value: null as CanvasTexture | null }, uShoreOn: { value: 0 } };

/** Column of a direction: one turn is the whole strip. */
export const column = (dx: number, dz: number) => (Math.atan2(dz, dx) / (2 * Math.PI) * STRIP.width + STRIP.width) % STRIP.width;
/** Row of a slope (rise over run). The horizon is the bottom edge, straight up is the top; low things get most of the room. */
export const row = (slope: number) => STRIP.height * (1 - Math.max(0, slope) / (1 + Math.max(0, slope)));

type Solid = { x: number; z: number; w: number; d: number; from: number; to: number; color: string; /** Metres between windows; 0 for a plain wall. */ windows: number; lit: number; dome?: boolean };
type Plant = { x: number; z: number; y: number; s: number; kind: "oak" | "pine" | "palm" };
type Thing = { solid?: Solid; plant?: Plant; far: number };

export function shoreThings(phone: boolean): { solids: Solid[]; plants: Plant[] } {
  const solids: Solid[] = CITY.flatMap(({ dress, parts }) => parts.filter((p) => p.shape === "box" ? p.wall || p.h > 1.6 && p.w > 3 : p.shape === "roof").map((p) => {
    const roof = p.shape === "roof", from = roof ? p.y : p.y - p.h / 2;
    return { x: p.x, z: p.z, w: Math.abs(p.w), d: p.d, from, to: roof ? p.y + p.h * .7 : p.y + p.h / 2, color: p.color, windows: p.wall ? dress === 1 ? 2.1 : 2.8 : 0, lit: dress === 1 ? .5 : .38 };
  }));
  const plain = (x: number, z: number, w: number, d: number, from: number, to: number, color: string, windows = 0, lit = .6, dome = false) => solids.push({ x, z, w, d, from, to, color, windows, lit, dome });
  const { x, z, width, depth, height } = MUSEUM;
  plain(x, z, width, depth, 0, height * .82, "#f1eadb", 5.4, 1); plain(x, z + depth / 2 - 2, 30, 8, 0, height, "#f6f0e2", 6, 1);
  plain(x, z, 15, 15, height * .82, height + 9, "#3c9a86", 0, 0, true);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) plain(x + sx * (width / 2 - 5), z + sz * (depth / 2 - 5), 7, 7, height * .82, height + 3, "#3c9a86", 0, 0, true);
  plain(LANDMARKS.tower.x, LANDMARKS.tower.z, 18, 18, 0, LANDMARKS.tower.height, "#8fa6b8", 2.4, .5);
  plain(LANDMARKS.simple.x, LANDMARKS.simple.z, 18, 18, 0, LANDMARKS.simple.height, "#b9b3a6", 2.8, .4);
  for (let i = 0; i < 6; i++) plain(LIGHTHOUSE.x, LIGHTHOUSE.z, 5.4 - i * .3, 5.4 - i * .3, .8 + i * 3.3, 4.1 + i * 3.3, i % 2 ? "#f4f1ea" : "#c4492f");
  plain(LIGHTHOUSE.x, LIGHTHOUSE.z, 3, 3, 21, 25, "#fff0c0", .8, 1);
  for (const h of HOUSES) plain((h.minX + h.maxX) / 2, (h.minZ + h.maxZ) / 2, h.maxX - h.minX, h.maxZ - h.minZ, h.over ?? 0, h.h, h.color, 3, .6);
  const plants = treeSpots(phone).flatMap((t): Plant[] => t.kind === "shrub" ? [] : [{ x: t.x, z: t.z, y: t.y ?? 0, s: t.s, kind: t.kind }]);
  return { solids, plants };
}

const LEAF: Record<Season, string> = { spring: "#5f8f3c", summer: "#3f6f2c", autumn: "#a8662a", winter: "#5d6a48" };
const sun = new Vector2(), base = new Color(), out = new Color();

export class ShorePanorama {
  readonly texture: CanvasTexture;
  private readonly g: CanvasRenderingContext2D;
  private readonly things: Thing[];
  /** Where it was painted, and under which light. */
  at = { x: Infinity, z: Infinity, y: 0, key: "" };

  constructor(phone: boolean) {
    const canvas = document.createElement("canvas"); canvas.width = STRIP.width; canvas.height = STRIP.height;
    this.g = canvas.getContext("2d", { willReadFrequently: true })!; // kept in main memory: it is copied to the graphics card after every painting
    const { solids, plants } = shoreThings(phone);
    this.things = [...solids.map((solid) => ({ solid, far: 0 })), ...plants.map((plant) => ({ plant, far: 0 }))];
    const t = this.texture = new CanvasTexture(canvas);
    t.colorSpace = SRGBColorSpace; t.wrapS = RepeatWrapping; t.minFilter = LinearMipmapLinearFilter; t.magFilter = LinearFilter; t.premultiplyAlpha = true;
  }

  /** Colour of a surface under the light of this moment, with the haze of the distance. `facing` is the share of sunlight it gets. */
  private tone(hex: string, facing: number, far: number) {
    base.set(hex); const a = envUniforms.uAmbient.value, s = envState.sunColor, i = sunIntensity() * .3 * facing;
    out.setRGB(base.r * (a.r * 1.1 + s.r * i), base.g * (a.g * 1.1 + s.g * i), base.b * (a.b * 1.1 + s.b * i));
    return out.lerp(envState.horizon, 1 - Math.exp(-far * .0026)).getStyle();
  }

  /**
   * Paints the island as seen from (x, z) at this height. `season` colours the trees. Stops after every `piece` things, so that
   * a phone can spread one painting over several frames; the water gets it when it is finished.
   */
  *paint(x: number, z: number, height: number, season: Season, key: string, piece: number): Generator<void, void> {
    const { g, things } = this, { width: W, height: H } = STRIP;
    this.at = { x, z, y: height, key };
    sun.set(envState.sunDir.x, envState.sunDir.z); if (sun.lengthSq() > 0) sun.normalize();
    const night = envState.night, eye = height - SEA_LEVEL;
    g.clearRect(0, 0, W, H);
    /** Calls `draw` with the strip shifted so that whatever crosses its ends is drawn at both. */
    const around = (from: number, to: number, draw: () => void) => { draw(); if (from < 0) { g.save(); g.translate(W, 0); draw(); g.restore(); } if (to > W) { g.save(); g.translate(-W, 0); draw(); g.restore(); } };
    const up = (y: number, d: number) => row((y + eye) / d);

    // The hills, column by column.
    g.fillStyle = this.tone(season === "autumn" ? "#7c7440" : "#5b7a3d", .5, 160);
    for (let c = 0; c < W; c += 6) {
      const a = (c + 3) / W * 2 * Math.PI, dx = Math.cos(a), dz = Math.sin(a); let top = 0;
      for (let d = 12; d < 420; d += 12) { const px = x + dx * d, pz = z + dz * d; if (px > HILLS.minX && px < HILLS.maxX && pz > HILLS.minZ && pz < HILLS.maxZ) { const h = hillHeight(px, pz); if (h > .1) top = Math.max(top, (h + eye) / d); } }
      if (top > 0) g.fillRect(c, row(top), 6.5, H);
    }
    // The low green edge of the land, seen from the sea; and the reeds round the pond, seen from its bank.
    const edge = (cx: number, cz: number, radius: number, tall: number, color: string, ragged: number) => {
      const inside = Math.hypot(x - cx, z - cz) < radius; g.fillStyle = this.tone(color, .4, radius);
      for (let c = 0; c < W; c += 3) {
        const a = (c + 1.5) / W * 2 * Math.PI, dx = Math.cos(a), dz = Math.sin(a), b = dx * (cx - x) + dz * (cz - z), q = radius * radius - (cx - x) ** 2 - (cz - z) ** 2 + b * b;
        if (q < 0) continue;
        const d = inside ? b + Math.sqrt(q) : b - Math.sqrt(q); if (d < 1) continue;
        const wild = Math.abs(Math.sin(c * 12.9) * 43.7) % 1;
        const y = up(tall * (1 - ragged * wild), d); g.fillRect(c, y, 3.5, H - y);
      }
    };
    if (Math.hypot(x, z) > ISLAND_RADIUS) edge(0, 0, ISLAND_RADIUS, 1.4, "#5f7a3e", .5);

    for (const t of things) { const o = (t.solid ?? t.plant)!; t.far = Math.hypot(o.x - x, o.z - z); }
    things.sort((a, b) => b.far - a.far);
    let done = 0;
    yield;
    for (const { solid, plant, far } of things) {
      if (++done % piece === 0) yield;
      if (solid) this.solid(solid, far, x, z, up, around, night);
      else if (plant && far > 5) {
        const c = column(plant.x - x, plant.z - z), wide = W / (2 * Math.PI) / far, { s, y, kind } = plant;
        const r = (kind === "oak" ? 3.1 : kind === "pine" ? 2 : 1.9) * s * wide; if (r < .4) continue;
        around(c - r, c + r, () => {
          g.fillStyle = this.tone("#4b3a2a", .4, far); g.fillRect(c - Math.max(.4, .16 * s * wide), up(y + 4 * s, far), Math.max(.8, .32 * s * wide), up(y, far) - up(y + 4 * s, far));
          if (kind === "pine") {
            g.fillStyle = this.tone("#2c4a30", .45, far);
            for (const [low, high, w] of [[1, 5, 1], [3, 7, .75], [5, 9, .5]]) { g.beginPath(); g.moveTo(c - r * w, up(y + low * s, far)); g.lineTo(c, up(y + high * s, far)); g.lineTo(c + r * w, up(y + low * s, far)); g.fill(); }
          } else for (const [ox, oy, size, light] of kind === "oak" ? [[-.5, 4.1, .62, .25], [.5, 4.3, .62, .5], [0, 3.8, .7, .2], [-.15, 5.6, .6, .75], [.3, 5.2, .45, .95]] : [[-.5, 5.4, .55, .5], [.5, 5.4, .55, .6], [0, 5.8, .5, .8]]) {
            g.fillStyle = this.tone(kind === "oak" ? LEAF[season] : "#5a7a34", light, far);
            const cy = up(y + oy * s, far), ry = Math.max(.6, up(y + (oy - 3.1 * size) * s, far) - cy) * (kind === "oak" ? .8 : .3);
            g.beginPath(); g.ellipse(c + ox * r, cy, r * size, ry, 0, 0, 7); g.fill();
          }
        });
      }
    }
    const toPond = Math.hypot(x - POND.x, z - POND.z);
    if (toPond < 80) edge(POND.x, POND.z, POND.radius + 1.6, 1.25, "#55682f", .75);
    this.texture.needsUpdate = true;
  }

  private solid(b: Solid, far: number, x: number, z: number, up: (y: number, d: number) => number, around: (from: number, to: number, draw: () => void) => void, night: number) {
    const { g } = this, W = STRIP.width, hw = b.w / 2, hd = b.d / 2, middle = column(b.x - x, b.z - z);
    if (Math.abs(x - b.x) < hw + .5 && Math.abs(z - b.z) < hd + .5) return;
    if (b.dome) {
      const r = hw * W / (2 * Math.PI) / far, foot = up(b.from, far), top = up(b.to, far);
      around(middle - r, middle + r, () => { g.fillStyle = this.tone(b.color, .6, far); g.beginPath(); g.ellipse(middle, foot, r, Math.max(.5, foot - top), 0, Math.PI, 0); g.fill(); });
      return;
    }
    // The two walls that face the camera, each from one corner to the next.
    const faces: [ax: number, az: number, bx: number, bz: number, nx: number, nz: number, long: number][] = [];
    if (Math.abs(x - b.x) > hw) { const s = Math.sign(x - b.x); faces.push([b.x + s * hw, b.z - hd, b.x + s * hw, b.z + hd, s, 0, b.d]); }
    if (Math.abs(z - b.z) > hd) { const s = Math.sign(z - b.z); faces.push([b.x - hw, b.z + s * hd, b.x + hw, b.z + s * hd, 0, s, b.w]); }
    for (const [ax, az, bx, bz, nx, nz, long] of faces) {
      const near = (c: number) => c - W * Math.round((c - middle) / W), c0 = near(column(ax - x, az - z)), c1 = near(column(bx - x, bz - z)), d0 = Math.max(1, Math.hypot(ax - x, az - z)), d1 = Math.max(1, Math.hypot(bx - x, bz - z));
      const wide = Math.abs(c1 - c0); if (wide < .3) continue;
      const facing = Math.max(0, nx * sun.x + nz * sun.y) * Math.max(.2, 1 - envState.elevation * .5);
      around(Math.min(c0, c1), Math.max(c0, c1), () => {
        g.fillStyle = this.tone(b.color, facing, far);
        g.beginPath(); g.moveTo(c0, up(b.from, d0)); g.lineTo(c0, up(b.to, d0)); g.lineTo(c1, up(b.to, d1)); g.lineTo(c1, up(b.from, d1)); g.fill();
        if (!b.windows) return;
        const floors = Math.floor((b.to - b.from) / 3.6), storey = (up(b.from, far) - up(b.to, far)) / Math.max(1, floors); if (storey < 1.6) return;
        // Windows: one dashed line for each floor.
        const step = wide * b.windows / long; g.lineWidth = storey * .5;
        for (let k = 0; k < floors; k++) {
          const y = b.from + (k + .55) * 3.6, h = Math.abs(Math.sin(k * 7.7 + b.x * 3.1 + b.z)) , lit = night > .1 && h < b.lit;
          g.strokeStyle = lit ? `rgba(255,${200 + Math.floor(h * 60)},${130 + Math.floor(h * 180)},${.35 + .65 * night})` : this.tone("#27323c", .5, far);
          g.setLineDash(step > 1.5 ? [step * .55, step * .45] : []); g.lineDashOffset = step * h * 3;
          g.beginPath(); g.moveTo(c0, up(y, d0)); g.lineTo(c1, up(y, d1)); g.stroke();
        }
        g.setLineDash([]);
      });
    }
  }
}
