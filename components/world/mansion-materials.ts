/** Shared mansion materials: a handful of textured, vertex-tinted materials used by every room and the facade. */
import {
  AdditiveBlending, CanvasTexture, DoubleSide, LinearMipmapLinearFilter, MeshBasicMaterial, MeshStandardMaterial,
  RepeatWrapping, SRGBColorSpace, TextureLoader, type Material, type Texture,
} from "three";
import { glowing } from "./glow";
import { WINDOW_LIGHT, windowUniforms } from "./window-beam";
import { withBooks } from "./book-spines";
import { getRoomShade, ROOM_OPEN, roomShade } from "./room-shade";

/** Indoor fill: lifts every interior surface so rooms stay readable at any hour. Driven by the Mansion component. */
export const mansionFill = { value: 0.4 };

const loader = new TextureLoader();
const textures: Texture[] = [];
function tex(url: string, srgb = true) {
  const t = loader.load(url);
  t.wrapS = t.wrapT = RepeatWrapping;
  t.anisotropy = 4;
  t.minFilter = LinearMipmapLinearFilter;
  if (srgb) t.colorSpace = SRGBColorSpace;
  textures.push(t);
  return t;
}
function paint(w: number, h: number, draw: (c: CanvasRenderingContext2D, w: number, h: number) => void, srgb = true) {
  const canvas = document.createElement("canvas");
  canvas.width = w; canvas.height = h;
  draw(canvas.getContext("2d")!, w, h);
  const t = new CanvasTexture(canvas);
  if (srgb) t.colorSpace = SRGBColorSpace;
  t.anisotropy = 4;
  textures.push(t);
  return t;
}

export type MansionMaterials = Record<string, Material>;
let cache: MansionMaterials | null = null;

function withFill(m: MeshStandardMaterial, books = false) {
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uMansionFill = mansionFill; getRoomShade(); shader.uniforms.uRoomShade = roomShade; Object.assign(shader.uniforms, windowUniforms);
    shader.vertexShader = "varying vec3 vRoom;\n" + shader.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\n  vRoom = (modelMatrix * vec4(transformed, 1.)).xyz;");
    shader.fragmentShader = `uniform float uMansionFill; varying vec3 vRoom;${WINDOW_LIGHT}${ROOM_OPEN}\n` + shader.fragmentShader.replace(
      "#include <emissivemap_fragment>",
      "#include <emissivemap_fragment>\n  float roomLit = roomOpen(vRoom, inverseTransformDirection(nonPerturbedNormal, viewMatrix));\n  totalEmissiveRadiance += diffuseColor.rgb * uMansionFill * roomLit;\n  if (uWinN > 0) { float wBeam = max(dot(inverseTransformDirection(normal, viewMatrix), uBeamDir), 0.); if (wBeam > 0.) totalEmissiveRadiance += diffuseColor.rgb * uBeam * wBeam * windowLight(vRoom); }",
    ).replace("#include <aomap_fragment>", "#include <aomap_fragment>\n  reflectedLight.indirectDiffuse *= roomLit; reflectedLight.indirectSpecular *= roomLit; reflectedLight.directDiffuse *= mix(1., roomLit, .5);");
    if (books) withBooks(shader);
  };
  m.customProgramCacheKey = () => (books ? "mansion-books-2" : "mansion-fill-4");
  return m;
}

