"use client";

import { useFrame } from "@react-three/fiber";
import { useMemo } from "react";
import { BoxGeometry, BufferGeometry, CanvasTexture, Color, ConeGeometry, CylinderGeometry, Float32BufferAttribute, MeshStandardMaterial, SRGBColorSpace } from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { CITY, FENCE, type Part } from "./city-forms";
import { edges } from "./env-geom";
import { NOISE, SKY_FN } from "./env-glsl";
import { grassUniforms } from "./env-materials";
import { envUniforms } from "./env-state";
import { TERRACE } from "./terrace-shader";
import { BUILDINGS } from "./layout";
import { isPhone } from "./quality";
import { useDispose } from "./use-dispose";
import { glowing, glowLevel } from "./glow";
import { Squares } from "./squares";

/** Shop signs of the main blocks, in Telugu with the English under it. None of them is a real business. */
const NAMES: [telugu: string, english: string][] = [
  ["కాఫీ", "NOVA CAFE"], ["పుస్తకాలు", "LUMEN BOOKS"], ["బట్టలు", "HARBOR & CO"], ["పిజ్జా", "PIXEL PIZZA"], ["ఆటలు", "ORBIT SPORTS"], ["బేకరీ", "MAPLE BAKERY"], ["కంప్యూటర్లు", "BYTE BAR"], ["నగలు", "SOLSTICE"],
  ["మందులు", "GREEN PHARMACY"], ["సంగీతం", "RAGA RECORDS"], ["సైకిళ్లు", "TWO WHEELS"], ["మిఠాయిలు", "SWEET HOUSE"], ["ఫోటో స్టూడియో", "FIRST LIGHT"], ["పండ్లు", "FRUIT CORNER"], ["పువ్వులు", "JASMINE FLOWERS"], ["హోటల్", "BAY HOTEL"],
];
const SIGN_ROWS = NAMES.length / 2;
const NEON = ["#ff4fa3", "#35e0ff", "#ffb23a", "#7dff6a", "#b278ff", "#ff6b4a"];

function rng(seed: number) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

function signAtlas() {
  const c = document.createElement("canvas"); c.width = 1024; c.height = SIGN_ROWS * 128;
  const g = c.getContext("2d")!;
  g.textAlign = "center"; g.textBaseline = "middle";
  NAMES.forEach(([telugu, english], i) => {
    const x = (i % 2) * 512, y = Math.floor(i / 2) * 128, col = NEON[i % NEON.length], painted = i % 3 === 1;
    // Neon on a dark board, or a painted board with cream letters.
    g.fillStyle = painted ? ["#7a1f2b", "#1d4f5c", "#274b2f", "#6a3a14", "#3a2a5e"][Math.floor(i / 3) % 5] : "#14181d"; g.fillRect(x, y, 512, 128);
    const ink = painted ? "#fff1d2" : col;
    g.strokeStyle = ink; g.lineWidth = 6; g.strokeRect(x + 8, y + 8, 496, 112);
    g.fillStyle = ink; g.shadowColor = ink; g.shadowBlur = painted ? 0 : 12;
    g.font = "700 50px 'Noto Sans Telugu', 'Kohinoor Telugu', 'Telugu Sangam MN', system-ui, sans-serif"; g.fillText(telugu, x + 256, y + 48, 470);
    g.font = "700 30px system-ui, sans-serif"; g.fillText(english, x + 256, y + 98, 470); g.shadowBlur = 0;
  });
  const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; t.anisotropy = 4; return t;
}

