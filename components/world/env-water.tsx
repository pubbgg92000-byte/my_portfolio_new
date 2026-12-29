"use client";

import { useMemo } from "react";
import { Color, ShaderMaterial, UniformsUtils, ShaderLib, Vector3, Vector4 } from "three";
import { AIR, SHAFTS } from "./beauty-air";
import { NOISE, SKY_FN } from "./env-glsl";
import { envUniforms } from "./env-state";
import { RIDGE_FN, RIDGES } from "./ridge-shape";
import { shoreMirror } from "./shore-panorama";
import { useDispose } from "./use-dispose";

export type WaterOptions = {
  /** Sea: centre + shore radius; depth grows outwards. Pond: depth grows towards the centre. */
  centre: [number, number]; shore: number; span: number; pond?: boolean;
  /** Several round pools in one mesh, one above the other: each vertex says how wide its own pool is (`aShore`). */
  tiers?: boolean;
  shallow?: string; deep?: string; waveAmp?: number; foam?: boolean; opacity?: number;
  /** Still water that freezes over in the Christmas season (see `pondIce`). */
  freezes?: boolean;
};

/** How far the ice has grown over water that freezes: 0 open water, 1 frozen from the bank to the middle. */
export const pondIce = { value: 0 };

/** Sunlight focused on the sand by the waves, and small bubbles that rise and pop. Close, shallow water only. */
const SHALLOWS = /* glsl */ `
float caustics(vec2 p){
  vec2 q = p + .35 * vec2(eNoise(p * .9 + uTime * .22), eNoise(p * .9 - uTime * .19 + 5.));
  float a = 1. - abs(eNoise(q * 1.5 + vec2(uTime * .16, 0.)) * 2. - 1.);
  float b = 1. - abs(eNoise(q * 1.9 - vec2(.0, uTime * .13) + 31.) * 2. - 1.);
  return pow(a * b, 5.) * 1.6;
}
float bubbles(vec2 p){
  vec2 id = floor(p), f = fract(p) - .5;
  float h = eHash(id + 3.7);
  if (h < .8) return 0.;
  float t = fract(uTime * .22 + h * 37.), size = .03 + .07 * t;
  vec2 at = (vec2(eHash(id + 1.3), eHash(id + 8.9)) - .5) * .6;
  float d = length(f - at);
  return (smoothstep(size, size - .015, d) - .65 * smoothstep(size - .02, size - .04, d)) * (1. - smoothstep(.85, 1., t));
}`;

/** Pale ice with trapped air, long cracks and snow blown to the bank. */
const ICE = /* glsl */ `
float cracks(vec2 p){
  vec2 q = p + 1.6 * vec2(eNoise(p * .35), eNoise(p * .35 + 19.));
  float a = abs(eNoise(q * .42) - .5), b = abs(eNoise(q * .9 + 40.) - .5);
  return max(1. - smoothstep(0., .012, a), .55 * (1. - smoothstep(0., .014, b)));
}`;

const f1 = (n: number) => n.toFixed(1);
/** The hills upside down in the water, worked out from their outline: a mirror without drawing the world twice. */
const MIRROR = /* glsl */ `${RIDGE_FN}${AIR}${SHAFTS}
uniform sampler2D uShore; uniform float uShoreOn;
/** The island in the water: the strip painted round the camera (shore-panorama.ts), read along the mirrored ray. */
vec3 shoreOver(vec3 dir, vec3 back, float blur){
  if (uShoreOn < .01) return back;
  float slope = dir.y / max(.001, length(dir.xz));
  vec4 seen = textureLod(uShore, vec2(atan(dir.z, dir.x) / 6.28318531 + 1., slope / (1. + slope)), blur);
  return mix(back, seen.rgb + back * (1. - seen.a), uShoreOn);
}
vec3 mirrored(vec3 from, vec3 dir, vec3 sky){
  if (dir.y > .3 || dot(from.xz, from.xz) > ${f1((RIDGES[0].radius - 60) ** 2)}) return sky;
  vec2 far = ridgeHit(from, dir, 1., ${f1(RIDGES[1].radius)}, ${f1(RIDGES[1].height)}), near = ridgeHit(from, dir, 0., ${f1(RIDGES[0].radius)}, ${f1(RIDGES[0].height)});
  if (near.x + far.x == 0.) return sky;
  vec3 hill = vec3(.16, .2, .15) * (uAmbient * 1.4 + uSunColor * uSunI * .12);
  float cosine = dot(dir, uSunDir);
  sky = mix(sky, mountainAir(hill, far.y, dir.y * far.y, cosine), far.x * .9);
  return mix(sky, mountainAir(hill, near.y, dir.y * near.y, cosine), near.x * .92);
}`;