/** Fake env-map mirror: reflects a procedural room (cream ceiling, window light bands, marble floor, red rug) by view direction. */
function makeMirror() {
  const mat = new MeshBasicMaterial({ color: "#ffffff", toneMapped: false });
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader = "varying vec3 vWP;\n" + shader.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\n  vWP = (modelMatrix * vec4(transformed, 1.0)).xyz;");
    shader.fragmentShader = "varying vec3 vWP;\n" + shader.fragmentShader.replace("#include <color_fragment>", `#include <color_fragment>
  vec3 mN = normalize(cross(dFdx(vWP), dFdy(vWP)));
  vec3 mV = normalize(vWP - cameraPosition);
  if (dot(mN, mV) > 0.0) mN = -mN;
  vec3 mR = reflect(mV, mN);
  // One bounce against the hall box: where does the reflected ray land?
  vec3 bmin = vec3(-12.0, 3.0, -32.0), bmax = vec3(12.0, 19.0, -16.0);
  vec3 o = vWP + mN * 0.02;
  vec3 t1 = (bmin - o) / mR, t2 = (bmax - o) / mR;
  vec3 tf = max(t1, t2);
  float tt = min(min(tf.x, tf.y), tf.z);
  vec3 hp = o + mR * tt;
  vec3 env;
  if (tf.y <= tf.x && tf.y <= tf.z) {
    // floor or ceiling
    if (mR.y < 0.0) {
      float rug = step(abs(hp.x), 6.0) * step(abs(hp.z + 24.0), 4.5);
      float rim = step(abs(hp.x), 6.3) * step(abs(hp.z + 24.0), 4.8) * (1.0 - rug);
      float vein = 0.04 * sin(hp.x * 3.0 + sin(hp.z * 2.0) * 2.0);
      env = mix(vec3(0.85 + vein, 0.8 + vein, 0.7 + vein), vec3(0.55, 0.12, 0.15), rug);
      env = mix(env, vec3(0.85, 0.7, 0.4), rim);
    } else {
      float cx = abs(fract(hp.x / 6.0) - 0.5), cz = abs(fract((hp.z + 32.0) / 4.0) - 0.5);
      float beam = step(0.46, max(cx, cz * 1.5));
      env = mix(vec3(0.55, 0.75, 0.85), vec3(0.95, 0.9, 0.78), beam);
      float lamp = smoothstep(2.2, 0.8, length(vec2(hp.x, hp.z + 28.0))) + smoothstep(2.2, 0.8, length(vec2(hp.x, hp.z + 20.0)));
      env += vec3(1.0, 0.8, 0.4) * lamp;
    }
  } else {
    float u = (tf.x < tf.z) ? hp.z : hp.x;
    float cell = fract(u / 4.2 + 0.5);
    float y = hp.y - 3.0;
    bool pan = abs(cell - 0.5) < 0.32 && y > 1.4 && y < 5.9;
    bool frm = abs(cell - 0.5) < 0.36 && y > 1.25 && y < 6.1;
    env = vec3(0.93, 0.89, 0.8);
    if (y < 1.1) env = vec3(0.86, 0.82, 0.72);
    if (frm) env = vec3(0.8, 0.65, 0.35);
    if (pan) env = vec3(0.45, 0.62, 0.64) + vec3(0.25) * smoothstep(5.9, 1.4, y);
    if (y > 6.6 && y < 7.1) env = vec3(0.8, 0.65, 0.35);
    env *= 0.8 + 0.2 * smoothstep(0.0, 9.0, y);
  }
  float fres = pow(1.0 - clamp(dot(-mV, mN), 0.0, 1.0), 3.0);
  float sweep = smoothstep(0.0, 0.1, 0.5 - abs(fract(dot(vWP.xz, vec2(0.12, 0.12)) + vWP.y * 0.05) - 0.5)) * 0.1;
  diffuseColor.rgb = env * (0.62 + 0.3 * fres) * vec3(0.9, 1.0, 1.0) + sweep;`);
  };
  mat.customProgramCacheKey = () => "mansion-mirror";
  return mat;
}