const flat = (g: BufferGeometry) => (g.index ? g.toNonIndexed() : g);
/** A ridge roof over a w by d rectangle, or a cloth that slopes away from the wall; both without the hidden underside. */
function wedge(points: [number, number, number][], faces: number[][]) {
  const g = new BufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute(faces.flatMap((f) => [0, 1, 2].slice(0, f.length - 2).flatMap((k) => [f[0], f[k + 1], f[k + 2]])).flatMap((i) => points[i]), 3));
  g.computeVertexNormals();
  return g;
}
function shapeOf({ shape, w, h, d }: Part): BufferGeometry {
  if (shape === "tank") return flat(new CylinderGeometry(w / 2, w / 2, h, 10));
  if (shape === "cone") return flat(new ConeGeometry(w / 2, h, 10, 1, true));
  if (shape === "handrail") return flat(new BoxGeometry(Math.hypot(w, h), .9, d).rotateZ(-Math.sign(w) * Math.atan2(h, Math.abs(w))));
  if (shape === "flight") return flat(new BoxGeometry(w, .06, Math.hypot(h, d)).rotateX((d < 0 ? 1 : -1) * Math.atan2(h, d)));
  if (shape === "roof") {
    const x = w / 2, z = d / 2;
    return wedge([[-x, 0, -z], [x, 0, -z], [x, 0, z], [-x, 0, z], [0, h, -z], [0, h, z]], [[3, 5, 4, 0], [1, 4, 5, 2], [2, 5, 3], [0, 4, 1]]);
  }
  if (shape === "awning") {
    // `w` points away from the wall, so its sign says which way the cloth faces.
    const x = w / 2, z = d / 2, y = h / 2, p: [number, number, number][] = [[-x, y, -z], [-x, y, z], [x, -y, z], [x, -y, -z], [x, -y - .3, z], [x, -y - .3, -z]];
    const top = [[0, 1, 2, 3], [3, 2, 4, 5]], all = [...top, ...top.map((f) => [...f].reverse())];
    return wedge(p, all);
  }
  return flat(new BoxGeometry(w, h, d));
}
/** x and z change places. That mirrors the shape, so two corners of every triangle do too. */
function swapped(g: BufferGeometry) {
  for (const name of ["position", "normal"]) { const a = g.attributes[name]; for (let i = 0; i < a.count; i++) a.setXYZ(i, a.getZ(i), a.getY(i), a.getX(i)); }
  for (const a of Object.values(g.attributes)) for (let i = 0; i < a.count; i += 3) for (let k = 0; k < a.itemSize; k++) { const b = a.getComponent(i + 1, k); a.setComponent(i + 1, k, a.getComponent(i + 2, k)); a.setComponent(i + 2, k, b); }
}
/** One merged mesh for the whole city: walls with windows and shops, and everything on the roofs. */
function buildGeometry(light: boolean) {
  const parts: BufferGeometry[] = [], r = rng(77), color = new Color();
  [...CITY, { dress: 0, parts: FENCE }].forEach(({ dress, parts: list }) => {
    const seed = r(), tone = .95 + r() * .12;
    for (const part of list) {
      // Phones leave out what is only a few pixels wide.
      if (light && (part.rail || !part.wall && !part.keep && part.shape === "box" && Math.max(Math.abs(part.w), part.h, part.d) < 3)) continue;
      const g = shapeOf(part), n = g.attributes.position.count;
      g.setAttribute("aEdge", edges(g, true));
      g.deleteAttribute("uv"); if (part.swap) swapped(g); g.translate(part.x, part.y, part.z); color.set(part.color).multiplyScalar(part.wall ? tone : 1);
      g.setAttribute("color", new Float32BufferAttribute(Array.from({ length: n }, () => [color.r, color.g, color.b]).flat(), 3));
      g.setAttribute("aSeed", new Float32BufferAttribute(new Array(n).fill(part.seed ?? seed), 1));
      // 0..4 is the dress of a wall, 8 is a ledge, 9 is plain, 10 an iron railing, 11 woven wire, 12 a flower.
      g.setAttribute("aKind", new Float32BufferAttribute(new Array(n).fill(part.wall ? dress : part.trim ? 8 : part.bloom ? 12 : part.wire ? 11 : part.rail ? 10 : 9), 1));
      parts.push(g);
    }
  });
  const merged = mergeGeometries(parts, false)!; parts.forEach(p => p.dispose()); return merged;
}

function buildSigns() {
  const r = rng(5), parts: BufferGeometry[] = [];
  BUILDINGS.forEach((lot, i) => {
    if (r() < .12) return;
    if (lot.was) { r(); r(); return; } // the town houses have painted boards of their own
    const b = lot;
    const face = b.x > 0 ? -1 : 1, name = Math.floor(r() * NAMES.length);
    const g = new BoxGeometry(.2, 1.5, 6); // thin sign box facing the island centre, on the longest wall there
    const wall = CITY[i].parts.filter((p) => p.wall && p.y - p.h / 2 < 1 && Math.abs(p.x + face * p.w / 2 - b.x - face * b.width / 2) < .1).sort((p, q) => q.d - p.d)[0];
    g.translate(b.x + face * (b.width / 2 + .12), 4.3, wall.z + (r() - .5) * Math.max(0, wall.d - 8));
    const uv = g.getAttribute("uv"), col = name % 2, row = Math.floor(name / 2);
    for (let k = 0; k < uv.count; k++) uv.setXY(k, (col + uv.getX(k)) / 2, 1 - (row + 1 - uv.getY(k)) / SIGN_ROWS);
    parts.push(g);
  });
  if (!parts.length) return null;
  const merged = mergeGeometries(parts, false)!; parts.forEach(p => p.dispose()); return merged;
}

