/**
 * The shader half of the light from the windows (window-light.tsx fills in the numbers): which windows are lit, the way to the sun, and
 * whether a point of the room can see it through one of them.
 */
import { Color, type IUniform, Vector2, Vector3, Vector4, type WebGLProgramParametersWithUniforms } from "three";
import { SHADED, SHADES_MOST } from "./window-shade";

/** Windows the shader holds. */
export const MOST = 8;
export const windowUniforms = {
  uWinN: { value: 0 }, uWinA: { value: Array.from({ length: MOST }, () => new Vector4()) }, uWinB: { value: Array.from({ length: MOST }, () => new Vector4()) },
  uBeamDir: { value: new Vector3(0, 1, 0) }, uBeam: { value: new Color(0, 0, 0) }, uRoomXZ: { value: new Vector4() }, uRoomY: { value: new Vector2() },
  uShadeN: { value: 0 }, uShadeA: { value: Array.from({ length: SHADES_MOST }, () => new Vector4()) }, uShadeB: { value: Array.from({ length: SHADES_MOST }, () => new Vector4()) },
};
export const HEAD = /* glsl */ `
uniform int uWinN; uniform vec4 uWinA[${MOST}], uWinB[${MOST}]; uniform vec3 uBeamDir, uBeam; uniform vec4 uRoomXZ; uniform vec2 uRoomY;
bool inRoom(vec3 p){ return p.x > uRoomXZ.x && p.z > uRoomXZ.y && p.x < uRoomXZ.z && p.z < uRoomXZ.w && p.y > uRoomY.x && p.y < uRoomY.y; }`;
/** `windowOpen(p)`: how much of the beam reaches a point of the room, 0 to 1, with the bars of the panes and an edge that softens with distance. */
const WINDOW_OPEN = `${HEAD}
float windowOpen(vec3 p){
  if (uWinN == 0 || !inRoom(p)) return 0.;
  float sum = 0.;
  for (int i = 0; i < ${MOST}; i++) {
    if (i >= uWinN) break;
    vec4 a = uWinA[i], b = uWinB[i];
    bool alongX = b.y < .5;
    float t = (a.x - (alongX ? p.z : p.x)) / (alongX ? uBeamDir.z : uBeamDir.x);
    if (t < 0.) continue;
    float u = (alongX ? p.x + uBeamDir.x * t : p.z + uBeamDir.z * t) - a.y, v = p.y + uBeamDir.y * t - a.w;
    if (abs(u) > a.z + .3 || v < -.3 || v > b.x + .3) continue;
    float soft = .012 + t * .007, top = b.w > .5 ? b.x - a.z + sqrt(max(0., a.z * a.z - u * u)) : b.x;
    float m = (1. - smoothstep(a.z - soft, a.z + soft, abs(u))) * smoothstep(-soft, soft, v) * (1. - smoothstep(top - soft, top + soft, v));
    vec2 cell = vec2(a.z * 2. / 3., .95), d = abs(fract(vec2(u + a.z, v) / cell + .5) - .5) * cell;
    m *= 1. - (1. - smoothstep(.018, .03 + soft, min(d.x, d.y))) * min(1., .05 / soft);
    sum += m;
  }
  return min(sum, 1.);
}`;
/** `windowLight(p)`: the same behind the furniture and the people of the room. Only where the sun comes in at all does anything stand in its way. */
export const WINDOW_LIGHT = `${WINDOW_OPEN}${SHADED}
float windowLight(vec3 p){ float open = windowOpen(p); return open < .01 ? 0. : open * shaded(p, uBeamDir); }`;

type Shader = Pick<WebGLProgramParametersWithUniforms, "fragmentShader" | "vertexShader"> & { uniforms?: Record<string, IUniform> };
/** Lets the light from the windows fall on something that stands in the room. It is not asked about its own shape, or it would stand in its own shade. */
export function inWindowLight(shader: Shader) {
  if (shader.uniforms) Object.assign(shader.uniforms, windowUniforms);
  shader.vertexShader = "varying vec3 vBeamAt;\n" + shader.vertexShader.replace("#include <fog_vertex>", `#include <fog_vertex>
  vec4 beamAt = vec4(transformed, 1.);
#ifdef USE_INSTANCING
  beamAt = instanceMatrix * beamAt;
#endif
  vBeamAt = (modelMatrix * beamAt).xyz;`);
  shader.fragmentShader = `varying vec3 vBeamAt;${WINDOW_OPEN}\n` + shader.fragmentShader.replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
  if (uWinN > 0) { float wBeam = max(dot(inverseTransformDirection(normal, viewMatrix), uBeamDir), 0.); if (wBeam > 0.) totalEmissiveRadiance += diffuseColor.rgb * uBeam * wBeam * windowOpen(vBeamAt) * .8; }`);
}