/** Layered moving waves, fresnel reflection of sky and hills, morning and evening mist, depth colour, sun glints and shoreline foam. */
export function createWaterMaterial(o: WaterOptions) {
  const uniforms = UniformsUtils.merge([ShaderLib.basic.uniforms]);
  Object.assign(uniforms, envUniforms, {
    uOcean: { value: null }, uWhale: { value: new Vector4(0,0,0,0) }, uImpact: { value: new Vector4(0,0,10,1) },
    uShallow: { value: new Color(o.shallow ?? "#47c7c0") }, uDeep: { value: new Color(o.deep ?? "#0b4a78") },
    uShape: { value: new Vector3(o.centre[0], o.centre[1], o.shore) }, uSpan: { value: o.span }, uAmp: { value: o.waveAmp ?? 1 }, uOpacity: { value: o.opacity ?? 1 }, uIce: pondIce, ...shoreMirror,
  });
  return new ShaderMaterial({
    uniforms, fog: true, transparent: (o.opacity ?? 1) < 1, depthWrite: (o.opacity ?? 1) >= 1,
    vertexShader: `${o.tiers ? "attribute float aShore; varying float vShore; " : ""}varying vec3 vW; uniform sampler2D uOcean; uniform vec4 uImpact, uWhale;\n#include <fog_pars_vertex>\nvoid main(){ vec4 w = modelMatrix * vec4(position, 1.); ${o.pond ? "" : `
        float offshore = smoothstep(268.,315.,length(w.xz));
        float height = texture2D(uOcean,w.xz/96.).r*3.-1.5;
        if (uImpact.z < 7.) {
          float front = length(w.xz-uImpact.xy)-uImpact.z*3.8;
          height += .46*uImpact.w*sin(front*.78)*exp(-abs(front)*.24-uImpact.z*.33);
        }
        w.y += height * offshore * (1.-smoothstep(430.,620.,length(w.xz)));
      `}
      vW = w.xyz; ${o.tiers ? "vShore = aShore; " : ""}vec4 mvPosition = viewMatrix * w; gl_Position = projectionMatrix * mvPosition;\n#include <fog_vertex>\n}`,
    fragmentShader: `${o.tiers ? "\n      varying float vShore;" : ""}
      varying vec3 vW; uniform sampler2D uOcean; uniform vec4 uImpact, uWhale; uniform vec3 uCam, uShallow, uDeep, uShape, uAmbient; uniform float uSpan, uAmp, uTime, uSunI, uOpacity, uWet, uIce;
      ${NOISE}${SKY_FN}${MIRROR}${SHALLOWS}${o.freezes ? ICE : ""}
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
        ${o.pond ? "vec2 g = waveGrad(vW.xz, dist);" : `
        vec2 p = vW.xz;
        vec3 swell = texture2D(uOcean,p/96.).rgb;
        vec2 g = (swell.gb-.5) * (.28+.72*smoothstep(267.,310.,length(p)));
        float fine = 1.-smoothstep(22.,130.,dist);
        g += (texture2D(uOcean,(p.yx*4.2+uTime*1.3)/96.).bg-.5)*(.22+.35*fine);
        if (fine > .01) g += (texture2D(uOcean,(p*22.-uTime*5.)/96.).gb-.5)*.33*fine;
        float wake=0., shadowBody=0.;
        vec2 delta=p-uImpact.xy;
        float age=uImpact.z;
        if (age<7. && dot(delta,delta)<1156.) {
          float d=length(delta);
          float front=d-3.8*age-.8+.55*(eNoise(p*1.3)-.5);
          float envelope=exp(-abs(front)*.33-age*.29)*uImpact.w;
          g+=delta/max(.15,d)*envelope*(.45*cos(front*1.55)+.21*cos(front*3.2));
          float boil=(1.-smoothstep(.3,3.4,age))*(1.-smoothstep(2.,6.+age,d));
          wake=max(boil,envelope*(.68+.32*cos(front*2.5)));
        }
        vec2 rel=p-uWhale.xy;
        if (uWhale.w>.001 && dot(rel,rel)<400.) {
          vec2 f=vec2(cos(uWhale.z),sin(uWhale.z)), side=vec2(-f.y,f.x);
          float back=3.-dot(rel,f), across=dot(rel,side);
          float edge=abs(across)-.36*back;
          float wash=uWhale.w*smoothstep(0.,3.,back)*(1.-smoothstep(5.,19.,back))*exp(-abs(edge)*.84);
          g+=side*sign(across)*wash*.21*cos(edge*3.4-uTime*2.);
          wake=max(wake,wash*.66);
          shadowBody=uWhale.w*(1.-smoothstep(.45,1.,length(vec2((back-3.)/6.,across/2.))));
        }
        `}

        vec3 N = normalize(vec3(-g.x, 1., -g.y));
        float fres = .03 + .97 * pow(1. - max(dot(N, V), 0.), 4.);
        vec3 R = reflect(-V, N); R.y = abs(R.y);
        vec3 refl = shoreOver(R, mirrored(vW, R, skyColor(R) + sunShafts(R)), ${o.pond ? ".6 + dist * .02" : "1.2 + dist * .012"});
        float r = length(vW.xz - uShape.xy);
        float depth = ${o.pond ? `1. - smoothstep(0., ${o.tiers ? "vShore" : "uShape.z"}, r)` : "smoothstep(uShape.z, uShape.z + uSpan, r)"};
        vec3 body = mix(uShallow, uDeep, depth);
        body *= (uAmbient * 1.4 + vec3(.05)) * (1. - .6 * uNight); // little light comes back out of the water at night
        body += uSunColor * uSunI * .06 * (1. - depth);
        float shallows = (1. - smoothstep(.0, .75, depth)) * (1. - smoothstep(35., 75., dist));
        if (shallows > .01) {
          vec2 bent = vW.xz + g * 6.;
          body += uShallow * uSunColor * caustics(bent) * uSunI * (1. - uOvercast * .7) * .9 * shallows;
          if (dist < 22.) body += (uAmbient + .1) * bubbles(vW.xz * 1.6) * .8 * (1. - smoothstep(12., 22., dist));
        }
        fres = clamp(fres, 0., 1.);
        // Clear water hides its bed only as far as it reflects.
        float cover = uOpacity + (1. - uOpacity) * fres;
        vec3 col = (body * uOpacity * (1. - fres) + refl * fres) / cover;
        ${o.pond ? "" : `
        float crest = smoothstep(.70,.91,swell.r)*smoothstep(280.,320.,r);
        col *= 1.-.44*shadowBody;
        float spray = max(crest*.45,wake);
        if (spray>.001) col = mix(col, uAmbient+uSunColor*uSunI*.28, clamp(spray,0.,1.)*(.33+.67*smoothstep(.18,.76,eNoise(p*2.+uTime*.8))));
        // Soft shade under the pier, with a low-sun offset towards the east.
        vec2 shadow = p + uSunDir.xz * .75/max(.12,uSunDir.y);
        float pier = (1.-smoothstep(2.8,3.4,abs(shadow.x))) * (1.-smoothstep(299.7,300.4,shadow.y)) * step(236.,shadow.y);
        col *= 1.-pier*.42*(1.-uNight);
        `}
        float glint = pow(max(dot(R, uSunDir), 0.), 500.) * 8. + pow(max(dot(R, uSunDir), 0.), 40.) * .35;
        col += uSunColor * glint * (1. - uOvercast * .85) * uSunI * .4;
        ${o.foam ? `
        float edge = uShape.z + 2.6 + sin(uTime * .6 + atan(vW.z - uShape.y, vW.x - uShape.x) * 7.) * 1.1 + sin(uTime * .35) * .9;
        float line = 1. - smoothstep(0., 2.2, abs(r - edge));
        float wash = 1. - smoothstep(uShape.z, uShape.z + 6., r);
        float n = eFbm(vW.xz * .55 + vec2(uTime * .15, 0.));
        float foam = clamp(line * smoothstep(.3, .7, n) + wash * .35 * smoothstep(.35, .6, n), 0., 1.);
        col = mix(col, vec3(.95, .98, .97) * (uAmbient * 1.4 + .35), foam * .85);` : ""}
        ${o.freezes ? `
        if (uIce > 0.) {
          float rough = eFbm(vW.xz * .8);
          float ice = smoothstep(0., .1, uIce * 1.35 - depth - rough * .25);
          float near = 1. - smoothstep(40., 90., dist);
          vec3 sheet = mix(vec3(.36, .55, .63), vec3(.14, .32, .42), depth * .8) * (.82 + .3 * rough);
          sheet = mix(sheet, vec3(.8, .88, .92), cracks(vW.xz) * .7 * near);
          float drift = smoothstep(.55, .8, eFbm(vW.xz * .3 + 7.) + .4 * (1. - smoothstep(0., .16, depth)));
          sheet = mix(sheet, vec3(.74, .79, .84), drift * .75);
          sheet *= uAmbient * 1.4 + vec3(.05) + uSunColor * uSunI * .14 * (1. - uOvercast * .6);
          vec3 up = normalize(vec3((rough - .5) * .05, 1., (eNoise(vW.xz * 1.3) - .5) * .05));
          float shine = (.04 + .6 * pow(1. - max(dot(up, V), 0.), 4.)) * (1. - drift * .8);
          vec3 seen = reflect(-V, up); seen.y = abs(seen.y);
          col = mix(col, mix(sheet, skyColor(seen), shine), ice);
        }` : ""}
        // Mist lies on the water while the sun is low, in slow drifting banks.
        float low = (uSunDir.y - .07) / .2, mist = exp(-low * low) * (1. - uOvercast * .5) * smoothstep(18., 150., dist);
        if (mist > .01) col = mix(col, uHorizon * .95 + .03, mist * .35 * smoothstep(.25, .75, eNoise(vW.xz * .022 + vec2(uTime * .03, uTime * .012))));
        gl_FragColor = vec4(col, cover);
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