const FACADE = /* glsl */ `
uniform vec3 uAmbient; uniform float uSunI, uSnow, uWinter;
vec3 snowWhite(){ return vec3(.8, .84, .9) * (.9 + .14 * eNoise(vWPos.xz * 5. + vWPos.y * 3.)); }
/** How much snow lies here: on whatever faces up, and as a white lip along the upper edge of ledges, steps and landings. */
float lying(){
  if (uSnow < .02) return 0.;
  vec3 N = normalize(vWN); vec2 q = vWPos.xz;
  float worn = eNoise(q * 1.3) * .6 + eNoise(q * 6.) * .4, cover = smoothstep(.3, .7, N.y) * smoothstep(.15, .5, uSnow * 1.25 - worn * .6);
  // It slides on the cloth of an awning, and leaves its lower edge bare.
  if (vKind > 8.5 && vKind < 9.5 && N.y > .7 && N.y < .97 && vWPos.y < 3.8) cover *= smoothstep(0., .05, vWPos.y - 2.84 - .22 * eNoise(vec2((q.x + q.y) * 1.6, 3.)) - .05 * eNoise(q * 11.));
  if (vKind > 9.5 && N.y < .75) cover *= .22; // it falls through the treads of a ladder
  if (vKind > 7.5 && vKind < 9.5 && abs(N.y) < .3) {
    float deep = uSnow * (.03 + .07 * eNoise(vec2((q.x + q.y) * 1.4, 7.))), w = max(.008, fwidth(vWPos.y) * .7);
    cover = max(cover, (1. - smoothstep(deep - w, deep + w, vEdge.z)) * (1. - smoothstep(60., 150., length(uCam - vWPos))));
  }
  return cover;
}
/** What a glass wall mirrors: the row of houses across the street, with their windows, and the sky over their roofs. */
vec3 mirrored(vec3 sky, vec3 R, vec3 N, vec3 T, float seed, vec2 px, float away){
  float t = 42. / max(.1, dot(R, N)); vec3 q = vWPos + R * t;
  float u = dot(q, T) / 17. + seed * 5., own = floor(u), v = fract(u), tall = 9. + 40. * eHash(vec2(own, seed * 3.));
  float soft = clamp(px.y * 1.5 * (away + t) / away, .05, 4.);
  float house = (1. - smoothstep(tall - soft, tall + soft, q.y)) * smoothstep(.02, .05, v) * (1. - smoothstep(.95, .98, v));
  house *= 1. - smoothstep(170., 215., length(q.xz)); // past the last street there is only the sea
  vec3 stone = mix(vec3(.6, .5, .38), vec3(.36, .43, .5), step(.5, eHash(vec2(own, 7.))));
  vec3 col = stone * (uAmbient * .8 + uSunColor * uSunI * .3 * max(0., dot(-N, uSunDir)));
  vec2 w = vec2(v * 17. / 2.6, q.y / 3.6), wf = fract(w), blur = px * (away + t) / away / vec2(2.6, 3.6);
  float pane = step(.27, wf.x) * step(wf.x, .73) * step(.25, wf.y) * step(wf.y, .78) * (1. - .7 * step(abs(wf.x - .5), .035)), hour = eHash(floor(w) + own), clear = 1. - smoothstep(.25, .7, max(blur.x, blur.y));
  col = mix(col, uHorizon * .3, mix(.3, pane, clear) * .7);
  col += vec3(1., .72, .42) * uNight * mix(.05, pane * step(.68, hour) * (.15 + 1.1 * fract(hour * 37.)) * mix(1., .45, step(mix(.3, .8, fract(hour * 91.)), wf.y)), clear) * .6;
  vec3 street = vec3(.2, .23, .18) * uAmbient * 1.2;
  col = mix(street, col, smoothstep(-soft, soft, q.y));
  return mix(sky, mix(col, uHorizon, .12), max(house, smoothstep(soft, -soft, q.y)));
}
/** An open office behind the pane: ceiling with light panels, desks with screens by the window, a back wall 7 m in. pos is in metres from the slab. */
vec3 office(vec2 pos, vec3 V, vec3 N, vec3 T, float own, float on, vec3 lamp){
  float inward = max(.05, dot(N, V)), side = -dot(V, T), up = -V.y;
  float reach = 7. / inward, level = up > 0. ? (3.42 - pos.y) / up : (pos.y - .36) / max(.0001, -up), t = min(reach, level);
  vec3 hit = vec3(pos.x + side * t, pos.y + up * t, inward * t);
  vec3 day = uAmbient * .22 * exp(-hit.z * .4), light = lamp * on * .36 + day, col;
  if (level < reach && up > 0.) {
    vec2 tile = abs(fract(vec2(hit.x / 1.2, hit.z / .6)) - .5);
    float panel = step(abs(fract(hit.x / 2.4) - .5), .26) * step(abs(fract(hit.z / 2.4 + .25) - .5), .11);
    col = vec3(.62, .62, .6) * (1. - .25 * step(.47, max(tile.x, tile.y))) * light + lamp * panel * on * 1.7;
  } else if (level < reach) col = vec3(.16, .17, .2) * light * 1.3;
  else {
    float bay = hit.x / 3.1 + own, kind = eHash(vec2(floor(bay), own * 11.)), x = fract(bay);
    vec3 wall = mix(vec3(.66, .63, .57), vec3(.3, .36, .4), step(.7, kind));
    float door = step(.3, x) * step(x, .62) * step(hit.y, 2.5) * step(kind, .4), board = step(.16, x) * step(x, .84) * step(1.25, hit.y) * step(hit.y, 2.35) * step(.4, kind);
    wall = mix(wall, vec3(.24, .16, .1), door);
    wall = mix(wall, .35 + .3 * cos(6.2831 * (kind * 5. + vec3(0., .3, .6))), board);
    col = wall * light * (.75 + .5 * smoothstep(1.2, 3.4, hit.y));
  }
  // Desks side by side, 1.5 m from the glass; screens on them, and at some somebody still at work.
  float near = 1.5 / inward; vec2 desk = vec2(pos.x + side * near, pos.y + up * near - .36);
  if (near < t && desk.y < 1.5) {
    float at = desk.x / 1.9, seat = floor(at), x = (fract(at) - .5) * 1.9, who = eHash(vec2(seat, own * 17.));
    float body = step(length(vec2((x + .1) / .21, (desk.y - .82) / .34)), 1.) + step(length(vec2((x + .1) / .095, (desk.y - 1.27) / .125)), 1.);
    col = mix(col, vec3(.05, .045, .05) + light * .12, min(1., body) * step(.66, who) * step(.5, on));
    float screen = step(abs(x - .42), .27) * step(abs(desk.y - 1.), .16);
    col = mix(col, vec3(.02) + vec3(.25, .45, .75) * on * .5 * step(.25, fract(who * 7.)), screen);
    col = mix(col, vec3(.42, .34, .26) * light * mix(.45, 1.1, step(.69, desk.y)), step(desk.y, .74) * step(abs(x), .86));
  }
  return col;
}
float aaRect(vec2 f, vec2 a, vec2 b, vec2 w){ vec2 m = smoothstep(a - w, a + w, f) * (1. - smoothstep(b - w, b + w, f)); return m.x * m.y; }
${TERRACE}
void facade(out vec3 albedo, out float glass, out vec3 emis, vec3 base, float seed){
  vec3 N = normalize(vWN);
  glass = 0.; emis = vec3(0.); albedo = base;
  float grime = eFbm(vWPos.xz * .15 + vWPos.y * .05) * .5 + eNoise(vWPos.xz * 1.5 + vWPos.y * .7) * .2;
  albedo *= .86 + grime * .3;
  if (vKind > 7.5 && vKind < 8.5 && abs(N.y) < .5) {
    // A stone ledge: a row of dentils under the lip, and the shade between them.
    float at = (abs(N.x) > .5 ? vWPos.z : vWPos.x) / .62, w = fwidth(at) * 1.2, gone = smoothstep(.12, .42, w);
    float tooth = mix(smoothstep(.0, w + .02, abs(fract(at) - .5) - .2), .55, gone), row = smoothstep(.22, .27, vEdge.z);
    albedo *= mix(1.08, mix(.62, .97, 1. - tooth), row) * (.85 + eNoise(vWPos.xz * 3.) * .2); return;
  }
  if (vKind > 11.5) { albedo = mix(base, vec3(.03, .075, .04) * (.7 + .8 * eNoise(vWPos.zy * 40. + vWPos.x * 40.)), uWinter); return; }
  if (vKind > 9.5) {
    // Iron bars with a rail above and below them. The treads of a ladder are bars that lie down.
    float at = abs(N.y) > .3 ? length(vec2(abs(vWPos.x) < 125. ? vWPos.x : vWPos.z, vWPos.y)) : abs(N.x) > .5 ? vWPos.z : vWPos.x, w = fwidth(at / .13);
    #ifdef RAILINGS
      if (vKind > 10.5) {
        // Diamonds of wire. Too far off to tell the wires apart, every third dot stays, then every fifth.
        vec2 q = vec2(at + vWPos.y, at - vWPos.y) / .11, fq = fwidth(q); q = abs(fract(q) - .5);
        float px = max(fq.x, fq.y), wire = step(.5 - max(.045, px * .5), max(q.x, q.y));
        vec2 dot_ = floor(gl_FragCoord.xy); float every = px > .5 ? 5. : 3.;
        if (px > .24 ? mod(dot_.x + 2. * dot_.y, every) > .5 : wire < .5) discard;
        return;
      }
      if (abs(fract(at / .13) - .5) > mix(.16, .5, smoothstep(.5, 1.2, w)) && vEdge.z > .06 && vEdge.z < .96 && fract((vEdge.z - .06) / .42) > .1) discard;
    #endif
    return;
  }
  if (vKind > 7.5) { albedo *= .85 + eNoise(vWPos.xz * 3.) * .2; return; }
  if (abs(N.y) > .5 && vKind < 3.5) { albedo = vec3(.28, .29, .3) * (.8 + grime * .4); return; }
  if (vKind > 3.5) { townHouse(albedo, glass, emis, base, seed); return; }
  float along = abs(N.x) > .5 ? vWPos.z : vWPos.x;
  float dress = floor(vKind + .5), glassy = step(.5, dress) * step(dress, 1.5), brick = step(1.5, dress) * step(dress, 2.5), fins = step(2.5, dress);
  float cw = mix(mix(mix(2.8 + fract(seed * 7.3) * 1.2, 2.1, glassy), 2.5, brick), 1.7, fins), ch = 3.6;
  vec2 cell = vec2((along + seed * 31.) / cw, vWPos.y / ch);
  vec2 fw = fwidth(cell) * 1.2; vec2 f = fract(cell), id = floor(cell);
  float far = smoothstep(.35, .9, max(fw.x, fw.y));
  float floorNo = id.y;
  vec3 V = normalize(uCam - vWPos);
  float fres = .1 + .9 * pow(1. - max(dot(N, V), 0.), 3.);
  // No two panes hang quite alike, so a reflection breaks from one to the next.
  vec3 T = abs(N.x) > .5 ? vec3(0., 0., 1.) : vec3(1., 0., 0.);
  vec2 lean = glassy * (1. - far) * ((vec2(eHash(id + seed * 3.1), eHash(id + seed * 5.7)) - .5) * .045 + (f - .5) * vec2(.02, .03));
  vec3 R = reflect(-V, normalize(N + T * lean.x + vec3(0., lean.y, 0.)));
  vec3 sky = skyColor(R);
  if (glassy > .5) sky = mirrored(sky, R, N, T, seed, fw * vec2(cw, ch), length(uCam - vWPos));
  sky *= (mix(.35, .55, glassy) + mix(.65, .45, glassy) * fres) * mix(vec3(1.), vec3(.74, .93, 1.06), glassy * (1. - fres)); // a cool coating, which head-on tints what it mirrors
  float hsh = eHash(id + seed * 13.);
  // Brick courses, gone before they could shimmer.
  float bricks = brick * (1. - smoothstep(6., 34., length(uCam - vWPos)));
  if (bricks > .01) {
    vec2 q = vec2(along / .26, vWPos.y / .09); q.x += .5 * step(.5, fract(q.y * .5));
    vec2 e = fract(q); float joint = max(step(e.x, .06), step(e.y, .14));
    albedo *= 1. + bricks * (mix((eHash(floor(q)) - .5) * .3, .35, joint));
  }
  // How the wall has aged: shade under the ledge, rain running down from it, dirt where the street splashes.
  float away = length(uCam - vWPos), corner = min(vEdge.x, vEdge.y), near = 1. - smoothstep(35., 95., away);
  albedo *= mix(.62, 1., smoothstep(0., 1.5, vEdge.z)) * mix(.74, 1., smoothstep(0., 1.3, vWPos.y + grime));
  albedo *= 1. - .2 * (1. - glassy) * smoothstep(.5, .9, eNoise(vec2(along * 2.3, vWPos.y * .12))) * (1. - smoothstep(0., 14., vEdge.z));
  // Limestone cladding: big blocks with fine joints, and corner stones that alternate long and short.
  float stone = (1. - glassy) * (1. - brick);
  vec2 block = vec2(along / 1.5, vWPos.y / .75); block.x += .5 * step(.5, fract(block.y * .5));
  vec2 bw = fwidth(block) * 1.1, be = min(fract(block), 1. - fract(block));
  float joint = 1. - min(smoothstep(0., bw.x + .008, be.x), smoothstep(0., bw.y + .016, be.y));
  albedo *= 1. + stone * near * ((eHash(floor(block) + seed) - .5) * .11 - joint * .2);
  float course = vWPos.y / .6, quoin = (1. - glassy) * (1. - smoothstep(-.03, .03, corner - mix(.42, .78, step(.5, fract(course * .5)))));
  float qj = smoothstep(0., fwidth(course) + .03, min(fract(course), 1. - fract(course)));
  albedo = mix(albedo, mix(vec3(.6, .55, .46), albedo * 1.12, stone) * (.9 + .2 * eHash(vec2(floor(course), seed))) * mix(1., mix(.7, 1., qj), near), quoin * .9);
  // Edge wear on the corner itself.
  float chipped = (1. - glassy) * near * smoothstep(.02, -.02, corner - (eNoise(vWPos.xz * 3. + vWPos.y * 4.3) * .6 + eNoise(vWPos.zx * 17. + vWPos.y * 13.) * .4 - .5) * .3);
  albedo = mix(albedo, vec3(.5, .46, .4) * (.7 + grime * .5), chipped * .8);
  if (vWPos.y < 4.6) {
    // ground floor: shopfront glass between piers, neon fascia above
    float pier = smoothstep(.02, .06, abs(fract((along + seed * 17.) / 2.4) - .5) - .06 + .05);
    float shop = aaRect(vec2(fract((along + seed * 17.) / 2.4), vWPos.y), vec2(.08, .35), vec2(.92, 3.55), fw * vec2(1., 1.));
    glass = shop; albedo = mix(albedo * .85, vec3(.03, .045, .055), shop);
    float lit = step(.28, eHash(vec2(floor((along + seed * 17.) / 2.4), seed * 9.)));
    // Behind the glass: shelves of goods on the back wall, a counter, a lamp above. The ray is followed 2.2 m into the shop.
    vec3 into = V * min(2.2 / max(.2, dot(N, V)), 5.);
    float sx = along - (abs(N.x) > .5 ? into.z : into.x), sy = vWPos.y - into.y, crisp = 1. - smoothstep(.05, .3, fwidth(sx) * 2.);
    vec2 item = vec2(sx / .27, sy / .58); float own = eHash(floor(item) + seed * 7.), tall = .3 + .5 * fract(own * 9.);
    float board = step(fract(item.y), .08), goods = step(.1, fract(item.x)) * step(fract(item.y), tall) * step(.18, own) * step(.7, sy) * step(sy, 2.6);
    vec3 room = mix(vec3(.62, .5, .36), (.38 + .3 * cos(6.2831 * (own * 3. + vec3(0., .12, .25)))) * vec3(1.1, .95, .8), goods);
    room = mix(room, vec3(.3, .2, .13), max(board, step(sy, .7)));
    room = mix(vec3(.5, .4, .3), room, crisp) * (.45 + .75 * exp(-1.1 * abs(sy - 2.4))) * step(-.05, sy);
    emis += room * vec3(1., .84, .62) * shop * mix(.12, 1., lit) * (.32 + uNight * .75);
    float band = aaRect(vec2(0., vWPos.y), vec2(-1., 3.7), vec2(1., 4.45), vec2(1., .05));
    // Over each shop a painted board in a moulded frame with a gilt line, lit from above by a small lamp every 1.6 m.
    float shopNo = floor(along / 7.2), own2 = eHash(vec2(shopNo, seed * 23.)), bx = fract(along / 7.2) * 7.2, by = vWPos.y - 3.7;
    vec3 paint = own2 < .22 ? vec3(.035, .1, .075) : own2 < .44 ? vec3(.16, .03, .035) : own2 < .62 ? vec3(.03, .055, .11) : own2 < .8 ? vec3(.035, .035, .04) : vec3(.5, .44, .33);
    float px = fw.x * cw, py = fw.y * ch, inset = min(min(bx, 7.2 - bx) - .12, min(by, .75 - by) - .03);
    float plank = smoothstep(-px, px, inset), rim = plank * (1. - smoothstep(.05, .05 + max(px, py), inset)), gilt = smoothstep(.1 - py, .1, inset) * (1. - smoothstep(.125, .125 + py, inset));
    vec3 face = mix(paint, vec3(.62, .45, .16), gilt * .8) * mix(1., 1.7, rim);
    albedo = mix(albedo, mix(albedo * .55, face, plank), band);
    vec2 lampAt = vec2((fract(along / 1.6) - .5) * 1.6, vWPos.y - 4.4);
    float shine = exp(-3.2 * abs(lampAt.y)) * exp(-2.2 * lampAt.x * lampAt.x);
    emis += (face + .02) * vec3(1., .8, .54) * band * plank * shine * uNight * 5.;
    emis += vec3(1., .82, .55) * uNight * 1.3 * (1. - smoothstep(.05, .05 + px, abs(lampAt.x))) * (1. - smoothstep(.0, .03 + py, abs(lampAt.y + .01) - .015)) * band;
    emis += sky * shop * mix(.38, .26, glassy);
    return;
  }
  vec2 lo = mix(mix(mix(vec2(.16, .2), vec2(.02, .26), glassy), vec2(.27, .2), brick), vec2(.2, .14), fins);
  vec2 hi = mix(mix(mix(vec2(.84, .8), vec2(.98, .97), glassy), vec2(.73, .82), brick), vec2(.8, .9), fins);
  float win = aaRect(f, lo, hi, fw);
  // The glass sits back in the wall. Behind the opening the ray meets it a little further on, and what it meets before that
  // is the side, the sill or the head of the opening. (Parallax for one flat step, so no search through a height map.)
  float set = mix(.3, .07, glassy);
  vec2 back2 = -vec2(abs(N.x) > .5 ? V.z : V.x, V.y) * min(set / max(.12, dot(N, V)), .9) / vec2(cw, ch) * (1. - far);
  vec2 g = f + back2;
  float inner = aaRect(g, lo + vec2(.03, .035), hi - vec2(.03, .035), fw) * win, frame2 = aaRect(g, lo, hi, fw) * win;
  // Stone lintels over the windows of brick houses; pale uprights between those of the finned ones.
  albedo = mix(albedo, vec3(.72, .66, .56), brick * aaRect(f, vec2(.22, .82), vec2(.78, .92), fw) * (1. - far));
  albedo = mix(albedo, min(albedo * 1.3 + .05, vec3(1.)), fins * (1. - aaRect(f, vec2(.13, -1.), vec2(.87, 2.), fw)));
  float slab = aaRect(f, vec2(-1., -.01), vec2(2., .1), fw);
  float sill = aaRect(f, vec2(.12, .12), vec2(.88, .2), fw);
  albedo = mix(albedo, albedo * 1.1 + .04, sill * (1. - glassy) * (1. - fins));
  albedo = mix(albedo, albedo * .72, slab);
  vec3 reveal = albedo * mix(.5, 1.05, smoothstep(lo.y + .02, lo.y - .02, g.y)) * mix(1., .6, smoothstep(hi.y - .02, hi.y + .02, g.y));
  albedo = mix(albedo, reveal, win);
  albedo = mix(albedo, mix(vec3(.04, .055, .07), vec3(.16, .15, .14), stone), frame2);
  // A sash bar, and blinds drawn to a different height in each window.
  float sash = (1. - glassy) * inner * (1. - far) * max(1. - smoothstep(.0, fw.y + .008, abs(g.y - mix(lo.y, hi.y, .55)) - .008), 1. - smoothstep(.0, fw.x + .006, abs(g.x - .5) - .006));
  float drop = fract(hsh * 41.), blind = (1. - glassy * .6) * step(.35, drop) * smoothstep(-.01, .01, g.y - mix(hi.y, lo.y, (drop - .35) * 1.1)) * inner;
  albedo = mix(albedo, vec3(.42, .39, .33) * (.88 + .12 * sin(g.y * 150.) * (1. - smoothstep(.004, .012, fw.y))), blind * .85);
  albedo = mix(albedo, vec3(.2, .19, .17), sash);
  inner *= 1. - .72 * blind; inner *= 1. - sash;
  glass = inner;
  float shade = .55 + .45 * smoothstep(.76, .45, f.y) * (.7 + .3 * smoothstep(.2, .45, f.x) * smoothstep(.8, .55, f.x));
  float lit = step(.62, hsh) * (1. - far * .3);
  vec3 warm = mix(vec3(1., .72, .4), vec3(.75, .85, 1.), step(.86, fract(hsh * 7.)));
  // Trace from the pane to the first wall of a virtual room in cell coordinates.
  // Resolve only nearby panes and leave the original reflection at grazing angles.
  float detail = (1. - smoothstep(.025, .09, max(fw.x, fw.y))) * (1. - fres);
  float room = 1.;
  if (glassy > .5) {
    // Offices are lit by the zone, a few bays of one floor at a time; the light over a single desk stays on now and then.
    float zone = eHash(vec2(floor(id.x / 4. + seed * 9.), id.y + seed * 21.)), on = max(step(.6, zone), step(.92, hsh)) * (.55 + .45 * fract(zone * 57.)) * smoothstep(.0, .35, uNight);
    vec3 lamp = mix(mix(vec3(1., .8, .56), vec3(.8, .91, 1.), step(.62, fract(zone * 13.))), vec3(1., .64, .34), step(.8, fract(zone * 31.)));
    float close = 1. - smoothstep(.05, .17, max(fw.x, fw.y));
    vec3 seen = lamp * on * (.26 + .5 * smoothstep(.35, .95, f.y)) * (.75 + .5 * hsh);
    if (close * inner > .01) seen = mix(seen, office(vec2((id.x + g.x) * cw, g.y * ch), V, N, T, seed + floor(id.x / 4.) * .37 + id.y * .13, on, lamp), close);
    albedo = mix(albedo, vec3(.018, .026, .03), inner);
    emis += (sky * shade + seen * (1. - .75 * fres)) * inner;
  } else if (inner * detail > .01) {
    vec2 ray = -vec2(abs(N.x) > .5 ? V.z : V.x, V.y) / vec2(cw, ch);
    vec2 edge = mix(g, 1. - g, step(vec2(0.), ray));
    vec2 travel = edge / max(abs(ray), vec2(.0001));
    float depth = mix(2.6, 4.4, fract(hsh * 17.)) / max(.01, dot(N, V));
    float t = min(depth, min(travel.x, travel.y));
    vec2 hit = g + ray * t;
    float back = step(depth, t);
    float ceiling = step(travel.y, t) * step(0., ray.y);
    float lampX = mix(.27, .73, fract(hsh * 23.));
    vec2 offset = vec2(hit.x - lampX, hit.y - .72);
    float pool = exp(-9. * dot(offset, offset));
    float frame = aaRect(hit, vec2(.32,.36), vec2(.68,.66), fw) * back;
    float art = aaRect(hit, vec2(.36,.4), vec2(.64,.62), fw) * back;
    float light = .32 + .47 * back + .29 * ceiling + pool * 1.1 - frame * .68 + art * .33;
    room = mix(1., light, detail);
    albedo += inner * detail * light * vec3(.075,.061,.047);
  }
  emis += (1. - glassy) * sky * inner * shade * (.7 + .3 * hsh) * (1. - .42 * detail);
  emis += (1. - glassy) * warm * room * inner * lit * (.04 + uNight * (.75 + .5 * fract(hsh * 11.))) * (.6 + .4 * smoothstep(.2, .7, f.y));
  float bal = step(.82, eHash(id + 3.3 + seed)) * step(.5, fract(floorNo * .5 + .25)) * step(dress, .5);
  float rail = aaRect(f, vec2(.05, .1), vec2(.95, .42), fw) * bal;
  float bars = step(.5, fract(f.x * 14.));
  albedo = mix(albedo, albedo * (.55 + .4 * bars), rail * .85);
  glass *= 1. - rail * .5;
  albedo = mix(albedo, albedo * .9 + .05, far * .8);
  // Snow on the window sills.
  float heap = uSnow * (1. - glassy) * (1. - fins) * (1. - far) * aaRect(f, vec2(.13, .192), vec2(.87, .205 + .016 * eNoise(vec2(along * 3., id.y))), fw);
  albedo = mix(albedo, snowWhite(), heap); glass *= 1. - heap; emis *= 1. - heap;
}`;

