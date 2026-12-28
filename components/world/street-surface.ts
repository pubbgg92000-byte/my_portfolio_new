/**
 * What years of use leave on a street, drawn by the shader of the road and of the pavement: tar run into the cracks, squares cut out
 * and laid again, wheel tracks, oil, manhole covers and drains; granite kerbs with their joints and slabs that came from different
 * loads; and in autumn the leaves that gather against the kerb. No mesh of its own, so no draw call and no triangle.
 *
 * Everything is placed by the attribute `street` (see `streetAt` in env-geom.ts), so slabs and seams follow the bends of the ring road.
 * `p` is the place on the ground in metres, `px` the size of a pixel there: lines grow no thinner than a pixel, and fade instead.
 */
export type StreetSurface = "road" | "pavement";

const COMMON = /* glsl */ `
varying vec3 vStreet; varying float vUp; uniform float uLeaves;
float lineAt(float d, float half_, float px){ return (1. - smoothstep(half_, half_ + px, d)) * half_ / (half_ + px * .5); }
/** Snow that the shovels left: \`d\` metres from a kerb or a wall, \`wide\` how far it lies out. Ragged, and thin at its edge. */
float drift(vec2 p, float d, float wide){
  if (uSnow < .02 || d > wide * 2.) return 0.;
  float edge = wide * uSnow * (.45 + 1.1 * eFbm(p * .9 + 3.) - .25 * eNoise(p * 7.));
  return smoothstep(0., .1, edge - d) * smoothstep(.02, .3, uSnow);
}
vec3 snowTone(vec2 p){ return vec3(.8, .84, .89) * (.86 + .14 * eNoise(p * 5.)) * (1. - .12 * step(.8, eHash(floor(p * 23.)))); }
/** Fallen leaves: colour and cover. \`many\` is the share of the places that hold one. */
vec4 fallen(vec2 p, float many, float px){
  if (many < .004) return vec4(0.);
  vec4 sum = vec4(0.);
  for (int k = 0; k < 2; k++) {
    vec2 g = p * (5.2 + float(k) * 1.7) + float(k) * 9.3, id = floor(g), f = fract(g) - .5;
    float h = eHash(id + 1.7), h2 = eHash(id + 8.1), turn = h2 * 6.283;
    f = mat2(cos(turn), -sin(turn), sin(turn), cos(turn)) * (f - (vec2(eHash(id + 4.4), eHash(id + 6.2)) - .5) * .4);
    // Broad at the stalk, pointed at the tip.
    float d = length(vec2(f.x, f.y * (1.7 + f.x * 2.2))) - .2 - .1 * h2, there = step(h, many) * (1. - smoothstep(0., .03 + px * 6., d));
    vec3 tone = mix(vec3(.72, .47, .05), vec3(.42, .19, .03), eHash(id + 2.9)) * (.75 + .5 * h2) * (1. - .35 * smoothstep(.03, .0, abs(f.y)));
    sum = mix(sum, vec4(tone, 1.), there);
  }
  // Too small to tell apart: their colour stays as a tint.
  return mix(sum, vec4(.46, .27, .05, many * .4), smoothstep(.02, .07, px));
}`;