export function getMansionMaterials(): MansionMaterials {
  if (cache) return cache;
  const mk = (map: Texture | undefined, normal: Texture | undefined, rough: number, metal = 0, books = false) => {
    const m = new MeshStandardMaterial({ vertexColors: true, map: map ?? null, normalMap: normal ?? null, roughness: rough, metalness: metal });
    if (normal) m.normalScale.set(0.45, 0.45);
    return withFill(m, books);
  };
  const fresco = paint(512, 512, (c, w, h) => {
    const g = c.createRadialGradient(w / 2, h / 2, 10, w / 2, h / 2, w * 0.7);
    g.addColorStop(0, "#fdf1cf"); g.addColorStop(0.35, "#bcd8dc"); g.addColorStop(0.75, "#7fb0c2"); g.addColorStop(1, "#5b8fa8");
    c.fillStyle = g; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 26; i++) {
      c.fillStyle = `rgba(255,255,255,${0.1 + (i % 4) * 0.05})`;
      c.beginPath(); c.ellipse(((i * 97) % w), ((i * 53) % h), 40 + (i % 5) * 18, 14 + (i % 3) * 8, (i % 7) / 3, 0, Math.PI * 2); c.fill();
    }
    c.strokeStyle = "rgba(201,164,92,.9)"; c.lineWidth = 6; c.strokeRect(14, 14, w - 28, h - 28);
  });
  const glow = paint(128, 128, (c, w, h) => {
    const g = c.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    g.addColorStop(0, "rgba(255,255,255,1)"); g.addColorStop(0.5, "rgba(255,255,255,.35)"); g.addColorStop(1, "rgba(255,255,255,0)");
    c.fillStyle = g; c.fillRect(0, 0, w, h);
  }, false);
  const card = paint(64, 128, (c, w, h) => {
    const g = c.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, "#ffe3a8"); g.addColorStop(0.6, "#e9b872"); g.addColorStop(1, "#a9783e");
    c.fillStyle = g; c.fillRect(0, 0, w, h);
    c.fillStyle = "rgba(255,255,255,.35)"; c.fillRect(w * 0.45, 0, 3, h);
    c.fillStyle = "rgba(90,40,50,.55)"; c.fillRect(0, 0, 9, h); c.fillRect(w - 9, 0, 9, h);
  });

  const marbleC = tex("/textures/museum/marble_01-color-v2.webp"), marbleN = tex("/textures/museum/marble_01-normal-v2.webp", false);
  const parquetC = tex("/textures/mansion/herringbone_parquet-color-v1.webp"), parquetN = tex("/textures/mansion/herringbone_parquet-normal-v1.webp", false);
  const velvetC = tex("/textures/mansion/velour_velvet-color-v1.webp");
  const stuccoC = tex("/textures/mansion/white_stucco-color-v1.webp"), stuccoN = tex("/textures/mansion/white_stucco-normal-v1.webp", false);
  const woodC = tex("/textures/museum/wood_planks-color-v2.webp"), woodN = tex("/textures/museum/wood_planks-normal-v2.webp", false);

  cache = {
    wall: mk(stuccoC, stuccoN, 0.85), ceil: mk(stuccoC, undefined, 0.9), trim: mk(undefined, undefined, 0.5, 0, true),
    gold: mk(undefined, undefined, 0.32, 0.85), marble: mk(marbleC, marbleN, 0.35), parquet: mk(parquetC, parquetN, 0.42),
    wood: mk(woodC, woodN, 0.6), carpet: mk(velvetC, undefined, 0.95), velvet: mk(velvetC, undefined, 0.95),
    stone: mk(stuccoC, stuccoN, 0.8), green: mk(undefined, undefined, 0.45, 0.35),
    fresco: new MeshBasicMaterial({ map: fresco, vertexColors: true, toneMapped: false }),
    mirror: makeMirror(),
    lamp: glowing(new MeshBasicMaterial({ vertexColors: true, toneMapped: false })),
    card: glowing(new MeshBasicMaterial({ map: card, vertexColors: true, toneMapped: false }), 0.2),
    glass: new MeshBasicMaterial({ color: "#b9dccf", transparent: true, opacity: 0.16, depthWrite: false, side: DoubleSide, forceSinglePass: true }),
    glow: new MeshBasicMaterial({ map: glow, vertexColors: true, transparent: true, opacity: 0.12, blending: AdditiveBlending, depthWrite: false, toneMapped: false }),
  };
  return cache;
}

export function disposeMansionMaterials() {
  if (!cache) return;
  for (const m of Object.values(cache)) m.dispose();
  for (const t of textures) t.dispose();
  textures.length = 0;
  roomShade.value?.dispose(); roomShade.value = null;
  cache = null;
}