/** `railings`: the shader cuts the gaps between iron bars. Phones have none to cut, and draw faster without. */
function createMaterial(railings: boolean) {
  const mat = new MeshStandardMaterial({ vertexColors: true, roughness: .85, metalness: 0 });
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, envUniforms, grassUniforms, { uGlowLevel: glowLevel });
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nattribute float aSeed; attribute float aKind; attribute vec3 aEdge; varying vec3 vEdge; varying float vSeed; varying float vKind; varying vec3 vWPos; varying vec3 vWN;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvEdge = aEdge; vSeed = aSeed; vKind = aKind; vWPos = position; vWN = normal;");
    s.fragmentShader = s.fragmentShader.replace("#include <common>", `#include <common>
      varying vec3 vEdge; varying float vSeed; varying float vKind; varying vec3 vWPos; varying vec3 vWN; uniform vec3 uCam; uniform float uGlowLevel, uLeaves;${railings ? "\n#define RAILINGS" : ""}
      ${NOISE}${SKY_FN}${FACADE}`)
      .replace("#include <color_fragment>", `#include <color_fragment>
        float gMask; vec3 gEmis; vec3 gAlb; facade(gAlb, gMask, gEmis, diffuseColor.rgb, vSeed); float gSnow = lying(); diffuseColor.rgb = mix(gAlb, snowWhite(), gSnow); gMask *= 1. - gSnow; gEmis *= 1. - gSnow;`)
      .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\nroughnessFactor = mix(.88, .07, gMask);")
      .replace("#include <metalnessmap_fragment>", "#include <metalnessmap_fragment>\nmetalnessFactor = gMask * .35;")
      .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\ntotalEmissiveRadiance += gEmis;")
      // Lit windows glow a little (see glow.ts).
      .replace("#include <dithering_fragment>", "#include <dithering_fragment>\ngl_FragColor.a = 1. - uGlowLevel * .35 * min(1., max(gEmis.r, max(gEmis.g, gEmis.b)));");
  };
  mat.customProgramCacheKey = () => "facade-terrace" + railings;
  return mat;
}

export function FacadeBuildings() {
  const geometry = useMemo(() => buildGeometry(isPhone()), []);
  const signs = useMemo(buildSigns, []);
  const material = useMemo(() => createMaterial(!isPhone()), []);
  const atlas = useMemo(signAtlas, []);
  const signMat = useMemo(() => glowing(new MeshStandardMaterial({ map: atlas, emissiveMap: atlas, emissive: new Color("#ffffff"), emissiveIntensity: .4, roughness: .5 }), 0.4), [atlas]);
  useFrame(() => { signMat.emissiveIntensity = .35 + envUniforms.uNight.value * 1.5; });
  useDispose(() => { geometry.dispose(); signs?.dispose(); material.dispose(); signMat.dispose(); atlas.dispose(); }, [geometry, signs, material, signMat, atlas]);
  return <>
    <Squares geometry={geometry} material={material} castShadow={!isPhone()} receiveShadow />
    {signs && <Squares geometry={signs} material={signMat} />}
  </>;
}
