/** GLSL helpers shared by the environment shaders. */
export const NOISE = /* glsl */ `
float eHash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float eNoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(eHash(i), eHash(i + vec2(1,0)), f.x), mix(eHash(i + vec2(0,1)), eHash(i + vec2(1,1)), f.x), f.y); }
float eFbm(vec2 p){ float v = 0., a = .5; for (int i = 0; i < 4; i++){ v += a * eNoise(p); p = p * 2.03 + 17.1; a *= .5; } return v; }
`;

/** Sky colour for a direction: gradient, sun glow and disc, moon, stars. Needs the sky uniforms. */
export const SKY_FN = /* glsl */ `
uniform vec3 uZenith, uHorizon, uSunDir, uSunColor, uMoonDir;
uniform float uNight, uOvercast, uHdr, uTimeSky;
float sHash(vec3 p){ p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
vec3 skyColor(vec3 d){
  float h = clamp(d.y, 0., 1.);
  vec3 col = mix(uHorizon, uZenith, pow(h, .5));
  float haze = exp(-max(d.y, 0.) * 9.);
  col = mix(col, uHorizon * 1.05, haze * .55);
  float s = max(dot(d, uSunDir), 0.);
  float clear = 1. - uOvercast * .75;
  // The same low-sun scattering is sampled by the sea's reflection ray.
  float dusk = (1. - smoothstep(.04,.32,abs(uSunDir.y-.055))) * clear;
  // Once the sun is down the far side of the sky turns blue, and only a low band over the sunset stays warm.
  float after = smoothstep(.0,-.12,uSunDir.y);
  vec3 band = mix(mix(vec3(.43,.17,.29), vec3(.13,.24,.56), after), vec3(1.5,.38,.09), s*s);
  col = mix(col, band, dusk * .55 * (1.-smoothstep(.03,mix(.48,.26,after),h)));
  col += vec3(1.,.46,.12) * dusk * pow(s,16.) * exp(-h*6.);
  col += uSunColor * (pow(s, 6.) * .18 + pow(s, 48.) * .38 + pow(s, 400.) * .6) * clear;
  col += uSunColor * smoothstep(.99965, .99985, s) * uHdr * clear;
  float below = smoothstep(0., -.25, d.y);
  col = mix(col, uHorizon * .55, below);
  float m = dot(d, uMoonDir);
  float moonDisc = smoothstep(.9994, .9997, m);
  float stars = 0.;
  if (d.y > 0. && uNight > .01) {
    vec3 p = d * 260.; vec3 id = floor(p); vec3 f = fract(p) - .5;
    float r = sHash(id); vec3 j = vec3(sHash(id + 3.1), sHash(id + 7.7), sHash(id + 1.9)) - .5;
    stars = step(.972, r) * smoothstep(.16, .0, length(f - j * .6)) * (.4 + .6 * sHash(id + 9.));
    stars *= smoothstep(0., .12, d.y);
  }
  col += vec3(.75, .85, 1.) * stars * uNight * (1. - uOvercast) * 2.2;
  col += vec3(.85, .9, 1.) * (moonDisc * 1.6 + pow(max(m, 0.), 90.) * .12) * uNight * (1. - uOvercast * .8);
  return col;
}
`;
