import { BENDS, CITY_END } from "./route";
import { AdditiveBlending, BackSide, Color, DoubleSide, ShaderMaterial, Vector3, type IUniform } from "three";

/** One set of light values for everything that is drawn, so the whole city changes together. */
export const createLight = () => ({
  uTop: { value: new Color() }, uMid: { value: new Color() }, uLow: { value: new Color() }, uGlow: { value: new Color() },
  uNight: { value: 1 }, uTime: { value: 0 }, uFog: { value: .0021 }, uCar: { value: new Vector3() }, uTurn: { value: 0 },
});
export type Light = ReturnType<typeof createLight>;

/** Same road as in route.ts, for the shaders. */
const ROAD = /* glsl */`
uniform vec3 uTop, uMid, uLow, uGlow, uCar; uniform float uNight, uTime, uFog, uTurn;
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
float centre(float z) { return smoothstep(${BENDS[0]}., ${BENDS[1]}., z) * (1. - smoothstep(${BENDS[2]}., ${BENDS[3]}., z)) * 26. * sin((z - 250.) / 92.); }
vec3 sky(vec3 d) {
  float h = max(d.y, 0.), ahead = .5 + .5 * normalize(d.xz + vec2(0., 1e-4)).y;
  vec3 c = mix(mix(uMid * .8, uLow, ahead * ahead), uMid, smoothstep(0., .2, h));
  c = mix(c, uTop, smoothstep(.1, .62, h));
  return c + uGlow * pow(ahead, 9.) * exp(-h * 9.) * .55;
}
/** Two street lamps ahead, two behind: enough for any point near the road. */
vec3 lamps(vec3 p, vec3 n) {
  float sum = 0., first = floor(p.z / 28.) * 28. + 14., x = p.x - centre(p.z);
  for (int i = -1; i < 2; i++) for (int s = -1; s < 2; s += 2) {
    vec3 to = vec3(float(s) * 6.6 - x, 7.4 - p.y, first + float(i) * 28. - p.z);
    float far = dot(to, to);
    sum += max(dot(n, to) / sqrt(far) * .8 + .2, 0.) / (far + 9.);
  }
  return vec3(1., .57, .24) * sum * 46. * uNight * (1. - smoothstep(${CITY_END - 25}., ${CITY_END + 20}., p.z));
}
vec3 ambient(vec3 n) { return mix(uMid, uTop, .5 + .5 * n.y) * .75 + uLow * (.25 + .35 * max(n.z, 0.)) + uGlow * max(dot(n, normalize(vec3(.1, .25, 1.))), 0.) * (1. - uNight) * 1.7; }
vec3 air(vec3 c, vec3 p) { vec3 to = p - cameraPosition; float far = length(to) * uFog; vec3 d = to / max(length(to), .001); d.y = max(d.y, .012); return mix(c, sky(d), 1. - exp(-far * far - far * .35)); }
`;
type Extra = Record<string, IUniform>;
const make = (light: Light, vertexShader: string, fragmentShader: string, uniforms: Extra = {}, more: object = {}) =>
  new ShaderMaterial({ uniforms: { ...light, ...uniforms }, vertexShader, fragmentShader: ROAD + fragmentShader, ...more });
export const patch = (material: ShaderMaterial, light: Light) => Object.assign(material.uniforms, light);

const INSTANCED = /* glsl */`
  mat4 m = modelMatrix;
  #ifdef USE_INSTANCING
    m = modelMatrix * instanceMatrix;
  #endif
  vec4 w = m * vec4(position, 1.); vP = w.xyz;
  vN = normalize(mat3(m) * (normal / vec3(dot(m[0].xyz, m[0].xyz), dot(m[1].xyz, m[1].xyz), dot(m[2].xyz, m[2].xyz))));
  gl_Position = projectionMatrix * viewMatrix * w;`;

