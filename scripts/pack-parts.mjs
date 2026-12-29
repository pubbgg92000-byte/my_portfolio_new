// Shared by helicopter.mjs, refit-person.mjs and street-cars.mjs: many parts with a texture each become one mesh with one atlas.
import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from "meshoptimizer";
import sharp from "sharp";

await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready, MeshoptSimplifier.ready]);
export const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ "meshopt.decoder": MeshoptDecoder, "meshopt.encoder": MeshoptEncoder });
export { MeshoptEncoder, MeshoptSimplifier };

/** Plain arrays of a primitive: `at` and `normal` moved by `matrix` (column-major 16) when given. */
export function readPart(primitive, matrix) {
  const all = (name, size) => {
    const a = primitive.getAttribute(name); if (!a) return null;
    const out = new Float32Array(a.getCount() * size), v = [];
    for (let i = 0; i < a.getCount(); i++) { a.getElement(i, v); for (let k = 0; k < size; k++) out[i * size + k] = v[k]; }
    return out;
  };
  const at = all("POSITION", 3), normal = all("NORMAL", 3), uv = all("TEXCOORD_0", 2) ?? new Float32Array(at.length / 3 * 2);
  const index = primitive.getIndices() ? Uint32Array.from(primitive.getIndices().getArray()) : Uint32Array.from({ length: at.length / 3 }, (_, i) => i);
  if (matrix) {
    const m = matrix;
    for (let i = 0; i < at.length; i += 3) {
      const [x, y, z] = [at[i], at[i + 1], at[i + 2]], [a, b, c] = [normal[i], normal[i + 1], normal[i + 2]];
      for (let k = 0; k < 3; k++) { at[i + k] = m[k] * x + m[4 + k] * y + m[8 + k] * z + m[12 + k]; normal[i + k] = m[k] * a + m[4 + k] * b + m[8 + k] * c; }
      const l = Math.hypot(normal[i], normal[i + 1], normal[i + 2]) || 1; for (let k = 0; k < 3; k++) normal[i + k] /= l;
    }
  }
  return { at, normal, uv, index };
}

/** Fewer triangles for one part. Keeps texture seams and creases in mind; `loose` allows holes to close for tiny parts. */
export function slim(part, triangles, error = .02, loose = false, /** For hair: one skin, wherever its picture is cut. Streaks hide a seam, holes they do not. */ whole = false) {
  const { at, normal, uv, index } = part, n = at.length / 3;
  if (index.length / 3 <= triangles) return part;
  // Corners in the same place with the same picture and nearly the same normal are one, or nothing can be folded together.
  const seen = new Map(), same = new Uint32Array(n);
  for (let i = 0; i < n; i++) {
    const key = `${at[i * 3].toFixed(5)},${at[i * 3 + 1].toFixed(5)},${at[i * 3 + 2].toFixed(5)}${whole ? "" : `,${uv[i * 2].toFixed(4)},${uv[i * 2 + 1].toFixed(4)}`}`;
    if (!seen.has(key)) seen.set(key, i); same[i] = seen.get(key);
  }
  const welded = index.map((i) => same[i]), attributes = new Float32Array(n * 5);
  for (let i = 0; i < n; i++) attributes.set([normal[i * 3], normal[i * 3 + 1], normal[i * 3 + 2], uv[i * 2], uv[i * 2 + 1]], i * 5);
  let [out] = MeshoptSimplifier.simplifyWithAttributes(welded, at, 3, attributes, 5, whole ? [.3, .3, .3, 0, 0] : [.4, .4, .4, .6, .6], null, triangles * 3, whole ? 1 : error, loose ? ["Prune"] : []);
  // A picture cut into many small pieces holds every seam in place: then corners may also fold across a seam.
  if (out.length / 3 > triangles * 1.15) [out] = MeshoptSimplifier.simplifyWithAttributes(welded, at, 3, attributes, 5, [.4, .4, .4, .2, .2], null, triangles * 3, error * 3, ["Permissive", "Prune"]);
  if (loose && out.length / 3 > triangles * 1.3) [out] = MeshoptSimplifier.simplifySloppy(welded, at, 3, null, triangles * 3, 1);
  return compact({ ...part, index: out });
}
/** Drops corners no triangle uses, from every array of the part. */
export function compact(part) {
  const count = part.at.length / 3, to = new Int32Array(count).fill(-1), keep = [];
  const index = Uint32Array.from(part.index, (i) => { if (to[i] < 0) { to[i] = keep.length; keep.push(i); } return to[i]; });
  const out = { ...part, index };
  for (const [name, a] of Object.entries(part)) {
    if (name === "index" || !ArrayBuffer.isView(a)) continue;
    const size = a.length / count; out[name] = new a.constructor(keep.length * size);
    keep.forEach((i, k) => { for (let j = 0; j < size; j++) out[name][k * size + j] = a[i * size + j]; });
  }
  return out;
}
export function join(parts) {
  const names = Object.keys(parts[0]).filter((n) => n !== "index" && ArrayBuffer.isView(parts[0][n])), out = {};
  for (const n of names) { const T = parts[0][n].constructor; out[n] = new T(parts.reduce((s, p) => s + p[n].length, 0)); let o = 0; for (const p of parts) { out[n].set(p[n], o); o += p[n].length; } }
  let base = 0; const index = [];
  for (const p of parts) { for (const i of p.index) index.push(i + base); base += p.at.length / 3; }
  out.index = Uint32Array.from(index);
  return out;
}