const ROAD = /* glsl */ `
float streetGloss = 0., streetMetal = 0.;
{
  vec2 p = vWPos.xz; float px = max(length(dFdx(p)), length(dFdy(p))) * .6;
  float off = vStreet.x, across = abs(off), along = vStreet.z, way = sign(off), wide = step(6., vStreet.y);
  bool worked = vStreet.y > 0.;
  // The avenue cuts through the ring road's kerb.
  float fromKerb = !worked || (wide > .5 && abs(p.x) < 6.5 && p.y > 0.) ? 9. : vStreet.y - across;
  // Two lanes each way on the ring road, one elsewhere.
  float second = wide * step(4.2, across), lane = way * (1. + second), middle = wide > .5 ? mix(2.45, 5.75, second) : vStreet.y * .48;
  float aside = across - middle, fine = eNoise(p * 9.), broad = eNoise(p * .55), coarse = eFbm(p * 2.3);
  float grain = dot(tA.rgb, vec3(.3333)) / .1;
  vec3 ground = vec3(.150, .148, .143) * mix(1., grain, .62) * (.86 + .28 * macro);
  // Rubber and polish where the wheels run, oil between them.
  ground *= 1. + .1 * (1. - smoothstep(.1, .5, abs(abs(aside) - .78))) * broad;
  ground *= 1. - .3 * (1. - smoothstep(.05, .5, abs(aside))) * smoothstep(.45, .8, eFbm(vec2(p.x + p.y, p.x - p.y) * .35));
  float drip = eHash(floor(p * 1.1) + 3.), drop = length(fract(p * 1.1) - .3 - .4 * vec2(drip, fract(drip * 7.)));
  ground *= 1. - .45 * step(.8, drip) * (1. - smoothstep(.05, .16 + .1 * fine, drop)) * (1. - smoothstep(.5, 1., abs(aside)));
  if (worked) {
    // A trench or a hole, cut square, filled and sealed round its edge.
    vec2 cut = vec2(floor(along / 17.), lane); float h = eHash(cut + 2.3), h2 = eHash(cut + 5.9), h3 = eHash(cut + 7.1);
    vec2 d = abs(vec2(along - (cut.x + .3 + .4 * h2) * 17., aside - (h3 - .5) * .8)) - vec2(.7 + 3.4 * h3, .45 + .8 * h2);
    float edge = max(d.x, d.y), laid = step(.5, h) * (1. - smoothstep(0., .02 + px, edge));
    ground = mix(ground, (h > .82 ? vec3(.225, .222, .212) : vec3(.088, .088, .09)) * (.8 + .4 * mix(1., grain, .5)) * (.92 + .16 * fine), laid * .8);
    // Tar in the joint between two lanes, and across the road where it has cracked.
    float wander = (broad - .5) * .55 + (eNoise(p * 2.7) - .5) * .14;
    float joint = abs((wide > .5 ? across - 4.2 : off - .3) + wander), run = smoothstep(.4, .5, eNoise(vec2(along * .1, way * 3. + 7.)));
    float tar = lineAt(joint, .028, px) * run;
    float c = along / 11. + (eNoise(p * .4) - .5) * .14 + (eNoise(p * 2.1) - .5) * .02, id = floor(c);
    tar = max(tar, lineAt(abs(fract(c) - .5) * 11., .022, px) * step(.45, eHash(vec2(id, lane))) * (1. - laid));
    tar = max(tar, step(.5, h) * lineAt(abs(edge), .03, px) * .9);
    ground = mix(ground, vec3(.032, .032, .035) * (.8 + .5 * fine), tar * .92); streetGloss = tar * .35;
    // An iron cover in its collar.
    vec2 pit = vec2(floor(along / 41.), lane); float k = eHash(pit + 9.4);
    vec2 q = vec2(along - (pit.x + .2 + .6 * k) * 41., aside - (fract(k * 13.) - .5) * .7); float r = length(q);
    if (k > .35 && r < .62) {
      ground = mix(vec3(.2, .195, .185) * (.85 + .3 * fine), ground, smoothstep(.5, .56, r + .05 * coarse));
      float iron = 1. - smoothstep(.37, .37 + px + .005, r), stud = smoothstep(.0, .35, sin(q.x * 62.) * sin(q.y * 62.)) * (1. - smoothstep(.01, .04, px));
      float rim = lineAt(abs(r - .345), .012, px);
      ground = mix(ground, vec3(.085, .08, .075) * (.75 + .6 * stud) * (1. - .7 * rim), iron);
      streetMetal = iron * .55; streetGloss = max(streetGloss, iron * .35);
    }
    // Grime along the kerb, and a grating now and then.
    float dirt = 1. - smoothstep(.06, .55 + .35 * broad, fromKerb);
    ground *= 1. - .34 * dirt * (.6 + .4 * coarse);
    float drain = along - (floor(along / 29.) + .5) * 29.;
    if (fromKerb < .5 && abs(drain) < .42) {
      float bars = mix(smoothstep(.25, .45, abs(fract(drain * 11.) - .5)), .5, smoothstep(.01, .04, px));
      float inside = step(.05, fromKerb) * step(fromKerb, .43) * step(abs(drain), .37);
      ground = mix(vec3(.06), vec3(.012), inside * (1. - bars)); streetMetal = .4; streetGloss = .25;
    }
  }
  float swept = smoothstep(.35, .7, eNoise(p * .23 + 4.)) * .8 + .2;
  vec4 leaf = fallen(p, uLeaves * swept * (.62 * exp(-fromKerb * 2.2) + .045 * exp(-fromKerb * .35)), px);
  ground = mix(ground, leaf.rgb, leaf.a); streetGloss *= 1. - leaf.a; streetMetal *= 1. - leaf.a;
  // Snow is pushed to the kerb, and a little stays between the wheels.
  float snow = worked ? max(drift(p, fromKerb, .42), drift(p, abs(aside) + .25, .3) * .55 * step(vStreet.y, 6.)) : 0.;
  ground = mix(ground, snowTone(p), snow); streetGloss *= 1. - snow; streetMetal *= 1. - snow;
  // The sky lights a level street blue; the stone itself is warm.
  diffuseColor.rgb = ground * vec3(1.09, 1., .86);
}`;