/** Stone, paint, steel, leaves: everything without its own light. Colour comes from the instance or the vertex. */
export const solid = (light: Light, { vertexColors = false, rough = 0, glow = 0 } = {}) => make(light, /* glsl */`
  varying vec3 vP, vN, vC; ${vertexColors ? "attribute vec3 tint;" : ""}
  void main() { vC = vec3(.5);
    #ifdef USE_INSTANCING_COLOR
      vC = instanceColor;
    #endif
    ${vertexColors ? "vC = tint;" : ""} ${INSTANCED} }`, /* glsl */`
  varying vec3 vP, vN, vC;
  void main() { vec3 n = normalize(vN), c = vC;
    ${rough ? `float g = noise(vP.xz * 1.7 + vP.y) * .6 + noise(vP.xz * mat2(3.1, 2.6, -2.6, 3.1) + vP.y * 4.) * .4; c *= mix(1., .45 + g * 1.1, ${rough.toFixed(2)}); n = normalize(n + (vec3(noise(vP.yz * 3.), noise(vP.xz * 3.), noise(vP.xy * 3.)) - .5) * ${(rough * .8).toFixed(2)});` : ""}
    vec3 lit = c * (ambient(n) + lamps(vP, n)) ${glow ? `+ c * ${glow.toFixed(2)}` : ""};
    gl_FragColor = vec4(air(lit, vP), 1.); }`);

/** `aSize` is width, height and depth in metres; `aLook` is a seed and the kind: 0 glass tower, 1 street house. */
export const facades = (light: Light) => make(light, /* glsl */`
  attribute vec3 aSize; attribute vec2 aLook; varying vec3 vP, vN, vC, vL; varying vec2 vK; varying vec3 vS;
  void main() { vC = instanceColor; vL = position * aSize; vS = normal; vK = aLook; ${INSTANCED} }`, /* glsl */`
  varying vec3 vP, vN, vC, vL, vS; varying vec2 vK;
  float box(vec2 f, vec2 lo, vec2 hi, vec2 w) { vec2 a = smoothstep(lo - w, lo + w, f) * (1. - smoothstep(hi - w, hi + w, f)); return a.x * a.y; }
  void main() {
    vec3 n = normalize(vN), view = normalize(vP - cameraPosition); float seed = vK.x;
    vec3 base = vC * (ambient(n) + lamps(vP, n) + vec3(1., .55, .25) * exp(-max(vP.y, 0.) / 6.) * .16 * uNight);
    if (abs(vS.y) < .5) {
      float u = (abs(vS.x) > .5 ? vL.z : vL.x) + 40., v = vL.y, street = vK.y, level = floor(v / 3.5);
      vec2 pitch = mix(vec2(2.1, 3.5), vec2(2.9, 3.5), street), uv = vec2(u, v) / pitch, id = floor(uv), f = fract(uv), w = fwidth(uv);
      float soft = smoothstep(.28, .75, max(w.x, w.y));
      float r = hash(id + seed * 71.), floorOn = step(.62, hash(vec2(level, seed * 13.))), on = street > .5 ? step(.52, r) : step(mix(.8, .3, floorOn), r);
      vec3 warm = mix(vec3(1., .62, .28), vec3(1., .82, .56), hash(id.yx + seed)), cool = vec3(.5, .7, .9);
      vec3 lampC = mix(warm, cool, step(.8, hash(vec2(seed, 7.)) * .7 + r * .3));
      float win = mix(street > .5 ? box(f, vec2(.24, .28), vec2(.76, .8), w) : box(f, vec2(.05, .2), vec2(.95, .92), w), street > .5 ? .27 : .6, soft);
      on = mix(on, street > .5 ? .4 : .32, soft);
      vec3 mirror = sky(reflect(view, n)); float edge = pow(1. - abs(dot(view, n)), 4.);
      if (street < .5) { float blind = step(1. - hash(id + seed) * .7, f.y); lampC *= mix(.55 + .75 * f.y, .62, blind) * (1. - .3 * step(.9, fract(f.x * 2.))); }
      vec3 glass = mirror * (street > .5 ? .18 : .34 + edge * .5) + lampC * on * (.35 + r * r * 1.25) * uNight * (street > .5 ? .95 : .8);
      if (street < .5) { float fin = 1. - box(fract(vec2(u / 8.4, .5)), vec2(.03, 0.), vec2(.97, 1.), vec2(w.x * .25, .01)); base = mix(base, base * .5, fin); }
      else { float curtain = smoothstep(.1, .9, fract(f.x * 3. + r)); glass *= .72 + .28 * curtain; base *= .82 + .3 * noise(vec2(u * .7, v * .35) + seed * 9.); base *= 1. - .35 * box(fract(vec2(.5, v / 3.5)), vec2(0., .955), vec2(1., 1.1), vec2(.01, w.y)); }
      base = mix(base, glass, win);
      if (street > .5 && v < 3.7) {
        float bay = u / 4.6, id2 = floor(bay), x = fract(bay), q = hash(vec2(id2, seed * 5.)), y = v / 3.1;
        float open = step(.3, q) * box(vec2(x, y), vec2(.07, .02), vec2(.93, .92), vec2(fwidth(bay), .02));
        float shelf = floor(v * 2.6), goods = hash(vec2(floor(u * 2.6), shelf + q * 9.)), row = step(.14, fract(v * 2.6)) * step(fract(v * 2.6), .35 + goods * .6);
        vec3 stock = mix(vec3(1., .74, .46), .55 + .45 * cos(6.28 * (goods + vec3(0., .33, .6))), .34); row *= step(.45, hash(vec2(id2, seed * 3.)));
        vec3 inside = mix(vec3(1., .66, .32), vec3(.72, .88, .95), step(.8, q)) * mix(vec3(.32 + .5 * y), stock * (.25 + .4 * y), row * (1. - step(.94, y)));
        inside += vec3(1., .85, .6) * smoothstep(.86, .9, y) * .5; inside *= 1. - .85 * (1. - box(vec2(fract(x * 3.), .5), vec2(.02, 0.), vec2(.98, 1.), vec2(fwidth(bay) * 3., .01)));
        vec3 shutter = vC * .5 * (.6 + .4 * step(.35, fract(v * 7.))) * (ambient(n) + lamps(vP, n));
        base = mix(shutter, inside * (uNight * .95 + .12), open);
      }
    }
    gl_FragColor = vec4(air(base, vP), 1.); }`);

