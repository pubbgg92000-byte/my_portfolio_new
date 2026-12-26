/** Linear-space aerial perspective shared by the hills and their reflection.
 * Approximate wavelength-dependent scattering with three broad colour bands. */
export const AIR = /* glsl */ `
vec3 mountainAir(vec3 surface, float metres, float altitude, float cosine){
  float path = max(0., metres - 245.) * .00165 * exp(-max(altitude, 0.) * .002)
    * mix(.32, 1., smoothstep(390., 665., metres));
  float rain = smoothstep(.55, .85, uOvercast);
  vec3 extinction = mix(vec3(.53, .88, 1.54), vec3(1.1), uOvercast);
  vec3 transmission = exp(-path * extinction);
  float phase = .75 * (1. + cosine * cosine);
  vec3 air = mix(uHorizon, uZenith, .24) * phase;
  air += uSunColor * pow(max(cosine, 0.), 8.) * .33 * (1. - uNight);
  vec3 result = surface * transmission + air * (1. - transmission);
  return mix(result, uHorizon, rain * smoothstep(80., 400., metres));
}
`;

/** Soft shafts in the sun's tangent plane. No screen-space sampling or temporal noise. */
export const SHAFTS = /* glsl */ `
vec3 sunShafts(vec3 d){
  float facing = dot(d, uSunDir);
  float strength = smoothstep(.77, .99, facing) * smoothstep(-.025, .09, uSunDir.y)
    * (1. - smoothstep(.32, .72, uSunDir.y)) * (1. - uOvercast)
    * smoothstep(-.02, .065, d.y);
  if (strength < .001) return vec3(0.);
  vec3 side = normalize(cross(uSunDir, vec3(0.,1.,0.)));
  vec2 p = vec2(dot(d, side), dot(d, cross(side, uSunDir)));
  float a = atan(p.y, p.x + .00001);
  float bands = .5 + .25 * sin(8. * a + 1.3) + .17 * sin(17. * a) + .08 * sin(39. * a);
  float veil = .58 + .42 * sin(4. * a - .8);
  return uSunColor * strength * smoothstep(.028, .13, length(p))
    * (.02 + .23 * veil * smoothstep(.32, .91, bands));
}
`;
