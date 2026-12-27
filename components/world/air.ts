import { ShaderChunk } from "three";

/**
 * Aerial perspective for everything that takes fog. The stock fog leaves the first 160 m perfectly clear, so a tower
 * across the island looked as crisp as a wall beside you. This one thickens slowly from 20 m, thins with height and
 * turns warm towards the sun. It still reaches the full horizon colour at `fogFar`, where the world ends.
 *
 * Lit materials know the sun and their own position; the rest (water, grass, plain colours) get the distance part only.
 * Import this file before the first render: programs take the chunk when they compile.
 */
ShaderChunk.fog_fragment = /* glsl */ `
#ifdef USE_FOG
  float airDepth = max(0., vFogDepth - 20.) / fogFar;
  float airAmount = 1. - exp(-pow(airDepth * 2.2, 1.25));
  vec3 airColor = fogColor;
  #if defined(STANDARD) && NUM_DIR_LIGHTS > 0
    vec3 airRay = -vViewPosition;
    airAmount *= mix(1., .55, smoothstep(12., 110., cameraPosition.y + dot(airRay, viewMatrix[1].xyz)));
    float airSun = max(0., dot(normalize(airRay), directionalLights[0].direction));
    airColor = min(vec3(1.), fogColor * mix(vec3(1.), vec3(1.2, 1.06, .88), airSun * airSun));
  #endif
  airAmount = max(airAmount, smoothstep(fogNear, fogFar, vFogDepth));
  gl_FragColor.rgb = mix(gl_FragColor.rgb, airColor, airAmount);
#endif
`;