/** The road: markings, damp asphalt and a blurred reflection of what stands on it. Coordinates are x and z in metres. */
export const roadShader = {
  name: "DriveRoad",
  uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null }, uMirror: { value: 1 } } as Record<string, IUniform>,
  vertexShader: /* glsl */`uniform mat4 textureMatrix; attribute vec2 along; varying vec2 vA; varying vec4 vT; varying vec3 vP;
    void main() { vA = along; vT = textureMatrix * vec4(position, 1.); vec4 w = modelMatrix * vec4(position, 1.); vP = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
  fragmentShader: ROAD + /* glsl */`
    uniform sampler2D tDiffuse; uniform float uMirror; varying vec2 vA; varying vec4 vT; varying vec3 vP;
    void main() {
      float d = vA.x, s = vA.y, far = length(vP - cameraPosition), wear = noise(vP.xz * .35), grain = mix(.5, noise(vP.xz * mat2(7.1, 5.3, -5.3, 7.1)), 1. - smoothstep(8., 34., far));
      float puddle = smoothstep(.42, .7, noise(vP.xz * vec2(.24, .11) + 3.) * .75 + wear * .25) * uNight, wet = mix(.34, 1., puddle) * mix(.12, 1., uNight);
      vec3 stone = vec3(.055, .056, .06) * (.75 + grain * .5) * (1. - .25 * exp(-pow(abs(abs(d) - 3.3) - .8, 2.) * 5.)) * mix(1., .55, puddle);
      stone = mix(stone, vec3(.17, .15, .13) * (.8 + .3 * grain), 1. - smoothstep(.0, .75, uNight + .2));
      float w = fwidth(d) + .02, sw = fwidth(s) + .02;
      float dash = (1. - smoothstep(.07, .07 + w, abs(d))) * smoothstep(0., sw, mod(s, 9.) - 4.5), edge = 1. - smoothstep(.06, .06 + w, abs(abs(d) - 6.4));
      stone = mix(stone, vec3(.62, .6, .54), max(dash, edge) * (.55 + .4 * wear) * mix(1., .55, puddle));
      vec3 up = vec3(0., 1., 0.), c = stone * (ambient(up) + lamps(vP, up) * 1.5);
      vec2 rel = vP.xz - uCar.xz; float a = cos(uTurn), b = sin(uTurn); vec2 q = vec2(rel.x * a - rel.y * b, rel.x * b + rel.y * a);
      float front = q.y - 2.2, spread = .55 + front * .23;
      float beam = smoothstep(0., 2.5, front) * exp(-front * .055) * (exp(-pow((q.x - .55) / spread, 2.)) + exp(-pow((q.x + .55) / spread, 2.)));
      c += (stone * 3.4 + .012) * vec3(1., .88, .68) * beam * 1.5 * uNight;
      float shade = smoothstep(1.35, .55, abs(q.x)) * smoothstep(2.75, 1.7, abs(q.y - .2)); c *= 1. - shade * .85;
      vec3 view = normalize(cameraPosition - vP); float grazing = pow(1. - max(view.y, 0.), 5.);
      vec2 uv = vT.xy / vT.w, ripple = (vec2(noise(vP.xz * 2.3), noise(vP.zx * 2.3 + 7.)) - .5) * mix(.05, .006, puddle) / (1. + far * .03);
      vec3 mirror = vec3(0.);
      if (uMirror > .5) { float smear = mix(.085, .012, puddle) / (1. + far * .012), sum = 0.;
        for (int i = 0; i < 7; i++) { float t = float(i) / 6. - .28, k = exp(-t * t * 3.); mirror += min(texture2D(tDiffuse, uv + ripple + vec2((hash(gl_FragCoord.xy + float(i)) - .5) * smear * .22, t * smear)).rgb, vec3(3.)) * k; sum += k; }
        mirror /= sum; } else mirror = sky(vec3(-view.x, max(view.y, .02), -view.z)) * .6;
      c += mirror * wet * (.1 + .8 * grazing) * (1. - shade * .8);
      gl_FragColor = vec4(air(c, vP), 1.); }`,
};
/** Still water under the bridge. */
export const lakeShader = {
  ...roadShader, name: "DriveLake",
  fragmentShader: ROAD + /* glsl */`
    uniform sampler2D tDiffuse; uniform float uMirror; varying vec2 vA; varying vec4 vT; varying vec3 vP;
    void main() {
      float far = length(vP - cameraPosition), calm = 1. / (1. + far * .006); vec3 view = normalize(cameraPosition - vP);
      vec2 r = (vec2(noise(vP.xz * vec2(.22, .7) + uTime * .35), noise(vP.xz * vec2(.5, 1.3) - uTime * .28)) - .5) * .032 * calm;
      vec3 deep = mix(uTop, uMid, .35) * .32, mirror = uMirror > .5 ? min(texture2D(tDiffuse, vT.xy / vT.w + r).rgb, vec3(3.)) : sky(vec3(-view.x, max(view.y, .02), -view.z));
      gl_FragColor = vec4(air(mix(deep, mirror, .18 + .72 * pow(1. - max(view.y, 0.), 3.)), vP), 1.); }`,
};

export const dome = (light: Light) => make(light, `varying vec3 vD; void main() { vD = position; gl_Position = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.); gl_Position.z = gl_Position.w * .99999; }`, /* glsl */`
  varying vec3 vD;
  void main() { vec3 d = normalize(vD), c = sky(d); float h = max(d.y, 0.);
    vec2 q = d.xz / (h + .16); float cloud = noise(q * vec2(1.1, 2.6) + uTime * .008) * .55 + noise(q * vec2(2.6, 6.) - uTime * .01) * .3 + noise(q * vec2(6., 13.)) * .15;
    cloud = smoothstep(.5, .85, cloud) * smoothstep(.02, .16, h) * (1. - smoothstep(.4, .9, h));
    c = mix(c, mix(uMid * .8, uLow * 1.15 + uGlow * .3 * max(d.z, 0.), exp(-h * 3.2)), cloud * .55);
    float star = step(.9975, hash(floor(d.xy / max(abs(d.z), .2) * 210.))) * smoothstep(.25, .6, h) * smoothstep(.85, 1., uNight); c += star * .5;
    vec3 sun = normalize(vec3(-.13, mix(-.05, .118, 1. - smoothstep(0., .4, uNight)), 1.)); float s = distance(d, sun);
    c += (1. - uNight) * (vec3(1., .82, .55) * smoothstep(.047, .043, s) * 1.6 + vec3(1., .68, .36) * exp(-s * 7.) * .5) * step(uNight, .5);
    gl_FragColor = vec4(c, 1.); }`, {}, { side: BackSide, depthWrite: false });

/** Hoarding with turning slats, like the three-sided ones by the road. `uTurnTo` runs 0–1 from the old picture to the new. */
export const slats = (light: Light, uniforms: Extra) => make(light, `varying vec2 vU; varying vec3 vP; void main() { vU = uv; vec4 w = modelMatrix * vec4(position, 1.); vP = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`, /* glsl */`
  uniform sampler2D uOld, uNew; uniform vec4 uFitOld, uFitNew; uniform float uTurnTo, uOn; varying vec2 vU; varying vec3 vP;
  void main() { float count = 26., i = floor(vU.x * count), x = fract(vU.x * count) - .5;
    float t = clamp(uTurnTo * 1.7 - i / count * .7, 0., 1.); t = t * t * (3. - 2. * t);
    float a = t * 3.14159, wide = max(abs(cos(a)), .001), inside = x / wide; bool later = t > .5;
    vec2 at = vec2((i + .5 + inside) / count, vU.y), fitted = later ? at * uFitNew.xy + uFitNew.zw : at * uFitOld.xy + uFitOld.zw;
    vec3 c = later ? texture2D(uNew, fitted).rgb : texture2D(uOld, fitted).rgb;
    float turning = smoothstep(0., .04, t) * (1. - smoothstep(.96, 1., t));
    c *= mix(1., .35 + .65 * wide, turning); c = mix(c, vec3(.01), step(.5, abs(inside)));
    c *= (.86 + .14 * smoothstep(0., .5, vU.y)) * uOn;
    gl_FragColor = vec4(air(c, vP), 1.); }`, uniforms);

/** Painted boards that are lit: shop signs and overhead signs. */
export const signs = (light: Light, uniforms: Extra) => make(light, `attribute vec4 cell; varying vec2 vU; varying vec3 vP; void main() { vU = cell.xy + uv * cell.zw; vec4 w = modelMatrix
  #ifdef USE_INSTANCING
    * instanceMatrix
  #endif
  * vec4(position, 1.); vP = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`, /* glsl */`
  uniform sampler2D uMap; uniform float uOn; varying vec2 vU; varying vec3 vP;
  void main() { vec3 c = texture2D(uMap, vU).rgb; gl_FragColor = vec4(air(c * mix(.75, uOn, uNight), vP), 1.); }`, uniforms, { side: DoubleSide });

/** Round lights with a soft edge. `kind` 1 only shows at night. */
export const glows = (light: Light) => make(light, /* glsl */`attribute vec4 glow; varying vec3 vC; varying float vFade; uniform float uNight, uFog, uPixels;
  void main() { vC = color; vec4 v = modelViewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * v; float far = -v.z; vFade = uNight * exp(-far * uFog * 1.1); gl_PointSize = clamp(glow.x * uPixels / far, 1.5, 420.); }`, /* glsl */`
  varying vec3 vC; varying float vFade;
  void main() { float r = length(gl_PointCoord - .5) * 2.; if (r > 1.) discard; gl_FragColor = vec4(vC * (exp(-r * r * 26.) * 1.5 + pow(1. - r, 3.) * .2) * vFade, 1.); }`,
  { uPixels: { value: 900 } }, { blending: AdditiveBlending, depthWrite: false, transparent: true, vertexColors: true });

/** Bridge cables: light runs slowly up and down them. */
export const cables = (light: Light) => make(light, `varying vec3 vP; varying float vY; void main() { vY = position.y; vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.); vP = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`, /* glsl */`
  varying vec3 vP; varying float vY;
  void main() { float run = .5 + .5 * sin(vP.y * .07 + vP.z * .022 - uTime * .5);
    vec3 c = mix(vec3(1., .56, .2), vec3(.1, .78, .82), smoothstep(.35, .9, run)) * (.55 + 1.1 * pow(vY, 2.) + .7 * pow(1. - vY, 6.));
    gl_FragColor = vec4(air(c * (.25 + .85 * uNight), vP), 1.); }`);
