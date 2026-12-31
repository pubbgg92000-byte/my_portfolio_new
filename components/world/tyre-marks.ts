import { BufferGeometry, CanvasTexture, DynamicDrawUsage, Float32BufferAttribute, Mesh, MeshBasicMaterial } from "three";

/**
 * The rubber a sliding tyre leaves: one ribbon per wheel, each piece joined to the one before it, so that it bends with the slide
 * and never overlaps itself. Soft at the sides, faint where it begins and ends. The oldest pieces make room for new ones.
 */
export const MARKS = { pieces: 320, width: .21, step: .22, gap: 1.6, dark: .55 };
type Wheel = { x: number; z: number; y: number; strength: number; left: [number, number]; right: [number, number] } | null;

export class TyreMarks {
  readonly mesh: Mesh<BufferGeometry, MeshBasicMaterial>;
  private readonly at: Float32BufferAttribute;
  private readonly shade: Float32BufferAttribute;
  private readonly wheels: Wheel[] = [null, null];
  /** Pieces laid so far; the newest is at `laid - 1`, modulo the length of the buffer. */
  laid = 0;

  constructor() {
    const n = MARKS.pieces, g = new BufferGeometry(), index: number[] = [], uv: number[] = [];
    for (let i = 0; i < n; i++) { const v = i * 4; index.push(v, v + 2, v + 1, v + 1, v + 2, v + 3); uv.push(0, 0, 1, 0, 0, 1, 1, 1); }
    this.at = new Float32BufferAttribute(new Float32Array(n * 12), 3).setUsage(DynamicDrawUsage) as Float32BufferAttribute;
    this.shade = new Float32BufferAttribute(new Float32Array(n * 16), 4).setUsage(DynamicDrawUsage) as Float32BufferAttribute;
    g.setAttribute("position", this.at).setAttribute("color", this.shade).setAttribute("uv", new Float32BufferAttribute(uv, 2)).setIndex(index);
    g.setDrawRange(0, 0);
    const material = new MeshBasicMaterial({ map: typeof document === "undefined" ? null : tread(), vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -8, polygonOffsetUnits: -8 });
    this.mesh = new Mesh(g, material);
    this.mesh.frustumCulled = false; this.mesh.visible = false;
  }

  /** Where a wheel is now and how hard it slides (0 when it rolls). Call it every frame for both wheels. */
  lay(wheel: 0 | 1, x: number, y: number, z: number, slide: number) {
    const was = this.wheels[wheel], strength = Math.min(1, Math.max(0, slide));
    if (!was) { if (strength > 0) this.wheels[wheel] = { x, y, z, strength: 0, left: [x, z], right: [x, z] }; return; }
    const dx = x - was.x, dz = z - was.z, d = Math.hypot(dx, dz);
    if (d > MARKS.gap || Math.abs(y - was.y) > .09) { this.wheels[wheel] = null; return; } // set down somewhere else, or up a kerb
    if (d < MARKS.step) return;
    // The first piece has no direction before it: its near edge takes that of the piece.
    const half = MARKS.width / 2, nx = -dz / d * half, nz = dx / d * half, begins = was.strength === 0;
    const left: [number, number] = begins ? [was.x + nx, was.z + nz] : was.left, right: [number, number] = begins ? [was.x - nx, was.z - nz] : was.right;
    const next = { x, y, z, strength, left: [x + nx, z + nz] as [number, number], right: [x - nx, z - nz] as [number, number] };
    const i = (this.laid++ % MARKS.pieces) * 4;
    this.at.setXYZ(i, left[0], was.y, left[1]); this.at.setXYZ(i + 1, right[0], was.y, right[1]);
    this.at.setXYZ(i + 2, next.left[0], y, next.left[1]); this.at.setXYZ(i + 3, next.right[0], y, next.right[1]);
    for (let k = 0; k < 4; k++) this.shade.setXYZW(i + k, .02, .02, .022, (k < 2 ? was.strength : strength) * MARKS.dark);
    this.at.needsUpdate = this.shade.needsUpdate = true;
    this.mesh.geometry.setDrawRange(0, Math.min(this.laid, MARKS.pieces) * 6);
    this.mesh.visible = true;
    this.wheels[wheel] = strength > 0 ? next : null;
  }

  dispose() { this.mesh.geometry.dispose(); this.mesh.material.map?.dispose(); this.mesh.material.dispose(); }
}

/** Across a mark: soft sides, and the ribs of the tread a little lighter. */
function tread() {
  const c = document.createElement("canvas"); c.width = 64; c.height = 4;
  const g = c.getContext("2d")!, row = g.createImageData(64, 4);
  for (let i = 0; i < 64 * 4; i++) {
    const u = (i % 64 + .5) / 64, side = Math.min(1, Math.min(u, 1 - u) / .22), rib = .86 + .14 * Math.cos((u - .5) * Math.PI * 8);
    row.data.set([255, 255, 255, 255 * side * side * (3 - 2 * side) * rib], i * 4);
  }
  g.putImageData(row, 0, 0);
  const t = new CanvasTexture(c);
  t.anisotropy = 8;
  return t;
}