const PAVEMENT = /* glsl */ `
float streetGloss = 0., streetMetal = 0.;
{
  vec2 p = vWPos.xz; float px = max(length(dFdx(vWPos)), length(dFdy(vWPos))) * .6;
  float fromKerb = vStreet.x, along = vStreet.z, fine = eNoise(p * 11.), stain = eFbm(p * .8 + 2.);
  float grain = dot(tA.rgb, vec3(.3333)) / .1;
  vec3 ground;
  if (fromKerb < .32 || vUp < .6) {
    // Granite, in lengths, speckled; its foot has taken the splashes.
    float n = along / 1.55, id = floor(n), joint = lineAt(abs(fract(n + .5) - .5) * 1.55, .007, px);
    float speck = eHash(floor(vec2(p.x + p.y, vWPos.y * 2. + p.x - p.y) * 55.));
    ground = vec3(.44, .43, .415) * (.84 + .26 * eHash(vec2(id, 3.))) * (.9 + .2 * mix(speck, .5, smoothstep(.005, .02, px)));
    ground *= 1. - .3 * smoothstep(.45, .8, stain) - .35 * (1. - smoothstep(.1, .3, vWPos.y)) * step(vUp, .6);
    ground = mix(ground, vec3(.12, .115, .105), max(joint, vUp < .6 ? 0. : lineAt(abs(fromKerb - .32), .008, px)) * .85);
  } else {
    vec2 slab = vec2(along / 1.5, (fromKerb - .32) / 1.2), id = floor(slab), f = fract(slab);
    float h = eHash(id + 3.3), h2 = eHash(id + 6.1);
    // Concrete poured in different years; here and there a blue or a brown stone.
    vec3 tone = h2 > .86 ? vec3(.235, .25, .275) : h2 > .8 ? vec3(.29, .235, .195) : mix(vec3(.36, .352, .33), vec3(.455, .44, .405), h);
    ground = tone * mix(1., grain, .3) * (.93 + .14 * fine) * (.88 + .24 * macro);
    ground *= 1. - .22 * smoothstep(.5, .78, stain);
    // Old chewing gum, trodden flat.
    vec2 gum = floor(p * 1.9); float g = eHash(gum + 1.1);
    ground *= 1. - .35 * step(.72, g) * (1. - smoothstep(.02, .035 + px, length(fract(p * 1.9) - .2 - .6 * vec2(fract(g * 17.), fract(g * 31.))) / 1.9));
    vec2 to = min(f, 1. - f) * vec2(1.5, 1.2); float joint = lineAt(min(to.x, to.y), .009, px);
    ground = mix(ground, vec3(.1, .095, .085), joint * .8);
  }
  if (vUp > .6) {
    float swept = smoothstep(.35, .7, eNoise(p * .23 + 4.)) * .8 + .2;
    vec4 leaf = fallen(p, uLeaves * swept * (.1 * exp(-max(fromKerb, 0.) * 1.2) + .05), px);
    ground = mix(ground, leaf.rgb, leaf.a);
  }
  // Swept from the middle of the pavement to the walls and the kerb. \`vStreet.y\` is 100 and the metres to the wall, where there is one.
  float toWall = vStreet.y > 50. ? max(0., vStreet.y - 100.) : 9., snow = max(drift(p, toWall, .5), vUp > .6 ? drift(p + 9., max(0., fromKerb - .06), .34) : 0.);
  if (vUp > .6 && fromKerb > .32) { vec2 s = abs(fract(vec2(along / 1.5, (fromKerb - .32) / 1.2) + .5) - .5) * vec2(1.5, 1.2); snow = max(snow, uSnow * .7 * smoothstep(.05 + px, .0, min(s.x, s.y)) * smoothstep(.45, .7, eNoise(p * 1.3)) * (1. - smoothstep(.02, .06, px))); }
  ground = mix(ground, snowTone(p), snow);
  diffuseColor.rgb = ground * mix(vec3(1.07, 1., .87), vec3(1.), snow);
}`;

export const STREET_VERTEX = { declare: "attribute vec3 street; varying vec3 vStreet; varying float vUp;", main: "vStreet = street; vUp = (mat3(modelMatrix) * normal).y;" };
export const streetFragment = (kind: StreetSurface) => ({ declare: COMMON, colour: kind === "road" ? ROAD : PAVEMENT, rough: "roughnessFactor *= 1. - streetGloss;" });
