"use client";

import { useMemo } from "react";
import { Color, ShaderMaterial, UniformsUtils, ShaderLib, Vector3 } from "three";
import { NOISE, SKY_FN } from "./env-glsl";
import { envUniforms } from "./env-state";
import { useDispose } from "./use-dispose";

export type WaterOptions = {
  /** Sea: centre + shore radius; depth grows outwards. Pond: depth grows towards the centre. */
  centre: [number, number]; shore: number; span: number; pond?: boolean;
  shallow?: string; deep?: string; waveAmp?: number; foam?: boolean; opacity?: number;
};

/** Layered moving waves, fresnel sky reflection, depth colour, sun glints and shoreline foam. */
export function createWaterMaterial(o: WaterOptions) {
  const uniforms = UniformsUtils.merge([ShaderLib.basic.uniforms]);
  Object.assign(uniforms, envUniforms, {
    uShallow: { value: new Color(o.shallow ?? "#47c7c0") }, uDeep: { value: new Color(o.deep ?? "#0b4a78") },
    uShape: { value: new Vector3(o.centre[0], o.centre[1], o.shore) }, uSpan: { value: o.span }, uAmp: { value: o.waveAmp ?? 1 }, uOpacity: { value: o.opacity ?? 1 },
  });
  return new ShaderMaterial({
    uniforms, fog: true, transparent: (o.opacity ?? 1) < 1, depthWrite: (o.opacity ?? 1) >= 1,
    vertexShader: `varying vec3 vW;\n#include <fog_pars_vertex>\nvoid main(){ vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; vec4 mvPosition = viewMatrix * w; gl_Position = projectionMatrix * mvPosition;\n#include <fog_vertex>\n}`,
    fragmentShader: `
      varying vec3 vW; uniform vec3 uCam, uShallow, uDeep, uShape, uAmbient; uniform float uSpan, uAmp, uTime, uSunI, uOpacity, uWet;
      ${NOISE}${SKY_FN}
      #include <fog_pars_fragment>
      vec2 waveGrad(vec2 p, float dist){
        float k = 1. / (1. + dist * .012);
        vec2 g = vec2(0.);
        g += vec2(.8, .6) * cos(dot(p, vec2(.8, .6)) * .35 + uTime * .8) * .05;
        g += vec2(-.5, .85) * cos(dot(p, vec2(-.5, .85)) * .7 + uTime * 1.1) * .035;
        g += vec2(.95, -.3) * cos(dot(p, vec2(.95, -.3)) * 1.4 - uTime * 1.5) * .025 * k;
        g += vec2(-.2, -.97) * cos(dot(p, vec2(-.2, -.97)) * 2.9 + uTime * 2.1) * .018 * k;
        g += (vec2(eNoise(p * 1.7 + uTime * .3), eNoise(p * 1.7 - uTime * .25 + 9.)) - .5) * .05 * k;
        return g * uAmp;
      }
      void main(){
        vec3 V = normalize(uCam - vW); float dist = length(uCam - vW);
        vec2 g = waveGrad(vW.xz, dist);
        vec3 N = normalize(vec3(-g.x, 1., -g.y));
        float fres = .03 + .97 * pow(1. - max(dot(N, V), 0.), 4.);
        vec3 R = reflect(-V, N); R.y = abs(R.y);
        vec3 refl = skyColor(R);
        float r = length(vW.xz - uShape.xy);
        float depth = ${o.pond ? "1. - smoothstep(0., uShape.z, r)" : "smoothstep(uShape.z, uShape.z + uSpan, r)"};
        vec3 body = mix(uShallow, uDeep, depth);
        body *= uAmbient * 1.4 + vec3(.05);
        body += uSunColor * uSunI * .06 * (1. - depth);
        vec3 col = mix(body, refl, clamp(fres, 0., 1.));
        float glint = pow(max(dot(R, uSunDir), 0.), 500.) * 8. + pow(max(dot(R, uSunDir), 0.), 40.) * .35;
        col += uSunColor * glint * (1. - uOvercast * .85) * uSunI * .4;
        ${o.foam ? `
        float edge = uShape.z + 2.6 + sin(uTime * .6 + atan(vW.z - uShape.y, vW.x - uShape.x) * 7.) * 1.1 + sin(uTime * .35) * .9;
        float line = 1. - smoothstep(0., 2.2, abs(r - edge));
        float wash = 1. - smoothstep(uShape.z, uShape.z + 6., r);
        float n = eFbm(vW.xz * .55 + vec2(uTime * .15, 0.));
        float foam = clamp(line * smoothstep(.3, .7, n) + wash * .35 * smoothstep(.35, .6, n), 0., 1.);
        col = mix(col, vec3(.95, .98, .97) * (uAmbient * 1.4 + .35), foam * .85);` : ""}
        gl_FragColor = vec4(col, uOpacity);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  });
}

export function useWaterMaterial(o: WaterOptions) {
  const key = JSON.stringify(o);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const material = useMemo(() => createWaterMaterial(o), [key]);
  useDispose(() => material.dispose(), [material]);
  return material;
}