const linear = (c) => c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4, screen = (c) => c <= .0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - .055;
/**
 * An atlas out of tiles {x, y, w, h, image, factor}, in parts of the whole (0 to 1, y down). `factor` multiplies each channel, in
 * linear light when `colour` is set. Every picture is laid with a margin of its own edge, so nothing bleeds in from the next tile.
 */
export const MARGIN = 1 / 256;
export async function atlas(size, tiles, background, colour = false) {
  const layers = [];
  for (const t of tiles) {
    const w = Math.round(t.w * size), h = Math.round(t.h * size), edge = Math.max(1, Math.round(MARGIN * size)), iw = w - edge * 2, ih = h - edge * 2;
    const flat = t.image ? sharp(t.image) : sharp({ create: { width: 8, height: 8, channels: 4, background: { r: 255, g: 255, b: 255, alpha: 1 } } });
    const { data } = await flat.resize(iw, ih, { fit: "fill" }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    if (t.factor) for (let i = 0; i < data.length; i++) { const f = t.factor[i % 4] ?? 1; if (f === 1) continue; const v = data[i] / 255; data[i] = Math.round(255 * Math.min(1, colour && i % 4 < 3 ? screen(linear(v) * f) : v * f)); }
    if (t.opaque) for (let i = 3; i < data.length; i += 4) data[i] = 255;
    layers.push({ left: Math.round(t.x * size), top: Math.round(t.y * size), input: await sharp(data, { raw: { width: iw, height: ih, channels: 4 } }).extend({ top: edge, bottom: edge, left: edge, right: edge, extendWith: "copy" }).png().toBuffer() });
  }
  return sharp({ create: { width: size, height: size, channels: 4, background } }).composite(layers.map((l) => ({ ...l, blend: "source" in l ? "source" : "over" }))).png().toBuffer();
}
/** Texture coordinates of a part moved into its tile. */
export function intoTile(uv, t) {
  const out = new Float32Array(uv.length), wrap = (v) => v < -.001 || v > 1.001 ? v - Math.floor(v) : Math.min(1, Math.max(0, v));
  for (let i = 0; i < uv.length; i += 2) { out[i] = t.x + MARGIN + wrap(uv[i]) * (t.w - MARGIN * 2); out[i + 1] = t.y + MARGIN + wrap(uv[i + 1]) * (t.h - MARGIN * 2); }
  return out;
}
